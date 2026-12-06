-- REA (realizace na objednávku): bez smlouvy a bez předání zákazníkovi — předává se
-- objednateli ve fázi „Odeslání objednateli“. Otevřené REA ve fázi Předání se přesunou dál.
create table if not exists zaloha.rea_predani_20261206 as select * from zakazky_prubeh where typ = 'REA' and faze = 'predani' and stav = 'otevrena';
insert into zakazky_poznamky (prubeh_id, kdo, text, system)
select id, 'ProudOS', 'Fáze Předání zákazníkovi se u REA nedělá — zakázka přesunuta do fáze Odeslání objednateli.', true
from zakazky_prubeh where typ = 'REA' and faze = 'predani' and stav = 'otevrena';
update zakazky_prubeh set faze = 'odeslani', faze_od = now(), dalsi_krok = 'Fotky z realizace odeslané objednateli', duvod_cekani = null
where typ = 'REA' and faze = 'predani' and stav = 'otevrena';
