-- Doprava a materiál na zakázku (etapa 2 plánu Eiva)
--  • km z GPS: náklad dál 6,5 Kč/km (app_settings.km_sazba), zákazníkovi 12 Kč/km (app_settings.km_sazba_klient)
--  • čas jízdy z GPS: nový náklad „Čas jízdy“ v hodinách × hodinová sazba zakázky
--    (contracts.hodinova_sazba, jinak customers.hodinova_sazba); bez sazby se nezakládá
--  • materiál pro zákazníka s customers.bez_prirazky = true jde za nákupní cenu (SEFY)

insert into public.app_settings (key, value, updated_at)
values ('km_sazba_klient', '{"sazba": 12}'::jsonb, now())
on conflict (key) do nothing;

-- ── čas jízdy ───────────────────────────────────────────────────────────────
create or replace function public.jizdy_cas_prepocitat(p_datum date, p_kod text)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare
  v_klic text := 'gpscas|' || p_kod || '|' || p_datum;
  v_emp bigint; v_jmeno text; v_auto text;
  v_pool numeric := 0; v_n int := 0;
  r record; v_cil jsonb := '{}'::jsonb; v_h numeric; v_sazba numeric;
begin
  select d.employee_id, e.name into v_emp, v_jmeno
    from jizdy_den d left join employees e on e.id = d.employee_id
   where d.datum = p_datum and d.vozidlo_kod = p_kod;
  select trim(regexp_replace(coalesce(nazev, kod), '^\d+-', '') || coalesce(' ' || spz, '')) into v_auto from gps_vozidla where kod = p_kod;

  if v_emp is not null then
    for r in
      select coalesce(g.doba_min, 0)::numeric as minut, s.contract_id, s.auto_zdroj, coalesce(s.soukroma, false) as soukroma
        from gps_jizdy g
        left join gps_jizdy_stav s on s.vozidlo_kod = g.vozidlo_kod and s.datum = g.datum and s.zacatek = left(g.zacatek::text, 5)::time
       where g.vozidlo_kod = p_kod and g.datum = p_datum
    loop
      if r.soukroma then continue; end if;
      if r.contract_id is not null and r.auto_zdroj is null then
        v_cil := jsonb_set(v_cil, array[r.contract_id::text], to_jsonb(coalesce((v_cil->>r.contract_id::text)::numeric, 0) + r.minut));
      else
        v_pool := v_pool + r.minut;
      end if;
    end loop;

    select count(*) into v_n from (
      select distinct coalesce(e.contract_id, p.contract_id) c
        from calendar_events e left join zakazky_prubeh p on p.id = e.prubeh_id
       where e.date = p_datum and e.employee_id = v_emp and coalesce(e.contract_id, p.contract_id) is not null) x;
    if v_n > 0 and v_pool > 0 then
      for r in
        select distinct coalesce(e.contract_id, p.contract_id) c
          from calendar_events e left join zakazky_prubeh p on p.id = e.prubeh_id
         where e.date = p_datum and e.employee_id = v_emp and coalesce(e.contract_id, p.contract_id) is not null
      loop
        v_cil := jsonb_set(v_cil, array[r.c::text], to_jsonb(coalesce((v_cil->>r.c::text)::numeric, 0) + v_pool / v_n));
      end loop;
    end if;
  end if;

  -- existující (neschválené, nevyfakturované) náklady upravit nebo smazat
  for r in select * from contract_cost_entries where jizda_klic = v_klic loop
    if coalesce(r.billed, false) or coalesce(r.approved, false) then
      v_cil := v_cil - r.contract_id::text; continue;
    end if;
    v_h := round(coalesce((v_cil->>r.contract_id::text)::numeric, 0) / 60.0, 2);
    if v_h <= 0 then
      delete from contract_cost_entries where id = r.id;
    elsif v_h <> round(coalesce(r.quantity, 0), 2) then
      update contract_cost_entries set quantity = v_h, employee_id = v_emp where id = r.id;
    end if;
    v_cil := v_cil - r.contract_id::text;
  end loop;

  for r in select key::bigint as c, value::text::numeric as minut from jsonb_each(v_cil) loop
    v_h := round(r.minut / 60.0, 2);
    if v_h <= 0 then continue; end if;
    select coalesce(c.hodinova_sazba, cu.hodinova_sazba) into v_sazba
      from contracts c left join customers cu on cu.id = c.customer_id where c.id = r.c;
    if v_sazba is null or v_sazba <= 0 then continue; end if; -- bez sazby nic nezakládat
    insert into contract_cost_entries (contract_id, cost_type, is_extra, date, description, quantity, unit, unit_price_cost, unit_price_client, employee_id, jizda_klic)
    values (r.c, 'doprava', false, p_datum, format('Čas jízdy – %s (%s) · GPS', coalesce(v_auto, p_kod), coalesce(v_jmeno, '?')),
            v_h, 'h', 0, v_sazba, v_emp, v_klic)
    on conflict (jizda_klic, contract_id) where jizda_klic is not null do nothing;
  end loop;
