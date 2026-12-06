-- Automatizace 13 (týdenní souhrn) a 14 (podklady pro účetní): Edge Function `automatizace`.
-- Záznam běhů (proti dvojímu odeslání) + nastavení v app_settings „automatizace“ + pg_cron každou hodinu.

create table if not exists public.automatizace_beh (
  klic text primary key,
  created_at timestamptz not null default now(),
  dokonceno_at timestamptz,
  vysledek jsonb
);
alter table public.automatizace_beh enable row level security;
drop policy if exists automatizace_beh_admin_cte on public.automatizace_beh;
create policy automatizace_beh_admin_cte on public.automatizace_beh
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

insert into public.app_settings (key, value, updated_at)
values ('automatizace', '{"souhrn_zapnuto": true, "ucetni_zapnuto": false, "ucetni_email": "", "ucetni_kopie_adminum": true}'::jsonb, now())
on conflict (key) do nothing;

select cron.unschedule(jobid) from cron.job where jobname = 'automatizace-tick';
select cron.schedule(
  'automatizace-tick',
  '10 * * * *',
  $$
  select net.http_post(
    url := 'https://rbnqulgmywtvuryabzjc.supabase.co/functions/v1/automatizace',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'hlaseni_cron_secret' limit 1)
    ),
    body := '{"akce":"tick"}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- 5) Odpověď na nový lead: hned po založení poptávky zavolat automatizace { akce: "lead", id }.
-- Funkce sama zkontroluje, jestli je odpověď zapnutá (výchozí vypnuto) a jestli má zákazník e-mail.
create or replace function public.lead_odpoved_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.faze = 'poptavka' and new.stav = 'otevrena' then
    perform net.http_post(
      url := 'https://rbnqulgmywtvuryabzjc.supabase.co/functions/v1/automatizace',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'hlaseni_cron_secret' limit 1)
      ),
      body := jsonb_build_object('akce', 'lead', 'id', new.id),
      timeout_milliseconds := 60000
    );
  end if;
  return new;
exception when others then
  return new; -- odpověď na lead nikdy nesmí zablokovat založení zakázky
end;
$$;
drop trigger if exists zakazky_prubeh_lead_odpoved on public.zakazky_prubeh;
create trigger zakazky_prubeh_lead_odpoved
  after insert on public.zakazky_prubeh
  for each row execute function public.lead_odpoved_trigger();
