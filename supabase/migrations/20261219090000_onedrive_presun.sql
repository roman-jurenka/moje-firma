-- Noční přesun souborů ze Supabase Storage na OneDrive (edge funkce onedrive-presun), 2:40 Praha.
alter table public.eiva_inbox add column if not exists foto_onedrive text, add column if not exists foto_onedrive_id text;
select cron.schedule('onedrive-presun', '40 1 * * *', $$ select net.http_post(url := 'https://rbnqulgmywtvuryabzjc.supabase.co/functions/v1/onedrive-presun',
  headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name = 'hlaseni_cron_secret' limit 1)),
  body := '{}'::jsonb, timeout_milliseconds := 140000); $$);
