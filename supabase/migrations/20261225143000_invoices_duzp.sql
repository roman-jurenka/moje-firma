-- Datum uskutečnění zdanitelného plnění (DUZP) u faktury. Prázdné = stejné jako datum vystavení,
-- takže dosavadní faktury se nemění a stará verze aplikace funguje dál.
alter table public.invoices add column if not exists duzp date;
comment on column public.invoices.duzp is 'DUZP; null = shodné s issued';
