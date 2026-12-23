# Retencja niepotwierdzonych zgłoszeń — Plan Brief

> Pełny plan: `context/changes/unconfirmed-retention/plan.md`

## What & Why

Zgłoszenie, którego parafianin nigdy nie potwierdził kodem z e-maila, znika z bazy po
12 godzinach — razem z treścią, nazwiskiem i adresem. Dziś żyje bezterminowo, a od wdrożenia
F-02 jest przy tym niewidoczne dla księdza, więc nikt go nigdy nie przejrzy ani nie zamknie.
Pełna treść prywatnej sprawy leży w bazie w nieskończoność, choć PRD obiecuje, że nie jest
widoczna dla nikogo poza księdzem „na żadnym etapie procesu" (`prd.md:92`). To pozycja #1
rankingu destylacji domeny.

## Starting Point

Wiersz powstaje natychmiast przy `POST /api/submissions`, w stanie `pending_confirmation`.
Po 30 minutach kod wygasa i wiersz jest już martwy — nigdy nie stanie się zgłoszeniem — ale
nic go nie usuwa. W całym repozytorium nie ma żadnego mechanizmu czasowego: zero `cron`,
`queue`, `scheduled`, `setInterval`. Tabela nie ma polityki DELETE dla żadnej roli; sześć
migracji kasowało wiersze, ale zawsze jednorazowo i rolą uprzywilejowaną.

## Desired End State

Na produkcji nie istnieje niepotwierdzone zgłoszenie starsze niż 13 godzin (12 h progu plus
godzina na przebieg zadania). Parafianin, który wróci starym linkiem do skasowanego
zgłoszenia, czyta komunikat mówiący prawdę o obu możliwych przyczynach — zamiast dzisiejszego
„sprawdź, czy skopiowałeś cały adres", które zrzuca winę na niego.

## Key Decisions Made

| Decyzja | Wybór | Dlaczego | Źródło |
| --- | --- | --- | --- |
| Co z wierszem | Kasujemy cały, nie zerujemy pól | Najmocniejsza prywatność i najprostsza reguła; po 12 h wiersz nie wpływa już na nic | Użytkownik |
| Próg | 12 godzin od `created_at` | Nie od `code_expires_at` — ta kolumna jest nullable i bez `check`, więc nic jej nie gwarantuje | Użytkownik + badanie |
| Limit dobowy | Bez zmian | Niepotwierdzona próba nadal zajmuje jedną z trzech prób; żadnego mechanizmu zwalniającego | Użytkownik |
| Mechanizm | `pg_cron` w Supabase | Reguła ląduje tam, gdzie w tym projekcie mieszkają wszystkie pozostałe — obok RLS, wyzwalacza limitu i `confirm_submission` | Plan |
| Uprawnienia | Zadanie biegnie jako `postgres` | Właściciel tabeli z `BYPASSRLS`; brak polityki DELETE go nie blokuje, a `security definer` byłoby tu kultem cargo | Badanie |
| Granty na funkcję | Żadnych | `revoke execute from public` i koniec — `anon`, `authenticated` i `service_role` nie mogą jej wywołać | Plan |
| Częstotliwość | Co godzinę (`0 * * * *`) | Obietnica trzyma się z dokładnością do godziny; co 15 min to 96 prawie zawsze pustych przebiegów na dobę | Użytkownik |
| Komunikat 404 | Wymienia obie przyczyny | Serwer nie odróżni złego tokena od skasowanego wiersza, więc nie zgaduje — to ta sama pułapka co L-04 | Użytkownik |
| Plan B dla `pg_cron` | Dopiero gdy padnie | Awaria jest tania i głośna na bazie testowej; opisywanie ścieżki Cloudflare z góry to połowa planu o pracy, która najpewniej nie powstanie | Użytkownik |

## Scope

**W zakresie:** funkcja `purge_unconfirmed_submissions()` w bazie; zadanie `pg_cron` co
godzinę; test e2e cofający `created_at`; poprawka komunikatu 404 na stronie statusu
parafianina; wdrożenie na `parish-test` i produkcję.

