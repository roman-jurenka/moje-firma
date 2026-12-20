-- Výchozí řidič vozidla: když na den není vybraný řidič, doplní se (cron každou hodinu) a přepočítá doprava.
alter table public.gps_vozidla add column if not exists vychozi_ridic_id bigint references public.employees(id) on delete set null;
create or replace function public.jizdy_doplnit_ridice(p_dni int default 14) returns int
language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0;
begin
  for r in
    select distinct g.datum, g.vozidlo_kod, v.vychozi_ridic_id
      from gps_jizdy g join gps_vozidla v on v.kod = g.vozidlo_kod
     where g.datum >= current_date - p_dni and v.vychozi_ridic_id is not null
       and not exists (select 1 from jizdy_den d where d.datum = g.datum and d.vozidlo_kod = g.vozidlo_kod and d.employee_id is not null)
  loop
    insert into jizdy_den (datum, vozidlo_kod, employee_id, vybral)
    values (r.datum, r.vozidlo_kod, r.vychozi_ridic_id, 'auto – výchozí řidič')
    on conflict (datum, vozidlo_kod) do update set employee_id = excluded.employee_id, vybral = excluded.vybral
      where jizdy_den.employee_id is null;
    perform public.jizdy_prepocitat(r.datum, r.vozidlo_kod);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.jizdy_doplnit_ridice(int) from public, anon, authenticated;
select cron.schedule('jizdy-vychozi-ridic', '20 * * * *', $$ select public.jizdy_doplnit_ridice(14); $$);

-- Třídění pošty Eivou
alter table public.posta_zpravy add column if not exists eiva_kategorie text, add column if not exists eiva_kdy timestamptz;
create index if not exists posta_zpravy_eiva_netrizene on public.posta_zpravy (datum desc) where eiva_kdy is null;
