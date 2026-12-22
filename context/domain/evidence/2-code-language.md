# Evidence: language in the code

**Zakres.** Całe repozytorium z wyłączeniami z `0-sources.md` (`.claude/**`,
`.agents/**`, `public/**`, `node_modules/`, pliki blokady). Nie czytano
`context/**` ani plików prozy opisujących produkt (`AGENTS.md`, `README.md`,
`TODO.md`, `CLAUDE.md`).

**Warstwy pokryte w całości (plik po pliku):** 20 migracji SQL, `src/types.ts`,
`src/env.d.ts`, 13 modułów `src/lib/*.ts`, `src/middleware.ts`, 8 endpointów
`src/pages/api/**`, 14 stron `src/pages/**/*.astro`, `src/layouts/Layout.astro`,
komponenty `src/components/**`, `src/styles/global.css`, `astro.config.mjs`.

**Warstwy próbkowane, nie pokryte w całości:** `tests/e2e/*` (odczytano nazwy
testów i eksportowane funkcje pomocnicze, nie ciała testów), `src/lib/*.test.ts`
(nie otwierane), `supabase/config.toml` (grep po kluczach auth),
`scripts/smoke.mjs` (grep po krokach), `src/components/ui/*` (biblioteka shadcn,
bez treści domenowej).

**Użyte wzorce wyszukiwania:** `git ls-files`, `cat -n` na każdym pliku warstwy,
`grep -rn` dla: `potwierdzone`, `is_urgent|urgent`, `powiadomi`, `parafia`,
`cosmic`, `project_id|site_url|enable_signup|enable_confirmations`, `export `,
`label|placeholder`.

**Oznaczenia.** `evidence` — nazwa odczytana z kodu we wskazanym miejscu;
`inference` — wniosek z zestawienia kilku miejsc; `comment` — ustalenie oparte
wyłącznie na komentarzu w kodzie, nie na identyfikatorze; `unknown` — brak
rozstrzygnięcia.

---

## Concepts and their names across layers

### 1. Zgłoszenie (sprawa parafianina do księdza) — centralny byt aplikacji

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| tabela | `public.submissions` | `supabase/migrations/20261217090000_create_submissions.sql:51` |
| kolumny | `id`, `created_at`, `email`, `full_name`, `category_id`, `message`, `is_urgent`, `status` | `supabase/migrations/20261217090000_create_submissions.sql:52-62` |
| kolumny dodane później | `access_token` | `supabase/migrations/20261217121000_submission_access_token.sql:7` |
| | `confirmation_code`, `code_expires_at` | `supabase/migrations/20261217160000_confirmation_code.sql:11-12` |
| | `handling_note` | `supabase/migrations/20261221130000_handling_note.sql:20` |
| ograniczenia | `submissions_status_check`, `submissions_email_not_blank`, `submissions_message_not_blank` | `supabase/migrations/20261217090000_create_submissions.sql:62-66` |
| indeksy | `submissions_created_at_idx`, `submissions_email_created_at_idx` | `…20261217090000…:69-74` |
| | `submissions_access_token_idx` | `supabase/migrations/20261217121000_submission_access_token.sql:9` |
| typ domenowy | `interface Submission` | `src/types.ts:12` |
| DTO zapisu | `type NewSubmissionDto` | `src/types.ts:27` |
| DTO odczytu publicznego | `interface SubmissionStatusView` | `src/types.ts:36` |
| typ listy w panelu | `type SubmissionListItem` | `src/pages/dashboard.astro:40` |
| lista kolumn panelu | `SUBMISSION_COLUMNS` | `src/pages/dashboard.astro:38` |
| endpoint zapisu | `POST /api/submissions` | `src/pages/api/submissions.ts:67` |
| schemat walidacji | `submissionSchema` | `src/pages/api/submissions.ts:18` |
| trasa publiczna | `/zgloszenie` | `src/pages/zgloszenie.astro` |
| etykieta UI | „Napisz zgłoszenie do księdza" (pl) | `src/pages/zgloszenie.astro:9,16` |
| etykieta UI | „Treść zgłoszenia" (pl) | `src/pages/zgloszenie.astro:95` |
| licznik w panelu | „Zgłoszeń:" (pl) | `src/pages/dashboard.astro:310` |

