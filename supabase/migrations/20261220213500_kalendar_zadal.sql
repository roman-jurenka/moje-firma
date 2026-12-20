-- Kdo akci v kalendáři zadal (Eiva zobrazuje „pro koho · od koho“ a filtr Moje / Zadal(a) jsem).
alter table public.calendar_events add column if not exists zadal_jmeno text;
create or replace function public.calendar_events_zadal() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.zadal_jmeno is null and auth.uid() is not null then
    select e.name into new.zadal_jmeno from profiles p join employees e on e.id = p.employee_id where p.id = auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists calendar_events_zadal on public.calendar_events;
create trigger calendar_events_zadal before insert on public.calendar_events
  for each row execute function public.calendar_events_zadal();
