# Badanie 2/3 — pokrycie testami ścieżki zapisu zgłoszenia

> Podagent badawczy 2 z 3, zmiana `submission-flow-analysis`. Tylko odczyt.
> Data: 2026-12-23. Stan repo: `main`, commit `fe364de`.

Dokument rozdziela trzy rzeczy i nie miesza ich w żadnym akapicie:
**DOWÓD** (co jest w plikach), **INTERPRETACJA** (co z tego wynika),
**BIAŁA PLAMA** (czego to badanie nie ustaliło).

---

## 0. Inwentarz warstw — DOWÓD

| Warstwa | Pliki | Liczba przypadków | Czy dotyka ścieżki zgłoszenia |
|---|---|---|---|
| unit (Vitest) | `src/lib/*.test.ts` — 8 plików | 68 bloków `it`, 102 przypadki po rozwinięciu `it.each` | pośrednio: czyste funkcje, zero wywołań HTTP i zero wywołań bazy |
| e2e (Playwright) | `tests/e2e/*.spec.ts` — 8 plików | 19 `test(...)` + 1 `setup(...)` w `auth.setup.ts:26` = 20 | bezpośrednio: build produkcyjny + prawdziwa baza |
| smoke | `scripts/smoke.mjs` | 8 kroków | **nie** — wyłącznie ścieżka auth |

Rozkład `it` w unitach (zliczone, nie oszacowane):
`categories.test.ts` 4, `email.test.ts` 12, `form-errors.test.ts` 9,
`handling-note.test.ts` 7, `logging.test.ts` 12, `profanity.test.ts` 5,
`submission-filters.test.ts` 16, `utils.test.ts` 3.

Rozkład `test(` w e2e: `confirmation.spec.ts` 3, `handling-note.spec.ts` 8,
`submission-request.spec.ts` 2, `unconfirmed-retention.spec.ts` 2,
`submission-anonymous.spec.ts` 1, `submission-authenticated.spec.ts` 1,
`unconfirmed-stays-private.spec.ts` 1, `dashboard-home-link.spec.ts` 1.

**[STRUKTURALNE] `scripts/smoke.mjs` nie zawiera żadnego żądania do
`/zgloszenie`, `/api/submissions` ani `/api/submissions/confirm`** — wszystkie
8 kroków (`scripts/smoke.mjs:38-59`) celują w `/`, `/dashboard` i
`/api/auth/*`. Smoke nie jest warstwą pokrycia tej ścieżki w żadnym punkcie.

**[STRUKTURALNE] Konfiguracja Vitest (`vitest.config.ts:43`) ma
`include: ["src/**/*.{test,spec}.{ts,tsx}"]`, a żaden plik w `src/pages/` nie
ma kolokowanego pliku `*.test.ts`** — zero testów jednostkowych obejmuje
jakikolwiek endpoint API ani stronę `.astro`. `src/pages/` zawiera 22 pliki,
0 z nich ma sąsiada `*.test.ts`.

**[STRUKTURALNE] `vitest.config.ts:12-33` stubuje `astro:env/server`
wartościami `undefined`**, więc `createClient()` w kontekście Vitest zawsze
zwraca `null` (`src/lib/supabase.ts:7-18`). To jest przyczyna, dla której
warstwa integracyjna nie powstała jako osobny runner (`test-plan.md:142-147`)
— decyzja świadoma, nie luka.

---

## 1. Tabela: krok ścieżki → test → co asercjonuje → werdykt

Werdykty: **POKRYTE** (test padnie, gdy krok się zepsuje) /
**DOTKNIĘTE** (test przechodzi przez krok, ale nie padnie na jego awarii) /
**BRAK**.

### 1a. Formularz i wejście

| # | Krok | Test (`path:line`) | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 1 | render `/zgloszenie`, lokatory pól | `tests/e2e/submission-anonymous.spec.ts:26-30` „anonimowe zgloszenie dociera do strony z tokenem" | `getByLabel(/adres e-mail/i)`, `/rodzaj sprawy/i`, `/treść zgłoszenia/i` dają się wypełnić | POKRYTE (dla trzech pól; `full_name`, `is_urgent` — zob. #3) |
| 2 | banner błędu na `/zgloszenie` (`?error=`) | `src/lib/form-errors.test.ts:88-99` „znany kod %s ma komunikat po polsku" (25 kodów) | każdy kod ma niepusty komunikat; nieznany → `null` (`:53-86`) | POKRYTE na poziomie **mapowania**; BRAK na poziomie strony — żaden test nie wchodzi na `/zgloszenie?error=…` i nie sprawdza, że ramka się renderuje |
| 3 | `is_urgent` w ładunku | — | — | **BRAK**. [STRUKTURALNE] Ciąg `is_urgent` nie występuje w żadnym pliku pod `tests/`. Pole przechodzi przez `z.unknown().transform(v => v === "on")` (`src/pages/api/submissions.ts:32`) i nikt nie sprawdza, że „pilne" zaznaczone w formularzu daje `true` w bazie |

### 1b. `POST /api/submissions` — walidacja zod

