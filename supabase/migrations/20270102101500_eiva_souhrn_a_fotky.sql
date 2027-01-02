-- 1) Eiva: jedna souhrnná push za běh místo jednotlivých, při prázdném běhu ticho.
--    Jednotlivá oznámení „Eiva – …“ zůstávají v aplikaci, jen už samostatně nepípají.
drop trigger if exists notifikace_push on public.notifications;
create trigger notifikace_push after insert on public.notifications for each row
  when (new.title not like 'Eiva – %' or new.title in ('Eiva – ráno', 'Eiva – večer', 'Eiva – souhrn', 'Eiva – poznámky'))
  execute function public.notifikace_push_trigger();

-- Porovná stavy záznamů s minulým během (app_settings „eiva_souhrn“) a každému autorovi napíše jeden souhrn.
-- Výměry střech mají vlastní upozornění, proto se vynechávají.
create or replace function public.eiva_souhrn() returns integer
language plpgsql security definer set search_path = public as $$
declare minule jsonb; ted jsonb; r record; n integer := 0; zprava text;
begin
  select value into minule from app_settings where key = 'eiva_souhrn';
  select coalesce(jsonb_object_agg(id::text, stav), '{}'::jsonb) into ted
    from eiva_inbox where vytvoreno > now() - interval '60 days';
  if minule is not null then
    for r in
      select e.name as komu,
        count(*) filter (where i.stav = 'ke schválení') as schvalit,
        count(*) filter (where i.stav = 'doplň info') as doplnit,
        count(*) filter (where i.stav = 'hotovo') as hotovo,
        (array_agg(left(split_part(i.obsah, E'\n', 1), 70) order by i.id desc) filter (where i.stav in ('ke schválení', 'doplň info')))[1] as prvni
      from eiva_inbox i
      join profiles p on p.id = coalesce(i.vytvoril, 'fb042ef7-c81d-42d2-95be-898b1885abc6'::uuid)
      join employees e on e.id = p.employee_id
      where i.vytvoreno > now() - interval '60 days'
        and i.stav in ('ke schválení', 'doplň info', 'hotovo')
        and i.stav is distinct from (minule ->> i.id::text)
        and coalesce(i.navrh_akce ->> 'akce', '') <> 'vymera_strechy'
      group by e.name
    loop
      zprava := concat_ws(', ',
        case when r.schvalit > 0 then 'ke schválení ' || r.schvalit end,
        case when r.doplnit > 0 then 'doplnit ' || r.doplnit end,
        case when r.hotovo > 0 then 'hotovo ' || r.hotovo end) || '.';
      insert into notifications (user_name, title, message)
      values (r.komu, 'Eiva – souhrn', upper(left(zprava, 1)) || substr(zprava, 2) || coalesce(' ' || r.prvni, ''));
      n := n + 1;
    end loop;
  end if;
  insert into app_settings (key, value, updated_at) values ('eiva_souhrn', ted, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  return n;
end $$;
revoke all on function public.eiva_souhrn() from public, anon, authenticated;
select public.eiva_souhrn(); -- výchozí stav, bez oznámení
select cron.schedule('eiva-souhrn', '18 * * * *', $$ select public.eiva_souhrn(); $$);

-- 2) Fotky z Eivy k zakázce: funguje před nočním přesunem na OneDrive i po něm.
create or replace function public.eiva_fotky_k_zakazce(p_inbox bigint, p_contract bigint, p_prubeh bigint default null, p_kategorie text default 'Průběh montáže') returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if p_contract is null and p_prubeh is null then raise exception 'Chybí zakázka.'; end if;
  with f as (
    select e.id, e.vytvoreno, e.vytvoril, x.value ->> 'path' as path,
      coalesce(x.value ->> 'onedrive', case when x.value ->> 'path' = e.foto_url then e.foto_onedrive end) as od,
      coalesce(x.value ->> 'onedrive_id', case when x.value ->> 'path' = e.foto_url then e.foto_onedrive_id end) as od_id
    from eiva_inbox e cross join lateral jsonb_array_elements(
      case when jsonb_array_length(e.fotky) > 0 then e.fotky when e.foto_url is not null then jsonb_build_array(jsonb_build_object('path', e.foto_url)) else '[]'::jsonb end) x
    where e.id = p_inbox)
  insert into contract_photos (contract_id, prubeh_id, date, url, storage_path, item_id, category, uploaded_by, description)
  select p_contract, coalesce(p_prubeh, (select id from zakazky_prubeh where contract_id = p_contract limit 1)),
    (f.vytvoreno at time zone 'Europe/Prague')::date,
    coalesce(f.od, 'https://rbnqulgmywtvuryabzjc.supabase.co/storage/v1/object/public/eiva-inbox/' || f.path),
    case when f.od_id is not null then 'onedrive:' || f.id || '-' || regexp_replace(f.path, '^.*/', '') else 'eiva-inbox/' || f.path end,
    f.od_id, p_kategorie, (select employee_id from profiles where id = f.vytvoril), 'Z Eivy #' || f.id
  from f
  where not exists (select 1 from contract_photos c where c.item_id = f.od_id or c.storage_path = 'eiva-inbox/' || f.path);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.eiva_fotky_k_zakazce(bigint, bigint, bigint, text) from public, anon, authenticated;

-- Když noční přesun odveze soubor na OneDrive, přepíše se odkaz i u zakázky.
create or replace function public.eiva_fotky_presunute() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update contract_photos c set url = f.od, item_id = f.od_id, storage_path = 'onedrive:' || new.id || '-' || regexp_replace(f.path, '^.*/', '')
  from (
    select new.foto_url as path, new.foto_onedrive as od, new.foto_onedrive_id as od_id
    union select x ->> 'path', x ->> 'onedrive', x ->> 'onedrive_id' from jsonb_array_elements(new.fotky) x) f
  where f.od is not null and f.od_id is not null and c.storage_path = 'eiva-inbox/' || f.path;
  return null;
end $$;
revoke all on function public.eiva_fotky_presunute() from public, anon, authenticated;
create trigger eiva_fotky_presunute after update of fotky, foto_onedrive, foto_onedrive_id on public.eiva_inbox
  for each row execute function public.eiva_fotky_presunute();
