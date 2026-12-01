-- FrotaPRO — esquema do banco (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor de um projeto Supabase novo.
-- Multi-tenant: cada empresa (transportadora) só enxerga os próprios dados.
-- Papéis: 'dono' vê e gerencia tudo; 'motorista' vê só os caminhões atribuídos a ele.

create extension if not exists pgcrypto;

-- ============ TABELAS ============

create table if not exists public.empresas (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,
  codigo_convite  text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  criado_em       timestamptz not null default now()
);

create table if not exists public.membros (
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  papel       text not null check (papel in ('dono', 'motorista')),
  nome        text,
  email       text,
  criado_em   timestamptz not null default now(),
  primary key (empresa_id, user_id)
);

create table if not exists public.veiculos (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas(id) on delete cascade,
  placa         text not null check (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  modelo        text,
  ano           int check (ano between 1950 and 2100),
  km            int not null default 0 check (km >= 0),
  motorista_id  uuid references auth.users(id) on delete set null,
  criado_em     timestamptz not null default now(),
  unique (empresa_id, placa)
);

create table if not exists public.lancamentos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  veiculo_id  uuid not null references public.veiculos(id) on delete cascade,
  tipo        text not null check (tipo in ('manutencao', 'despesa')),
  categoria   text not null,
  valor       numeric(12,2) not null check (valor > 0),
  data        date not null default current_date,
  km          int check (km >= 0),
  fornecedor  text,
  descricao   text,
  prox_km     int check (prox_km >= 0),   -- km da próxima revisão (só manutenção)
  foto_path   text,                       -- caminho no bucket 'comprovantes'
  audio_path  text,                       -- áudio com a descrição falada (mesmo bucket)
  criado_por  uuid references auth.users(id) on delete set null default auth.uid(),
  criado_em   timestamptz not null default now()
);

create index if not exists lanc_veiculo_data on public.lancamentos (veiculo_id, data desc);
create index if not exists lanc_empresa_data on public.lancamentos (empresa_id, data desc);
create index if not exists membros_user on public.membros (user_id);

-- ============ FUNÇÕES AUXILIARES (usadas nas políticas) ============

create or replace function public.eh_membro(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros where empresa_id = e and user_id = auth.uid());
$$;

create or replace function public.eh_dono(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros where empresa_id = e and user_id = auth.uid() and papel = 'dono');
$$;

create or replace function public.veiculo_visivel(v uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from veiculos x
    where x.id = v
      and (public.eh_dono(x.empresa_id) or (public.eh_membro(x.empresa_id) and x.motorista_id = auth.uid()))
  );
$$;

-- O lançamento herda a empresa do caminhão (o cliente não escolhe empresa_id)
create or replace function public.lanc_define_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select empresa_id into new.empresa_id from veiculos where id = new.veiculo_id;
  if new.tipo <> 'manutencao' then new.prox_km := null; end if;
  return new;
end $$;

drop trigger if exists trg_lanc_empresa on public.lancamentos;
create trigger trg_lanc_empresa before insert or update on public.lancamentos
  for each row execute function public.lanc_define_empresa();

-- Atualiza o hodômetro do caminhão quando um lançamento traz km maior
create or replace function public.lanc_atualiza_km() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.km is not null then
    update veiculos set km = new.km where id = new.veiculo_id and new.km > km;
  end if;
  return new;
end $$;

drop trigger if exists trg_lanc_km on public.lancamentos;
create trigger trg_lanc_km after insert or update of km on public.lancamentos
  for each row execute function public.lanc_atualiza_km();

-- ============ RLS ============

alter table public.empresas    enable row level security;
alter table public.membros     enable row level security;
alter table public.veiculos    enable row level security;
alter table public.lancamentos enable row level security;

drop policy if exists empresas_sel on public.empresas;
create policy empresas_sel on public.empresas for select using (public.eh_membro(id));
drop policy if exists empresas_upd on public.empresas;
create policy empresas_upd on public.empresas for update using (public.eh_dono(id));

drop policy if exists membros_sel on public.membros;
create policy membros_sel on public.membros for select using (public.eh_membro(empresa_id));
drop policy if exists membros_upd on public.membros;
create policy membros_upd on public.membros for update using (public.eh_dono(empresa_id)) with check (public.eh_dono(empresa_id));
drop policy if exists membros_del on public.membros;
create policy membros_del on public.membros for delete using (public.eh_dono(empresa_id) and user_id <> auth.uid());

drop policy if exists veiculos_sel on public.veiculos;
create policy veiculos_sel on public.veiculos for select
  using (public.eh_dono(empresa_id) or (public.eh_membro(empresa_id) and motorista_id = auth.uid()));
drop policy if exists veiculos_ins on public.veiculos;
create policy veiculos_ins on public.veiculos for insert with check (public.eh_dono(empresa_id));
drop policy if exists veiculos_upd on public.veiculos;
create policy veiculos_upd on public.veiculos for update using (public.eh_dono(empresa_id)) with check (public.eh_dono(empresa_id));
drop policy if exists veiculos_del on public.veiculos;
create policy veiculos_del on public.veiculos for delete using (public.eh_dono(empresa_id));

drop policy if exists lanc_sel on public.lancamentos;
create policy lanc_sel on public.lancamentos for select using (public.veiculo_visivel(veiculo_id));
drop policy if exists lanc_ins on public.lancamentos;
create policy lanc_ins on public.lancamentos for insert
  with check (public.veiculo_visivel(veiculo_id) and criado_por = auth.uid());
drop policy if exists lanc_upd on public.lancamentos;
create policy lanc_upd on public.lancamentos for update
  using (public.eh_dono(empresa_id) or (criado_por = auth.uid() and public.veiculo_visivel(veiculo_id)))
  with check (public.veiculo_visivel(veiculo_id));
drop policy if exists lanc_del on public.lancamentos;
create policy lanc_del on public.lancamentos for delete
  using (public.eh_dono(empresa_id) or (criado_por = auth.uid() and public.veiculo_visivel(veiculo_id)));

-- ============ RPCs (onboarding) ============

create or replace function public.criar_empresa(p_nome text, p_seu_nome text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'Informe o nome da empresa'; end if;
  insert into empresas (nome) values (trim(p_nome)) returning id into v_id;
  insert into membros (empresa_id, user_id, papel, nome, email)
    values (v_id, auth.uid(), 'dono', nullif(trim(p_seu_nome), ''), auth.jwt() ->> 'email');
  return v_id;
end $$;

create or replace function public.entrar_empresa(p_codigo text, p_seu_nome text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  select id into v_id from empresas where codigo_convite = upper(trim(p_codigo));
  if v_id is null then raise exception 'Código de convite inválido'; end if;
  insert into membros (empresa_id, user_id, papel, nome, email)
    values (v_id, auth.uid(), 'motorista', nullif(trim(p_seu_nome), ''), auth.jwt() ->> 'email')
    on conflict (empresa_id, user_id) do nothing;
  return v_id;
end $$;

create or replace function public.novo_codigo_convite(p_empresa uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_cod text := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
begin
  if not public.eh_dono(p_empresa) then raise exception 'Só o dono pode fazer isso'; end if;
  update empresas set codigo_convite = v_cod where id = p_empresa;
  return v_cod;
end $$;

revoke all on function public.criar_empresa(text, text), public.entrar_empresa(text, text), public.novo_codigo_convite(uuid) from public, anon;
grant execute on function public.criar_empresa(text, text), public.entrar_empresa(text, text), public.novo_codigo_convite(uuid) to authenticated;

-- ============ STORAGE (fotos dos comprovantes) ============
-- Caminho dos arquivos: <empresa_id>/<uuid>.jpg

insert into storage.buckets (id, name, public) values ('comprovantes', 'comprovantes', false)
  on conflict (id) do nothing;

drop policy if exists comprov_sel on storage.objects;
create policy comprov_sel on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes' and exists (
    select 1 from public.membros m where m.user_id = auth.uid() and m.empresa_id::text = (storage.foldername(name))[1]));

drop policy if exists comprov_ins on storage.objects;
create policy comprov_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and exists (
    select 1 from public.membros m where m.user_id = auth.uid() and m.empresa_id::text = (storage.foldername(name))[1]));

drop policy if exists comprov_del on storage.objects;
create policy comprov_del on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes' and (owner_id = auth.uid()::text or exists (
    select 1 from public.membros m where m.user_id = auth.uid() and m.papel = 'dono'
      and m.empresa_id::text = (storage.foldername(name))[1])));