### 2. Rodzaj sprawy / kategoria

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| kolumna | `category_id text not null` | `supabase/migrations/20261217090000_create_submissions.sql:58` |
| typ | `interface SubmissionCategory`, `interface SubmissionCategoryGroup` | `src/lib/categories.ts:9,15` |
| słownik | `CATEGORY_GROUPS`, `CATEGORY_IDS` | `src/lib/categories.ts:21,91` |
| operacja | `findCategoryLabel(categoryId)` | `src/lib/categories.ts:93` |
| parametr adresu | `category` (`CATEGORY_PARAM`) | `src/lib/submission-filters.ts:32` |
| etykieta UI | „Rodzaj sprawy" (pl) | `src/pages/zgloszenie.astro:66`, `src/pages/dashboard.astro:226`, `src/pages/zgloszenie/status/[token].astro:131` |

**Cztery grupy i 14 identyfikatorów (dosłownie, `src/lib/categories.ts:21-88`):**

- `sakramentalne` — „Sprawy sakramentalne i duchowe": `spowiedz` („Spowiedź
  święta"), `kierownictwo-duchowe`, `sakrament-chorych` („Prośba o Sakrament
  Chorych"), `modlitwa-blogoslawienstwo`;
- `kancelaryjne` — „Sprawy kancelaryjne": `intencje-mszalne`,
  `formalnosci-przedmalzenskie`, `chrzest-dziecka` („Zgłoszenie chrztu
  dziecka"), `pogrzeb` („Pogrzeb katolicki"), `zaswiadczenia` („Wydanie
  zaświadczenia");
- `poradnictwo` — „Poradnictwo i rozmowy wspierające": `kryzys-malzenski`,
  `wsparcie-w-zalobie`, `poradnictwo-moralne`;
- `administracyjne` — „Sprawy administracyjne i społeczne": `grupy-parafialne`,
  `sprawy-charytatywne`.

Słownik podpowiedzi (`hint`) używa dalszego słownictwa domenowego dosłownie:
„konfesjonał", „kolęda", „protokół przedślubny", „zapowiedzi", „USC", „akt
chrztu", „chrzestni", „świadkowie bierzmowania", „Oaza, caritas, chór, rada
parafialna, ministranci" (`src/lib/categories.ts:26-85`).

### 3. Ksiądz / administrator parafii (odbiorca zgłoszeń)

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| tabela | `public.parish_admins (user_id, created_at)` | `supabase/migrations/20261217090000_create_submissions.sql:23-26` |
| funkcja SQL | `public.is_parish_admin()` | `…20261217090000…:38` |
| polityka | `admin_select_own_row` | `…20261217090000…:31` |
| polityka | `admin_select_submissions` | `…20261217090000…:91`, nadpisana `supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:33` |
| polityka | `admin_update_submissions` | `…20261217090000…:96`, nadpisana `…20261222110000…:40` |
| flaga w widoku | `isAdmin` | `src/pages/dashboard.astro:49,78` |
| obszar logu | `"dashboard"`, zdarzenie `admin_check_failed` | `src/pages/dashboard.astro:75` |
| trasa | `/dashboard` (chroniona) | `src/middleware.ts:5`, `src/pages/dashboard.astro` |
| pomocnicze w testach | `grantParishAdmin`, `revokeParishAdmin` | `tests/e2e/db-client.ts:159,167` |
| etykieta UI | „Panel księdza" (pl) | `src/pages/dashboard.astro:124,129`, `src/components/Topbar.astro:14,33` |
| etykieta UI | „To konto nie ma uprawnień do zgłoszeń" / „lista administratorów parafii" (pl) | `src/pages/dashboard.astro:167,169` |
| etykieta UI | „Notatka księdza" (pl) | `src/pages/dashboard.astro:342` |

Nazwa roli w kodzie jest trójimienna: SQL mówi `parish_admin` (po angielsku),
TypeScript `isAdmin`, a cały interfejs — „ksiądz". `inference`

### 4. Parafianin (nadawca zgłoszenia)

`evidence` — **nie ma dla niego ani tabeli, ani typu, ani identyfikatora.**
Istnieje wyłącznie jako rola bazy `anon` (`…20261217090000…:82`,
`20261217101500_grant_table_privileges.sql:15`) oraz jako słowo w komentarzach
i w tekstach na ekranie: „parafianin" pojawia się w prozie kodu
(`…20261217090000…:9`, `src/lib/http-errors.ts:28`, `src/lib/email.ts:141`) oraz
w UI przez drugą osobę („Twoje zgłoszenie", „Twój prywatny link",
`src/pages/zgloszenie/wyslane.astro:48`). Od `20261221170000_authenticated_insert_submissions.sql:37`
zgłoszenie może też złożyć osoba zalogowana — czyli „parafianin" nie równa się
roli `anon`. `inference`

### 5. Kod weryfikacyjny / potwierdzenie zgłoszenia

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| kolumny | `confirmation_code`, `code_expires_at` | `supabase/migrations/20261217160000_confirmation_code.sql:11-12` |
| funkcja SQL | `public.confirm_submission(token uuid, code text)` | `…20261217160000…:20` |
| kody zwrotne funkcji | `'not_found'`, `'already_confirmed'`, `'expired'`, `'invalid_code'`, `'ok'` | `…20261217160000…:32,36,40,44,55` |
| stała TTL | `CODE_TTL_MINUTES = 30` | `src/pages/api/submissions.ts:14` |
| generator | `generateCode()` — sześć cyfr | `src/pages/api/submissions.ts:63` |
| endpoint | `POST /api/submissions/confirm` | `src/pages/api/submissions/confirm.ts:31` |
| lista kodów w TS | `RPC_ERROR_CODES` | `src/pages/api/submissions/confirm.ts:29` |
| treść e-maila | `confirmationEmail({code, categoryLabel, message, confirmUrl, statusUrl})` | `src/lib/email.ts:172` |
| trasa | `/zgloszenie/potwierdz/[token]` | `src/pages/zgloszenie/potwierdz/[token].astro` |
| obszar logu | `"confirm"`, zdarzenia `rpc_failed`, `rpc_contract_broken`, `rpc_unknown_code`, `confirmed` | `src/pages/api/submissions/confirm.ts:58,66,77,87` |
| etykiety UI | „Potwierdź zgłoszenie", „Kod z e-maila", „Przepisz sześciocyfrowy kod" (pl) | `src/pages/zgloszenie/potwierdz/[token].astro:13,28,15` |

### 6. Prywatny link / token dostępu do statusu

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| kolumna | `access_token uuid` | `supabase/migrations/20261217121000_submission_access_token.sql:7` |
| funkcja SQL | `public.submission_status(token uuid)` | `…20261217121000…:19` |
| typ | `SubmissionStatusView` | `src/types.ts:36` |
| trasa | `/zgloszenie/status/[token]` | `src/pages/zgloszenie/status/[token].astro` |
| obszar logu | `"status"`, zdarzenie `rpc_failed` | `src/pages/zgloszenie/status/[token].astro:47` |
| etykieta UI | „Twój prywatny link do sprawdzania statusu" (pl) | `src/pages/zgloszenie/wyslane.astro:48` |
| etykieta UI | „Sprawdź status sprawy" (pl) | `src/pages/zgloszenie/potwierdz/[token].astro:58` |

Funkcja zwraca wyłącznie `status, created_at, category_id, is_urgent` —
`message`, `email` i `full_name` nie są w sygnaturze (`…20261217121000…:20,26`).

### 7. Pilność

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| kolumna | `is_urgent boolean not null default false` | `…20261217090000…:60` |
| pole formularza | `name="is_urgent"`, koercja `value === "on"` | `src/pages/zgloszenie.astro:116`, `src/pages/api/submissions.ts:32` |
| parametr filtru | `urgent` (`URGENT_PARAM`), trójstanowy `1`/`0`/brak | `src/lib/submission-filters.ts:31,76-80` |
| wartość sortowania | `"urgent"` w `SubmissionSort` | `src/lib/submission-filters.ts:18` |
| etykiety UI | „Sprawa jest pilna", „Pilne", „Pilność", „Tylko pilne", „Tylko niepilne", „Pilne najpierw", „Oznaczenie" (pl) | `src/pages/zgloszenie.astro:120`, `src/pages/dashboard.astro:327,204,216,219,263`, `src/pages/zgloszenie/status/[token].astro:140-141` |

### 8. Notatka księdza (obsługa sprawy)

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| kolumna | `handling_note text` (nullable) | `supabase/migrations/20261221130000_handling_note.sql:20` |
| pole typu | `handling_note: string \| null` | `src/types.ts:23` |
| stała limitu | `HANDLING_NOTE_MAX_LENGTH = 500` | `src/lib/handling-note.ts:21` |
| operacja | `normalizeHandlingNote(raw)` | `src/lib/handling-note.ts:32` |
| endpoint | `POST /api/submissions/handle`, schemat `handleSchema` | `src/pages/api/submissions/handle.ts:50,22` |
| akcje formularza | `action=save` / `action=handle` (`closing`) | `src/pages/dashboard.astro:373,382`, `src/pages/api/submissions/handle.ts:84` |
| etykiety UI | „Notatka (do 500 znaków)", „Zapisz notatkę", „Oznacz jako obsłużone", „Co zrobiłeś ze sprawą? Można zostawić puste." (pl) | `src/pages/dashboard.astro:357,376,385,365` |

### 9. Limit dobowy zgłoszeń

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| funkcja SQL | `public.enforce_daily_submission_limit()` | `supabase/migrations/20261217122000_daily_submission_limit.sql:12` |
| wyzwalacz | `submissions_daily_limit` (`before insert`) | `…20261217122000…:37` |
| wyjątek | `'daily_submission_limit_reached'`, errcode `P0001` | `…20261217122000…:27-28` |
| rozpoznanie w TS | `toLimitDobowy` | `src/pages/api/submissions.ts:141` |
| kod komunikatu | `submission_daily_limit` | `src/lib/form-errors.ts:43` |
| etykieta UI | „Z tego adresu e-mail wysłano już dziś 3 zgłoszenia. Kolejne będzie można wysłać jutro." (pl) | `src/lib/form-errors.ts:43` |

Liczba `3` i okno `interval '1 day'` stoją tylko w SQL (`…20261217122000…:24,26`).

### 10. Wulgaryzmy / treść obraźliwa

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| operacja | `containsProfanity(message)`, `ROOTS`, `normalize()` | `src/lib/profanity.ts:49,15,40` |
| treść e-maila | `rejectionEmail()` | `src/lib/email.ts:212` |
| trasa | `/zgloszenie/odrzucone` | `src/pages/zgloszenie/odrzucone.astro` |
| etykiety UI | „Zgłoszenie nie zostało wysłane", „System uznał treść zgłoszenia za obraźliwą, więc nie przekazał jej księdzu.", „Napisz jeszcze raz" (pl) | `src/pages/zgloszenie/odrzucone.astro:15,17,27` |

Brak tabeli, kolumny i stanu dla odrzucenia: wiersz **nie powstaje w ogóle**
(`src/pages/api/submissions.ts:95-106`). `evidence`

### 11. Kanał e-mail

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| operacja | `send({to, subject, text})` | `src/lib/email.ts:89` |
| typ wyniku | `EmailResult`, `EmailFailureReason` | `src/lib/email.ts:20,30` |
| przyczyny awarii | `"not_configured"`, `"send_failed"`, `"network_error"` | `src/lib/email.ts:22-24` |
| mapa komunikatów | `EMAIL_FAILURE_MESSAGES`, `emailFailureMessage(raw)` | `src/lib/email.ts:143,161` |
| parametr adresu | `mail=<reason>` | `src/pages/api/submissions.ts:104,167` |
| sekrety | `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` (domyślnie `"Parafia"`) | `astro.config.mjs:23-25` |
| status konfiguracji | `configStatuses` → `name: "database"`, `name: "email"` | `src/lib/config-status.ts:15-27` |

### 12. Konto i uwierzytelnienie księdza

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| klient | `createClient(requestHeaders, cookies)` | `src/lib/supabase.ts:6` |
| middleware | `onRequest`, `PROTECTED_ROUTES = ["/dashboard"]`, `context.locals.user` | `src/middleware.ts:7,5,75` |
| typ | `App.Locals.user: User \| null` | `src/env.d.ts:3` |
| endpointy | `/api/auth/signin`, `/signup`, `/signout`, `/forgot-password`, `/reset-password` | `src/pages/api/auth/*.ts` |
| strony | `/auth/signin`, `/auth/signup`, `/auth/confirm-email`, `/auth/forgot-password`, `/auth/reset-password` | `src/pages/auth/*.astro` |
| obszar logu | `"auth"`, zdarzenia `code_exchange_failed`, `provider_error_in_url`, `session_check_failed`, `signin_failed`, `signout_failed`, `signout_without_client`, `reset_email_failed`, `reset_password_failed` | `src/middleware.ts:28,38,70`, `src/pages/api/auth/signin.ts:28`, `signout.ts:35,42`, `forgot-password.ts:43`, `reset-password.ts:42` |
| czyszczenie sesji | `PREFIKS_CIASTECZKA_SESJI = "sb-"`, `wyczyscCiasteczkaSesji()` | `src/pages/api/auth/signout.ts:11,13` |

### 13. Prywatność / ciasteczka

`evidence`

| warstwa | nazwa | lokalizacja |
|---|---|---|
| komponent | `PrivacyNotice.astro`, `STORAGE_KEY = "privacy-notice-dismissed"` | `src/components/PrivacyNotice.astro:33` |
| trasa | `/prywatnosc` | `src/pages/prywatnosc.astro` |
| etykiety UI | „Prywatność i ciasteczka", „Kto widzi treść Twojego zgłoszenia", „Rozumiem", „Szczegóły" (pl) | `src/pages/prywatnosc.astro:12,14`, `src/components/PrivacyNotice.astro:27,19` |
| ochrona w logu | `ZAKAZANE_KLUCZE`, `DOZWOLONE_MIMO_WSZYSTKO`, `sanitizeContext()` | `src/lib/logging.ts:41,84,107` |

---

## One concept, many names

1. **Zgłoszenie / sprawa / wiadomość.** Tabela i typ mówią `submission`, kolumna
   treści `message`, a UI używa zamiennie „zgłoszenie" i „sprawa" w jednym
   zdaniu: „Opisz sprawę w co najmniej 10 znakach" dla pola „Treść zgłoszenia"
   (`src/lib/form-errors.ts:40`, `src/pages/zgloszenie.astro:95`). Filtr statusu
   nazywa się w UI „Etap sprawy" (`src/pages/dashboard.astro:184`), a w kodzie
   `status`. `evidence`

2. **Ksiądz / parish admin / isAdmin.** Trzy nazwy tej samej roli — SQL po
   angielsku (`parish_admins`, `is_parish_admin`,
   `…20261217090000…:23,38`), TypeScript neutralnie (`isAdmin`,
   `src/pages/dashboard.astro:49`), UI po polsku („Panel księdza",
   `src/pages/dashboard.astro:129`). `evidence`

3. **Status `submitted` → trzy etykiety.** W bazie `'submitted'`
   (`…20261217090000…:63`), w panelu księdza „Nowe"
   (`src/pages/dashboard.astro:114`), na stronie parafianina „U księdza"
   (`src/pages/zgloszenie/status/[token].astro:77`). Ten sam stan nosi trzy
   różne nazwy zależnie od czytelnika. `evidence`

4. **Status `pending_confirmation` → dwie etykiety.** „Oczekuje na
   potwierdzenie" w panelu (`src/pages/dashboard.astro:113`) kontra „Czeka na
   potwierdzenie" u parafianina
   (`src/pages/zgloszenie/status/[token].astro:72`). `evidence`

5. **Notatka: `handling_note` / „Notatka księdza" / „Co zrobiłeś ze sprawą".**
   Kolumna mówi o „obsłudze", UI o autorze, placeholder o czynności
   (`…20261221130000…:20`, `src/pages/dashboard.astro:342,365`). `evidence`

6. **Dwa języki interfejsu.** Ścieżka zgłoszenia, panel i odzyskiwanie hasła są
   po polsku; rejestracja i potwierdzenie konta pozostały po angielsku: „Sign
   up", „Already have an account?" (`src/pages/auth/signup.astro:14,18`),
   „Registration successful", „Check your email"
   (`src/pages/auth/confirm-email.astro:9,15`), etykiety pól „Email",
   „Password", „Confirm password", „Min. 6 characters"
   (`src/components/auth/SignUpForm.tsx:70,83,107,90`), tytuł strony „Sign in"
   (`src/pages/auth/signin.astro:10`) przy nagłówku „Logowanie do panelu"
   (`:14`). `evidence`

7. **Limit hasła: 8 czy 6?** Schemat i pole wymagają 8 znaków
   (`src/pages/api/auth/reset-password.ts:11`,
   `src/pages/auth/reset-password.astro:39`), a placeholder rejestracji mówi
   „Min. 6 characters" (`src/components/auth/SignUpForm.tsx:90`). `evidence`

---

## One name, many concepts

1. **`status`** ma w kodzie dwa niezwiązane znaczenia:
   (a) stan cyklu życia zgłoszenia — kolumna `submissions.status`
   (`…20261217090000…:62`) i parametr filtru `status`
   (`src/lib/submission-filters.ts:30`);
   (b) kod odpowiedzi HTTP — `Astro.response.status = 503`
   (`src/pages/dashboard.astro:103`), `status_code` w kontekście logu
   (`src/lib/logging.ts:91`), `{ status: 302 }` w smoke teście
   (`scripts/smoke.mjs:40`). `evidence`

2. **`code`** oznacza co najmniej trzy rzeczy: kod weryfikacyjny z e-maila
   (`src/pages/api/submissions/confirm.ts:17`), kod błędu formularza w adresie
   (`FormErrorCode`, `src/lib/form-errors.ts:86`) oraz jednorazowy kod OAuth
   z linku Supabase (`searchParams.get("code")`, `src/middleware.ts:16`).
   Wszystkie trzy przechodzą przez query string. `evidence`

3. **`token`** to zawsze `access_token` zgłoszenia
   (`src/pages/zgloszenie/status/[token].astro:8`), ale `"token"` jest też
   wpisane na listę kluczy zakazanych w logu, z jawnym wyjątkiem dla
   `access_token` (`src/lib/logging.ts:58,85`). `evidence`

4. **`email`** występuje jako: kolumna i tożsamość nadawcy
   (`…20261217090000…:55`), źródło limitu dobowego (`…20261217122000…:23`),
   login księdza (`src/pages/api/auth/signin.ts:7`) oraz nazwa obszaru
   logowania i statusu konfiguracji (`LogArea = … "email" …`,
   `src/lib/logging.ts:23`, `src/lib/config-status.ts:23`). `evidence`

5. **`handle`** — raz czasownik („obsłuż sprawę", trasa
   `/api/submissions/handle`, `src/pages/api/submissions/handle.ts`), raz
   przymiotnik stanu (`'handled'`, `…20261217090000…:63`). `evidence`

---

## Implicit concepts

1. **„Sprawa zamknięta" jako zdarzenie nie istnieje.** Nie ma kolumny
   `handled_at` ani `handled_by`, ani tabeli historii — pozostaje samo
   przestawienie `status` i opcjonalna `handling_note`
   (`src/pages/api/submissions/handle.ts:89-91`). Kto i kiedy zamknął sprawę,
   wynika tylko z wpisu logu `logSuccess("handle", "handled", {submission_id,
   user_id})` (`src/pages/api/submissions/handle.ts:134`), czyli z potoku
   Cloudflare, nie z danych. `evidence`

2. **„Wysłanie e-maila" nie zostawia śladu w danych.** Wynik `send()` ląduje
   wyłącznie w parametrze adresu `mail=` i w logu
   (`src/pages/api/submissions.ts:167`, `src/lib/email.ts:52`). Nie da się
   odpowiedzieć zapytaniem, czy dane zgłoszenie dostało kod. `evidence`

3. **Stan filtrów panelu jest bytem bez magazynu** — żyje wyłącznie w adresie
   URL i jest przenoszony przez ukryte pole `name="filters"`
   (`src/lib/submission-filters.ts:5-6`, `src/pages/dashboard.astro:354`).
   `evidence`

4. **„Parafia" jako byt nie istnieje** — jest jedna, domyślna i nienazwana.
   Występuje tylko jako przedrostek nazw (`parish_admins`, paleta
   `--color-parafia-*`, `src/styles/global.css:135-142`), tytuł „Strona Parafii"
   (`src/layouts/Layout.astro:11`) i domyślny nadawca e-maila `"Parafia"`
   (`astro.config.mjs:25`). Brak kolumny `parish_id` gdziekolwiek. `evidence`

5. **Dane testowe jako rozpoznawalna klasa wierszy** — bez kolumny, wyłącznie
   przez konwencję adresu `%@test.parafia.example` i prefiks treści
   `'[DANE TESTOWE] '`
   (`supabase/migrations/20261221110000_mark_test_submissions.sql:22-23`).
   `evidence`

6. **„Tożsamość potwierdzona" jest wnioskiem ze stanu, nie polem.** To, że
   właściciel skrzynki potwierdził sprawę, wyraża się wyłącznie przez
   `status <> 'pending_confirmation'`
   (`supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:35`).
   `inference`

---

## States and transitions

**Jedyna maszyna stanów w systemie** — kolumna `submissions.status`,
ograniczenie `submissions_status_check`
(`supabase/migrations/20261217090000_create_submissions.sql:62-63`), lustrzany
typ `SubmissionStatus` (`src/types.ts:9`). `evidence`

| stan | wartość | wprowadzany | etykieta (panel) | etykieta (parafianin) |
|---|---|---|---|---|
| oczekuje na kod | `pending_confirmation` | `default` kolumny i `with check` obu polityk INSERT | „Oczekuje na potwierdzenie" | „Czeka na potwierdzenie" |
| potwierdzone | `submitted` | `confirm_submission` | „Nowe" | „U księdza" |
| obsłużone | `handled` | endpoint `handle` z `action=handle` | „Obsłużone" | „Obsłużone" |

Cytaty etykiet: `src/pages/dashboard.astro:112-116`,
`src/pages/zgloszenie/status/[token].astro:70-86`.

**Gdzie zapisane są przejścia:**

- `→ pending_confirmation`: wymusza baza — `anon_insert_submissions`
  i `authenticated_insert_submissions`, oba z `with check (status =
  'pending_confirmation')` (`…20261217090000…:82-83`,
  `20261221170000_authenticated_insert_submissions.sql:38-39`). Aplikacja nie
  podaje `status` przy insercie (`src/pages/api/submissions.ts:115-124`).
  `evidence`
- `pending_confirmation → submitted`: **wyłącznie w SQL**, w funkcji
  `confirm_submission`, która przy okazji kasuje `confirmation_code`
  i `code_expires_at` (`supabase/migrations/20261217160000_confirmation_code.sql:49-53`).
  Warunki odmowy też są w SQL: `'already_confirmed'` przy innym stanie,
  `'expired'` przy przeterminowanym kodzie, `'invalid_code'` przy niezgodnym
  (`…20261217160000…:35-45`). `evidence`
- `submitted → handled`: **w TypeScripcie**, `{ status: "handled" as const }`
  (`src/pages/api/submissions/handle.ts:90`). Baza nie zna tego przejścia,
  pilnuje tylko, że cel jest jedną z trzech dozwolonych wartości i że wiersz
  wyjściowy nie jest `pending_confirmation`
  (`…20261222110000…:42`). `evidence`
- **Brak przejścia wstecz** (`handled → submitted`) i brak DELETE dla
  jakiejkolwiek roli — polityki DELETE nie ma w żadnej migracji, co jest
  zapisane jako świadoma decyzja (`…20261217090000…:100`, `comment`).
  Wyszukano `create policy` we wszystkich 20 migracjach: są tylko polityki
  SELECT/INSERT/UPDATE. `evidence`

**Asymetria filtra.** `FilterableSubmissionStatus` wyklucza
`pending_confirmation` (`src/lib/submission-filters.ts:48`), więc stan istnieje
w bazie i w typie, ale nie w liście wyboru panelu — plakietka go pokrywa
(`src/pages/dashboard.astro:118-121`). `evidence`

**Drugi, nienazwany „stan": odrzucenie za wulgaryzm.** Nie ma wartości
w `status`, bo wiersz nie powstaje (`src/pages/api/submissions.ts:95-106`).
Z punktu widzenia parafianina to jednak czwarty możliwy koniec drogi, z własną
stroną i własnym e-mailem. `inference`

---

## Where business logic lives

**W tym repozytorium nie ma warstwy serwisów ani warstwy domenowej.** `src/lib/`
zawiera wyłącznie funkcje czyste i moduły techniczne; katalog `src/lib/services/`
nie istnieje (sprawdzono `git ls-files`). Logika mieszka w trzech miejscach:
w migracjach SQL, w endpointach i na stronach `.astro`. `evidence`

| koncept | gdzie faktycznie żyje jego reguła |
|---|---|
| Prywatność treści zgłoszenia | **Baza.** Brak polityki SELECT dla `anon` + `admin_select_submissions` wymagająca `is_parish_admin()` (`…20261217090000…:85-93`). Funkcja `submission_status` nie zwraca `message`/`email`/`full_name` (`…20261217121000…:20`). |
| Uprawnienia księdza | **Baza.** `is_parish_admin()` (`…20261217090000…:38`); endpoint `handle` świadomie nie powtarza sprawdzenia (`src/pages/api/submissions/handle.ts:14-16`, `comment`). |
| Niewidoczność niepotwierdzonych | **Baza.** `status <> 'pending_confirmation'` w `using` polityk SELECT i UPDATE (`…20261222110000…:35,42`). |
| Limit dobowy | **Baza.** Wyzwalacz `submissions_daily_limit` (`…20261217122000…:37`); TS tylko tłumaczy errcode `P0001` na komunikat (`src/pages/api/submissions.ts:141-145`). |
| Potwierdzanie kodem i wygasanie | **Baza.** Cała logika w `confirm_submission` (`…20261217160000…:20-57`); endpoint przekazuje kody wyniku dalej (`src/pages/api/submissions/confirm.ts:70-83`). |
| Stan początkowy wiersza | **Baza.** `default` + `with check` obu polityk INSERT. |
| Walidacja wejścia formularza | **Endpoint.** `submissionSchema` (`src/pages/api/submissions.ts:18-33`), `handleSchema` (`…/handle.ts:22-30`), `schema` w confirm (`…/confirm.ts:12-18`). |
| Filtr wulgaryzmów | **Moduł czysty + endpoint.** `containsProfanity` (`src/lib/profanity.ts:49`) wywoływany w `src/pages/api/submissions.ts:95`. |
| Przejście `→ handled` | **Endpoint.** `src/pages/api/submissions/handle.ts:84-91`. |
| Normalizacja notatki | **Moduł czysty.** `normalizeHandlingNote` (`src/lib/handling-note.ts:32`). |
| Filtrowanie i sortowanie listy | **Strona.** Budowa zapytania w `src/pages/dashboard.astro:53-62`; parsowanie parametrów w `src/lib/submission-filters.ts:91`. |
| Tłumaczenie stanu na słowa | **Strony, dwa niezależne słowniki.** `statusLabels` (`src/pages/dashboard.astro:112`) i `statusCopy` (`src/pages/zgloszenie/status/[token].astro:70`). |
| Komunikaty błędów | **Moduły słownikowe.** `FORM_ERROR_MESSAGES` (`src/lib/form-errors.ts:29`), `EMAIL_FAILURE_MESSAGES` (`src/lib/email.ts:143`). |
| Ochrona danych w logu | **Moduł.** `ZAKAZANE_KLUCZE` / `sanitizeContext` (`src/lib/logging.ts:41,107`). |
| Rozróżnienie awarii od błędu użytkownika | **Moduł + wywołania.** `serviceUnavailable()` → 503 (`src/lib/http-errors.ts:37`); 302 + kod dla błędu użytkownika. |

**Wzorzec przenoszący reguły przez warstwy:** kody, nie teksty. Kod przechodzi
z SQL (`'expired'`) przez endpoint (`?error=expired`) do słownika na stronie
(`src/lib/form-errors.ts:52`). Ten sam wzorzec dla awarii e-maila (`mail=`)
i filtrów (`?status=&urgent=&category=&sort=`). `evidence`

---

## Unknowns

1. **„Dodatkowe powiadomienie" przy sprawie pilnej.** Strona główna obiecuje:
   „Jeśli sprawa jest pilna, zaznaczysz to w formularzu — ksiądz dostanie wtedy
   dodatkowe powiadomienie" (`src/components/Welcome.astro:199`). Przeszukano
   `src/`, `supabase/`, `scripts/` wzorcami `is_urgent|urgent` oraz `powiadomi`:
   jedyne użycia `is_urgent` to zapis, plakietka, filtr i sortowanie. **Nie
   znaleziono żadnej ścieżki wysyłki wyzwalanej pilnością.** `evidence` (brak
   trafienia w przeszukanym zakresie).

2. **Parametr `potwierdzone=1`.** Endpoint przekierowuje na
   `/zgloszenie/status/<token>?potwierdzone=1`
   (`src/pages/api/submissions/confirm.ts:89`), ale strona statusu nie czyta
   tego parametru (przeszukano cały `src/` — jedyne odczyty to asercje w
   `tests/e2e/confirmation.spec.ts:109`, `handling-note.spec.ts:78`,
   `unconfirmed-stays-private.spec.ts:121`). Parametr istnieje dziś wyłącznie
   jako kontrakt testów. `evidence`

3. **Nazwa własna parafii.** Nigdzie w kodzie nie pada konkretna parafia;
   `project_id = "10x-astro-starter"` (`supabase/config.toml:5`) to nazwa
   startera. `unknown` — czy produkt ma być jedno- czy wieloparafialny, z kodu
   nie wynika.

4. **Kto zamknął sprawę.** `user_id` trafia tylko do logu
   (`src/pages/api/submissions/handle.ts:134`), nie do wiersza. Przy jednym
   koncie księdza pytanie nie boli; przy drugim koncie danych zabraknie.
   `inference`

5. **Słownik etykiet poza `categories.ts`.** Nie ma plików tłumaczeń ani i18n —
   teksty stoją wprost w `.astro`, `.tsx` i w dwóch modułach słownikowych.
   Dlatego dwujęzyczność ścieżki auth (sekcja „One concept, many names", pkt 6)
   nie ma gdzie się ujawnić jako brak klucza. `evidence`

6. **`src/lib/*.test.ts` nie były czytane** (8 plików). Mogą zawierać nazwy
   przypadków domenowych, których nie ma w kodzie produkcyjnym. `unknown`

---

## Polecenia użyte w tym badaniu

```
git ls-files --cached --others --exclude-standard
cat -n <każdy plik warstwy: 20 migracji, src/types.ts, src/env.d.ts,
        src/lib/*.ts, src/middleware.ts, src/pages/**, src/layouts/,
        src/components/*.astro>
wc -l src/pages/*.astro src/pages/**/*.astro src/components/**
grep -rn "potwierdzone" --include=*.astro --include=*.ts --include=*.tsx src tests scripts
grep -rn "is_urgent|urgent" --include=*.ts --include=*.tsx --include=*.astro src
grep -rni "powiadomi" src supabase scripts
grep -n "parafia|--color|cosmic" src/styles/global.css
grep -n "project_id|site_url|enable_signup|enable_confirmations" supabase/config.toml
grep -n "export " tests/e2e/{helpers,guards,supabase-admin,db-client,fixtures}.ts
grep -rn "^test\(|test.describe\(" tests/e2e/*.spec.ts
grep -n "label|placeholder" src/components/auth/*.tsx
grep -n "const |function |'/" scripts/smoke.mjs
```
