# Evidence: reguły pilnowane przez kod

**Zakres.** Całe repozytorium, zgodnie z `context/domain/evidence/0-sources.md`
(wykluczone: `.claude/**`, `.agents/**`, `node_modules/`, `dist/`, `.astro/`,
pliki blokady, `public/**`). HEAD w chwili inwentaryzacji: `59a4b3f`
(drzewo robocze ma niezacommitowane zmiany wyłącznie w `context/**`).

**Przeszukane warstwy.** Dwadzieścia migracji `supabase/migrations/*.sql`
(czytane chronologicznie, stan wynikowy po nadpisaniach), `src/middleware.ts`,
osiem endpointów `src/pages/api/**`, czternaście stron `src/pages/**/*.astro`,
trzynaście modułów `src/lib/*.ts`, `src/types.ts`, `supabase/config.toml`,
`astro.config.mjs`, `wrangler.jsonc`, `.github/workflows/`.

**Wzorce wyszukiwania.** `not null`, `check`, `unique`, `references`, `policy`,
`grant`/`revoke`, `security definer`, `raise exception`, `create trigger`
w SQL; `z.object`/`safeParse`, `locals.user`, `redirect(`, `logFailure`,
`serviceUnavailable`, `.rpc(`, `required`/`maxlength`/`pattern` w TS/Astro;
`cron|scheduled|setInterval|pg_cron|queue` w całym repo.

**Czego nie objęto.** Nie czytałem dokumentów wymagań (zakaz metodologiczny).
Nie uruchamiałem migracji ani zapytań — stan bazy produkcyjnej jest `unknown`,
wnioskuję wyłącznie z treści migracji. Testy (`src/lib/*.test.ts`,
`tests/e2e/*`) traktuję jako kod weryfikujący, nie jako zabezpieczenie
produkcyjne, i nie liczę ich jako warstwy egzekwującej.

---

## Guarded rules

### A. Prywatność treści zgłoszenia

