---
date: 2026-12-21T17:35:41+01:00
researcher: Krystian Jaworski
git_commit: 1c0fc422dc038990fdee7d8c482e10df251c05da
branch: main
repository: 10xDevs
topic: "Ugruntowanie Fazy 1 wdrożenia testów — ryzyka #1 i #2 z test-plan.md"
tags: [research, codebase, submissions, rls, confirmation-code, test-infrastructure]
status: complete
last_updated: 2026-12-21
last_updated_by: Krystian Jaworski
---

# Research: Ugruntowanie Fazy 1 wdrożenia testów — ryzyka #1 i #2

**Date**: 2026-12-21T17:35:41+01:00
**Researcher**: Krystian Jaworski
**Git Commit**: 1c0fc422dc038990fdee7d8c482e10df251c05da
**Branch**: main
**Repository**: 10xDevs

## Research Question

Ugruntować Fazę 1 wdrożenia z `context/foundation/test-plan.md`:

- **Ryzyko #1** — udowodnić, że pełna ścieżka wysyłki kończy się sukcesem dla obu ról (anonimowej i zalogowanej). Zakwestionować „działa u mnie w przeglądarce" = „działa dla roli, której nie sprawdziłem".
- **Ryzyko #2** — udowodnić, że zgłoszenie z błędnym lub wygasłym kodem nie zmienia statusu i nie pojawia się w panelu księdza. Zakwestionować „kod się zgadza" = „kod jest jeszcze ważny".

Dla #1 potrzebne: punkt wejścia zapisu, rola bazodanowa per wywołujący, polityki i uprawnienia, stan trwały po zapisie.
Dla #2 potrzebne: źródło prawdy o wygaśnięciu, przejście statusu, zachowanie przy ponownym użyciu kodu.

## Summary

Obie wskazówki odpowiedzi z planu testów zostały zweryfikowane. **Jedna się potwierdziła, jedna jest częściowo nieprawdziwa i wymaga korekty przed planowaniem.**

1. **Ryzyko #1 — wskazówka potwierdzona i wykonalna taniej, niż zakładał plan.** Rola bazodanowa zależy wyłącznie od obecności ciasteczka sesji: `anon` bez sesji, `authenticated` z sesją, dla tego samego publicznego formularza (`src/lib/supabase.ts:9-14`, `src/middleware.ts:4`). Ta różnica wywołała udokumentowaną awarię produkcyjną, opisaną w nagłówku migracji naprawczej (`supabase/migrations/20261221170000_authenticated_insert_submissions.sql:4-12`). Kluczowe ustalenie dla planowania: **powodzenie zapisu jest obserwowalne po stronie HTTP** — udany insert kończy się przekierowaniem na `/zgloszenie/wyslane?token=<uuid>` (`src/pages/api/submissions.ts:146`), a nieudany wraca na formularz z `?error=` (`:120-126`). Test tego ryzyka **nie wymaga żadnego dostępu do bazy**.

2. **Ryzyko #2 — wygaśnięcie istnieje i jest fail-closed, ale druga połowa wskazówki jest nieprawdziwa.** Porównanie wygaśnięcia biegnie w SQL i traktuje `NULL` jako wygasłe (`supabase/migrations/20261217160000_confirmation_code.sql:39-41`). Natomiast zdanie „nie pojawia się w panelu księdza" **nie opisuje tego systemu**: wiersz jest wstawiany *przed* potwierdzeniem, a domyślny widok panelu nie filtruje po statusie (`src/pages/dashboard.astro:49-52`), więc niepotwierdzone zgłoszenia są widoczne wraz z pełną treścią. Test napisany pod to brzmienie byłby czerwony od pierwszego uruchomienia — i to nie z powodu wady. Obserwowalną wartością jest **status**, nie obecność w panelu.

