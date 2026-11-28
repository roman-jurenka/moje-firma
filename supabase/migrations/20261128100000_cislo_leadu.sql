-- Číslo leadu: „FB-2026-0001“ — předpona podle zdroje, řada pro každou předponu a rok.
-- Přidělí se při vložení (appka, Meta webhook, web formulář i budoucí zdroje) a už se nemění.
alter table public.zakazky_prubeh add column if not exists cislo_leadu text;
create unique index if not exists zakazky_prubeh_cislo_leadu_key on public.zakazky_prubeh (cislo_leadu);

create table if not exists public.lead_cisla (
  predpona text not null,
  rok int not null,
  posledni int not null default 0,
  primary key (predpona, rok)
);
alter table public.lead_cisla enable row level security;

-- Předpona zdroje; nový zdroj dostane automaticky prvních 4 písmen velkými (bez diakritiky se nepočítá).
create or replace function public.predpona_leadu(zdroj text) returns text
language sql immutable as $$
  select case coalesce(zdroj, '')
    when 'facebook' then 'FB'
    when 'instagram' then 'IG'
    when 'web' then 'WEB'
    when 'doporuceni' then 'DOP'
    when '' then 'L'
    when 'jine' then 'L'
    else upper(left(regexp_replace(zdroj, '[^A-Za-z0-9]', '', 'g'), 4))
  end
$$;

create or replace function public.pridelit_cislo_leadu() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p text := public.predpona_leadu(new.zdroj);
  r int := extract(year from coalesce(new.created_at, now()))::int;
  n int;
begin
  if new.cislo_leadu is not null then return new; end if;
  if p = '' then p := 'L'; end if;
  insert into public.lead_cisla (predpona, rok, posledni) values (p, r, 1)
    on conflict (predpona, rok) do update set posledni = public.lead_cisla.posledni + 1
    returning posledni into n;
  new.cislo_leadu := p || '-' || r || '-' || lpad(n::text, 4, '0');
  return new;
end $$;

drop trigger if exists zakazky_prubeh_cislo_leadu on public.zakazky_prubeh;
create trigger zakazky_prubeh_cislo_leadu before insert on public.zakazky_prubeh
  for each row execute function public.pridelit_cislo_leadu();

-- Stávající záznamy očíslovat podle data vzniku.
with poradi as (
  select id, public.predpona_leadu(zdroj) p, extract(year from created_at)::int r,
         row_number() over (partition by public.predpona_leadu(zdroj), extract(year from created_at) order by created_at, id) n
  from public.zakazky_prubeh where cislo_leadu is null
)
update public.zakazky_prubeh z set cislo_leadu = poradi.p || '-' || poradi.r || '-' || lpad(poradi.n::text, 4, '0')
  from poradi where poradi.id = z.id;

insert into public.lead_cisla (predpona, rok, posledni)
  select split_part(cislo_leadu, '-', 1), split_part(cislo_leadu, '-', 2)::int, max(split_part(cislo_leadu, '-', 3)::int)
  from public.zakazky_prubeh where cislo_leadu is not null group by 1, 2
  on conflict (predpona, rok) do update set posledni = greatest(public.lead_cisla.posledni, excluded.posledni);
