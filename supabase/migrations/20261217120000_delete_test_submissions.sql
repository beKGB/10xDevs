-- Usunięcie zgłoszeń kontrolnych, którymi weryfikowano S-01 na produkcji.
-- Adresy pochodzą z domen zarezerwowanych do testów (RFC 2606) oraz z sondy
-- migracyjnej, więc nie ma ryzyka trafienia w zgłoszenie prawdziwego parafianina.
delete from public.submissions
where email like '%@example.org'
   or email like '%@example.com'
   or email = 'probe@parafia.test';
