-- Fotky pořízené u leadu (jen prubeh_id) se připojí k zakázce, jakmile Průběh dostane contract_id.
create or replace function public.slouceni_prubeh_do_contracts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.contract_id is not null then
    update contracts set
      name = coalesce(new.nazev, name),
      customer_id = coalesce(new.customer_id, customer_id),
      type = coalesce(new.typ, type),
      address = coalesce(new.misto_adresa, address)
    where id = new.contract_id
      and (name is distinct from coalesce(new.nazev, name)
        or customer_id is distinct from coalesce(new.customer_id, customer_id)
        or type is distinct from coalesce(new.typ, type)
        or address is distinct from coalesce(new.misto_adresa, address));
    if tg_op = 'INSERT' or old.contract_id is distinct from new.contract_id then
      update contract_photos set contract_id = new.contract_id where prubeh_id = new.id and contract_id is null;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.slouceni_prubeh_do_contracts() from public, anon, authenticated;
