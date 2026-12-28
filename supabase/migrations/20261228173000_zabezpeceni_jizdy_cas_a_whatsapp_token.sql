-- Už spuštěno v ostré databázi 28. 12. 2026 (dvě migrace: …_a_whatsapp_token, …_jen_server).
-- Přepočet času jízd spouští jen databáze sama (jizdy_prepocitat pod vlastníkem), ne uživatelé.
revoke execute on function public.jizdy_cas_prepocitat(date, text) from public, anon, authenticated;

-- Ověřovací token WhatsAppu v app_settings vidí a mění jen admin; webhook ho čte servisní rolí (mimo RLS).
drop policy if exists app_settings_whatsapp_token_jen_admin on public.app_settings;
create policy app_settings_whatsapp_token_jen_admin on public.app_settings
  as restrictive for all to authenticated
  using (key <> 'whatsapp_verify_token' or public.app_je_admin())
  with check (key <> 'whatsapp_verify_token' or public.app_je_admin());
