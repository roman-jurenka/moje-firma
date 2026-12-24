-- Zdroj poptávky „FVE hlídání“ (formulář stránky, funkce web-poptavka). Číslo leadu: FVEH-RRRR-0001.
alter table public.zakazky_prubeh drop constraint if exists zakazky_prubeh_zdroj_check;
alter table public.zakazky_prubeh add constraint zakazky_prubeh_zdroj_check
  check (zdroj is null or zdroj in ('facebook','instagram','web','fve_hlidani','doporuceni','jine'));

-- Poptávky, které z téhle stránky přišly ještě pod zdrojem „web“ (číslo WEB-… jim zůstane).
update public.zakazky_prubeh set zdroj = 'fve_hlidani', kampan = 'Formulář webu' where zdroj = 'web' and kampan = 'FVE hlídání';

-- Uložená šablona e-mailu k nabídce má starou adresu sídla.
update public.app_settings set value = replace(value::text, 'Riegrova 394/17', 'Věry Pánkové 829/2')::jsonb
  where key = 'nabidky_email' and value::text like '%Riegrova 394/17%';
