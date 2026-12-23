-- Harmonogram retencji: zadanie wołające funkcję kasującą co godzinę.
--
-- Funkcja `public.purge_unconfirmed_submissions()`
-- (20261223090000_purge_unconfirmed_submissions.sql) sama z siebie nic nie robi —
-- do tej pory wołał ją wyłącznie test i człowiek. Ta migracja włącza regułę
-- retencji w czasie: niepotwierdzone zgłoszenie starsze niż 12 godzin znika bez
-- niczyjego udziału. Zadanie biegnie co godzinę, więc wiersz żyje od 12 do 13
-- godzin — to jest pełna obietnica tego mechanizmu, nie dokładnie 12.
--
-- DLACZEGO OSOBNA MIGRACJA. `create extension pg_cron` to jedyna instrukcja
-- w tej zmianie z niepotwierdzonym ryzykiem: dostępność rozszerzenia na
-- darmowym planie Supabase nie została potwierdzona (cennik nie wymienia go
-- w żadną stronę). Przy awarii funkcja z poprzedniej migracji zostaje w bazie
-- i da się ją wywołać inną drogą — nie ma czego cofać.
--
-- DLACZEGO AWARIA MA BYĆ GŁOŚNA. W całym pliku nie ma `do $$ ... exception`
-- ani żadnego innego połykacza błędu i nie należy go dokładać. Harmonogram,
-- który po cichu się nie założył, wygląda dokładnie tak samo jak stan sprzed
-- tej zmiany: kasowanie nie działa, a nikt tego nie zauważy (alertu na awarię
-- przebiegu w tym projekcie nie ma — `cron.job_run_details` nikt nie obserwuje).
-- Jedyny moment, w którym da się to wykryć tanio, to `supabase db push`.
--
-- DLACZEGO SCHEMAT `extensions`. Wariant `with schema pg_catalog` kończy się
-- `ERROR: schema "cron" does not exist`. Rozszerzenie i tak zakłada własny
-- schemat `cron` na obiekty harmonogramu; `extensions` to schemat, w którym
-- Supabase trzyma rozszerzenia.
--
-- DLACZEGO ZDJĘCIE PRZED ZAPLANOWANIEM. `supabase db push` może zostać
-- uruchomiony ponownie na bazie, która to zadanie już ma. Nie weryfikowaliśmy
-- empirycznie, czy `cron.schedule` z istniejącą nazwą aktualizuje wpis, czy
-- zakłada drugi — na tej maszynie nie ma Dockera, więc nie ma lokalnego stosu,
-- na którym dałoby się to sprawdzić bez pisania do zdalnej bazy. Zdjęcie
-- poprzedzające daje poprawny wynik w obu wariantach: przy aktualizacji jest
-- nadmiarowe (zmienia się tylko `jobid`), przy wstawianiu ratuje przed dwoma
-- zadaniami kasującymi te same wiersze co godzinę — stanem niewidocznym
-- w działaniu i widocznym dopiero w `cron.job`.
--
-- Wycofanie NIE jest commitowane jako migracja sprzątająca: wykonałaby się
-- w tym samym `db push` i skasowała harmonogram założony chwilę wcześniej
-- (reguła lessons.md L-03 dotyczy jednorazowego zasiewu danych, nie zadania
-- cyklicznego). Polecenie wycofujące wraz z kontrolą żyje jako procedura
-- operacyjna w `context/changes/unconfirmed-retention/change.md`, sekcja
-- „Procedura operacyjna: wycofanie harmonogramu".
create extension if not exists pg_cron with schema extensions;

-- Warunek `where exists` jest konieczny: `cron.unschedule(name)` na nieistniejącej
-- nazwie podnosi błąd, więc bezwarunkowe wywołanie wywróciłoby pierwszy przebieg
-- migracji na czystej bazie.
select cron.unschedule('purge-unconfirmed-submissions')
 where exists (
   select 1 from cron.job where jobname = 'purge-unconfirmed-submissions'
 );

-- Harmonogram `0 * * * *` jest liczony w UTC (ustawienie `cron.timezone`).
-- Dla reguły opartej na oknie 12 godzin pora doby nie ma znaczenia — istotne
-- jest wyłącznie to, że przebiegi następują co godzinę.
--
-- Zadanie biegnie jako `postgres` (rola, która je zakłada) — właściciel tabeli
-- z atrybutem BYPASSRLS. Dlatego brak polityki DELETE na `public.submissions`
-- go nie blokuje i dlatego funkcja nie potrzebuje `security definer` ani
-- żadnego `grant` dla ról aplikacji.
select cron.schedule(
  'purge-unconfirmed-submissions',
  '0 * * * *',
  'select public.purge_unconfirmed_submissions()'
);