| # | Krok / gałąź | Test | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 4 | parsowanie happy path | `tests/e2e/submission-request.spec.ts:48-62` „zgloszenie BEZ klucza full_name zostaje zapisane"; `:64-79` „z pustym full_name" | `status === 302`, `location` zawiera `/zgloszenie/wyslane`, token niepusty | POKRYTE (to jest regresja L-02, `.nullish()` vs `.optional()`) |
| 5 | `!parsed.success` → `backToForm` (`submissions.ts:78-80`) | — | — | **BRAK** |
| 6 | `submissionErrorCode()` — 6 gałęzi `switch` (`submissions.ts:45-60`): email / full_name / category_id / message `too_big` / message `too_small` / `default` | — | — | **BRAK**. [STRUKTURALNE] Ciąg `error=submission_` nie występuje w `tests/` ani `scripts/` (0 trafień). Mapowanie `issue.path[0]` → `FormErrorCode` nie jest sprawdzone przez nic — `form-errors.test.ts` dowodzi tylko, że kod **docelowy** ma komunikat, nie że endpoint wybiera właściwy kod |

### 1c. Klient bazy i filtr treści

| # | Krok / gałąź | Test | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 7 | `createClient()` → `null` → `serviceUnavailable()` (`submissions.ts:82-89`) | — | — | **BRAK** |
| 8 | `containsProfanity()` — słownik i normalizacja | `src/lib/profanity.test.ts:5-37` (5 przypadków: 2× przepuszcza, 2× wykrywa, 1× granica słowa) | wartość logiczna funkcji | POKRYTE **na poziomie funkcji** |
| 9 | gałąź odrzucenia w prawdziwej ścieżce: `rejectionEmail()` + `send()` + redirect `/zgloszenie/odrzucone` (`submissions.ts:95-106`) | — | — | **BRAK**. [STRUKTURALNE] `containsProfanity` ma w `src/` dokładnie **dwa** miejsca wywołania poza własną definicją: `src/lib/profanity.test.ts` (6 wywołań bezpośrednich) i `src/pages/api/submissions.ts:95`. Żaden test nie przechodzi przez to drugie. Ciąg `odrzucone` nie występuje w `tests/`. Co więcej `tests/e2e/fixtures.ts:12-14` **celowo** dobiera treść tak, żeby filtr nie zadziałał |
| 10 | strona `/zgloszenie/odrzucone`, warunek `mailSent` (`odrzucone.astro:7,17`) | — | — | **BRAK** |

### 1d. Zapis do `public.submissions`

