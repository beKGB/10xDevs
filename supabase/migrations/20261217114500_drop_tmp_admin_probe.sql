-- Usunięcie tymczasowej sondy z 20261217114000. Posłużyła wyłącznie do
-- potwierdzenia, że migracja promująca konto księdza zadziałała
-- (admins=1, users=1). Nie zostawiamy publicznie wywoływalnej funkcji,
-- której nikt nie potrzebuje.
drop function if exists public.tmp_admin_probe();
