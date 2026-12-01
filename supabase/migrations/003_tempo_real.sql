-- Rode no SQL Editor para ligar o tempo real (se o schema.sql já tinha sido rodado antes).
do $$ begin
  begin alter publication supabase_realtime add table frota.veiculos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table frota.lancamentos; exception when duplicate_object then null; end;
end $$;
