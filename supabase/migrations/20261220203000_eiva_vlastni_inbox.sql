-- Každý má svou Eivu: klíč hlasové zkratky patří člověku (eiva_klice.vlastnik),
-- záznam se uloží pod něj (eiva_inbox.vytvoril) a v aplikaci vidí své záznamy; admin vše.
alter table public.eiva_klice add column if not exists vlastnik uuid references public.profiles(id) on delete set null;
drop policy if exists eiva_inbox_vlastni on public.eiva_inbox;
create policy eiva_inbox_vlastni on public.eiva_inbox for all to authenticated
  using (vytvoril = (select auth.uid())) with check (vytvoril = (select auth.uid()));
alter table public.eiva_inbox alter column vytvoril set default auth.uid();
drop policy if exists eiva_inbox_fotky_vlastni on storage.objects;
create policy eiva_inbox_fotky_vlastni on storage.objects for all to authenticated
  using (bucket_id = 'eiva-inbox' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'eiva-inbox' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Klíče (jen hash) se vkládají ručně, ne v migraci.
