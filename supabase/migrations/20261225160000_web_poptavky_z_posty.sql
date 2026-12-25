-- Poptávky z formuláře jurenkaelektro.cz: e-mail „Dorazila nová zpráva!“ v Poště → poptávka v Průběhu.
-- Trigger zavolá funkci web-poptavka hned po stažení e-mailu, cron každou hodinu dožene, co by propadlo.
create or replace function public.web_poptavky_zpracovat() returns void
language sql security definer set search_path = public as $$
  select net.http_post(
    url := 'https://rbnqulgmywtvuryabzjc.supabase.co/functions/v1/web-poptavka',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'hlaseni_cron_secret' limit 1)),
    body := jsonb_build_object('akce', 'posta'),
    timeout_milliseconds := 60000);
$$;
revoke all on function public.web_poptavky_zpracovat() from public, anon, authenticated;

create or replace function public.posta_web_poptavka() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.web_poptavky_zpracovat();
  return new;
exception when others then
  return new; -- příjem pošty nesmí kvůli poptávce spadnout, dožene to cron
end $$;
revoke all on function public.posta_web_poptavka() from public, anon, authenticated;

drop trigger if exists posta_web_poptavka on public.posta_zpravy;
create trigger posta_web_poptavka after insert on public.posta_zpravy
  for each row when (new.slozka = 'prijate' and new.predmet = 'Dorazila nová zpráva!')
  execute function public.posta_web_poptavka();

select cron.schedule('web-poptavky', '25 * * * *', $$ select public.web_poptavky_zpracovat(); $$);