3. **Pozytywna ścieżka potwierdzenia jest dziś nietestowalna bez nowych poświadczeń.** Sześciocyfrowy kod nigdy nie opuszcza serwera inaczej niż przez HTTP API Brevo (`src/lib/email.ts:17`, `:58`); przekierowanie niesie wyłącznie `access_token` (`src/pages/api/submissions.ts:146`). Lokalny inbucket na porcie 54324 (`supabase/config.toml:97-104`) widzi wyłącznie pocztę autoryzacyjną Supabase, nigdy tego kodu, a CI wyklucza mailpit jawnie (`.github/workflows/ci.yml:43`). Odczyt kodu wymaga `SERVICE_ROLE_KEY` albo bezpośredniego połączenia do Postgresa — CI wyciąga dziś tylko `API_URL` i `ANON_KEY` (`ci.yml:44`).

4. **Negatywne gałęzie ryzyka #2 są testowalne tanio, przez HTTP.** Funkcja `public.submission_status(uuid)` jest `security definer`, nadana roli `anon`, i zwraca status bez treści wiadomości (`supabase/migrations/20261217121000:19-32`). Strona `/zgloszenie/status/<token>` renderuje ten status. Test trzymający token może więc odczytać status bez żadnych poświadczeń bazodanowych: wyślij → weź token → potwierdź błędnym kodem → sprawdź, że status nadal brzmi „oczekuje na potwierdzenie".

5. **`npm run test` nie jest uruchamiane w żadnym jobie CI** (`.github/workflows/ci.yml:10-57`). Siedem istniejących testów jednostkowych chodzi wyłącznie lokalnie. To koryguje §5 planu testów, który zakłada, że warstwa unit jest bramką w CI.

## Detailed Findings

### Ścieżka zapisu i rola bazodanowa (ryzyko #1)

Punkt wejścia to zwykły serwerowy `POST`, bez JavaScriptu:

- Formularz: `src/pages/zgloszenie.astro:28` — `<form method="POST" action="/api/submissions" class="space-y-6">`
- Endpoint: `src/pages/api/submissions.ts:65`, `export const prerender = false` na `:9`
- Jedyny insert w `src/`: `src/pages/api/submissions.ts:109` — `const { error } = await supabase.from("submissions").insert({`

Klient tworzony jest na `:80` przez `createClient(context.request.headers, context.cookies)`. Implementacja (`src/lib/supabase.ts:9-14`) przekazuje nagłówek `Cookie` żądania do `createServerClient`. Konsekwencja: supabase-js wysyła klucz `anon` jako `apikey`, ale jako `Authorization: Bearer` używa **tokenu sesji, gdy ciasteczko jest obecne**. PostgREST czyta claim `role` z tego, co przyszło.

- Odwiedzający bez sesji → rola **`anon`**.
- Odwiedzający z sesją (ksiądz albo dowolne konto z publicznego `/auth/signup`) → rola **`authenticated`**. Dotyczy tego samego publicznego formularza, bo `/zgloszenie` i `/api/submissions` nie są w `PROTECTED_ROUTES` (`src/middleware.ts:4`), a endpoint nie porzuca sesji.

`SUPABASE_KEY` to klucz publikowalny (odpowiednik `anon`), nie `service_role` — potwierdzone w trzech miejscach: `README.md:124`, `.github/workflows/ci.yml:48`, `context/deployment/deploy-plan.md:202`.

To nie jest wniosek, lecz udokumentowana awaria produkcyjna. `supabase/migrations/20261221170000_authenticated_insert_submissions.sql:4-12`:

> „Wypelnienie publicznego formularza w przegladarce z aktywna sesja konczylo sie komunikatem 'Nie udalo sie zapisac zgloszenia.' To samo zgloszenie wyslane z okna prywatnego przechodzilo. Potwierdzone na produkcji 2026-12-21. (…) `createClient` doklada ciasteczka sesji, wiec zalogowana przegladarka wysyla zadanie jako authenticated — i odbija sie od RLS."

