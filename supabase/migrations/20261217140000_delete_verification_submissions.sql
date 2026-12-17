-- Usunięcie zgłoszeń użytych do weryfikacji S-04 i S-05 na produkcji.
-- Domena .test jest zarezerwowana (RFC 2606), więc nie trafi w prawdziwego parafianina.
delete from public.submissions where email like '%@mojaparafia.test';
