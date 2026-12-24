-- Eiva: víc fotek u jednoho záznamu (až 20). První zůstává i ve foto_url kvůli zpětné kompatibilitě.
alter table public.eiva_inbox add column if not exists fotky jsonb not null default '[]'::jsonb;
alter table public.eiva_inbox add column if not exists fotky_na_onedrive boolean not null default false;
