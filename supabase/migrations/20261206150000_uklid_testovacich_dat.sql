-- ─── Úklid testovacích a zdvojených dat (vratně: nic se nemaže) ─────────────
-- Zálohy ve schématu "zaloha". Vrácení: obnovit sloupce z tabulek *_20261206b.

create table if not exists zaloha.uklid_employees_20261206b as select * from employees where (name = 'pokus' and id = 8) or (name = 'Honza Zbožínek' and id = 7);
create table if not exists zaloha.uklid_customers_20261206b as select * from customers where name in ('JAN POKUS', 'JAN POKUS 2');
create table if not exists zaloha.uklid_prubeh_20261206b as select * from zakazky_prubeh where nazev ilike 'JAN POKUS%' or nazev = 'Janku, montáž panělů';
create table if not exists zaloha.uklid_contracts_20261206b as select * from contracts where name = 'Janku, montáž panělů';
create table if not exists zaloha.uklid_quotes_20261206b as select * from quotes where name ilike 'FVE JAN POKUS%';
create table if not exists zaloha.uklid_notifikace_20261206b as select id, read from notifications where not read and created_at < now() - interval '14 days';

-- 1) Zaměstnanci: testovací „pokus“ a prázdný duplikát Honzy Zbožínka (bez docházky i nákladů) → archiv.
update employees set archived = true
where (id = 8 and name = 'pokus')
   or (id = 7 and name = 'Honza Zbožínek'
       and not exists (select 1 from attendance a where a.employee_id = 7)
       and not exists (select 1 from contract_cost_entries c where c.employee_id = 7));

-- 2) Testovací zákazníci → archiv; testovací lead → prohraný („test“), nabídka → zamítnutá.
update customers set archived = true where name in ('JAN POKUS', 'JAN POKUS 2');
update zakazky_prubeh set stav = 'prohrana', prohra_duvod = 'Testovací záznam', dalsi_krok = null, dalsi_krok_termin = null
where nazev ilike 'JAN POKUS%' and stav = 'otevrena';
update quotes set status = 'Zamítnuto' where name ilike 'FVE JAN POKUS%';

-- 3) Překlep v názvu zakázky.
update zakazky_prubeh set nazev = 'Janků, montáž panelů' where nazev = 'Janku, montáž panělů';
update contracts set name = 'Janků, montáž panelů' where name = 'Janku, montáž panělů';

-- 4) Oznámení starší než 14 dní → přečtená (zůstávají v historii).
update notifications set read = true where not read and created_at < now() - interval '14 days';