**Poza zakresem:** zmiany w wyzwalaczu limitu dobowego; retencja dla zgłoszeń potwierdzonych
i obsłużonych (osobna decyzja produktowa, nikt jej nie podjął); polityka DELETE dla
jakiejkolwiek roli; zmiana `main` w `wrangler.jsonc` i własny entrypoint Workera; alert na
awarię zadania.

## Architecture / Approach

Jedna funkcja w Postgresie kasuje wiersze spełniające oba warunki — status
`pending_confirmation` i `created_at` starszy niż 12 godzin — i zwraca ich liczbę. Zadanie
`pg_cron` woła ją co godzinę. Nic poza bazą się nie zmienia: aplikacja, entrypoint Workera
i sekrety zostają nietknięte.

Rozważona i odrzucona alternatywa to Cloudflare Cron Trigger. Jest wykonalna i udokumentowana
(adapter eksportuje `handle` publicznie, `main` użytkownika ma pierwszeństwo), ale kosztuje
zmianę entrypointu żywej produkcji, nowy sekret `service_role` na Workerze — i **i tak funkcję
po stronie bazy**, bo `service_role` nie ma uprawnień do `submissions`. Trzy nowe powierzchnie
ryzyka po to, żeby wywołać `delete`, który Postgres potrafi wywołać sam.

Odrzucone też leniwe czyszczenie przy insercie: zero infrastruktury, ale na cichej stronie
stary wiersz leżałby tygodniami — czyli obietnica przestawałaby obowiązywać dokładnie tam,
gdzie ma największe znaczenie.

## Phases at a Glance

| Faza | Co dostarcza | Główne ryzyko |
| --- | --- | --- |
| 1. Funkcja kasująca | `purge_unconfirmed_submissions()` + test e2e cofający czas, bez harmonogramu | Nieodwracalne kasowanie danych parafian — test musi dowieść, że warunek statusu działa |
| 2. Komunikat | 404 na stronie statusu przestaje obwiniać parafianina | Nowy tekst musi być prawdziwy także przy zwykłej pomyłce w adresie |
| 3. Harmonogram | `pg_cron` + zadanie co godzinę | Jedyny niepotwierdzony fakt: dostępność rozszerzenia na darmowym planie |

**Prerequisites:** dostęp do `parish-test` (`--project-ref`, nigdy `supabase link`) i do
produkcji; lokalny stos `supabase start` do `db reset`.
**Estimated effort:** trzy fazy, każda z własną bramką ręczną; dwa wdrożenia bazy na fazę
1 i 3.

## Open Risks & Assumptions

- **Dostępność `pg_cron` na darmowym planie nie jest potwierdzona.** Cennik Supabase nie
  wymienia rozszerzenia w żadną stronę. Sprawdzamy na `parish-test`; awaria będzie głośna
  i tania, zanim cokolwiek dotknie produkcji.
- **Awaria zadania jest niewidoczna.** Nieudany przebieg ląduje w `cron.job_run_details`
  i nikt tego nie obserwuje. Po cichu przestające działać kasowanie wygląda tak samo jak
  stan sprzed tej zmiany. Świadomie nierozwiązane.
- **Niepotwierdzona próba blokuje limit przez 12 h, nie 24** — bo okno limitu jest przesuwne
  i dwudziestoczterogodzinne, a wiersz znika wcześniej. Z jednego adresu wyjdzie do 6
  niepotwierdzonych zgłoszeń na dobę zamiast 3. Uznane za akceptowalne.
- **Kasowania nie da się cofnąć.** Supabase na darmowym planie nie ma przywracania do punktu
  w czasie. Wycofanie zatrzymuje kasowanie na przyszłość, nie odzyskuje usuniętego.

## Success Criteria (Summary)

- `select count(*) from public.submissions where status = 'pending_confirmation' and created_at < now() - interval '13 hours'`
  zwraca `0` na produkcji w dowolnym momencie po wdrożeniu.
- Parafianin ze starym linkiem do skasowanego zgłoszenia czyta komunikat, który nie sugeruje
  mu błędu, którego nie popełnił.
- Wszystkie istniejące testy e2e przechodzą bez zmiany jednej asercji — próg 12 godzin nie
  dotyka żadnej istniejącej ścieżki.
