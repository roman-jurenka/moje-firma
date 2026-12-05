-- ─── Zakázka = jeden záznam (krok 1: databáze) ─────────────────────────────
-- Průběh (zakazky_prubeh) je hlavní záznam zakázky, Ekonomika (contracts) jeho
-- pevně svázaná část 1:1. Nic se nemaže ani nepřejmenovává.
-- Záloha dotčených řádků je ve schématu "zaloha" (není vystavené přes API).

create schema if not exists zaloha;
revoke all on schema zaloha from public, anon, authenticated;

create table if not exists zaloha.slouceni_contracts_20261206 as
  select c.* from contracts c join zakazky_prubeh z on z.contract_id = c.id
  where c.type is distinct from z.typ or c.customer_id is distinct from z.customer_id or c.deal_id is distinct from z.deal_id;
create table if not exists zaloha.slouceni_prubeh_20261206 as
  select z.* from zakazky_prubeh z join contracts c on z.contract_id = c.id
  where c.type is distinct from z.typ or c.customer_id is distinct from z.customer_id or c.deal_id is distinct from z.deal_id;
create table if not exists zaloha.slouceni_fotky_20261206 as
  select id, contract_id, prubeh_id from contract_photos where prubeh_id is not null and contract_id is null;

-- 1) Fotky připojené jen k Průběhu dostanou i odkaz na zakázku.
update contract_photos f set contract_id = z.contract_id
from zakazky_prubeh z
where f.prubeh_id = z.id and f.contract_id is null and z.contract_id is not null;

-- 2) Doplnění chybějících údajů (vždy jen prázdná strana; typ podle Průběhu).
update contracts c set type = z.typ
from zakazky_prubeh z where z.contract_id = c.id and z.typ is not null and c.type is distinct from z.typ;
update zakazky_prubeh z set customer_id = c.customer_id
from contracts c where z.contract_id = c.id and z.customer_id is null and c.customer_id is not null;
update contracts c set customer_id = z.customer_id
from zakazky_prubeh z where z.contract_id = c.id and c.customer_id is null and z.customer_id is not null;
update zakazky_prubeh z set deal_id = c.deal_id
from contracts c where z.contract_id = c.id and z.deal_id is null and c.deal_id is not null
  and not exists (select 1 from zakazky_prubeh o where o.deal_id = c.deal_id); -- poptávku už má jiný Průběh → nechat na rozhodnutí
update contracts c set deal_id = z.deal_id
from zakazky_prubeh z where z.contract_id = c.id and c.deal_id is null and z.deal_id is not null;

-- 3) Pojistka 1:1 — jedna zakázka v Ekonomice patří nejvýš k jednomu Průběhu.
create unique index if not exists zakazky_prubeh_contract_id_uniq on zakazky_prubeh(contract_id) where contract_id is not null;

-- 4) Synchronizace společných údajů oběma směry (název, zákazník, typ, adresa).
--    Druhá strana se mění jen když se hodnota opravdu liší → žádné zacyklení.
create or replace function public.slouceni_prubeh_do_contracts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.contract_id is not null then
    update contracts set
      name = coalesce(new.nazev, name),
      customer_id = coalesce(new.customer_id, customer_id),
      type = coalesce(new.typ, type),
      address = coalesce(new.misto_adresa, address)
    where id = new.contract_id
      and (name is distinct from coalesce(new.nazev, name)
        or customer_id is distinct from coalesce(new.customer_id, customer_id)
        or type is distinct from coalesce(new.typ, type)
        or address is distinct from coalesce(new.misto_adresa, address));
  end if;
  return new;
end $$;

create or replace function public.slouceni_contracts_do_prubeh() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update zakazky_prubeh set
    nazev = coalesce(new.name, nazev),
    customer_id = coalesce(new.customer_id, customer_id),
    typ = coalesce(new.type, typ),
    misto_adresa = coalesce(new.address, misto_adresa)
  where contract_id = new.id
    and (nazev is distinct from coalesce(new.name, nazev)
      or customer_id is distinct from coalesce(new.customer_id, customer_id)
      or typ is distinct from coalesce(new.type, typ)
      or misto_adresa is distinct from coalesce(new.address, misto_adresa));
  return new;
end $$;

drop trigger if exists slouceni_prubeh_sync on zakazky_prubeh;
create trigger slouceni_prubeh_sync after insert or update of nazev, customer_id, typ, misto_adresa, contract_id on zakazky_prubeh
  for each row execute function public.slouceni_prubeh_do_contracts();
drop trigger if exists slouceni_contracts_sync on contracts;
create trigger slouceni_contracts_sync after update of name, customer_id, type, address on contracts
  for each row execute function public.slouceni_contracts_do_prubeh();

revoke execute on function public.slouceni_prubeh_do_contracts() from public, anon, authenticated;
revoke execute on function public.slouceni_contracts_do_prubeh() from public, anon, authenticated;

-- 5) Zabezpečení: funkce s vyššími právy nejdou volat bez přihlášení.
--    get_ics_feed zůstává veřejná (kalendářový odkaz s tajným tokenem).
do $$
declare f text;
begin
  foreach f in array array[
    'jizdy_auta_dne(date)', 'jizdy_vybrat_auto(date, text, bigint)', 'jizdy_zrusit_vyber(bigint)',
    'prodejni_cena_materialu(bigint, numeric)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  -- trigger funkce nikdo volat nepotřebuje (triggery běží i bez práva EXECUTE)
  foreach f in array array[
    'jizdy_trg_den()', 'jizdy_trg_gps()', 'jizdy_trg_kalendar()', 'kalendar_doplnit_vazby()', 'kalendar_prubeh_zakazka()',
    'notifikace_push_trigger()', 'pridelit_cislo_leadu()', 'produkt_stock_do_zasob()', 'sklad_zasoby_do_produktu()',
    'vyrobni_cisla_doplnit_vazby()', 'vyrobni_cisla_prubeh_zakazka()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

alter function public.dochazka_hodiny set search_path = public;
alter function public.predpona_leadu set search_path = public;
