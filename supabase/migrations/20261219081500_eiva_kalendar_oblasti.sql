-- Kalendář v aplikaci Eiva: oblasti obchod/realizace/rozvoj/osobní.
-- Osobní akce vidí jen admin a Šárlota (app_vidi_osobni).
alter table public.calendar_events
  add column if not exists oblast text check (oblast in ('obchod','realizace','rozvoj','osobni')),
  add column if not exists pripomenout_min integer;
create index if not exists calendar_events_date_idx on public.calendar_events(date);

create or replace function public.app_vidi_osobni() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.app_je_admin() or auth.uid() = 'e109b6b6-8378-4551-b449-7907b06b0ca0'::uuid; -- Šárlota Jurenková
$$;
drop policy if exists authenticated_full_access on public.calendar_events;
drop policy if exists calendar_events_pristup on public.calendar_events;
create policy calendar_events_pristup on public.calendar_events for all to authenticated
  using (coalesce(oblast,'') <> 'osobni' or (select public.app_vidi_osobni()))
  with check (coalesce(oblast,'') <> 'osobni' or (select public.app_vidi_osobni()));
