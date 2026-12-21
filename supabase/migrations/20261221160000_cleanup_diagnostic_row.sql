-- Usuwa pojedynczy wiersz wstawiony przy diagnozie bledu "Nie udalo sie zapisac
-- zgloszenia" (2026-12-21). Wiersz powstal przez bezposredni POST do PostgREST
-- rola anon, zeby sprawdzic, czy baza w ogole przyjmuje insert — przyjela,
-- co wskazalo, ze problem lezy w roli zadania, nie w bazie.
--
-- L-03: dane testowe ida w parze z migracja sprzatajaca. Ta diagnostyka nie
-- byla zasiewem, ale zostawila wiersz, wiec regula obowiazuje tak samo.
--
-- Celuje w konkretny access_token, nie w domene — dziewiec wierszy
-- [DANE TESTOWE] z 20261221103000 zostaje nietknietych, bo trwa na nich
-- weryfikacja reczna S-02.

delete from public.submissions
where access_token = '11111111-2222-3333-4444-555555555555';
