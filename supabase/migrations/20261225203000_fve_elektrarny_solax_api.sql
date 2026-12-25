-- SolaX Developer API: elektrárna se hledá podle čísla elektrárny (plantId), ne podle modulu.
alter table public.fve_elektrarny add column if not exists business_type smallint not null default 1;
alter table public.fve_elektrarny add column if not exists vykon_kwp numeric;
comment on column public.fve_elektrarny.sn is 'Číslo elektrárny v portálu výrobce (SolaX plantId)';
comment on column public.fve_elektrarny.business_type is 'SolaX businessType: 1 domácí, 4 firemní';
