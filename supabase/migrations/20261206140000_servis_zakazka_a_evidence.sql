-- ─── Servis = typ zakázky (SRV) i evidence servisů ──────────────────────────
-- Servisní zakázka žije v Průběhu jako každá jiná (fáze, úkoly, fakturace).
-- Jakmile má SRV zakázka i Ekonomiku (contract_id), databáze k ní sama založí
-- servisní ticket (service_tickets) — evidenci servisů. Jeden Průběh = jeden ticket.

alter table service_tickets add column if not exists prubeh_id bigint references zakazky_prubeh(id) on delete set null;
create unique index if not exists service_tickets_prubeh_id_uniq on service_tickets(prubeh_id) where prubeh_id is not null;

create or replace function public.servis_ticket_z_prubehu() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.typ = 'SRV' and new.contract_id is not null then
    if exists (select 1 from service_tickets where prubeh_id = new.id) then
      update service_tickets set contract_id = new.contract_id where prubeh_id = new.id and contract_id is distinct from new.contract_id;
    else
      insert into service_tickets (prubeh_id, contract_id, customer_id, nazev, adresa, kontakt, telefon, zalozil)
      values (new.id, new.contract_id, new.customer_id, coalesce(nullif(new.nazev, ''), 'Servis'), new.misto_adresa, new.misto_kontakt, new.misto_telefon, new.vlastnik_obchod);
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.servis_ticket_z_prubehu() from public, anon, authenticated;

drop trigger if exists servis_ticket_sync on zakazky_prubeh;
create trigger servis_ticket_sync after insert or update of typ, contract_id on zakazky_prubeh
  for each row execute function public.servis_ticket_z_prubehu();