| # | Krok / gałąź | Test | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 11 | insert jako rola `anon` (polityka `anon_insert_submissions`, `20261217090000:81-83`) | `tests/e2e/submission-anonymous.spec.ts:25-43` | po `waitForURL(/\/zgloszenie\/wyslane/)` token jest niepusty i ma kształt UUID (`:36-38`); nagłówek „Zgłoszenie zapisane" widoczny (`:42`) | **POKRYTE**. Test jawnie odrzuca sesję (`:23`), więc rola bazodanowa jest naprawdę `anon` |
| 12 | insert jako rola `authenticated` (polityka z `20261221170000`) | `tests/e2e/submission-authenticated.spec.ts:24-52` | najpierw dowodzi, że ciasteczko `sb-*` istnieje (`:28-30`) — bez tego test byłby nieodróżnialny od #11 — potem to samo co wyżej | **POKRYTE**. Odtworzenie regresji produkcyjnej z 2026-12-21 |
| 13 | `with check (status = 'pending_confirmation')` — sprzężenie z `default` kolumny | `submission-anonymous.spec.ts` (jak #11) | pośrednio: zmiana `default` statusu złamałaby `with check` i zapis by padł | DOTKNIĘTE → w praktyce POKRYTE, ale **tylko jako skutek uboczny**; żadna asercja tego nie nazywa. Komentarz `:12-14` sam to przyznaje („to sprzężenie nie ma dziś innej straży") |
| 14 | `access_token` = `crypto.randomUUID()` po stronie aplikacji | `submission-anonymous.spec.ts:38` regex UUID | kształt tokenu w adresie | POKRYTE (kształt). BRAK: nikt nie sprawdza, że token w adresie == token w wierszu — choć `readConfirmationCode(env, token)` w `confirmation.spec.ts:80` pośrednio tego dowodzi |
| 15 | `confirmation_code` = `generateCode()` — 6 cyfr, `padStart` (`submissions.ts:63-65`) | pośrednio `tests/e2e/confirmation.spec.ts:104,108` | że kod z bazy przechodzi przez `regex(/^\d{6}$/)` w `confirm.ts:17` | DOTKNIĘTE. Gałąź wymagająca `padStart` (wynik `% 1_000_000` < 100000) jest trafiana losowo, ~10% przebiegów. Brak testu deterministycznego |
| 16 | `code_expires_at` = `now + 30 min` (`submissions.ts:123`) | pośrednio `tests/e2e/confirmation.spec.ts:77-99` | że kod **działa** zaraz po zapisie i **nie działa** po przesunięciu daty | DOTKNIĘTE. Sam TTL=30 min nie jest asercjonowany nigdzie; test przesuwa datę w bazie, nie czyta jej |

### 1e. Gałęzie błędu zapisu

| # | Krok / gałąź | Test | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 17 | `logFailure("submission","insert_failed", …)` (`submissions.ts:130-134`) | `src/lib/logging.test.ts:24-33` (kształt wpisu), `:86-98` (9 pól zakazanych), `:133-171` (`errorFields`) | że **moduł logujący** maskuje treść i oddaje `code`/`message` | POKRYTE na poziomie modułu; BRAK na poziomie wywołania — nikt nie sprawdza, że ta gałąź w ogóle loguje |
| 18 | rozpoznanie limitu: `code === "P0001" && message.includes("daily_submission_limit_reached")` (`submissions.ts:141-145`) | — | — | **BRAK** |
| 19 | wyzwalacz SQL `enforce_daily_submission_limit` (`20261217122000:12-39`) — próg `>= 3`, okno `interval '1 day'`, grupowanie po `email` | — | — | **BRAK**. [STRUKTURALNE] Ciągi `daily_limit`, `P0001` i `daily_submission_limit_reached` nie występują w żadnym pliku pod `tests/`. Jedyne wystąpienie „limitu dobowego" w testach to komentarz `tests/e2e/fixtures.ts:7-10` wyjaśniający, dlaczego każdy test **unika** tego triggera przez `uniqueEmail` (`:25-27`) |
| 20 | `return serviceUnavailable()` po nierozpoznanym błędzie zapisu (`submissions.ts:148`) | — | — | **BRAK** |

### 1f. E-mail z kodem

| # | Krok / gałąź | Test | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 21 | `confirmationEmail()` — treść, kod, oba adresy (`email.ts:171-205`) | — | — | **BRAK**. [STRUKTURALNE] `src/lib/email.test.ts:2` importuje z `./email` dokładnie dwie rzeczy: `emailFailureMessage` i `odczytajCialo`. Ani `confirmationEmail`, ani `rejectionEmail`, ani `send` nie są w nim wywołane ani razu |
| 22 | `send()` — gałąź `!BREVO_API_KEY` → `not_configured` (`email.ts:89-91`) | — (pośrednio: w testach Brevo wyłączone, `test-plan.md:168`) | nic | DOTKNIĘTE. Każdy przebieg e2e przechodzi tą gałęzią, ale żadna asercja jej nie dotyczy |
| 23 | `send()` — `catch` wokół `fetch` → `network_error` (`email.ts:109-115`) | — | — | **BRAK** |
| 24 | `send()` — `!response.ok` → `send_failed` (`email.ts:117-122`) | — | — | **BRAK** |
| 25 | `odczytajCialo()` — zerwany strumień | `src/lib/email.test.ts:89-113` (3 przypadki: sukces, odrzucona obietnica, wyjątek synchroniczny) | że nie wypuszcza wyjątku i degraduje `detail` | **POKRYTE**. Asercjonuje zachowanie fail-soft, nie kształt |
| 26 | `mailParam` — `result.ok ? "" : "&mail="+reason` (`submissions.ts:167`) | — | — | **BRAK**. Patrz §3(b) |
| 27 | `emailFailureMessage()` — mapowanie kodu na komunikat | `src/lib/email.test.ts:11-80` (12 bloków `it`, w tym `it.each` na 3 kodach) | `null` dla braku/pustego; niepusty tekst dla 3 kodów; `toString`/`constructor` z prototypu nie przechodzą; obcy tekst nie trafia na ekran | **POKRYTE** |
| 28 | strona `/zgloszenie/wyslane` — ramka awarii vs treść sukcesu (`wyslane.astro:20-40`) | `submission-anonymous.spec.ts:42` — tylko nagłówek „Zgłoszenie zapisane" | nagłówek, który renderuje się w **obu** gałęziach | **DOTKNIĘTE**. Nagłówek leży poza warunkiem `{mailFailure ? … : …}`, więc asercja przechodzi niezależnie od wybranej gałęzi |

### 1g. `POST /api/submissions/confirm`

| # | Krok / gałąź | Test | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 29 | walidacja `code` → `confirm_code_invalid` (`confirm.ts:38-42`) | — | — | **BRAK** ([STRUKTURALNE] ciąg `confirm_code_invalid` nie występuje w `tests/`). `confirmation.spec.ts:70` wysyła `"000000"` — poprawny format, więc trafia w `invalid_code` z SQL, nie w walidację |
| 30 | walidacja `token` → `confirm_token_invalid` | — | — | **BRAK** |
| 31 | `backTo` dla `token` nie będącego stringiem → `/zgloszenie` (`confirm.ts:36`) | — | — | **BRAK** |
| 32 | `createClient()` → `null` → 503 (`confirm.ts:44-49`) | — | — | **BRAK** |
| 33 | `result.error` → `logFailure("confirm","rpc_failed")` + 503 (`confirm.ts:57-60`) | — | — | **BRAK** |
| 34 | `!result.data` → `rpc_contract_broken` + 503 (`confirm.ts:62-68`) | — | — | **BRAK** |
| 35 | **nieznany kod z RPC** → `logFailure("confirm","rpc_unknown_code")` + `error=confirm_failed` (`confirm.ts:70-83`) | — | — | **BRAK**. [STRUKTURALNE] Ciągi `rpc_unknown_code`, `rpc_contract_broken` i `confirm_failed` nie występują w żadnym pliku pod `tests/`. To fail-closed istniejący właśnie na wypadek rozjazdu SQL↔TS — bez żadnej straży |
| 36 | `logSuccess("confirm","confirmed")` (`confirm.ts:87`) | — | — | BRAK (pośrednio: `logging.test.ts:58-70` dowodzi, że `logSuccess` idzie na `console.log`) |
| 37 | redirect `/zgloszenie/status/<token>?potwierdzone=1` | `tests/e2e/confirmation.spec.ts:109` | `location` zawiera `potwierdzone=1` | POKRYTE |

### 1h. Funkcja SQL `confirm_submission` (`20261217160000:20-57`)

| # | Gałąź | Test | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 38 | `not found` → `'not_found'` (`:31-33`) | — | — | **BRAK**. [STRUKTURALNE] Jedyne wystąpienie `not_found` pod `tests/` to komentarz `tests/e2e/confirmation.spec.ts:9`; żadna asercja go nie używa. Żaden test nie POST-uje poprawnego UUID-a, którego nie ma w tabeli |
| 39 | `status <> 'pending_confirmation'` → `'already_confirmed'` (`:35-37`) | `tests/e2e/confirmation.spec.ts:101-119` „poprawny kod przestawia status, a uzyty ponownie juz nie", `:116-118` | `error=already_confirmed` **oraz** status nadal „U księdza" | **POKRYTE** |
| 40 | `code_expires_at < now()` → `'expired'` (`:39-41`) | `tests/e2e/confirmation.spec.ts:84-88` | po `setCodeExpiry(-60s)`: `error=expired` **oraz** status nadal „Czeka na potwierdzenie" | **POKRYTE** |
| 41 | `code_expires_at is null` → `'expired'` (fail-closed) | `tests/e2e/confirmation.spec.ts:94-98` | po `setCodeExpiry(null)`: `error=expired` + status bez zmian | **POKRYTE** — asercjonuje regułę, której nie da się wywołać przez UI |
| 42 | `confirmation_code is distinct from code` → `'invalid_code'` (`:43-45`) | `tests/e2e/confirmation.spec.ts:63-75`, 3 próby w pętli | `error=invalid_code` przy każdej próbie + status bez zmian po trzeciej | **POKRYTE** |
| 43 | `update … status='submitted', confirmation_code=null, code_expires_at=null` (`:49-53`) | `tests/e2e/confirmation.spec.ts:110` | status zmienił się na „U księdza" | **POKRYTE** dla `status`. Wyzerowanie `confirmation_code`/`code_expires_at` — **DOTKNIĘTE**, zob. §3(d) |
| 44 | `grant execute … to anon, authenticated` (`:60`) | `confirmation.spec.ts` biegnie bez sesji (`:24`) | pośrednio: odebranie grantu dla `anon` dałoby `result.error` → 503 → `location === undefined` → test padnie | DOTKNIĘTE → w praktyce POKRYTE, bez nazwanej asercji |

### 1i. Strona statusu `/zgloszenie/status/[token]` + `submission_status`

| # | Krok / gałąź | Test | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 45 | render statusu `pending_confirmation` | `confirmation.spec.ts:74,88,98,106` przez `statusLabel()` (`:58-61`, czyta `body.innerText()`) | tekst zawiera „czeka na potwierdzenie" | **POKRYTE** |
| 46 | render statusu `submitted` | `confirmation.spec.ts:110,118` | tekst zawiera „u księdza" | **POKRYTE** |
| 47 | render statusu `handled` | — | — | **BRAK**. [STRUKTURALNE] Regex `/obs[lł]u[zż]one/i` w `handling-note.spec.ts` dotyczy przycisku w panelu księdza, nie strony statusu. `statusCopy.handled` (`[token].astro:87-91`) nie jest renderowane w żadnym teście |
| 48 | bariera prywatności strony statusu | `tests/e2e/handling-note.spec.ts:227-262` „1.14 strona statusu parafianina nie pokazuje notatki" — asercja na **całym** `body.innerText()` | notatka księdza nie przecieka | **POKRYTE** dla notatki. **BRAK** dla `message`, `email`, `full_name`: żaden test nie sprawdza, że treść zgłoszenia nie wychodzi stroną statusu. Antywzorzec z `test-plan.md:66` jest uniknięty (asercja stoi na całym body), ale obejmuje jedno z czterech wrażliwych pól |
| 49 | zły format tokenu → cichy 404 bez logu (`[token].astro:22-23,30-32,56-61`) | — | — | **BRAK** |
| 50 | `result.error` → `logFailure("status","rpc_failed")` + 503 + `Cache-Control: no-store` (`[token].astro:44-48,63-68`) | — | — | **BRAK** |
| 51 | `rows.length === 0` → 404 (poprawny UUID, brak wiersza) | — | — | **BRAK**. Istotne: po wdrożeniu retencji **to jest ekran, który zobaczy parafianin po 12 h**; tekst `[token].astro:118-123` napisano dziś specjalnie pod ten przypadek i nic go nie sprawdza |
| 52 | `submission_status` nie zwraca `message`/`email`/`full_name` (`20261217121000:20-32`) | pośrednio `handling-note.spec.ts:1.14` | j.w. | DOTKNIĘTE |

### 1j. Retencja (dodana dziś)

| # | Krok / gałąź | Test | Co asercjonuje | Werdykt |
|---|---|---|---|---|
| 53 | `purge_unconfirmed_submissions()` kasuje `pending_confirmation` starsze niż 12 h | `tests/e2e/unconfirmed-retention.spec.ts:89-150` „czyszczenie usuwa stare niepotwierdzone zgloszenia i zostawia reszte", wiersz A `:143` | `readSubmissionStatus(tokenA)` odrzuca z `/brak zgloszenia/` | **POKRYTE** (z zastrzeżeniem §3(e)) |
| 54 | warunek wieku — nie kasuje świeżych | `:145-147`, wiersz B (1 h) | status nadal `pending_confirmation` | **POKRYTE** |
| 55 | warunek statusu — nie kasuje `submitted` | `:148`, wiersz C | status nadal `submitted`, i to po **prawdziwym** potwierdzeniu kodem (`:107-112`), nie po podmianie w bazie | **POKRYTE** |
| 56 | warunek statusu — nie kasuje `handled` | `:149`, wiersz D | status nadal `handled` (zasiany przez `setSubmissionStatus`, `:121`) | **POKRYTE** |
| 57 | próg liczony od `created_at`, nie od `code_expires_at` | `:129-132` (`setSubmissionCreatedAt`) | pośrednio: test manipuluje wyłącznie `created_at` i oczekuje skutku | **POKRYTE** |
| 58 | brak `grant` dla `anon`/`authenticated`/`service_role` (`20261223090000:62,72`) | `tests/e2e/unconfirmed-retention.spec.ts:152-178` „funkcja czyszczaca nie jest wywolywalna przez role aplikacji" | `has_function_privilege(role, …, 'execute')` **ściśle** `false` dla trzech ról; `undefined` też jest porażką (`:174-176`) | **POKRYTE**. Wzorcowa asercja na uprawnieniu |
| 59 | dokładna granica 12 h (11:59 vs 12:01) | — (test używa 13 h i 1 h) | — | **BRAK**. Skutek pomyłki o minutę znikomy |
| 60 | funkcja zwraca licznik skasowanych wierszy (`get diagnostics`) | — | — | **BRAK, świadomie**: `:134-139` tłumaczy, że licznik jest niedeterministyczny. Decyzja udokumentowana |
| 61 | **harmonogram `pg_cron`** — że zadanie `purge-unconfirmed-submissions` istnieje, biegnie i biegnie co godzinę (`20261223091000:44-66`) | — | — | **BRAK**. [STRUKTURALNE] Ciągi `pg_cron`, `cron.job`, `cron.schedule` i `jobname` nie występują w żadnym teście; jedyne trafienie na `cron` pod `tests/` to komentarz `unconfirmed-retention.spec.ts:137`. Nic nie sprawdza, że `create extension` się powiódł ani że `cron.schedule` założył dokładnie jeden wpis — mimo że sama migracja (`:16-21`) nazywa cichą awarię harmonogramu jako główne ryzyko tej zmiany |
| 62 | retencja kasuje **treść**, nie tylko widoczność | `:143` (wiersz nie istnieje) | brak wiersza ⇒ brak treści | POKRYTE (wynika logicznie) |

---

## 2. Gałęzie bez pokrycia — uszeregowane po skutku produkcyjnym

Kryterium porządku: **co się stanie z parafianinem i jego sprawą**, gdy gałąź
przestanie działać, oraz **jak długo nikt tego nie zauważy**.

| Ranga | Gałąź bez pokrycia | Co się dzieje na produkcji | Jak szybko ktoś zauważy |
|---|---|---|---|
| 1 | **Wyzwalacz limitu dobowego** (#19) + rozpoznanie `P0001` (#18) | Dwa kierunki awarii, oba ciche. Trigger zbyt luźny ⇒ zalew zgłoszeń (ryzyko #5). Trigger zbyt ciasny albo zepsute rozpoznanie ⇒ **parafianin z prawdziwą sprawą dostaje 503 „Chwilowa przerwa" zamiast informacji o limicie** — dokładnie to, czego zabrania `http-errors.ts:10-14` | Nigdy, dopóki ktoś nie zgłosi. Oba kierunki wyglądają w metrykach jak normalny dzień |
| 2 | **Harmonogram retencji `pg_cron`** (#61) | Funkcja jest, test na nią zielony, a dane **nie są kasowane**, bo zadanie się nie założyło. Stan nieodróżnialny od sprzed zmiany. Skutek: pełna treść prywatnej sprawy + nazwisko + adres leżą bezterminowo w wierszu, którego nikt nigdy nie przejrzy (ksiądz go nie widzi od F-02) | Nigdy. `cron.job_run_details` nikt nie obserwuje — cytat z samej migracji |
| 3 | **Gałąź odrzucenia przez filtr treści** (#9, #10) | Zmiana w `submissions.ts:95-106` ⇒ albo obraźliwa treść **ląduje w bazie i u księdza**, albo niewinny parafianin trafia na `/zgloszenie/odrzucone`. Ryzyko #6. `profanity.test.ts` pozostaje zielony w obu przypadkach, bo testuje funkcję, nie ścieżkę | Ksiądz zobaczy pierwszy wariant; drugiego nie zobaczy nikt |
| 4 | **`rpc_unknown_code` / `rpc_contract_broken`** (#34, #35) | Fail-closed na rozjazd SQL↔TS. Dopisanie nowego kodu w `confirm_submission` bez dopisania go do `RPC_ERROR_CODES` ⇒ parafianin dostaje „Nie udało się potwierdzić. Spróbuj ponownie." i **pętli się w nieskończoność**, bo ponowienie da to samo | Log `rpc_unknown_code` — jeśli ktoś go czyta. Alert nie, bo to 302, nie 5xx |
| 5 | **404 strony statusu dla nieistniejącego tokenu** (#51) | Po wdrożeniu retencji to **główny ekran powrotu** dla parafianina, który nie zdążył potwierdzić. Awaria ⇒ 503 zamiast wyjaśnienia albo wyjątek | Przez skargę, i dopiero gdy ktoś straci sprawę |
| 6 | **`not_found` z `confirm_submission`** (#38) | Obcięty link albo link do zgłoszenia skasowanego przez retencję. Po dzisiejszej zmianie ta gałąź **stała się częstsza niż przed nią** — a nadal jedyna nietestowana z czterech gałęzi tej funkcji | Przez skargę |
| 7 | **Mapowanie błędów walidacji** (#5, #6) | Parafianin dostaje złą poradę: „Wybierz rodzaj sprawy z listy" zamiast „To nie wygląda na poprawny adres e-mail". L-02 pokazała, że ta ścieżka potrafi się wywrócić i że żadna bramka statyczna tego nie łapie | Przez skargę; wygląda na błąd użytkownika |
| 8 | **Trzy gałęzie `send()`** (#22–#24) + `mailParam` (#26) | Parafianin ląduje na „Zgłoszenie zapisane", czeka na e-mail, który nie przyjdzie, **bez ramki ostrzegawczej**. Po 12 h zgłoszenie znika razem z treścią. Pełna strata sprawy, w ciszy | Nigdy — `logWarning`/`logFailure` idą do Workers Logs bez alertu |
| 9 | **Wszystkie pięć wywołań `serviceUnavailable()`** (#7, #20, #32, #33, #50) | 503 to jedyny alert, jaki platforma daje bez pracy (`http-errors.ts:5-8`). Powrót którejkolwiek gałęzi do 302 ⇒ alert znów płaski podczas pełnej awarii | Nigdy |
| 10 | **`is_urgent`** (#3) | „Pilne" nie dociera do księdza albo dociera zawsze. Ryzyko #5 (throttle „pilne") stoi na tym polu | Ksiądz zauważy, jeśli porówna |
| 11 | **`confirmationEmail()` / `rejectionEmail()`** (#21) | E-mail bez kodu, z pustym linkiem albo z `undefined` w adresie. `confirmUrl`/`statusUrl` składane z `context.url.origin` — zły origin na Cloudflare daje link prowadzący donikąd | Przez skargę |
| 12 | Zerowanie `confirmation_code` po potwierdzeniu (#43, część) | Zużyty kod zostaje w bazie. Dostępu nie daje (straż na statusie działa), ale to dodatkowy sekret do wycieknięcia — dokładnie powód zerowania kolumny (`20261217160000:47-48`) | Nigdy |
| 13 | Granica 12 h co do minuty (#59), `padStart` w `generateCode()` (#15) | Skutek znikomy albo czysto losowy | — |

**Uwaga do rangi 9.** Komentarz `src/lib/http-errors.ts:14` twierdzi: „Na tym
kształcie stoi sześć testów e2e i ich zadaniem jest się NIE zmienić".
[STRUKTURALNE] **Twierdzenie nie znajduje potwierdzenia w plikach**: ciąg `503`
nie występuje w `tests/` ani razu, `src/lib/http-errors.ts` nie ma kolokowanego
pliku `*.test.ts`, a dwa trafienia na `503` w `src/lib/logging.test.ts:142-143`
dotyczą pola `status` w obiekcie błędu GoTrue, nie kodu odpowiedzi HTTP.
Testy e2e stoją na **celach przekierowania**, a 503 odróżniają od 302 tylko
pośrednio (brak nagłówka `location` wywraca `toContain`).

---

## 3. Testy, które *wyglądają* na pokrycie — INTERPRETACJA

**(a) Asercja na redirect bez sprawdzenia skutku — NIE występuje.**
Przejrzałem wszystkie asercje na `location` w `tests/e2e/`. Każda jest
sparowana z odczytem skutku: `submission-request.spec.ts:61` czyta token
z adresu, `confirmation.spec.ts:71,86,95,109,117` **zawsze** dokłada
`statusLabel()`, `unconfirmed-stays-private.spec.ts:109-113` dokłada
`readSubmissionStatus`. To przestrzeganie wzorca z `test-plan.md:166-167`
i należy to odnotować jako **mocną stronę**, nie lukę.

**(b) Asercja tolerancyjna: `toContain("/zgloszenie/wyslane")`.**
`submission-request.spec.ts:60,77` oraz `waitForURL(/\/zgloszenie\/wyslane/)`
w pięciu plikach przechodzą **niezależnie od tego, czy adres niesie
`&mail=send_failed`**. Endpoint dokleja ten parametr przy każdej awarii kanału
(`submissions.ts:167`). Ponieważ w testach Brevo jest wyłączone, **każdy
przebieg e2e w rzeczywistości leci gałęzią `not_configured`** i nikt tego nie
widzi. Zgodne z `test-plan.md:168`, ale ze skutkiem ubocznym: gałąź sukcesu
`send()` nie wykonuje się w tym repo **nigdy**.

**(c) `submission-anonymous.spec.ts:42` — nagłówek poza warunkiem.**
`getByRole("heading", { name: /zgłoszenie zapisane/i })` renderuje się w obu
gałęziach `wyslane.astro` (nagłówek jest nad `{mailFailure ? … : …}`,
`wyslane.astro:17-20`). Asercja dowodzi, że strona się wyrenderowała — nie że
wybrała właściwą gałąź.

**(d) `confirmation.spec.ts:112-118` — komentarz obiecuje więcej niż kod.**
Komentarz deklaruje, że test pada, „gdy padnie którykolwiek" z dwóch
mechanizmów jednorazowości kodu. Faktycznie straż `status <> 'pending_confirmation'`
(`20261217160000:35-37`) zwraca `already_confirmed` **przed** porównaniem kodu,
więc usunięcie `confirmation_code = null` z `update` nie zmieni wyniku testu.
Pokryty jest jeden mechanizm, nie dwa.

**(e) `unconfirmed-retention.spec.ts:143` — wyścig z własnym harmonogramem.**
Od dzisiejszej migracji `20261223091000` zadanie `0 * * * *` biegnie także na
bazie testowej. Asercja „wiersza A nie ma" byłaby zielona także wtedy, gdyby
`purge_unconfirmed_submissions()` było pustą funkcją — pod warunkiem, że
przebieg cron trafił w okno między `setSubmissionCreatedAt` a asercją. Okno
jest wąskie (sekundy), więc prawdopodobieństwo niskie, ale **test przestał być
deterministyczny dokładnie w dniu, w którym dodano harmonogram**. Komentarz
`:134-138` dostrzega ten mechanizm w kontekście licznika, lecz nie wyciąga
wniosku dla samej asercji.

---

## 4. Reguły żyjące wyłącznie w SQL — zestawienie

| Reguła | Plik | Poziom sprawdzenia | Werdykt |
|---|---|---|---|
| `confirm_submission` — 5 gałęzi | `20261217160000:20-57` | e2e przez prawdziwy endpoint + odczyt statusu przez publiczną stronę | 4/5 POKRYTE (`not_found` — BRAK) |
| `submission_status` — kształt zwrotki (bariera prywatności) | `20261217121000:20-32` | e2e, pośrednio | DOTKNIĘTE |
| `enforce_daily_submission_limit` — trigger | `20261217122000:12-39` | **żaden** | **BRAK** |
| `anon_insert_submissions` + `with check` | `20261217090000:81-83` | e2e, bez nazwanej asercji | POKRYTE skutkiem |
| `authenticated_insert_submissions` | `20261221170000` | e2e z dowodem na obecność ciasteczka | **POKRYTE** |
| `admin_select_submissions` (ukrycie `pending_confirmation`) | `20261222110000:33-35` | e2e przez sesję księdza, para „nie ma → jest" | **POKRYTE** |
| `admin_update_submissions` (`using … status <> 'pending_confirmation'`) | `20261222110000:40-43` | e2e przez `POST /api/submissions/handle` + odczyt statusu | **POKRYTE** |
| brak polityki `DELETE` dla jakiejkolwiek roli | `20261217090000:99` | **żaden** (udokumentowana decyzja produktowa) | BRAK |
| `purge_unconfirmed_submissions` — warunki i zasięg | `20261223090000` | e2e, 4 wiersze + asercja na `has_function_privilege` | **POKRYTE** |
| `cron.schedule('purge-unconfirmed-submissions', …)` | `20261223091000:62-66` | **żaden** | **BRAK** |
| `create extension pg_cron` | `20261223091000:44` | **żaden** (jedyna bramka: `supabase db push`) | BRAK, świadomie — zob. §5 |

---

## 5. Co jest świadomą decyzją, a nie luką — DOWÓD

Z `context/foundation/test-plan.md` §7 i §6.6 oraz z komentarzy w kodzie:

1. **Wygląd, układ, dark mode, responsywność** (`test-plan.md:197`) — nie testujemy.
2. **Treści statyczne** (`:198`) — nie testujemy.
3. **Dostępność** (`:199`) — poza zakresem.
4. **Dostarczenie e-maila** (`:168`) — w testach Brevo wyłączone; asercja stoi
   na ścieżce zapisu, nie na wiadomości. Wyjaśnia #22–#24, **ale nie wyjaśnia
   #21** — `confirmationEmail()` to czysta funkcja, testowalna unitem bez
   żadnego dostawcy.
5. **Sprzątanie wierszy po testach** (`submission-authenticated.spec.ts:53-58`)
   — niemożliwe i celowo nieudawane, bo brak polityki DELETE.
6. **Licznik zwracany przez funkcję retencji** (`unconfirmed-retention.spec.ts:134-139`)
   — świadomie poza asercją, bo niedeterministyczny.
7. **Brak ograniczenia prób zgadywania kodu** (`test-plan.md:189`) — nazwane
   wprost jako niedokończone i jako kandydat do `--refresh` mapy ryzyk.
   `confirmation.spec.ts:66-68` **utrwala** ten brak zamiast udawać ochronę.
8. **Brak warstwy integracyjnej jako osobnego runnera** (`test-plan.md:142-147`)
   — jej rolę pełnią testy e2e na poziomie żądania.
9. **Etapy 2–4 rolloutu `not started`** (`test-plan.md:80-82`) — ryzyka #5 i #6
   mają **zaplanowane** pokrycie w fazie 3 „Domain rules on the database".

**Interpretacja.** Pozycje rangi 1, 3 i 10 z §2 (limit dobowy, filtr treści
w prawdziwej ścieżce, `is_urgent`/throttle) nie są zaniedbaniem — to
**zaplanowany etap 3, którego jeszcze nie zrobiono**. Natomiast pozycje
2, 4, 5, 8 i 9 (harmonogram cron, fail-closed w `confirm.ts`, 404 statusu,
gałęzie `send()`, 503) **nie mają przypisanego etapu w `test-plan.md` §3**
i nie figurują w §7 jako świadome wykluczenia. To są luki w ścisłym sensie.

---

## 6. Białe plamy — czego to badanie NIE ustaliło

1. **Nie uruchomiłem żadnego testu.** Werdykty opierają się na czytaniu kodu
   asercji, nie na obserwacji przebiegu. Nie wiem, czy wszystkie 20 testów e2e
   jest dziś zielonych ani ile trwa przebieg.
2. **Nie sprawdziłem pokrycia instrumentacyjnego** (`vitest --coverage`, `c8`).
   Liczb „ile procent linii" w tym dokumencie nie ma i być nie może.
3. **Nie zweryfikowałem, czy `pg_cron` faktycznie założył zadanie** na żadnej
   bazie — brak Dockera, tryb tylko do odczytu. Twierdzenie #61 dotyczy
   wyłącznie **braku testu**, nie stanu bazy.
4. **Nie przeanalizowałem `tests/e2e/db-client.ts` i `supabase-admin.ts`
   wiersz po wierszu** — tylko sygnatury używane przez specyfikacje. Możliwe,
   że któraś funkcja pomocnicza niesie dodatkowe asercje.
5. **Nie sprawdziłem `.github/workflows/ci.yml`**, więc twierdzenie
   `test-plan.md:125` („e2e jako bramka w CI, job `smoke`, 8 testów") pozostaje
   nieweryfikowane — i jest **niespójne z policzonymi 20 testami**. Kandydat
   do sprawdzenia przez agenta 1 lub 3.
6. **Nie oceniłem `handling-note.spec.ts` poza testem 1.14** — pozostałe 7
   testów dotyczy panelu księdza, czyli ścieżki poza zakresem tego pytania.
7. **Nie ustaliłem, czy `[TEST E2E]` w treści pozostaje wystarczającym
   znacznikiem** przy włączonej retencji: wiersze testowe `pending_confirmation`
   są teraz kasowane automatycznie po 12 h, co może zmieniać wnioski L-03.

---

## 7. Podsumowanie liczbowe — DOWÓD

Policzone kroki/gałęzie na ścieżce: **62**.

| Werdykt | Liczba | Udział |
|---|---|---|
| POKRYTE | 21 | 34% |
| DOTKNIĘTE | 10 | 16% |
| BRAK | 31 | 50% |

Rozkład „BRAK" według odcinka ścieżki:

- `POST /api/submissions` (walidacja + filtr + błędy zapisu): 9
- `POST /api/submissions/confirm` (infrastruktura i fail-closed): 7
- kanał e-mail: 6
- strona statusu: 4
- reguły SQL (limit dobowy, harmonogram): 3
- formularz: 2

**Interpretacja całości.** Pokrycie tej ścieżki jest **głębokie na szczęśliwej
drodze i na regułach SQL dotyczących potwierdzania, dostępu i retencji,
a płytkie wszędzie, gdzie coś idzie nie tak.** Zespół przetestował to, co da
się zepsuć cudzą zmianą w bazie — polityki, funkcje, granty — i zrobił to
dobrze: asercje stoją na skutku, nie na przekierowaniu, a `unconfirmed-retention`
i `confirmation` to wzorce warte powielania. Nie przetestował natomiast prawie
niczego, co odpala się przy awarii: ani jednej z pięciu ścieżek 503, ani jednej
z trzech gałęzi awarii e-maila, ani fail-closed na rozjazd kontraktu SQL↔TS.
Każda z tych gałęzi powstała **po audycie obserwowalności z 2026-12-22**, czyli
jako odpowiedź na realny incydent — i żadna nie dostała straży.

Dzisiejsza zmiana (retencja) pogłębia dwie z tych luk, nie tworząc ich:
`not_found` z `confirm_submission` (#38) i 404 strony statusu (#51) stały się
z gałęzi brzegowych gałęziami **normalnego przebiegu** dla każdego, kto nie
potwierdzi zgłoszenia w 12 godzin.
