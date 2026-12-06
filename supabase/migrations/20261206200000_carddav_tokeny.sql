-- Kontakty zákazníků v iPhonu: přístupové tokeny pro Edge Function kontakty-carddav (CardDAV jen pro čtení).
-- Token se ukládá jen jako SHA-256; čitelný je krátce (15 min) jen pro jednorázové stažení profilu.
create table if not exists public.carddav_tokeny (
  id bigserial primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  stazeni_kod_hash text unique,
  stazeni_token text,
  stazeni_do timestamptz,
  zruseno boolean not null default false,
  created_at timestamptz not null default now(),
  posledni_pouziti timestamptz
);
create index if not exists carddav_tokeny_profil on public.carddav_tokeny (profile_id) where not zruseno;
alter table public.carddav_tokeny enable row level security;
-- Žádné politiky: z aplikace se čte jen přes Edge Function (service role).
