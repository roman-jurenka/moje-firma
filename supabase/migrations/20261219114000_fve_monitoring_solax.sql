-- Denní kontrola FVE (edge funkce fve-kontrola, 12:40 Praha). Tokeny SolaX v secretech SOLAX_TOKEN_<UCET>.
create table if not exists public.fve_elektrarny (
  id bigint generated always as identity primary key,
  platforma text not null default 'solax' check (platforma in ('solax','goodwe','solarman')),
  ucet text not null,
  sn text not null,
  nazev text,
  customer_id bigint references public.customers(id) on delete set null,
  contract_id bigint references public.contracts(id) on delete set null,
  hlidat boolean not null default true,
  posledni_stav text,
  posledni_detail jsonb,
  posledni_kontrola timestamptz,
  created_at timestamptz not null default now(),
  unique (platforma, sn)
);
alter table public.fve_elektrarny enable row level security;
create policy fve_elektrarny_admin on public.fve_elektrarny for all to authenticated
  using ((select public.app_je_admin())) with check ((select public.app_je_admin()));
select cron.schedule('fve-kontrola', '40 11 * * *', $$ select net.http_post(url := 'https://rbnqulgmywtvuryabzjc.supabase.co/functions/v1/fve-kontrola',
  headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name = 'hlaseni_cron_secret' limit 1)),
  body := '{}'::jsonb, timeout_milliseconds := 145000); $$);
