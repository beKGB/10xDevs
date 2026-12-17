-- Ostatnie sprzątanie po weryfikacji: usuwa zgłoszenia z domen najwyższego
-- poziomu .test, zarezerwowanych wyłącznie do testów (RFC 2606). Żaden
-- prawdziwy parafianin nie ma adresu w takiej domenie.
delete from public.submissions where email like '%.test';
