-- Rode no SQL Editor se você já tinha rodado o schema.sql antes do recurso de áudio.
alter table frota.lancamentos add column if not exists audio_path text;