**Hot-spot `supabase/migrations/` (20 commitów/30 dni) cytowany w §2 jako dowód prawdopodobieństwa jest trafny** — awaria wyszła dokładnie z tego katalogu. Dowód nie jest mylący i nie wymaga korekty.

### Polityki i uprawnienia na `public.submissions`

Przejrzano wszystkie 19 plików w `supabase/migrations/`. **Nie ma ani jednego `alter policy`, `drop policy` ani `revoke` na tej tabeli.** Jedyne `revoke` w repozytorium dotyczą funkcji.

| # | Źródło | Instrukcja | Operacja | Rola | `with check` |
|---|---|---|---|---|---|
| 1 | `20261217090000_create_submissions.sql:76` | `enable row level security` | — | — | — |
| 2 | `20261217090000:81-83` | `create policy "anon_insert_submissions"` | INSERT | `anon` | `status = 'pending_confirmation'` |
| 3 | `20261217090000:90-92` | `create policy "admin_select_submissions"` | SELECT | `authenticated` | `using public.is_parish_admin()` |
| 4 | `20261217090000:95-97` | `create policy "admin_update_submissions"` | UPDATE | `authenticated` | `public.is_parish_admin()` |
| 5 | `20261217101500_grant_table_privileges.sql:15` | `grant insert ... to anon` | INSERT | `anon` | tabela, nie kolumny |
| 6 | `20261217101500:16` | `grant select, update ... to authenticated` | SELECT+UPDATE | `authenticated` | tabela, nie kolumny |
| 7 | `20261221170000:37-39` | `create policy "authenticated_insert_submissions"` | INSERT | `authenticated` | `status = 'pending_confirmation'` |
| 8 | `20261221170000:44` | `grant insert ... to authenticated` | INSERT | `authenticated` | tabela, nie kolumny |

Stan efektywny po tych ośmiu instrukcjach:

| Rola | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `anon` | brak — ani grantu, ani polityki; celowa bariera prywatności (`20261217090000:85-86`) | tak, tylko `status = 'pending_confirmation'` | nie | nie |
| `authenticated` bez wiersza w `parish_admins` | grant jest, polityka zwraca zero wierszy | tak, to samo ograniczenie | grant jest, polityka blokuje | nie |
| `authenticated` + `parish_admins` (ksiądz) | wszystkie wiersze | tak, to samo ograniczenie | wszystkie wiersze | nie |

Brak polityki DELETE dla którejkolwiek roli (`20261217090000:99`). Instrukcje `delete` w migracjach sprzątających działają jako rola migracyjna, która omija RLS.

Dwie ścieżki celowo omijające RLS, nadane roli `anon`: `public.submission_status(uuid)` (`20261217121000:19-32`, zwraca status, datę, kategorię i flagę pilności — **nigdy `message`, `email`, `full_name`**) oraz `public.confirm_submission(uuid, text)` (`20261217160000:20-60`).

### Stan trwały po zapisie

Ładunek insertu (`src/pages/api/submissions.ts:109-118`) ustawia `email`, `full_name`, `category_id`, `message`, `is_urgent`, `access_token`, `confirmation_code`, `code_expires_at`.

**Aplikacja nigdy nie wysyła `status`.** Polega na domyślnej wartości kolumny `status text not null default 'pending_confirmation'` (`20261217090000_create_submissions.sql:61`). Polityka RLS sprawdza `with check (status = 'pending_confirmation')` na wierszu już po zastosowaniu defaultu, więc insert przechodzi. To **niejawne sprzężenie**: dodanie jawnego `status` do ładunku albo zmiana defaultu kolumny po cichu złamałaby kontrolę RLS. Jest to seam, którego dziś nie chroni żaden test.

Generowane w aplikacji, nie w SQL: `access_token = crypto.randomUUID()` (`:106`), `confirmation_code` — sześć cyfr z `crypto.getRandomValues` (`:61-63`, `:107`), `code_expires_at = now + 30 min` (`CODE_TTL_MINUTES` na `:12`, użyte na `:117`). Generowane przez bazę: `id`, `created_at`.

