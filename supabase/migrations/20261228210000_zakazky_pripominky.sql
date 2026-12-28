-- Připomínky k zakázkám: co se má změnit (hlavně ve smlouvě), verze návrhu, komentáře a schválení.
-- zakazky_pripominky         = požadavek a jeho stav
-- zakazky_pripominky_zaznamy = vlákno pod ním (verze, komentář, otázka, schválení); jen se přidává,
--                              stará verze se nikdy nepřepíše
create table public.zakazky_pripominky (
  id bigint generated always as identity primary key,
  prubeh_id bigint not null references public.zakazky_prubeh(id) on delete cascade,
  typ text not null default 'smlouva' check (typ in ('smlouva','nabidka','termin','jine')),
  pozadavek text not null check (length(trim(pozadavek)) > 0),
  stav text not null default 'nova' check (stav in ('nova','ke_schvaleni','vraceno','doplnit','schvaleno','zamitnuto')),
  zadal text,
  schvalil text,
  schvaleno_kdy timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index zakazky_pripominky_prubeh on public.zakazky_pripominky (prubeh_id, created_at desc);

create table public.zakazky_pripominky_zaznamy (
  id bigint generated always as identity primary key,
  pripominka_id bigint not null references public.zakazky_pripominky(id) on delete cascade,
  druh text not null check (druh in ('verze','komentar','otazka','schvaleno','zamitnuto')),
  autor text,
  text text,                 -- u verze: co se změnilo proti původnímu návrhu
  cislo int,                 -- číslo verze; 1 = původní dokument ze šablony, doplní trigger
  upravy jsonb,              -- smlouva: [{"puvodni": celý odstavec šablony, "nove": nové znění}] — vždy všechny změny proti šabloně
  soubor_nazev text,
  soubor_cesta text,         -- cesta v úložišti zakazky-dokumenty
  onedrive text,
  created_at timestamptz not null default now()
);
create index zakazky_pripominky_zaznamy_pripominka on public.zakazky_pripominky_zaznamy (pripominka_id, id);

alter table public.zakazky_pripominky enable row level security;
alter table public.zakazky_pripominky_zaznamy enable row level security;
revoke all on public.zakazky_pripominky, public.zakazky_pripominky_zaznamy from anon;
revoke update, delete, truncate on public.zakazky_pripominky_zaznamy from authenticated;

create policy pripominky_cist on public.zakazky_pripominky for select to authenticated
  using ((select public.app_ma(array['prubeh','contracts','deals','pricing'])));
create policy pripominky_vlozit on public.zakazky_pripominky for insert to authenticated
  with check ((select public.app_ma(array['prubeh','contracts','deals','pricing'])) and stav = 'nova');
-- Schválit a zamítnout smí jen admin; uzavřenou připomínku mění taky jen on.
create policy pripominky_menit on public.zakazky_pripominky for update to authenticated
  using ((select public.app_ma(array['prubeh','contracts','deals','pricing'])) and (stav not in ('schvaleno','zamitnuto') or (select public.app_je_admin())))
  with check ((select public.app_ma(array['prubeh','contracts','deals','pricing'])) and (stav not in ('schvaleno','zamitnuto') or (select public.app_je_admin())));
create policy pripominky_smazat on public.zakazky_pripominky for delete to authenticated
  using ((select public.app_je_admin()));

create policy pripominky_zaznamy_cist on public.zakazky_pripominky_zaznamy for select to authenticated
  using ((select public.app_ma(array['prubeh','contracts','deals','pricing'])));
create policy pripominky_zaznamy_vlozit on public.zakazky_pripominky_zaznamy for insert to authenticated
  with check ((select public.app_ma(array['prubeh','contracts','deals','pricing']))
    and (druh not in ('schvaleno','zamitnuto') or (select public.app_je_admin())));

-- Nový záznam: očísluje verzi, posune stav a dá vědět adminovi (vložení do notifications pošle push).
create or replace function public.pripominky_zaznam_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v public.zakazky_pripominky; v_nazev text;
begin
  select * into v from zakazky_pripominky where id = new.pripominka_id for update;
  if new.druh in ('verze','otazka','komentar') and v.stav in ('schvaleno','zamitnuto') then
    raise exception 'Připomínka je uzavřená — založ novou.';
  end if;
  if new.druh = 'verze' then
    perform pg_advisory_xact_lock(7312, v.prubeh_id::int);
    select coalesce(max(x.cislo), 1) + 1 into new.cislo
      from zakazky_pripominky_zaznamy x join zakazky_pripominky p on p.id = x.pripominka_id
     where p.prubeh_id = v.prubeh_id and p.typ = v.typ and x.druh = 'verze';
  end if;
  update zakazky_pripominky set updated_at = now(), stav = case new.druh
      when 'verze' then 'ke_schvaleni' when 'otazka' then 'doplnit'
      when 'komentar' then case when stav in ('ke_schvaleni','doplnit') then 'vraceno' else stav end
      else stav end
   where id = v.id;
  if new.druh in ('verze','otazka') then
    select nazev into v_nazev from zakazky_prubeh where id = v.prubeh_id;
    insert into notifications (user_name, title, message, link_type, link_id)
    select e.name, case new.druh when 'verze' then 'Připomínka ke schválení' else 'Připomínka: chybí údaj' end,
           coalesce(v_nazev, 'Zakázka') || ' — ' || left(coalesce(new.text, v.pozadavek), 180), 'prubeh', v.prubeh_id
      from profiles pr join employees e on e.id = pr.employee_id
     where pr.role = 'admin' and e.name is distinct from new.autor;
  end if;
  return new;
end $$;
revoke execute on function public.pripominky_zaznam_trg() from public, anon, authenticated;
create trigger pripominky_zaznam before insert on public.zakazky_pripominky_zaznamy
  for each row execute function public.pripominky_zaznam_trg();
