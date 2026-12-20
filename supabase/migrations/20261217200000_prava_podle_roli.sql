-- Práva podle rolí (fáze 1)
-- Dřív: 39 tabulek s politikou „authenticated_full_access“ = každý přihlášený
-- mohl číst, měnit i mazat cokoli. Teď databáze drží stejná práva jako menu
-- (app_ma = má uživatel sekci v menu; admin má vše).
-- Beze změny zůstávají tabulky, do kterých zapisují obrazovky zaměstnanců
-- (fotky, dokumenty, kalendář, úkoly, kniha jízd, poznámky, servisy, upozornění)
-- a app_settings.

do $$
declare
  t text;
  obchod   text := 'array[''customers'',''deals'',''pricing'',''prubeh'']';
  finance  text := 'array[''invoices'',''finance'',''costs'',''reports'',''contracts'']';
  zakazky  text := 'array[''contracts'',''projects'',''prubeh'',''tasks'',''sheets'',''servis'',''deals'',''pricing'']';
  sklad    text := 'array[''warehouse'',''contracts'',''projects'',''prubeh'',''pricing'']';
begin
  -- 1) Obchod: číst i měnit jen obchod a vedení
  foreach t in array array['deals','deal_history','deal_messages','quotes','nabidky_odeslane','communication','instagram_prispevky'] loop
    execute format('drop policy if exists authenticated_full_access on public.%I', t);
    execute format('create policy prava_obchod on public.%I for all to authenticated using ((select public.app_ma(%s))) with check ((select public.app_ma(%s)))', t, obchod, obchod);
  end loop;

  -- 2) Finance: rozpočty, vyúčtování, pravidla dodavatelů
  foreach t in array array['contract_billing_summaries','contract_budget_history','invoice_supplier_rules'] loop
    execute format('drop policy if exists authenticated_full_access on public.%I', t);
    execute format('create policy prava_finance on public.%I for all to authenticated using ((select public.app_ma(%s))) with check ((select public.app_ma(%s)))', t, finance, finance);
  end loop;

  -- 3) Náklady zakázek: finance + zakázky + kniha jízd (zapisuje dopravu)
  execute 'drop policy if exists authenticated_full_access on public.contract_cost_entries';
  execute format('create policy prava_naklady on public.contract_cost_entries for all to authenticated using ((select public.app_ma(%s || array[''projects'',''knjiga''] ))) with check ((select public.app_ma(%s || array[''projects'',''knjiga''] )))', finance, finance);

  -- 4) Zákazníci: číst všichni (jména u zakázek), měnit obchod/zakázky/finance
  execute 'drop policy if exists authenticated_full_access on public.customers';
  execute 'create policy prava_cist on public.customers for select to authenticated using (true)';
  execute format('create policy prava_menit_ins on public.customers for insert to authenticated with check ((select public.app_ma(%s || %s)))', obchod, finance);
  execute format('create policy prava_menit_upd on public.customers for update to authenticated using ((select public.app_ma(%s || %s))) with check ((select public.app_ma(%s || %s)))', obchod, finance, obchod, finance);
  execute format('create policy prava_menit_del on public.customers for delete to authenticated using ((select public.app_ma(%s || %s)))', obchod, finance);

  -- 5) Zakázky a projekty: číst všichni (docházka, realizace), měnit jen se sekcí
  foreach t in array array['contracts','contract_code_counters','contract_prep_tasks','contract_tasks','projects','project_steps','project_sheets','zakazky_prubeh'] loop
    execute format('drop policy if exists authenticated_full_access on public.%I', t);
    execute format('drop policy if exists contract_code_counters_all on public.%I', t);
    execute format('create policy prava_cist on public.%I for select to authenticated using (true)', t);
    execute format('create policy prava_menit_ins on public.%I for insert to authenticated with check ((select public.app_ma(%s)))', t, zakazky);
    execute format('create policy prava_menit_upd on public.%I for update to authenticated using ((select public.app_ma(%s))) with check ((select public.app_ma(%s)))', t, zakazky, zakazky);
    execute format('create policy prava_menit_del on public.%I for delete to authenticated using ((select public.app_ma(%s)))', t, zakazky);
  end loop;

  -- 6) Sklad: číst všichni (výběr materiálu), měnit sklad a zakázky
  foreach t in array array['products','warehouse_movements','delivery_notes','delivery_note_items','delivery_items','vyrobni_cisla'] loop
    execute format('drop policy if exists authenticated_full_access on public.%I', t);
    execute format('create policy prava_cist on public.%I for select to authenticated using (true)', t);
    execute format('create policy prava_menit_ins on public.%I for insert to authenticated with check ((select public.app_ma(%s)))', t, sklad);
    execute format('create policy prava_menit_upd on public.%I for update to authenticated using ((select public.app_ma(%s))) with check ((select public.app_ma(%s)))', t, sklad, sklad);
    execute format('create policy prava_menit_del on public.%I for delete to authenticated using ((select public.app_ma(%s)))', t, sklad);
  end loop;
end $$;