end $function$;

-- ── km: zákazníkovi 12 Kč/km, náklad dál 6,5 Kč/km; navíc přepočet času jízdy ──
create or replace function public.jizdy_prepocitat(p_datum date, p_kod text)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare
  v_klic text := 'gps|' || p_kod || '|' || p_datum;
  v_emp bigint; v_jmeno text; v_auto text;
  v_sazba numeric := 6.5;
  v_sazba_kl numeric := 12;
  v_pool numeric := 0; v_n int := 0;
  r record; v_cil jsonb := '{}'::jsonb; v_km numeric; v_pozn text; v_zamceno boolean;
begin
  perform public.jizdy_cas_prepocitat(p_datum, p_kod);
  select coalesce((value->>'sazba')::numeric, 6.5) into v_sazba from app_settings where key = 'km_sazba';
  v_sazba := coalesce(v_sazba, 6.5);
  select coalesce((value->>'sazba')::numeric, 12) into v_sazba_kl from app_settings where key = 'km_sazba_klient';
  v_sazba_kl := coalesce(v_sazba_kl, 12);
  select d.employee_id, e.name into v_emp, v_jmeno
    from jizdy_den d left join employees e on e.id = d.employee_id
   where d.datum = p_datum and d.vozidlo_kod = p_kod;
  select trim(regexp_replace(coalesce(nazev, kod), '^\d+-', '') || coalesce(' ' || spz, '')) into v_auto from gps_vozidla where kod = p_kod;

  if v_emp is not null then
    for r in
      select coalesce(s.km_upraveno, g.km, 0) as km, s.contract_id, s.auto_zdroj, coalesce(s.soukroma, false) as soukroma
        from gps_jizdy g
        left join gps_jizdy_stav s on s.vozidlo_kod = g.vozidlo_kod and s.datum = g.datum and s.zacatek = left(g.zacatek::text, 5)::time
       where g.vozidlo_kod = p_kod and g.datum = p_datum
    loop
      if r.soukroma then continue; end if;
      if r.contract_id is not null and r.auto_zdroj is null then
        v_cil := jsonb_set(v_cil, array[r.contract_id::text], to_jsonb(coalesce((v_cil->>r.contract_id::text)::numeric, 0) + r.km));
      else
        v_pool := v_pool + r.km;
      end if;
    end loop;

    select count(*) into v_n from (
      select distinct coalesce(e.contract_id, p.contract_id) c
        from calendar_events e left join zakazky_prubeh p on p.id = e.prubeh_id
       where e.date = p_datum and e.employee_id = v_emp and coalesce(e.contract_id, p.contract_id) is not null) x;
    if v_n > 0 and v_pool > 0 then
      for r in
        select distinct coalesce(e.contract_id, p.contract_id) c
          from calendar_events e left join zakazky_prubeh p on p.id = e.prubeh_id
         where e.date = p_datum and e.employee_id = v_emp and coalesce(e.contract_id, p.contract_id) is not null
      loop
        v_cil := jsonb_set(v_cil, array[r.c::text], to_jsonb(coalesce((v_cil->>r.c::text)::numeric, 0) + v_pool / v_n));
      end loop;
    end if;

    for r in select distinct contract_id from vehicle_log
              where employee_id = v_emp and date = p_datum and contract_id is not null and coalesce(km_total, 0) > 0
    loop
      v_cil := v_cil - r.contract_id::text;
    end loop;
  end if;

  v_zamceno := false;
  for r in select * from contract_cost_entries where jizda_klic = v_klic and (billed or approved) loop
    v_km := round(coalesce((v_cil->>r.contract_id::text)::numeric, 0), 1);
    if v_km <> round(coalesce(r.quantity, 0), 1) then
      v_zamceno := true;
      v_pozn := format('Kniha jízd %s %s: podle kalendáře/GPS by doprava na zakázku měla být %s km, ale náklad (%s km) je už %s. Den je zamčený, nic se nepřepočítalo — zkontrolujte ručně.',
        to_char(p_datum, 'DD.MM.'), coalesce(v_auto, p_kod), v_km, r.quantity, case when r.billed then 'vyfakturovaný' else 'schválený' end);
      insert into notifications (user_name, title, message, link_type, link_id)
      select e.name, '🚗 Doprava u zakázky nesedí', v_pozn, 'contract', r.contract_id
        from profiles pr join employees e on e.id = pr.employee_id
       where pr.role = 'admin'
         and not exists (select 1 from notifications n where n.user_name = e.name and n.message = v_pozn);
    end if;
  end loop;
  if v_zamceno then return; end if;

  for r in select * from contract_cost_entries where jizda_klic = v_klic loop
    v_km := round(coalesce((v_cil->>r.contract_id::text)::numeric, 0), 1);
    if v_km = round(coalesce(r.quantity, 0), 1) or r.billed or r.approved then
      v_cil := v_cil - r.contract_id::text;
      continue;
    end if;
    if v_km <= 0 then
      delete from contract_cost_entries where id = r.id;
    else
      update contract_cost_entries set quantity = v_km, employee_id = v_emp,
        description = format('Doprava – %s (%s) · GPS', coalesce(v_auto, p_kod), coalesce(v_jmeno, '?'))
       where id = r.id;
    end if;
    v_cil := v_cil - r.contract_id::text;
  end loop;

  for r in select key::bigint as c, round(value::text::numeric, 1) as km from jsonb_each(v_cil) loop
    if r.km <= 0 or not exists (select 1 from contracts where id = r.c) then continue; end if;
    insert into contract_cost_entries (contract_id, cost_type, is_extra, date, description, quantity, unit, unit_price_cost, unit_price_client, employee_id, jizda_klic)
    values (r.c, 'doprava', false, p_datum, format('Doprava – %s (%s) · GPS', coalesce(v_auto, p_kod), coalesce(v_jmeno, '?')),
            r.km, 'km', v_sazba, v_sazba_kl, v_emp, v_klic)
    on conflict (jizda_klic, contract_id) where jizda_klic is not null do nothing;
  end loop;
end $function$;

-- ── materiál bez přirážky (zákazník customers.bez_prirazky) ──
create or replace function public.material_bez_prirazky() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if new.cost_type = 'materiál' and new.contract_id is not null and exists (
       select 1 from contracts c join customers cu on cu.id = c.customer_id
        where c.id = new.contract_id and coalesce(cu.bez_prirazky, false)) then
    new.unit_price_client := new.unit_price_cost;
  end if;
  return new;
end $function$;

drop trigger if exists material_bez_prirazky on public.contract_cost_entries;
create trigger material_bez_prirazky before insert on public.contract_cost_entries
  for each row execute function public.material_bez_prirazky();
