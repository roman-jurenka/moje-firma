alter table public.zakazky_prubeh add column if not exists dalsi_krok_zapsano date;
comment on column public.zakazky_prubeh.dalsi_krok_zapsano is 'Kdy byl aktuální další krok zapsaný (vyplňuje appka při změně textu kroku).';
