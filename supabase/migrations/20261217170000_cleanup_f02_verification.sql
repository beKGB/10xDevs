-- Sprzątanie po weryfikacji F-02, S-03 i S-08 na produkcji.
-- Domena .test jest zarezerwowana (RFC 2606) — nie trafi w prawdziwe zgłoszenie.
delete from public.submissions where email like '%.test';