| reguła (moje słowa) | pilnowane w (warstwa: path:line) | ścieżki objęte | rygor | obsługa naruszenia |
|---|---|---|---|---|
| **A1 — inference:** użytkownik bez konta nigdy nie odczyta wiersza zgłoszenia, także własnego | polityka dostępu: **brak** polityki `SELECT` dla roli `anon` na `public.submissions`; `supabase/migrations/20261217090000_create_submissions.sql:76` (`alter table public.submissions enable row level security;`), komentarz-deklaracja w :85-86 („Brak polityki SELECT dla roli anon jest tu celowy i nie wolno go »naprawiać«") | każdy odczyt rolą `anon` (PostgREST, strona statusu, dowolne przyszłe zapytanie) | **hard (data)** | brak wierszy (RLS nie zwraca nic) |
| | granty: `supabase/migrations/20261217101500_grant_table_privileges.sql:15` — `grant insert on table public.submissions to anon;` (bez `select`) | jw. | **hard (data)** | `42501 permission denied` |
| **A2 — inference:** publiczny link statusu pokazuje stan sprawy, nigdy treści, adresu ani nazwiska | typ zwracany funkcji: `supabase/migrations/20261217121000_submission_access_token.sql:20` — `returns table (status text, created_at timestamptz, category_id text, is_urgent boolean)`; ciało :26-28 wybiera tylko te cztery kolumny | jedyna ścieżka odczytu dostępna anonimowo | **hard (data)** — kolumn nie ma w wyniku, nie da się ich wyprosić | n/d |
| | typ TS lustrzany: `src/types.ts:36-41` (`SubmissionStatusView`) | render strony statusu | hard (app) | błąd kompilacji |
| | konsument: `src/pages/zgloszenie/status/[token].astro:39-42` wywołuje wyłącznie `supabase.rpc("submission_status", { token })` | GET `/zgloszenie/status/:token` | hard (app) | n/d |
| **A3 — inference:** treść zgłoszenia, adres e-mail i nazwisko nie trafiają do logów | typ wejścia: `src/lib/logging.ts:31` — `LogContext = Record<string, string \| number \| boolean \| null \| undefined>` (bez obiektów i tablic, komentarz :27-29) | wszystkie wywołania `logFailure`/`logWarning`/`logSuccess` | hard (app) | błąd kompilacji |
| | lista kluczy zakazanych: `src/lib/logging.ts:41-65` (`"message"`, `"email"`, `"full_name"`, `"handling_note"`, `"token"`, `"code"`, `"password"`, …), dopasowanie przez `includes` w :97, podmiana na `<pominieto>` w :110 | jw. | **hard (app)** — jedno miejsce składania wpisu | silently corrects (wartość zastąpiona znacznikiem; komentarz :102-105 broni jawnego znacznika zamiast cichego usunięcia) |
| | pomijanie `details`/`hint` z błędu Postgresa: `src/lib/logging.ts:164-176` (`errorFields` przepisuje tylko `code`, `status`, `name`, `message`), uzasadnienie w komentarzu :79-82 i :161-163 | każdy log błędu bazy | hard (app) | n/d |
| | kanał e-mail nie loguje tematu ani treści: `src/lib/email.ts:49-54` (`logFailure` przyjmuje wyłącznie `reason` i `detail`) | wysyłka Brevo | hard (app) | n/d |
| **A4 — inference:** panel księdza nie pobiera `access_token`, czyli klucza do publicznej strony statusu | logika w punkcie wejścia: `src/pages/dashboard.astro:38` — jawna lista `SUBMISSION_COLUMNS` bez `access_token`, `confirmation_code`, `code_expires_at`; uzasadnienie :30-37 | GET `/dashboard` | **soft** — to wybór kolumn, nie ograniczenie; `grant select … to authenticated` (`20261217101500:16`) jest tabelowy, a polityka `admin_update_submissions` ogranicza wiersze, nie kolumny (`20261221130000_handling_note.sql:16-18` mówi to wprost) | n/d |
| | **ścieżka obejścia:** dowolne nowe zapytanie rolą zalogowanego administratora może dobrać `access_token` i `confirmation_code`; w repo nie ma `grant`ów kolumnowych (szukane `grant.*(` w `supabase/migrations/*.sql` — zero trafień) | | | |

### B. Uprawnienia księdza

| reguła | pilnowane w | ścieżki objęte | rygor | obsługa |
|---|---|---|---|---|
| **B1 — inference:** samo posiadanie konta nie daje dostępu do zgłoszeń; uprawnienie płynie z jawnej listy `public.parish_admins` | tabela: `supabase/migrations/20261217090000_create_submissions.sql:23-26` (`user_id uuid primary key references auth.users (id) on delete cascade`) | — | hard (data) | FK kaskadowo usuwa wpis razem z kontem |
| | funkcja: tamże :37-45 — `public.is_parish_admin()`, `security definer`, `set search_path = public` | — | hard (data) | zwraca `false` |
| | polityka SELECT (**stan wynikowy**): `supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:33-35` — `using (public.is_parish_admin() and status <> 'pending_confirmation')` (zastąpiła wersję z `20261217090000:90-92`) | każdy odczyt `submissions` rolą `authenticated` | **hard (data)** | zero wierszy |
| | polityka UPDATE (**stan wynikowy**): tamże :40-43 — `using (public.is_parish_admin() and status <> 'pending_confirmation') with check (public.is_parish_admin())` (zastąpiła `20261217090000:95-97`) | każdy zapis rolą `authenticated` | **hard (data)** | zero zmienionych wierszy, **bez błędu** (PostgREST filtruje po cichu — `src/pages/api/submissions/handle.ts:93-97`) |
| | `revoke execute … from public; grant execute … to authenticated` — `20261217090000:47-48` | wywołanie RPC `is_parish_admin` | hard (data) | `42501` |
| | prezentacja: `src/pages/dashboard.astro:65` (`supabase.rpc("is_parish_admin")`), :78 (`isAdmin = adminCheck.data === true`), :165-173 ramka „To konto nie ma uprawnień do zgłoszeń", :175 i :307 — cała lista i filtry renderowane tylko przy `isAdmin` | GET `/dashboard` | client-only (sam render) — dane i tak odsiewa RLS | n/d |
| **B2 — inference:** nikt nie usuwa zgłoszeń przez API | polityka dostępu: **brak** polityki `DELETE` dla jakiejkolwiek roli; deklaracja w komentarzu `20261217090000:99` („Usuwanie nie jest przewidziane dla żadnej roli — brak polityki DELETE"), potwierdzona w `20261222110000:30` | wszystkie ścieżki PostgREST | **hard (data)** | zero wierszy / `42501` |
| | **writer działający odwrotnie:** sześć migracji kasuje wiersze rolą uprzywilejowaną — `20261217120000:4-7`, `20261217140000:3`, `20261217150000:3`, `20261217170000:3`, `20261217180000:3`, `20261221160000:13-14` | ścieżka migracji, poza RLS | — | — |
| **B3 — inference:** `/dashboard` wymaga sesji | middleware: `src/middleware.ts:5` (`PROTECTED_ROUTES = ["/dashboard"]`), :80-84 przekierowanie na `/auth/signin` | GET `/dashboard` i wszystko pod nim | hard (app) | redirect 302 |
| | endpoint: `src/pages/api/submissions/handle.ts:51-53` — własne sprawdzenie `context.locals.user` | POST `/api/submissions/handle` | hard (app) | redirect 302 |
| | **luka zakresu:** `PROTECTED_ROUTES` nie obejmuje `/api/**`; `handle.ts` jest jedynym endpointem z własnym sprawdzeniem — pozostałe (`/api/submissions`, `/api/submissions/confirm`, `/api/auth/*`) są publiczne z założenia | | | |

### C. Cykl życia zgłoszenia

| reguła | pilnowane w | ścieżki objęte | rygor | obsługa |
|---|---|---|---|---|
| **C1 — inference:** zgłoszenie ma dokładnie trzy stany | ograniczenie w bazie: `20261217090000:62-63` — `constraint submissions_status_check check (status in ('pending_confirmation', 'submitted', 'handled'))` | każdy zapis | **hard (data)** | named error (`23514`) |
| | typ: `src/types.ts:9` — `SubmissionStatus = "pending_confirmation" \| "submitted" \| "handled"` | kod aplikacji | hard (app) | błąd kompilacji |
| **C2 — inference:** nowe zgłoszenie zawsze startuje jako niepotwierdzone | ograniczenie: `20261217090000:61` — `status text not null default 'pending_confirmation'` | każdy insert | hard (data) | n/d |
| | polityka `anon_insert_submissions`: tamże :81-83 — `with check (status = 'pending_confirmation')` | insert rolą `anon` | **hard (data)** | named error (odmowa polityki) |
| | polityka `authenticated_insert_submissions`: `20261221170000:37-39` — warunek identyczny | insert rolą `authenticated` | **hard (data)** | jw. |
| **C3 — inference:** przejście do stanu „u księdza" wymaga poprawnego, nieprzeterminowanego kodu z e-maila | funkcja `public.confirm_submission(token, code)`: `20261217160000:20-57`; kolejne bramki — `:31-33` brak wiersza → `'not_found'`, `:35-37` status inny niż `pending_confirmation` → `'already_confirmed'`, `:39-41` `code_expires_at is null or < now()` → `'expired'`, `:43-45` `confirmation_code is distinct from code` → `'invalid_code'`; dopiero `:49-53` ustawia `status = 'submitted'` i zeruje kod | jedyna ścieżka potwierdzania (`security definer`, grant dla `anon, authenticated` w :59-60) | **hard (data)** | zwraca kod tekstowy zamiast wyjątku (świadomie, komentarz :18-19) → warstwa aplikacji tłumaczy go na komunikat |
| | walidacja wejścia: `src/pages/api/submissions/confirm.ts:12-18` — `token: z.uuid()`, `code: /^\d{6}$/` | POST `/api/submissions/confirm` | hard (app) | redirect z kodem `confirm_code_invalid` / `confirm_token_invalid` |
| | biała lista kodów zwrotnych: tamże `:29` (`RPC_ERROR_CODES`), `:70-83` — kod nieznany jest logowany i zastępowany `confirm_failed` (fail closed) | jw. | hard (app) | logs and continues → generic error dla użytkownika |
| | UI: `src/pages/zgloszenie/potwierdz/[token].astro:34-37` — `required`, `pattern="[0-9]{6}"`, `maxlength="6"` | formularz | client-only (dublet) | komunikat przeglądarki |
| **C4 — inference:** kod potwierdzający jest jednorazowy | `20261217160000:50-52` — `set status = 'submitted', confirmation_code = null, code_expires_at = null` | potwierdzenie | hard (data) | n/d |
| **C5 — inference:** kod traci ważność po 30 minutach | wartość generowana w kodzie: `src/pages/api/submissions.ts:14` (`const CODE_TTL_MINUTES = 30;`), użyta w :123 (`code_expires_at: new Date(Date.now() + CODE_TTL_MINUTES * 60_000)`) | POST `/api/submissions` | **soft** — baza nie ma `default` ani `check` na `code_expires_at` (`20261217160000:10-12`: kolumna nullable, bez wartości domyślnej) | n/d |
| | sprawdzenie ważności: `20261217160000:39-41` | potwierdzenie | hard (data) | `'expired'` |
| | **ścieżka obejścia:** bezpośredni `INSERT` rolą `anon` (grant tabelowy, `20261217101500:15`) może ustawić dowolne `code_expires_at`, także `null` albo odległe w przyszłość — wtedy `:39` wpada w gałąź `'expired'` tylko dla `null`, a data w przyszłości przechodzi; `30` minut jest liczbą wyłącznie w TS, komentarz migracji `20261217160000:8-9` ją tylko opisuje |
| **C6 — inference:** ksiądz nie zamknie sprawy, której parafianin nie potwierdził | polityka UPDATE: `20261222110000:42` — `using (… and status <> 'pending_confirmation')` | POST `/api/submissions/handle` i każdy przyszły zapis | **hard (data)** | zero zmienionych wierszy, bez błędu |
| | wykrycie po stronie aplikacji: `src/pages/api/submissions/handle.ts:98` (`.select("id")`), :102 (`changedNothing`), :116-130 (log `update_changed_nothing` + redirect z kodem `handle_status_failed`) | jw. | hard (app) | logs and continues → komunikat w adresie |
| | brak odpowiednika w kodzie: `handle.ts:12-16` deklaruje wprost, że endpoint **nie powtarza** sprawdzenia stanu wyjściowego, bo robi to polityka | | | |
| **C7 — inference:** zapis samej notatki nie zamyka sprawy | logika w punkcie wejścia: `src/pages/api/submissions/handle.ts:84` (`const closing = form.get("action") === "handle";`), :89-91 (`changes` bez `status`, gdy nie zamykamy); komentarz :82-83 („Brak rozpoznanej akcji to zapis samej notatki: domyślna ścieżka ma być nieniszcząca") | POST `/api/submissions/handle` | hard (app) — baza nie zna tego rozróżnienia | n/d |
| | UI: `src/pages/dashboard.astro:368-387` — przycisk „Zapisz notatkę" stoi pierwszy (domyślny submit), „Oznacz jako obsłużone" renderuje się tylko przy `submission.status !== "handled"` (:378) | panel | client-only | przycisk ukryty |

### D. Treść zgłoszenia i limity

| reguła | pilnowane w | ścieżki objęte | rygor | obsługa |
|---|---|---|---|---|
| **D1 — inference:** adres e-mail jest wymagany, imię i nazwisko nie | ograniczenia: `20261217090000:54` (`email text not null`), `:55` (`full_name text` — nullable), `:64` (`check (length(btrim(email)) > 0)`) | każdy insert | **hard (data)** | named error (`23502`/`23514`) |
| | walidacja wejścia: `src/pages/api/submissions.ts:19-22` (`z.string().trim().pipe(z.email(...))`), `:25` (`full_name … .nullish()`), normalizacja pustej wartości na `null` w :117 | POST `/api/submissions` | hard (app) | redirect `submission_email_invalid` |
| | UI: `src/pages/zgloszenie.astro:37-40` (`type="email"`, `required`) | formularz | client-only (dublet) | komunikat przeglądarki |
| **D2 — inference:** treść sprawy jest wymagana i mieści się w 10–5000 znakach | ograniczenie: `20261217090000:58` (`message text not null`), `:65` (`check (length(btrim(message)) > 0)`) — baza pilnuje **wyłącznie niepustości** | każdy insert | hard (data), ale słabiej niż kod | named error |
| | walidacja: `src/pages/api/submissions.ts:27-31` — `.min(10)`, `.max(5000)` | POST `/api/submissions` | **soft** — 10 i 5000 nie ma odpowiednika w bazie | redirect `submission_message_too_short` / `_too_long` (rozróżnienie po `issue.code` w :56) |
| | UI: `src/pages/zgloszenie.astro:103-106` (`required`, `minlength="10"`, `maxlength="5000"`) | formularz | client-only | komunikat przeglądarki |
| | **ścieżka obejścia:** `INSERT` rolą `anon` prosto do PostgREST — grant tabelowy (`20261217101500:15`) i polityka (`20261217090000:81-83`) nie patrzą na długość; dowód, że taka droga działa, jest w repo: `supabase/migrations/20261221160000_cleanup_diagnostic_row.sql:2-4` opisuje wiersz powstały „przez bezposredni POST do PostgREST rola anon" |
| **D3 — inference:** rodzaj sprawy pochodzi z zamkniętej listy | walidacja: `src/pages/api/submissions.ts:26` — `z.enum(CATEGORY_IDS as [string, ...string[]])`; źródło listy `src/lib/categories.ts:91` (`CATEGORY_IDS` z `CATEGORY_GROUPS`) | POST `/api/submissions` | **soft** | redirect `submission_category_invalid` |
| | **brak odpowiednika w bazie:** `20261217090000:57` to samo `category_id text not null` — bez `check`, bez słownika, bez klucza obcego (szukane `category` w `supabase/migrations/*.sql`: tylko ta kolumna, indeksy i dane testowe) | | | |
| | filtr panelu: `src/lib/submission-filters.ts:82-84` (`parseCategory` przepuszcza tylko `CATEGORY_IDS`) | GET `/dashboard` | hard (app) | wartość nieznana → `null`, czyli brak zawężenia |
| **D4 — inference:** treść wulgarna nie trafia do bazy i nie dostaje kodu | logika w punkcie wejścia: `src/pages/api/submissions.ts:95-106` — `containsProfanity(parsed.data.message)` przed `insert`, wysyłka `rejectionEmail()` i redirect na `/zgloszenie/odrzucone` | POST `/api/submissions` | **soft** (jedna ścieżka zapisu, zero po stronie bazy) | brak zapisu — operacja kończy się przekierowaniem |
| | słownik: `src/lib/profanity.ts:15-34` (18 rdzeni), normalizacja :40-47, dopasowanie po lewej granicy słowa :53 | jw. | — | — |
| | świadome poluzowanie: `src/lib/profanity.ts:9-11` — „Fałszywe odrzucenie prawdziwej sprawy duszpasterskiej … jest znacznie gorsze niż przepuszczenie jednego wulgaryzmu" | | | |
| **D5 — inference:** jeden adres e-mail składa najwyżej 3 zgłoszenia na dobę | wyzwalacz: `supabase/migrations/20261217122000_daily_submission_limit.sql:12-33` — funkcja `enforce_daily_submission_limit()`, zliczanie `:21-24` (`where email = new.email and created_at >= now() - interval '1 day'`), `:26-29` `raise exception 'daily_submission_limit_reached' using errcode = 'P0001'`; podpięcie `:37-39` — `before insert … for each row` | **każda** ścieżka zapisu, także bezpośrednia | **hard (data)** | named error |
| | rozpoznanie po stronie aplikacji: `src/pages/api/submissions.ts:141-145` — `code === "P0001" && error.message.includes("daily_submission_limit_reached")` → `backToForm(… "submission_daily_limit")` | POST `/api/submissions` | hard (app) | redirect z kodem |
| | normalizacja klucza: `src/pages/api/submissions.ts:91` (`const email = parsed.data.email.toLowerCase();`) + `.trim()` w schemacie :20 | jw. | **soft** — wyzwalacz porównuje `new.email` dosłownie, więc tylko dyscyplina kodu sprowadza adresy do jednej postaci; indeks `20261217090000:73-74` też jest na surowej kolumnie | silently corrects (adres zapisany małymi literami) |
| | **ścieżka obejścia:** `INSERT` rolą `anon` z adresem `JAN@X.PL` liczy się jako inne źródło niż `jan@x.pl` (inference z `:23` — `where email = new.email`, bez `lower()`) |
| **D6 — inference:** notatka księdza mieści się w 500 znakach i ma jedną reprezentację braku (`null`) | stała: `src/lib/handling-note.ts:21` — `HANDLING_NOTE_MAX_LENGTH = 500` | — | — | — |
| | walidacja: `src/pages/api/submissions/handle.ts:22-30` — `z.string().max(HANDLING_NOTE_MAX_LENGTH).nullable()` | POST `/api/submissions/handle` | **soft** | redirect `handle_note_too_long` |
| | normalizacja: `src/lib/handling-note.ts:32-37` — wartość niebędąca stringiem, pusta i złożona z białych znaków schodzą do `null` | jw. | hard (app) — jedyne miejsce rozstrzygające `null` vs `""` | silently corrects (świadomie, L-02) |
| | **brak odpowiednika w bazie:** `supabase/migrations/20261221130000_handling_note.sql:19-20` — `add column if not exists handling_note text`, bez `check`; uzasadnienie wprost w :11-13 („Limit długości żyje w kodzie (zod + `maxlength`), nie w ograniczeniu `check`") | | | |
| | UI: `src/pages/dashboard.astro:363` — `maxlength={HANDLING_NOTE_MAX_LENGTH}` | panel | client-only | przycięcie bez komunikatu (komentarz :355 to odnotowuje) |

### E. Token dostępu i adresy

| reguła | pilnowane w | ścieżki objęte | rygor | obsługa |
|---|---|---|---|---|
| **E1 — inference:** każde zgłoszenie ma unikalny token dostępu | kolumna: `20261217121000:6-7` — `add column … access_token uuid not null default gen_random_uuid()`; indeks `:9-10` — `create unique index … on public.submissions (access_token)` | każdy insert | **hard (data)** | named error (`23505`) |
| | generowanie po stronie aplikacji: `src/pages/api/submissions.ts:112` (`crypto.randomUUID()`), uzasadnienie :110-111 (rola `anon` nie ma `SELECT`, więc wartości z bazy nie dałoby się odczytać) | POST `/api/submissions` | hard (app) | — |
| **E2 — inference:** źle sformatowany token nie dociera do bazy | walidacja wejścia: `src/pages/zgloszenie/status/[token].astro:22-23` — regex UUID na parametrze ścieżki przed RPC; `src/pages/api/submissions/confirm.ts:13` — `z.uuid()` | GET `/zgloszenie/status/:token`, POST `/api/submissions/confirm` | hard (app) na obu ścieżkach odczytu tokena | `404` bez logu (komentarz :31 — „normalny ruch botow") / redirect |
| **E3 — inference:** w adresie przekierowania stoi kod błędu, nigdy tekst od backendu | `src/lib/form-errors.ts:96-102` — `formErrorMessage` zwraca `null` dla kodu spoza słownika (fail closed, komentarz :13); konsumenci: `src/pages/dashboard.astro:108`, `src/pages/zgloszenie/potwierdz/[token].astro:6` | wszystkie strony czytające `?error=` | hard (app) | brak komunikatu zamiast cudzego tekstu |
| | odbudowa filtrów ze zwalidowanego stanu, nie z surowego pola: `src/pages/api/submissions/handle.ts:41-48` i :57-60 (`parseSubmissionFilters` → `buildSubmissionFilterQuery`), uzasadnienie w komentarzu :36-39 | POST `/api/submissions/handle` | hard (app) | wartość nieznana wypada |
| **E4 — inference:** formularz odzyskiwania hasła nie zdradza, czy konto istnieje | `src/pages/api/auth/forgot-password.ts:46-50` — zawsze `redirect("/auth/forgot-password?sent=1")`, niezależnie od wyniku `resetPasswordForEmail` | POST `/api/auth/forgot-password` | hard (app) | logs and continues (`logFailure("auth", "reset_email_failed", …)` w :43) |

### F. Widoczność niepotwierdzonych zgłoszeń w panelu

| reguła | pilnowane w | ścieżki objęte | rygor | obsługa |
|---|---|---|---|---|
| **F1 — inference:** zgłoszenie bez potwierdzenia kodem nie pokazuje się księdzu | polityka: `20261222110000:33-35` (SELECT) i `:40-43` (UPDATE) — oba `status <> 'pending_confirmation'`; migracja jawnie **zastępuje** polityki z `20261217090000:90-97` (`drop policy if exists` w :29 i :37) | każdy odczyt i zapis rolą `authenticated` | **hard (data)** | zero wierszy |
| | `with check` polityki UPDATE **nie** niesie tego warunku (`20261222110000:43` — samo `is_parish_admin()`), świadomie: komentarz :20-22 wyjaśnia, że inaczej zablokowałoby legalne `submitted -> handled` | | | |
| | lista filtrów bez tego statusu: `src/lib/submission-filters.ts:48` (`FilterableSubmissionStatus = Exclude<SubmissionStatus, "pending_confirmation">`), :50-56, parser :64-68 — ręcznie dopisany `pending_confirmation` w adresie daje `null`, czyli widok domyślny | GET `/dashboard` | hard (app) | wartość ignorowana |
| | `confirm_submission` działa dalej mimo tej polityki, bo jest `security definer` (`20261222110000:24-25`, definicja `20261217160000:23`) | | | |

---

## Soft and client-only rules

| reguła | rygor | ścieżka obejścia |
|---|---|---|
| D2 — długość treści 10–5000 | soft | bezpośredni `INSERT` rolą `anon`; w bazie tylko `check (length(btrim(message)) > 0)` (`20261217090000:65`). Że droga istnieje, potwierdza `20261221160000:2-4`. |
| D3 — zamknięta lista kategorii | soft | jw. — `category_id` to zwykły `text not null` (`20261217090000:57`), bez `check` i bez FK. |
| D4 — filtr wulgaryzmów | soft | jw. — `containsProfanity` stoi wyłącznie w `src/pages/api/submissions.ts:95`. |
| D5 — normalizacja adresu do małych liter przed zliczeniem limitu | soft | `enforce_daily_submission_limit` porównuje `new.email` dosłownie (`20261217122000:23`); limit łamie się przez zmianę wielkości liter przy zapisie z pominięciem `/api/submissions`. |
| D6 — 500 znaków notatki | soft | `supabase/migrations/20261221130000_handling_note.sql:19-20` nie ma `check`; `UPDATE` rolą administratora z dłuższą notatką przejdzie (polityka `20261222110000:43` patrzy tylko na `is_parish_admin()`). |
| C5 — 30 minut ważności kodu | soft | `code_expires_at` jest nullable, bez `default` (`20261217160000:10-12`); wartość ustawia wyłącznie `src/pages/api/submissions.ts:123`. |
| A4 — panel nie pobiera `access_token` | soft | wybór kolumn w `src/pages/dashboard.astro:38`, nie grant; brak grantów kolumnowych w całym katalogu migracji. |
| D1/D2/D3, C3 — `required`, `minlength`, `maxlength`, `pattern` w formularzach (`src/pages/zgloszenie.astro:40,74,103-106`, `src/pages/zgloszenie/potwierdz/[token].astro:34-37`, `src/pages/dashboard.astro:363`) | client-only | każdy POST z pominięciem przeglądarki; **wszystkie mają dublet w zod**, więc to wygoda, nie jedyna bariera. Stan nie żyje na kliencie. |
| B1 — ramka „To konto nie ma uprawnień" i warunkowy render listy (`src/pages/dashboard.astro:165-175`) | client-only w warstwie render, ale dane odsiewa RLS (hard (data), B1) | — |
| C7 — ukrycie przycisku „Oznacz jako obsłużone" dla spraw już zamkniętych (`src/pages/dashboard.astro:378`) | client-only | ręczny POST z `action=handle` przejdzie; zapis jest idempotentny (`handle.ts:86-88`), więc skutku nie ma. |

## Writers that work against a guard

1. **Migracje wstawiają wiersze w stanie, którego nie dopuszcza polityka insertu.**
   `20261217190000_demo_submission_for_s06.sql:8-17` i
   `20261221103000_test_submissions_for_s01.sql:25-59` wstawiają `status`
   `submitted` i `handled` z pominięciem C2 — obie migracje same to przyznają
   (`20261217190000:4-5`, `20261221103000:3-5`: „polityka anon_insert_submissions
   dopuszcza wylacznie status `pending_confirmation` … Migracja działa rolą
   uprzywilejowaną"). Dziewięć wierszy testowych z realistycznymi nazwiskami
   i treścią kryzysową trafiło do panelu produkcyjnego; korektę
   (`20261221110000_mark_test_submissions.sql:21-24`) wprowadzono dopiero po
   przeglądzie, dopisując prefiks `[DANE TESTOWE]` do treści.
   **Status produkcyjny tych wierszy jest `unknown`** — migracja kasująca
   (opisana jako komentarz w `20261221103000:22-23` i `20261221110000:18-19`)
   nie istnieje jako plik; szukane `test.parafia.example` w `supabase/migrations/`:
   trafienia tylko w tych dwóch migracjach i w komentarzach.
2. **Migracje kasują wiersze, choć żadna rola nie ma polityki DELETE** (B2) —
   sześć plików wymienionych przy B2.
3. **Tymczasowa funkcja wystawiona anonimowo**:
   `20261217114000_tmp_admin_probe.sql:10` — `grant execute on function
   public.tmp_admin_probe() to anon;`. Wycofana w kolejnej migracji
   (`20261217114500:5` — `drop function if exists public.tmp_admin_probe();`),
   więc stan wynikowy jest czysty.
4. **Asymetria uprawnień naprawiona dopiero po incydencie**: rola
   `authenticated` przez cztery dni nie mogła wstawić zgłoszenia
   (`20261221170000:3-12` opisuje objaw i przyczynę); poprawka `:37-39` i `:44`.

## Failure handling

| zachowanie | gdzie | ocena |
|---|---|---|
| **named error** | `20261217122000:27-28` (limit dobowy, `P0001`), ograniczenia `check` i `not null` z `20261217090000:54-65`, unikalny indeks `20261217121000:9-10` | — |
| **kod zwrotny zamiast wyjątku** | `20261217160000:31-45` — `confirm_submission` zwraca `'not_found'`, `'already_confirmed'`, `'expired'`, `'invalid_code'`; decyzja uzasadniona w :18-19 | świadome; konsument ma białą listę (`confirm.ts:29`) |
| **generic error (503)** | `src/lib/http-errors.ts:37` — `serviceUnavailable()`; wywołania: `src/pages/api/submissions.ts:88,148`, `confirm.ts:48,60,67`, `handle.ts:74,113`; strony: `src/pages/zgloszenie/status/[token].astro:66`, `src/pages/dashboard.astro:103`. Granica opisana w `http-errors.ts:10-14`: 503 tylko dla awarii infrastruktury, błąd użytkownika i odmowa RLS zostają na 302 | — |
| **logs and continues** | `src/pages/api/auth/forgot-password.ts:43` (nieudana wysyłka linku resetu — użytkownik i tak widzi „sent=1"), `src/pages/api/auth/signout.ts:35,42` (nieudane wylogowanie po stronie Supabase — ciasteczka i tak czyszczone, :45-48), `src/pages/api/submissions/handle.ts:124-129` (zero zmienionych wierszy), `src/pages/api/submissions/confirm.ts:77-80` (nieznany kod z SQL), `src/lib/email.ts:90,114,121` (każda awaria kanału) | zamierzone i udokumentowane; `signout` to świadomy wybór bezpieczeństwa |
| **nieudana wysyłka e-maila nie wycofuje zapisu** | `src/pages/api/submissions.ts:150-154` (komentarz) i :163-168 — przy `result.ok === false` parafianin dostaje przekierowanie z `&mail=<reason>` zamiast błędu | świadome; patrz Atomicity |
| **silently corrects** | `src/lib/logging.ts:110` (`<pominieto>` — jawny znacznik, nie ciche usunięcie), `src/lib/handling-note.ts:37` (`""` → `null`), `src/pages/api/submissions.ts:91` (`toLowerCase()`), `src/lib/submission-filters.ts:68,84,87` (wartość spoza listy → `null`/domyślna) | wszystkie udokumentowane jako decyzja |
| **swallowed silently** | `src/lib/email.ts:73-78` — `odczytajCialo` połyka wyjątek odczytu ciała odpowiedzi; degraduje `detail` do `"<nie udalo sie odczytac ciala odpowiedzi>"`, a nie do ciszy — więc **nie** jest to ustalenie. `src/pages/zgloszenie/status/[token].astro:30-32` — zły format tokena daje 404 bez logu, świadomie (komentarz :31) | brak ścieżek połykających bez śladu, których bym znalazł |

## Atomicity

| operacja wielokrokowa | atomowość | dowód |
|---|---|---|
| **zapis zgłoszenia + wysyłka kodu e-mailem** | **NIE** — dwie osobne operacje bez wycofania | `src/pages/api/submissions.ts:115-124` (insert) i :163 (`await send(...)`); komentarz :152-154 nazywa to decyzją: „Nieudana wysyłka NIE wycofuje zapisu. Zgłoszenie zostaje w stanie pending_confirmation". **Skutek:** przy awarii kanału powstaje wiersz z kodem, którego nikt nie zobaczy; wyczerpuje też limit dobowy D5 (wyzwalacz liczy wszystkie wiersze, `20261217122000:21-24`, bez filtru po statusie). |
| **odrzucenie wulgarnej treści + e-mail o odrzuceniu** | brak zapisu w ogóle, więc pytanie o atomowość nie powstaje | `src/pages/api/submissions.ts:95-106` — `return` przed `insert` |
| **potwierdzenie: odczyt + sprawdzenie czterech warunków + `UPDATE`** | **TAK** co do zapisu — jedna funkcja plpgsql, jedna transakcja (*inference* z reguł Postgresa, nie z jawnego `begin`/`commit` w kodzie) | `20261217160000:20-57`. **Zastrzeżenie:** `select * into row_record … ` w :29 nie bierze blokady (`for update`), więc dwa równoległe potwierdzenia tego samego tokena mogą oba przejść bramkę `:35-37`; drugi `UPDATE` nadpisze ten sam stan — skutek niegroźny, ale reguła „kod jest jednorazowy" (C4) opiera się tu na szybkości, nie na blokadzie. |
| **zamknięcie sprawy + zapis notatki** | **TAK** — jeden `UPDATE` z dwoma kolumnami | `src/pages/api/submissions/handle.ts:89-91` (`changes`) i :98 |
| **limit dobowy: `count` + `insert`** | **NIE w pełni** — *inference*: `20261217122000:21-24` zlicza bez blokady, wyzwalacz `before insert` (`:37-39`) nie serializuje równoległych wstawień z tego samego adresu; przy czterech równoczesnych żądaniach limit 3 może zostać przekroczony. Brak ograniczenia wykluczającego ani unikalnego indeksu, który by to domknął. |
| **wymiana kodu auth na sesję + przekierowanie** | nie dotyczy bazy aplikacji | `src/middleware.ts:17-30` |

## Scheduled and asynchronous work

**Nie znalazłem w repozytorium żadnego mechanizmu uruchamiania pracy w tle.**
Przeszukane: `wrangler.jsonc` (wzorce `cron`, `trigger`, `queue`, `scheduled` —
zero trafień), `supabase/migrations/*.sql` (`pg_cron`, `cron.schedule` — zero),
`.github/workflows/*.yml` (`schedule` — zero), `src/**`, `scripts/*.mjs`
(`setInterval`, `scheduled` — zero). `scripts/smoke.mjs` jest skryptem
uruchamianym ręcznie / z CI, nie harmonogramem.

Konsekwencje dla reguł zależnych od upływu czasu:

1. **Wygaśnięcie kodu (C5) działa leniwie, nie przez zadanie.** Sprawdzenie
   stoi wyłącznie w `20261217160000:39-41`, wykonywane w chwili potwierdzania.
   To wystarcza, żeby przeterminowany kod nie zadziałał — **ale sam kod zostaje
   w kolumnie `confirmation_code` bezterminowo**, bo kasuje go tylko udane
   potwierdzenie (`:50-52`). *Ustalenie:* nie ma zadania czyszczącego kody
   przeterminowane.
2. **Wiersze `pending_confirmation` nigdy nie znikają.** Nie ma zadania
   usuwającego, a od F-02 (`20261222110000:33-35`) ksiądz ich nie widzi —
   więc nikt ich nie przejrzy ani nie zamknie. Jednocześnie liczą się do limitu
   dobowego (`20261217122000:21-24`). *Ustalenie:* reguła „zgłoszenie bez
   potwierdzenia nie istnieje dla nikogo" nie ma domknięcia w czasie.
3. **Nieudana wysyłka e-maila nie jest ponawiana.** `src/lib/email.ts:88-125` —
   `send()` zwraca wynik, nie kolejkuje; wywołujący (`submissions.ts:163-168`)
   przekłada go na parametr w adresie. Brak kolejki i brak handlera ponawiania.
4. **Handler bez wyzwalacza / wyzwalacz bez handlera:** nie znalazłem żadnego
   z obu. Jedyny wyzwalacz w repo (`submissions_daily_limit`,
   `20261217122000:37-39`) jest synchroniczny i ma funkcję (`:12-33`).

## Unknowns

- **Stan produkcyjny bazy** — czytałem wyłącznie pliki migracji. Nie wiem, czy
  wszystkie dwadzieścia zostało zastosowane ani w jakiej kolejności; nie
  uruchamiałem zapytań (zakaz w zadaniu). W szczególności `unknown`, czy
  dziewięć wierszy `[DANE TESTOWE]` nadal stoi w panelu.
- **Produkcyjna konfiguracja GoTrue.** `supabase/config.toml:169`
  (`enable_signup = true`), `:175` (`minimum_password_length = 6`),
  `:209` (`enable_confirmations = false`), `:217` (`otp_expiry = 3600`) opisują
  **lokalne** środowisko `supabase start`. Czy produkcja ma te same wartości —
  `unknown`. Jeżeli tak, to: (a) publiczna rejestracja jest otwarta, co migracja
  `20261217090000:12-16` wprost traktuje jako powód, dla którego rola
  `authenticated` nie wystarcza jako tożsamość księdza; (b) minimalna długość
  hasła w bazie (6) jest **luźniejsza** niż walidacja aplikacji
  (`src/pages/api/auth/reset-password.ts:11` — `z.string().min(8)`), więc
  reguła „hasło ma co najmniej 8 znaków" jest **soft** — ścieżka obejścia to
  `supabase.auth.signUp` w `src/pages/api/auth/signup.ts:14`, które **nie ma
  żadnej walidacji hasła** (:7-8 czyta pola przez `as string`, bez zod).
- **Czy `parish_admins` ma dokładnie jeden wiersz.** Migracja
  `20261217113000_seed_first_parish_admin.sql:19-28` promuje konto tylko gdy
  `count(*) = 1` w `auth.users`, inaczej `raise notice` i nic — bezpieczny stan
  domyślny, ale wynik zależy od momentu uruchomienia i jest `unknown`.
  Nie istnieje żadna ścieżka w aplikacji dopisująca kogokolwiek do
  `parish_admins` (szukane `parish_admins` w `src/`: zero trafień poza
  wywołaniami `is_parish_admin`).
- **Czy istnieją inne pisarze do `submissions` poza tym repo** (zadania w panelu
  Supabase, Edge Functions) — poza zakresem plików, nie do ustalenia stąd.

## Uruchomione polecenia

```
git ls-files --cached --others --exclude-standard
cat -n supabase/migrations/*.sql                       # wszystkie 20, chronologicznie
cat -n src/middleware.ts src/pages/api/**/*.ts src/lib/*.ts src/types.ts
cat -n src/pages/dashboard.astro src/pages/zgloszenie/**/*.astro
grep -n 'required|maxlength|minlength|pattern=' src/pages/**/*.astro
grep -n 'isAdmin|disabled|confirm\(|aria-' src/pages/dashboard.astro
grep -n 'enable_signup|minimum_password_length|otp_expiry|\[auth' supabase/config.toml
grep -n 'cron|trigger|queue|scheduled' wrangler.jsonc
grep -rn 'cron|scheduled|setInterval|pg_cron' src supabase scripts .github
grep -rn 'missingConfigs|configStatuses|parish_admins' src/
```
