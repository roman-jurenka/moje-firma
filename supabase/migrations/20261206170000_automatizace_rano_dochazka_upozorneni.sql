-- Automatizace (body 11, 12, 15 ze seznamu):
--  11) Ráno „Dnes jedeš…“ technikům — push z hlaseni-odeslat (tick), jednou za den (tabulka rano_push)
--  12) Docházka bez zakázky se sama doplní z kalendáře (případně z Knihy jízd), jen když je jednoznačná
--  15) Upozornění starší než 14 dní se samy označí jako přečtená

-- 11 ─────────────────────────────────────────────────────────────────────────
create table if not exists public.rano_push (
  employee_id bigint not null,
  den date not null,
  odeslano_at timestamptz not null default now(),
  primary key (employee_id, den)
);
alter table public.rano_push enable row level security;
alter table public.hlaseni_nastaveni add column if not exists rano_zapnuto boolean not null default true;

-- 12 ─────────────────────────────────────────────────────────────────────────
alter table public.attendance add column if not exists zakazka_auto boolean not null default false;
comment on column public.attendance.zakazka_auto is 'Zakázku doplnila automatika (kalendář / Kniha jízd), ne člověk.';

create or replace function public.dochazka_doplnit_zakazky(p_dni int default 14)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  kal bigint[];
  gps bigint[];
  cil bigint;
  n int := 0;
begin
  for r in
    select a.id, a.employee_id, a.date
    from attendance a
    where a.contract_id is null
      and a.checkin is not null
      and coalesce(a.schvaleno, false) = false
      and a.date >= current_date - p_dni
      and a.date <= current_date
  loop
    -- zakázky z kalendáře toho dne (přímo nebo přes Průběh zakázky)
    select array_agg(distinct x) into kal from (
      select coalesce(c.contract_id, zp.contract_id) as x
      from calendar_events c
      left join zakazky_prubeh zp on zp.id = c.prubeh_id
      where c.employee_id = r.employee_id and c.date = r.date
    ) s where x is not null;

    -- zakázky z Knihy jízd toho dne (jízdy, kde je zaměstnanec řidičem)
    select array_agg(distinct s.contract_id) into gps
    from gps_jizdy_stav s
    where s.ridic_employee_id = r.employee_id and s.datum = r.date
      and s.contract_id is not null and coalesce(s.soukroma, false) = false;

    cil := null;
    if coalesce(array_length(kal, 1), 0) = 1 then
      cil := kal[1];                                   -- kalendář jednoznačný
    elsif coalesce(array_length(kal, 1), 0) > 1 and coalesce(array_length(gps, 1), 0) = 1 and gps[1] = any(kal) then
      cil := gps[1];                                   -- víc akcí, auto rozhodne
    elsif coalesce(array_length(kal, 1), 0) = 0 and coalesce(array_length(gps, 1), 0) = 1 then
      cil := gps[1];                                   -- nic v kalendáři, jen jedna jízda na zakázku
    end if;

    if cil is not null and exists (select 1 from contracts where id = cil) then
      update attendance set contract_id = cil, zakazka_auto = true
      where id = r.id and contract_id is null;
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;
revoke all on function public.dochazka_doplnit_zakazky(int) from public, anon, authenticated;

-- 15 ─────────────────────────────────────────────────────────────────────────
create or replace function public.upozorneni_uklid()
returns int
language sql
security definer
set search_path = public
as $$
  with u as (
    update notifications set read = true
    where read = false and created_at < now() - interval '14 days'
    returning 1
  ) select count(*)::int from u;
$$;
revoke all on function public.upozorneni_uklid() from public, anon, authenticated;

-- Plán: docházka každou hodinu v 5. minutě, úklid upozornění denně ve 3:15 UTC
select cron.unschedule(jobid) from cron.job where jobname in ('dochazka-zakazky', 'upozorneni-uklid');
select cron.schedule('dochazka-zakazky', '5 * * * *', $$ select public.dochazka_doplnit_zakazky(14); $$);
select cron.schedule('upozorneni-uklid', '15 3 * * *', $$ select public.upozorneni_uklid(); $$);
