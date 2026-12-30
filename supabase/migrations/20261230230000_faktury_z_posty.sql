-- Faktury z Pošty do Fronty k přiřazení (edge funkce faktury-posta).
-- Jedna příloha e-mailu se nesmí načíst dvakrát, ani když se dva běhy potkají.
create unique index if not exists invoice_queue_posta_uid_uq on public.invoice_queue (email_uid) where email_uid like 'posta:%';

select cron.schedule('faktury-posta', '35 * * * *', $$
  select net.http_post(
    url := 'https://rbnqulgmywtvuryabzjc.supabase.co/functions/v1/faktury-posta',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'hlaseni_cron_secret' limit 1)
    ),
    body := '{"akce":"tick"}'::jsonb,
    timeout_milliseconds := 120000
  );
$$);