Uzasadnienie generowania tokenu po stronie aplikacji, `:104-105`: *„Token powstaje tutaj, a nie w bazie, bo rola anon nie ma prawa SELECT na tabeli."*

### Limit dobowy

Egzekwowany **triggerem SQL**, nie polityką i nie kodem aplikacji — `supabase/migrations/20261217122000_daily_submission_limit.sql:12-39`:

```sql
select count(*) into recent_count
from public.submissions
where email = new.email
  and created_at >= now() - interval '1 day';

if recent_count >= 3 then
  raise exception 'daily_submission_limit_reached' using errcode = 'P0001';
end if;
```

- „To samo źródło" = **znormalizowany adres e-mail**, dokładne dopasowanie na `new.email`. Aplikacja zapisuje małymi literami (`submissions.ts:85`), więc warianty wielkości liter się sklejają. Adres IP świadomie odrzucono (`20261217122000:9-11`).
- Okno jest **przesuwne, 24-godzinne** (`now() - interval '1 day'`), nie kalendarzowe. Komunikat dla użytkownika mówi co innego — `src/lib/form-errors.ts:43`: *„wysłano już dziś 3 zgłoszenia. Kolejne będzie można wysłać jutro."* Rozjazd treści z zachowaniem.
- **Próby niepotwierdzone liczą się do limitu** — zapytanie nie filtruje po statusie.
- Próby odrzucone za wulgaryzmy **nie liczą się**, bo nigdy nie docierają do bazy (`submissions.ts:89-100`).
- Trigger jest `security definer`, więc liczy wszystkie wiersze niezależnie od roli wywołującego — `anon`, który nie ma SELECT, i tak dostaje prawidłową liczbę.
- Aplikacja rozpoznaje błąd **przez dopasowanie podciągu komunikatu**, nie przez `errcode` (`submissions.ts:122`), mimo że trigger celowo ustawia `P0001`.

### Kod weryfikacyjny, wygaśnięcie i przejścia statusu (ryzyko #2)

Kod generowany w aplikacji (`src/pages/api/submissions.ts:61-63`) i przechowywany **jawnym tekstem** w kolumnie `confirmation_code text` (`20261217160000_confirmation_code.sql:10-12`). Bez hasza, bez soli. Panel księdza celowo nie pobiera tej kolumny (`src/pages/dashboard.astro:26-34`).

**Wygaśnięcie istnieje i jest egzekwowane w Postgresie**, `20261217160000_confirmation_code.sql:39-41`:

```sql
if row_record.code_expires_at is null or row_record.code_expires_at < now() then
  return 'expired';
end if;
```

Jest fail-closed: kolumna nie ma defaultu w bazie, więc każda ścieżka zapisu, która zapomni ustawić wartość, daje `NULL`, a funkcja traktuje `NULL` jako wygasłe, nie jako „nigdy nie wygasa". Wartość 30 minut jest zduplikowana w trzech miejscach bez wspólnej stałej: komentarz SQL (`:7-9`), stała TS (`submissions.ts:12`), tekst dla użytkownika (`src/pages/zgloszenie/potwierdz/[token].astro:52`).

Domena statusu jest przypięta ograniczeniem (`20261217090000_create_submissions.sql:61-63`): `pending_confirmation`, `submitted`, `handled`. Odzwierciedlona w `src/types.ts:9`.

| z | do | gdzie |
|---|---|---|
| — (insert) | `pending_confirmation` | default kolumny, `20261217090000:61` |
| `pending_confirmation` | `submitted` | `20261217160000_confirmation_code.sql:49-53` — jedyne strzeżone przejście |
| **dowolny** | `handled` | `src/pages/api/submissions/handle.ts:88`, `:91` |

Ostatni wiersz to realne ustalenie. `handle.ts:91` wykonuje `update(changes).eq("id", parsed.data.id)` — bez warunku na stan wyjściowy, bez sprawdzenia w SQL. **Wiersz w `pending_confirmation` można przestawić wprost na `handled`, pomijając `submitted` i całe potwierdzenie.**

