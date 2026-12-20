-- Učení Eivy v poště: návrhy odpovědí vs. co Roman odeslal, a pravidla od Romana.
create table if not exists public.posta_eiva_navrhy (
  id bigint generated always as identity primary key,
  zprava_id bigint not null unique references public.posta_zpravy(id) on delete cascade,
  kategorie text, navrh_predmet text, navrh_telo text,
  odeslany_text text, odeslano_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.posta_eiva_pravidla (
  id bigint generated always as identity primary key,
  typ text not null default 'obecne' check (typ in ('kategorie','odpoved','obecne')),
  odesilatel text, pravidlo text not null,
  zprava_id bigint references public.posta_zpravy(id) on delete set null,
  aktivni boolean not null default true, autor uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.posta_eiva_navrhy enable row level security;
alter table public.posta_eiva_pravidla enable row level security;
create policy posta_eiva_navrhy_posta on public.posta_eiva_navrhy for all to authenticated
  using ((select public.app_ma(array['posta','invoices']))) with check ((select public.app_ma(array['posta','invoices'])));
create policy posta_eiva_pravidla_posta on public.posta_eiva_pravidla for all to authenticated
  using ((select public.app_ma(array['posta','invoices']))) with check ((select public.app_ma(array['posta','invoices'])));

-- Když se v Odeslaných objeví odpověď na e-mail, ke kterému Eiva psala návrh, uloží se skutečný text.
create or replace function public.posta_eiva_zachytit_odeslane() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.slozka = 'odeslane' and new.in_reply_to is not null then
    update posta_eiva_navrhy n set odeslany_text = new.text, odeslano_at = coalesce(new.datum, now())
      from posta_zpravy o
     where o.message_id = new.in_reply_to and n.zprava_id = o.id and n.odeslany_text is null;
  end if;
  return new;
end $$;
drop trigger if exists posta_eiva_zachytit_odeslane on public.posta_zpravy;
create trigger posta_eiva_zachytit_odeslane after insert on public.posta_zpravy
  for each row execute function public.posta_eiva_zachytit_odeslane();
