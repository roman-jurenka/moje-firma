-- Výměra střechy z fotky z dronu: fotka, údaje z ní, označené rohy a výsledek.
-- Zakládá ji karta zakázky v ProudOS nebo aplikace Eiva; stav 'ceka' bere hodinová úloha
-- „Výměra střechy“, označí rohy a dopočítá. Výpočet je v src/vymeraStrechy.js.
create table public.vymery_strech (
  id bigint generated always as identity primary key,
  prubeh_id bigint references public.zakazky_prubeh(id) on delete cascade,
  eiva_inbox_id bigint references public.eiva_inbox(id) on delete set null,
  nazev text not null default 'Střecha',
  poznamka text,              -- zadání vlastními slovy (která část střechy, panel…)
  stav text not null default 'ceka' check (stav in ('ceka','doplnit','ke_kontrole','hotovo')),
  otazka text,                -- na co se Eiva ptá (stav doplnit)
  fotka_cesta text,           -- cesta v úložišti zakazky-fotky (vymery/…)
  nahled text check (length(nahled) < 1000000), -- zmenšená fotka v base64, aby ji viděla hodinová úloha
  meta jsonb not null default '{}'::jsonb,      -- výška letu, náklon, ohnisko, poloha z původní fotky
  body jsonb,                 -- 4 rohy na fotce (0–1): okap vlevo, okap vpravo, hřeben vpravo, hřeben vlevo
  prekazky jsonb not null default '[]'::jsonb,
  nastaveni jsonb not null default '{}'::jsonb,
  vysledek jsonb,
  navrh3d_id text references public.navrhy_3d(id) on delete set null,
  zadal text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vymery_strech_prubeh on public.vymery_strech (prubeh_id, created_at desc);
create index vymery_strech_eiva on public.vymery_strech (eiva_inbox_id);
create index vymery_strech_navrh on public.vymery_strech (navrh3d_id);
create index vymery_strech_ceka on public.vymery_strech (id) where stav = 'ceka';

alter table public.vymery_strech enable row level security;
revoke all on public.vymery_strech from anon;
create policy vymery_strech_zakazky on public.vymery_strech for all to authenticated
  using ((select app_ma(array['prubeh','contracts','pricing','navrh3d'])))
  with check ((select app_ma(array['prubeh','contracts','pricing','navrh3d'])));
