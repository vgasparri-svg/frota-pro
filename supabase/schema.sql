-- FrotaPRO — esquema do banco (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor. Tudo fica no schema 'frota' e no bucket
-- 'frota-comprovantes', então pode rodar num projeto que já tem outro app (ex.: imovelpro-saas)
-- sem encostar nas tabelas dele. Depois: Settings → API → Exposed schemas → adicione 'frota'.
-- Multi-tenant: cada empresa (transportadora) só enxerga os próprios dados.
-- Papéis: 'dono' vê e gerencia tudo; 'motorista' vê só os caminhões atribuídos a ele.

create extension if not exists pgcrypto;

create schema if not exists frota;
grant usage on schema frota to anon, authenticated, service_role;

-- ============ TABELAS ============

create table if not exists frota.empresas (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,
  codigo_convite  text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  criado_em       timestamptz not null default now()
);

create table if not exists frota.membros (
  empresa_id  uuid not null references frota.empresas(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  papel       text not null check (papel in ('dono', 'motorista')),
  nome        text,
  email       text,
  criado_em   timestamptz not null default now(),
  primary key (empresa_id, user_id)
);

create table if not exists frota.veiculos (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references frota.empresas(id) on delete cascade,
  placa         text not null check (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  modelo        text,
  ano           int check (ano between 1950 and 2100),
  km            int not null default 0 check (km >= 0),
  motorista_id  uuid references auth.users(id) on delete set null,
  criado_em     timestamptz not null default now(),
  unique (empresa_id, placa)
);

create table if not exists frota.lancamentos (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references frota.empresas(id) on delete cascade,
  veiculo_id  uuid not null references frota.veiculos(id) on delete cascade,
  tipo        text not null check (tipo in ('manutencao', 'despesa')),
  categoria   text not null,
  valor       numeric(12,2) not null check (valor > 0),
  data        date not null default current_date,
  km          int check (km >= 0),
  fornecedor  text,
  descricao   text,
  prox_km     int check (prox_km >= 0),   -- km da próxima revisão (só manutenção)
  foto_path   text,                       -- caminho no bucket 'frota-comprovantes'
  audio_path  text,                       -- áudio com a descrição falada (mesmo bucket)
  criado_por  uuid references auth.users(id) on delete set null default auth.uid(),
  criado_em   timestamptz not null default now()
);

create index if not exists lanc_veiculo_data on frota.lancamentos (veiculo_id, data desc);
create index if not exists lanc_empresa_data on frota.lancamentos (empresa_id, data desc);
create index if not exists membros_user on frota.membros (user_id);

-- ============ FUNÇÕES AUXILIARES (usadas nas políticas) ============

create or replace function frota.eh_membro(e uuid) returns boolean
language sql stable security definer set search_path = frota, public as $$
  select exists (select 1 from membros where empresa_id = e and user_id = auth.uid());
$$;

create or replace function frota.eh_dono(e uuid) returns boolean
language sql stable security definer set search_path = frota, public as $$
  select exists (select 1 from membros where empresa_id = e and user_id = auth.uid() and papel = 'dono');
$$;

create or replace function frota.veiculo_visivel(v uuid) returns boolean
language sql stable security definer set search_path = frota, public as $$
  select exists (
    select 1 from veiculos x
    where x.id = v
      and (frota.eh_dono(x.empresa_id) or (frota.eh_membro(x.empresa_id) and x.motorista_id = auth.uid()))
  );
$$;

-- O lançamento herda a empresa do caminhão (o cliente não escolhe empresa_id)
create or replace function frota.lanc_define_empresa() returns trigger
language plpgsql security definer set search_path = frota, public as $$
begin
  select empresa_id into new.empresa_id from veiculos where id = new.veiculo_id;
  if new.tipo <> 'manutencao' then new.prox_km := null; end if;
  return new;
end $$;

drop trigger if exists trg_lanc_empresa on frota.lancamentos;
create trigger trg_lanc_empresa before insert or update on frota.lancamentos
  for each row execute function frota.lanc_define_empresa();

-- Atualiza o hodômetro do caminhão quando um lançamento traz km maior
create or replace function frota.lanc_atualiza_km() returns trigger
language plpgsql security definer set search_path = frota, public as $$
begin
  if new.km is not null then
    update veiculos set km = new.km where id = new.veiculo_id and new.km > km;
  end if;
  return new;
end $$;

drop trigger if exists trg_lanc_km on frota.lancamentos;
create trigger trg_lanc_km after insert or update of km on frota.lancamentos
  for each row execute function frota.lanc_atualiza_km();

-- ============ RLS ============

alter table frota.empresas    enable row level security;
alter table frota.membros     enable row level security;
alter table frota.veiculos    enable row level security;
alter table frota.lancamentos enable row level security;

drop policy if exists empresas_sel on frota.empresas;
create policy empresas_sel on frota.empresas for select using (frota.eh_membro(id));
drop policy if exists empresas_upd on frota.empresas;
create policy empresas_upd on frota.empresas for update using (frota.eh_dono(id));

drop policy if exists membros_sel on frota.membros;
create policy membros_sel on frota.membros for select using (frota.eh_membro(empresa_id));
drop policy if exists membros_upd on frota.membros;
create policy membros_upd on frota.membros for update using (frota.eh_dono(empresa_id)) with check (frota.eh_dono(empresa_id));
drop policy if exists membros_del on frota.membros;
create policy membros_del on frota.membros for delete using (frota.eh_dono(empresa_id) and user_id <> auth.uid());

drop policy if exists veiculos_sel on frota.veiculos;
create policy veiculos_sel on frota.veiculos for select
  using (frota.eh_dono(empresa_id) or (frota.eh_membro(empresa_id) and motorista_id = auth.uid()));
drop policy if exists veiculos_ins on frota.veiculos;
create policy veiculos_ins on frota.veiculos for insert with check (frota.eh_dono(empresa_id));
drop policy if exists veiculos_upd on frota.veiculos;
create policy veiculos_upd on frota.veiculos for update using (frota.eh_dono(empresa_id)) with check (frota.eh_dono(empresa_id));
drop policy if exists veiculos_del on frota.veiculos;
create policy veiculos_del on frota.veiculos for delete using (frota.eh_dono(empresa_id));

drop policy if exists lanc_sel on frota.lancamentos;
create policy lanc_sel on frota.lancamentos for select using (frota.veiculo_visivel(veiculo_id));
drop policy if exists lanc_ins on frota.lancamentos;
create policy lanc_ins on frota.lancamentos for insert
  with check (frota.veiculo_visivel(veiculo_id) and criado_por = auth.uid());
drop policy if exists lanc_upd on frota.lancamentos;
create policy lanc_upd on frota.lancamentos for update
  using (frota.eh_dono(empresa_id) or (criado_por = auth.uid() and frota.veiculo_visivel(veiculo_id)))
  with check (frota.veiculo_visivel(veiculo_id));
drop policy if exists lanc_del on frota.lancamentos;
create policy lanc_del on frota.lancamentos for delete
  using (frota.eh_dono(empresa_id) or (criado_por = auth.uid() and frota.veiculo_visivel(veiculo_id)));

-- ============ RPCs (onboarding) ============

create or replace function frota.criar_empresa(p_nome text, p_seu_nome text) returns uuid
language plpgsql security definer set search_path = frota, public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'Informe o nome da empresa'; end if;
  insert into empresas (nome) values (trim(p_nome)) returning id into v_id;
  insert into membros (empresa_id, user_id, papel, nome, email)
    values (v_id, auth.uid(), 'dono', nullif(trim(p_seu_nome), ''), auth.jwt() ->> 'email');
  return v_id;
end $$;

create or replace function frota.entrar_empresa(p_codigo text, p_seu_nome text) returns uuid
language plpgsql security definer set search_path = frota, public as $$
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

create or replace function frota.novo_codigo_convite(p_empresa uuid) returns text
language plpgsql security definer set search_path = frota, public as $$
declare v_cod text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
begin
  if not frota.eh_dono(p_empresa) then raise exception 'Só o dono pode fazer isso'; end if;
  update empresas set codigo_convite = v_cod where id = p_empresa;
  return v_cod;
end $$;

revoke all on function frota.criar_empresa(text, text), frota.entrar_empresa(text, text), frota.novo_codigo_convite(uuid) from public, anon;
grant execute on function frota.criar_empresa(text, text), frota.entrar_empresa(text, text), frota.novo_codigo_convite(uuid) to authenticated;

-- ============ STORAGE (fotos dos comprovantes) ============
-- Caminho dos arquivos: <empresa_id>/<uuid>.jpg (fotos) ou .webm/.m4a (áudios)

insert into storage.buckets (id, name, public) values ('frota-comprovantes', 'frota-comprovantes', false)
  on conflict (id) do nothing;

drop policy if exists frota_comprov_sel on storage.objects;
create policy frota_comprov_sel on storage.objects for select to authenticated
  using (bucket_id = 'frota-comprovantes' and exists (
    select 1 from frota.membros m where m.user_id = auth.uid() and m.empresa_id::text = (storage.foldername(name))[1]));

drop policy if exists frota_comprov_ins on storage.objects;
create policy frota_comprov_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'frota-comprovantes' and exists (
    select 1 from frota.membros m where m.user_id = auth.uid() and m.empresa_id::text = (storage.foldername(name))[1]));

drop policy if exists frota_comprov_del on storage.objects;
create policy frota_comprov_del on storage.objects for delete to authenticated
  using (bucket_id = 'frota-comprovantes' and (owner_id = auth.uid()::text or exists (
    select 1 from frota.membros m where m.user_id = auth.uid() and m.papel = 'dono'
      and m.empresa_id::text = (storage.foldername(name))[1])));

-- ============ PERMISSÕES DO SCHEMA (schemas fora do 'public' precisam disso) ============
grant select, insert, update, delete on all tables in schema frota to authenticated;
grant all on all tables in schema frota to service_role;
grant execute on function frota.eh_membro(uuid), frota.eh_dono(uuid), frota.veiculo_visivel(uuid) to authenticated;

-- ============ TEMPO REAL (o painel atualiza sozinho quando alguém lança) ============
-- As regras de acesso (RLS) também valem para o tempo real.
do $$ begin
  begin alter publication supabase_realtime add table frota.veiculos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table frota.lancamentos; exception when duplicate_object then null; end;
end $$;
