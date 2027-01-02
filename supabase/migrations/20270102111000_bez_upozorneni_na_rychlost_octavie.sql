-- Maily z GPS Dozoru „Vozidlo …octavia… překročilo rychlost“ nezakládají oznámení ani push.
-- E-mail zůstává v Poště, ostatní maily z GPS (i o jiných autech) upozorňují dál.
-- Vrátit zpět: drop trigger oznameni_bez_rychlosti on public.notifications;
create or replace function public.oznameni_zahodit() returns trigger
language plpgsql set search_path = public as $$
begin
  return null;
end $$;
revoke all on function public.oznameni_zahodit() from public, anon, authenticated;
create trigger oznameni_bez_rychlosti before insert on public.notifications for each row
  when (new.title = '📧 info@gpsguard.eu' and new.message ilike '%octavia%překročilo rychlost%')
  execute function public.oznameni_zahodit();
