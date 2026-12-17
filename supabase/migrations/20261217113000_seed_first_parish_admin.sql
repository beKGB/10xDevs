-- Promuje konto księdza do listy administratorów.
--
-- Adres e-mail celowo NIE jest tu zapisany — to repozytorium jest publiczne.
-- Zamiast tego korzystamy z faktu z §Access Control w PRD: parafia ma jednego
-- księdza i żadnych innych kont. Jeśli w projekcie istnieje dokładnie jeden
-- użytkownik, to jest to on.
--
-- Warunek `count(*) = 1` jest bezpiecznikiem: przy zerowej liczbie kont
-- (świeża baza w CI) oraz przy dwóch i więcej (ktoś skorzystał z publicznej
-- rejestracji) migracja nie robi nic, zamiast zgadywać.

do $$
declare
  user_count integer;
  promoted   integer;
begin
  select count(*) into user_count from auth.users;

  if user_count = 1 then
    insert into public.parish_admins (user_id)
    select id from auth.users
    on conflict (user_id) do nothing;

    get diagnostics promoted = row_count;
    raise notice 'parish_admins: promowano % konto (liczba uzytkownikow: %)', promoted, user_count;
  else
    raise notice 'parish_admins: pominieto — liczba uzytkownikow = %, oczekiwano dokladnie 1', user_count;
  end if;
end
$$;