### Zachowanie endpointu potwierdzającego

Ścieżka: `src/pages/zgloszenie/potwierdz/[token].astro:24` (zwykły `POST`) → `src/pages/api/submissions/confirm.ts:29` → `supabase.rpc("confirm_submission")` (`:47-50`) → funkcja SQL (`20261217160000:20-57`).

Bramka wejścia (`confirm.ts:10-16`): token musi być UUID, kod musi pasować do `/^\d{6}$/`.

SQL rozstrzyga w tej kolejności (`:31-45`): `not_found` → `already_confirmed` → `expired` → `invalid_code`.

- **Poprawny kod** → `:49-53` ustawia `status = 'submitted'` i zeruje `confirmation_code` oraz `code_expires_at`; przekierowanie na `/zgloszenie/status/<token>?potwierdzone=1` (`confirm.ts:61`).
- **Błędny kod** → `invalid_code`, powrót na formularz z `?error=invalid_code` (`confirm.ts:56-58`). **Wiersz nie jest dotykany**: kod zostaje żywy, wygaśnięcie bez zmian, żaden licznik się nie zwiększa.
- **Ponowne użycie poprawnego kodu** → zablokowane podwójnie: status jest już `submitted`, więc warunek `<> 'pending_confirmation'` zwraca `already_confirmed` zanim kod zostanie porównany; a kod i tak został wyzerowany. Poprawne zachowanie jednorazowe.
- **Ograniczenie prób: brak.** Przeszukano `src/` i `supabase/` pod kątem `rate limit`, `attempt`, `lockout`, `throttle` — zero trafień. Jedyny limiter w systemie to trigger po stronie insertu, który przy potwierdzaniu nigdy nie działa.

### Widoczność w panelu księdza — wskazówka planu jest nieprawdziwa

`src/pages/dashboard.astro:49-52`:

```ts
let filtered = supabase.from("submissions").select(SUBMISSION_COLUMNS);
if (filters.status !== null) filtered = filtered.eq("status", filters.status);
```

Predykat statusu stosowany jest **tylko wtedy, gdy ksiądz jawnie wybierze status**, a domyślną wartością jest `null` (`src/lib/submission-filters.ts:81`). Domyślny widok zwraca więc każdy wiersz, w tym `pending_confirmation`. Renderują się z pełną treścią (`dashboard.astro:297-299`), e-mailem i nazwiskiem (`:285`), plakietką „Oczekuje na potwierdzenie" (`:88-92`, `:293`) i — ponieważ `submission.status !== "handled"` (`:341`) — działającym przyciskiem „Oznacz jako obsłużone".

### Ścieżka odrzucenia — wiersz nie powstaje

`src/pages/api/submissions.ts:89-100` — `containsProfanity` zwiera obieg **przed** insertem: wysyła e-mail odmowny i przekierowuje na `/zgloszenie/odrzucone`. Do bazy nie trafia nic, więc odrzucona próba nie ma statusu i nie liczy się do limitu dobowego.

### Stan infrastruktury testowej

**Vitest** (`vitest.config.ts`, 45 linii): `include: ["src/**/*.{test,spec}.{ts,tsx}"]` (`:43`), `environment: "jsdom"` (`:42`), brak `setupFiles`, jedna wtyczka — stub `astro:env/server` (`:23-34`) eksportujący **`undefined` dla wszystkich pięciu sekretów** (`:31`).

Konsekwencja dla planowania: moduł czytający sekret przy imporcie trafia pod Vitestem w gałąź „nieskonfigurowane". Konkretnie `src/lib/supabase.ts:6-8` zwraca `null`, a `src/lib/email.ts:59-60` zwraca `not_configured`. **Żaden test w obecnej konfiguracji nie może wejść w skonfigurowaną ścieżkę tych dwóch modułów bez mockowania.** Lista nazw w stubie jest ręcznym lustrem `astro.config.mjs:19-25`, bez mechanizmu pilnującego zgodności — dodanie sekretu tam i nie tutaj wywraca cały plik testowy przy transformacji.

