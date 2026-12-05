-- Jednorázová datová oprava: duplicitní Průběh L-2026-0040 sloučen do L-2026-0041 (zakázka FVE-2611-RJ-0001).
-- Přeneseno: poptávka (deal), nabídka, podklady, dokumenty, hotové úkoly, poznámky. Záloha: zaloha.duplicita_janu_20261206.
create table if not exists zaloha.duplicita_janu_20261206 as select * from zakazky_prubeh where id in (40, 43);
create table if not exists zaloha.duplicita_janu_pozn_20261206 as select id, prubeh_id from zakazky_poznamky where prubeh_id = 40;
update zakazky_prubeh set deal_id = null where id = 40;
update zakazky_prubeh d set
  deal_id = (select deal_id from zaloha.duplicita_janu_20261206 where id = 40),
  quote_id = coalesce(d.quote_id, s.quote_id),
  podklady = coalesce(s.podklady, '{}'::jsonb) || coalesce(d.podklady, '{}'::jsonb),
  dokumenty = coalesce(s.dokumenty, '{}'::jsonb) || coalesce(d.dokumenty, '{}'::jsonb),
  hotove_ukoly = coalesce(s.hotove_ukoly, '{}'::jsonb) || coalesce(d.hotove_ukoly, '{}'::jsonb),
  zdroj = coalesce(d.zdroj, s.zdroj), kampan = coalesce(d.kampan, s.kampan),
  misto_kontakt = coalesce(d.misto_kontakt, s.misto_kontakt), misto_telefon = coalesce(d.misto_telefon, s.misto_telefon)
from zakazky_prubeh s where s.id = 40 and d.id = 43;
update zakazky_poznamky set prubeh_id = 43 where prubeh_id = 40;
update zakazky_prubeh set stav = 'prohrana', prohra_duvod = 'Duplicita — sloučeno do L-2026-0041 (nabídka, dokumenty, podklady a poznámky přeneseny)', quote_id = null where id = 40;
