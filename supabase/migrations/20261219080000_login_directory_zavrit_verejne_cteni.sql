-- Seznam jmen a e-mailů pro přihlášení už není veřejný; přihlašovací obrazovka
-- bere jména přes funkci prihlaseni_jmena(), přihlášení přes edge funkci prihlaseni.
drop policy if exists public_read on public.login_directory;
