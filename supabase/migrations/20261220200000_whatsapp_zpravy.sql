-- WhatsApp Business (koexistence): zprávy klientů i Romanovy odpovědi z aplikace (edge funkce whatsapp-webhook).
create table if not exists public.whatsapp_zpravy (
  id bigint generated always as identity primary key,
  wa_id text not null unique,
  smer text not null check (smer in ('prijata','odeslana')),
  zdroj text not null default 'webhook',
  telefon text not null, jmeno text, typ text, text text,
  cas timestamptz not null,
  customer_id bigint references public.customers(id) on delete set null,
  eiva_kategorie text, eiva_kdy timestamptz, raw jsonb,
  created_at timestamptz not null default now()
);
create index if not exists whatsapp_zpravy_telefon on public.whatsapp_zpravy (telefon, cas desc);
create index if not exists whatsapp_zpravy_netrizene on public.whatsapp_zpravy (cas desc) where eiva_kdy is null and smer = 'prijata';
alter table public.whatsapp_zpravy enable row level security;
create policy whatsapp_zpravy_posta on public.whatsapp_zpravy for all to authenticated
  using ((select public.app_ma(array['posta','invoices']))) with check ((select public.app_ma(array['posta','invoices'])));
insert into public.app_settings (key, value, updated_at)
values ('whatsapp_verify_token', jsonb_build_object('token', encode(gen_random_bytes(18), 'hex')), now())
on conflict (key) do nothing;
