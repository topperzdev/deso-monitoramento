-- Coleta primária: pg_cron + pg_net chamando a Edge Function `ingest-igua` a cada 5 minutos.
-- O workflow do GitHub Actions (.github/workflows/ingest.yml) continua como fallback.
--
-- Pré-requisitos (feitos uma vez, fora deste arquivo):
--   1. Deploy da função:
--        supabase functions deploy ingest-igua --remote=<ref> --use-api --no-verify-jwt
--   2. Secret da função INGEST_KEY (valor enviado no header x-ingest-key):
--        supabase secrets set INGEST_KEY=<chave> --remote=<ref>
--   3. Segredo no Vault com a MESMA chave:
--        select vault.create_secret('<chave>', 'ingest_igua_key',
--          'Header x-ingest-key da Edge Function ingest-igua');
--      (troque <chave> pelo valor real; nunca versione a chave)
--
-- Para conferir os disparos:
--   select jobid, runid, status, start_time, end_time, return_message
--   from cron.job_run_details order by start_time desc limit 10;
--   select id, status_code, content from net._http_response order by created desc limit 10;

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('ingest-igua-5min')
where exists (select 1 from cron.job where jobname = 'ingest-igua-5min');

select cron.schedule(
  'ingest-igua-5min',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url := 'https://oozfdrlxthcsvuceoulw.supabase.co/functions/v1/ingest-igua',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-ingest-key', (select decrypted_secret from vault.decrypted_secrets where name = 'ingest_igua_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $job$
);