**Siedem plików testowych**, wszystkie w `src/lib/`, wszystkie czysto funkcyjne. Grep po `vi.`, `mock`, `fetch`, `createClient` we wszystkich siedmiu — **zero trafień**. Nic nie dotyka `src/pages/`, `src/middleware.ts` ani `src/lib/supabase.ts`. Twierdzenie z planu testów („wyłącznie czyste funkcje") potwierdzone.

**`scripts/smoke.mjs`** (75 linii): własny jar na ciasteczka (`:7-21`), `redirect: "manual"`, ciała formularzy jako `URLSearchParams` (`:23-36`). Asercje obejmują **wyłącznie kod statusu i prefiks nagłówka `location`** — `:35` zwraca `{ status, location }` i **nigdy nie czyta ciała odpowiedzi**. Osiem kroków (`:38-59`) pokrywa wyłącznie ścieżkę auth; **żaden nie dotyka `/zgloszenie` ani `/api/submissions`**.

**Lokalny Supabase** (`supabase/config.toml`, 387 linii): API `54321` (`:7-10`), db `54322` (`:27-36`), studio `54323` (`:88-91`), inbucket `54324` (`:97-104`). `[db.seed] enabled = true, sql_paths = ["./seed.sql"]` (`:60-65`) — **plik `supabase/seed.sql` nie istnieje**. Dane testowe wstrzykiwane są dziś migracjami, nie seedem.

**CI** (`.github/workflows/ci.yml`, 104 linie): trzy joby. `ci` (`:10-26`) robi `npm ci`, audit, `astro sync`, lint, `astro check`, build — **`npm run test` nie pada w żadnym jobie**. `smoke` (`:28-57`) startuje lokalny Supabase z `-x studio,imgproxy,mailpit,...` (`:43`), wyciąga **tylko `API_URL` i `ANON_KEY`** (`:44`), buduje, podnosi `npm run preview -- --port 4321` w tle i uruchamia smoke na `http://localhost:4321`. `deploy` (`:59-104`) zależy od obu.

**Playwright: nieobecny.** Zakres przeszukania: całe repo bez `node_modules/` i `.git/`, plus `node_modules/@playwright`, plus `package-lock.json`. Brak `@playwright/test` w zależnościach, brak `playwright.config.*`, brak katalogów `tests/` i `e2e/`. Dwa trafienia na „playwright" w lockfile to opcjonalny peer `@vitest/browser-playwright` deklarowany przez vitest, nie instalacja.

### Co blokuje test oparty o bazę

1. **Kod weryfikacyjny nie opuszcza serwera inaczej niż przez Brevo.** Mintowany w workerze (`submissions.ts:61-62`, `:107`), zapisany do kolumny (`:116`), wysyłany wyłącznie przez HTTP API Brevo (`src/lib/email.ts:17`, `:58`). Przekierowanie niesie sam `access_token` (`:146`). W CI `BREVO_API_KEY` nie istnieje, więc `send()` zwiera obieg do `not_configured` — **wiadomość nie jest nawet próbowana**.
2. **Inbucket nie pomoże.** Port 54324 widzi wyłącznie pocztę autoryzacyjną Supabase, nie wywołania HTTP aplikacji. CI i tak wyklucza mailpit (`ci.yml:43`).
3. **Klucz anon nie odczyta wiersza.** Celowo — `20261217090000:85-86`. Odczyt wymaga `SERVICE_ROLE_KEY` albo bezpośredniego `postgres://…:54322`. Grep po `SERVICE_ROLE` w całym repozytorium (bez `node_modules`, `.git`, `package-lock.json`) zwraca **zero trafień**.
4. **Brak izolacji między przebiegami.** Brak `seed.sql`, brak kroku `db reset` w jakimkolwiek skrypcie czy jobie, brak sprzątania wierszy tworzonych przez test.
5. **Trigger limitu dobowego wywróci powtarzane przebiegi** przy stałym adresie — czwarty insert w ciągu 24 h odbija się. Wymagany unikalny adres per przebieg, jak w `smoke.mjs:5`.
6. **Filtr wulgaryzmów zmienia ścieżkę** — treść fixture'a nie może trafić w `src/lib/profanity.ts`, bo wtedy wiersz w ogóle nie powstanie.

## Code References

- `src/pages/zgloszenie.astro:28` — formularz, zwykły serwerowy POST
- `src/pages/api/submissions.ts:65` — endpoint zapisu; `:80` tworzenie klienta; `:89-100` zwarcie na wulgaryzmach; `:109-118` ładunek insertu; `:120-126` tłumaczenie błędu; `:146` przekierowanie z tokenem
- `src/lib/supabase.ts:9-14` — przekazanie nagłówka `Cookie` do `createServerClient`; `:6-8` zwrot `null` przy braku sekretów
- `src/middleware.ts:4` — `PROTECTED_ROUTES`, bez `/zgloszenie`
- `supabase/migrations/20261217090000_create_submissions.sql:50-66` — definicja tabeli; `:61` default statusu; `:81-97` polityki; `:85-86` celowy brak SELECT dla anon
- `supabase/migrations/20261217101500_grant_table_privileges.sql:15-16` — uprawnienia tabelowe
- `supabase/migrations/20261221170000_authenticated_insert_submissions.sql:4-12` — opis awarii produkcyjnej; `:37-44` polityka i grant dla `authenticated`
- `supabase/migrations/20261217121000:19-32` — `submission_status(uuid)`, security definer, nadana anon, bez treści wiadomości
- `supabase/migrations/20261217160000_confirmation_code.sql:10-12` — kolumny kodu; `:20-57` `confirm_submission`; `:39-41` porównanie wygaśnięcia; `:49-53` przejście do `submitted`
- `supabase/migrations/20261217122000_daily_submission_limit.sql:12-39` — trigger limitu
- `src/pages/api/submissions/confirm.ts:10-16` — walidacja wejścia; `:47-61` wywołanie RPC i przekierowania
- `src/pages/api/submissions/handle.ts:88-91` — przejście do `handled` bez warunku na stan wyjściowy
- `src/pages/dashboard.astro:26-34` — lista kolumn; `:49-52` zapytanie bez domyślnego filtra statusu
- `src/lib/submission-filters.ts:81` — domyślny `status = null`
- `vitest.config.ts:23-34` — stub `astro:env/server`; `:43` glob
- `scripts/smoke.mjs:35` — asercja wyłącznie na statusie i `location`; `:38-59` osiem kroków auth
- `supabase/config.toml:60-65` — seed wskazujący na nieistniejący plik; `:97-104` inbucket
- `.github/workflows/ci.yml:43-44` — start Supabase bez mailpit, ekstrakcja tylko `API_URL` i `ANON_KEY`; `:53` preview na 4321

## Architecture Insights

- **Rola bazodanowa jest funkcją ciasteczka, nie trasy.** Każdy publiczny endpoint pisany pod `anon` musi mieć odpowiednik polityki dla `authenticated`, bo ta sama strona odwiedzona przez zalogowanego użytkownika trafia do Postgresa jako inna rola. To jest generalizacja awarii z 2026-12-21.
- **Powodzenie i porażka zapisu są obserwowalne po stronie HTTP** — rozbieżne przekierowania (`/zgloszenie/wyslane?token=…` kontra `/zgloszenie?error=…`). Oznacza to, że najdroższa część ryzyka #1 jest testowalna najtańszą warstwą.
- **`submission_status(uuid)` to celowo zbudowana szczelina odczytu dla anonima**, zwracająca status bez treści. Jest to zarazem gotowa wyrocznia dla testu: pozwala potwierdzić przejście statusu bez poświadczeń bazodanowych i bez naruszania bariery prywatności.
- **Status jest ustalany wyłącznie przez default kolumny**, a RLS go weryfikuje. Aplikacja i baza są tu sprzężone przez wartość, której aplikacja nie wysyła.
- Logika domenowa mieszka w Postgresie (trigger limitu, `confirm_submission`, `is_parish_admin`), a nie w kodzie aplikacji. Test warstwy aplikacji z zamockowaną bazą nie dotknąłby żadnej z tych reguł.

## Historical Context (from prior changes)

- `context/foundation/lessons.md:45-55` (L-02) — „testuj endpoint realnym żądaniem z **pominiętym** polem opcjonalnym, nie tylko z kompletem danych". Reguła powstała z błędu, którego `astro check`, lint i build nie złapały, bo dotyczył wyłącznie danych wejściowych w czasie wykonania. **Wspiera wybór warstwy HTTP dla Fazy 1** i wskazuje konkretny przypadek brzegowy: `full_name` pominięte.
- `context/foundation/lessons.md:59-65` (L-03) — dane testowe w bazie współdzielonej wymagają jawnego znacznika w renderowanym polu i migracji sprzątającej w tym samym commicie. **Dotyczy wprost każdego wiersza, który test wysyłający formularz zostawi w bazie.**
- `context/foundation/lessons.md:7-41` (L-01) — reguła ogólna: gdy błąd pojawia się wyłącznie w CI, podejrzewaj różnicę platformy zapisaną w artefakcie. Nie dotyczy tej fazy bezpośrednio.
- `context/archive/2026-12-17-priest-sorts-and-filters/plan.md` — wycinek, który dołożył filtry panelu. Domyślny brak filtra statusu pochodzi z tamtej zmiany i jest świadomy, nie przypadkowy.

## Related Research

Brak wcześniejszych artefaktów badawczych dotyczących ścieżki zgłoszenia. `context/changes/email-failure-visibility/` zawiera plan bez `research.md`.

## Open Questions

1. **Czy niepotwierdzone zgłoszenie widoczne w panelu to wada, czy akceptowany stan?** PRD l.48 mówi „zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu". Wiersz powstaje przed potwierdzeniem i jest widoczny z pełną treścią. Plakietka „Oczekuje na potwierdzenie" sygnalizuje stan, ale nic nie filtruje tych wierszy, a `handle.ts:88` pozwala zamknąć sprawę, która nigdy nie została potwierdzona. **Decyzja produktowa należąca do użytkownika** — przesądza, czy Faza 1 ma tylko asertować status, czy zgłosić wadę do osobnego wycinka.
2. **Czy przechwycić `SERVICE_ROLE_KEY` w jobie `smoke`?** Jedna linia `grep` w `ci.yml:44` otwiera pozytywną ścieżkę potwierdzenia dla testów. Klucz dotyczy wyłącznie efemerycznego lokalnego stosu w CI, nie produkcji. Bez tego pozytywna ścieżka potwierdzenia pozostaje niepokryta.
3. **Brak ograniczenia prób zgadywania kodu.** Przestrzeń 10^6, kod jawnym tekstem, RPC nadana `anon`, brak licznika i blokady; jedyną granicą jest 30-minutowy TTL. Atakujący musi trzymać `access_token`, więc promień rażenia jest wąski — ale to scenariusz nadużycia nieobecny w §2 planu testów. **Kandydat do dopisania przy `--refresh`, nie blokada Fazy 1.**
4. **Dziewięć wierszy `[DANE TESTOWE]` nadal żyje na produkcji** (`20261221103000`, oznaczone przez `20261221110000`). Migracja sprzątająca nigdy nie powstała — `delete` istnieje wyłącznie jako komentarz, czyli dokładnie antywzorzec opisany w L-03. Poza zakresem Fazy 1, do zaadresowania osobno.
