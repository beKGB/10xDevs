---
type: observability-audit
date: 2026-12-22 17:06
mode: audit
commit: e93a215
branch: main
dirty_tree: false
areas: [zgloszenie, potwierdzenie, panel-ksiedza, auth]
area_source: foundation
runtime_proof: not-run
error_tracker: brak (Cloudflare Workers Logs jako jedyny potok)
previous_report: null
findings: { critical: 11, high: 9, medium: 8, low: 2 }
---

# Audyt obserwowalności — zgłoszenie, potwierdzenie, panel księdza, auth (2026-12-22)

## 1. TL;DR

- **W całym `src/` są dwa wywołania `console.error`, oba w jednym pliku** (`src/lib/email.ts:47`).
  Poza kanałem e-mail aplikacja nie emituje ani jednej linii diagnostycznej.
- **Dwanaście miejsc odczytuje obiekt błędu z Supabase wyłącznie po to, żeby wybrać kod
  przekierowania, i porzuca go.** `error.code`, `error.message`, `error.details`, `error.hint`
  — wszystko ginie. To jeden mechanizm, nie dwanaście usterek.
- **Awaria infrastruktury renderuje się jako wina użytkownika.** Padnięte `is_parish_admin`
  pokazuje księdzu „To konto nie ma uprawnień do zgłoszeń". Padnięta funkcja statusu mówi
  parafianinowi „Ten link jest nieprawidłowy". Niedostępne Supabase Auth wygląda jak pomylone
  hasło. To nie tylko niewidoczność — to **zatruwanie ostatniego kanału diagnostycznego, jaki
  został**, czyli relacji użytkownika.
- **Jedyna ścieżka widoczna dla potoku jest systematycznie omijana.** Nieobsłużony wyjątek
  dociera do Workers Logs i byłby widoczny — ale kod konsekwentnie zamienia awarie na 302 i 200.
  Pełna awaria zapisu do bazy wygląda w metrykach Cloudflare identycznie jak normalny ruch.
- **Trzy komentarze w kodzie zapewniają o logowaniu, którego nie ma.** `reset-password.ts:33`
  mówi wprost: „Surowy komunikat Supabase zostaje w logach, nie w adresie". Nie zostaje.
  Następny czytelnik uzna obserwowalność za rozwiązaną.
- Konsekwencja operacyjna: **kompletna awaria bazy albo dostawcy auth jest nieodróżnialna od
  dnia bez ruchu.** Wykryje ją ksiądz albo parafianin telefonem, nie monitoring.

## 2. Model przechwytywania

| Element | Stan | Dowód |
|---|---|---|
| Runtime | Cloudflare Workers + Astro SSR, `output: "server"` | `astro.config.mjs:11,16`, `wrangler.jsonc:4` |
| Tracker błędów | **żaden** — zero zależności Sentry/Datadog/OTel, zero importów | `package.json`, grep po `src/` |
| Potok logów | **Cloudflare Workers Logs włączone** | `wrangler.jsonc: "observability": { "enabled": true }` |
| Granica przechwytywania | runtime Workera: nieobsłużone wyjątki + `console.*` | — |
| Własne strony 404/500 | brak — wyjątek propaguje do adaptera i staje się 500 | `ls src/pages/` |
| Logowanie w kodzie | **2 wywołania**, oba w jednym pliku | `src/lib/email.ts:47` |
| `catch` w `src/` | **1** | `src/lib/email.ts:79` |
| Granice błędów React | **0** — brak `ErrorBoundary`, `window.onerror`, `unhandledrejection` | grep po `src/` |
| Czyszczenie / próbkowanie | brak w repozytorium | — |

**Ścieżka widoczna istnieje i działa.** Nieobsłużony wyjątek dociera do Workers Logs. Problem
nie polega na braku potoku — polega na tym, co kod temu potokowi przekazuje.

**Założenia (poza repozytorium, nie są ustaleniami):**

- Zbieranie logów Workera jest włączone po stronie Cloudflare — **potwierdzone w repozytorium**
  przez `wrangler.jsonc`, ale retencja i widoczność w panelu są poza zasięgiem audytu.
- Tożsamość wdrożenia (wersja Workera) jest dopisywana przez platformę, nie przez kod.
  Nie zgłaszamy tego jako luki.
- Nie weryfikowano, czy ktokolwiek faktycznie czyta te logi ani czy istnieją alerty.

## 3. Co dociera do potoku

Wersja **wyłącznie statyczna** — sondy środowiska uruchomieniowego nie zostały uruchomione.

| Kształt awarii | Odpowiedź | Workers Logs | Werdykt |
|---|---|---|---|
| Nieudany `insert` do `submissions` | 302 → `/zgloszenie?error=submission_save_failed` | **nic** | niewidoczna |
| Nieudany RPC `confirm_submission` | 302 → formularz z `?error=confirm_failed` | **nic** | niewidoczna |
| Nieudany RPC `submission_status` | 200 „Nie znaleziono zgłoszenia" | **nic** | niewidoczna, i myląca |
| Nieudany RPC `is_parish_admin` | 200 „To konto nie ma uprawnień" | **nic** | niewidoczna, i oskarżająca |
| Nieudany `select` w panelu | 200 „Nie udało się połączyć z bazą danych" | **nic** | widoczna dla księdza, niediagnozowalna |
| Nieudany `update` w `handle.ts` | 302 → `?error=handle_status_failed` | **nic** | niewidoczna |
| Awaria `supabase.auth.getUser()` | 302 → `/auth/signin` | **nic** | nieodróżnialna od braku sesji |
| Awaria dostawcy auth przy logowaniu | 302 → `?error=signin_failed` | **nic** | nieodróżnialna od złego hasła |
| Nieudany `resetPasswordForEmail` | 302 → `?sent=1` | **nic** | aplikacja twierdzi, że się udało |
| Brak `SUPABASE_URL`/`KEY` | 302/200 z komunikatem | **nic** | totalna awaria udaje normalną pracę |
| Wyjątek w wyspie React | strona bez formularza | **nic** (klient) | poza granicą z definicji |
| Nieudana wysyłka e-maila | 302 z `&mail=<powód>` | **`console.error`** | **jedyna widoczna** |
| Nieobsłużony wyjątek w SSR | 500 | wyjątek | widoczna |

## 4. Systemowe przyczyny źródłowe

### RC-1 — Obiekt błędu służy do wyboru kodu przekierowania i jest porzucany

Mechanizm: `const { error } = await supabase…` → `if (error) return redirect("?error=…")`.
Błąd jest **odczytany** (więc linter milczy) i **nigdy nie zapisany**.

Lokalizacje: `src/pages/api/submissions.ts:120-126`, `src/pages/api/submissions/confirm.ts:52-54`,
`src/pages/api/submissions/handle.ts:96,102-106`, `src/pages/dashboard.astro:67-76`,
`src/pages/api/auth/signin.ts:13-18`, `signup.ts:13-18`, `reset-password.ts:30-35`,
`src/middleware.ts:17-21`.

Trzy warianty skrajne, gdzie błąd nie jest nawet destrukturyzowany:
`src/middleware.ts:24-27` (`getUser`), `src/pages/api/auth/forgot-password.ts:30`
(`resetPasswordForEmail`), `src/pages/api/auth/signout.ts:7` (`signOut`), oraz
`src/pages/dashboard.astro:64-66`, gdzie `adminCheck.error` nie jest czytany **ani razu**
(zweryfikowane: 0 trafień w pliku).

Dlaczego powstało: każda z tych decyzji jest lokalnie rozsądna — komunikat dla użytkownika
ma być ogólny, żeby nie wyciekał szczegół techniczny. Decyzja o maskowaniu **wobec użytkownika**
została pomylona z decyzją o niezapisywaniu **nigdzie**.

Wyjaśnia ustalenia: Z-1, P-1, P-3, P-4, PO-1, A-1, A-2, A-3, A-4.

### RC-2 — Awaria infrastruktury renderuje się jako wina użytkownika

Najgroźniejsza przyczyna, bo nie tylko ukrywa awarię, ale **fałszuje jej opis**.

- `src/pages/dashboard.astro:64-66` → padnięty RPC daje `data === null` → `isAdmin = false`
  → renderuje się ramka „To konto nie ma uprawnień do zgłoszeń" (`:144-152`). Awaria bazy
  zamienia się w zarzut wobec konta księdza.
- `src/pages/zgloszenie/status/[token].astro:24-26` → jedna gałąź `result.error || rows.length === 0`
  na: błąd RPC, brak klienta, nieistniejący token, zły format. Padnięta funkcja mówi każdemu
  parafianinowi „Ten link jest nieprawidłowy".
- `src/middleware.ts:16-21` → nieudana wymiana kodu wygląda identycznie jak link użyty drugi raz.
- `src/pages/api/auth/signin.ts:13-18` → niedostępny dostawca auth wygląda jak pomylone hasło.
- `src/lib/form-errors.ts:32` → brak konfiguracji daje „Spróbuj ponownie za chwilę" — obietnicę,
  która nigdy się nie spełni.

Skutek drugiego rzędu: zgłoszenie od użytkownika, czyli **jedyny pozostały kanał diagnostyczny**,
niesie fałszywą treść. „Zabraliście mi dostęp" zamiast „baza padła".

Wyjaśnia ustalenia: P-1, PO-2, A-1, A-4, Z-2.

### RC-3 — Jedyna widoczna ścieżka jest systematycznie omijana

Nieobsłużony wyjątek dociera do Workers Logs i byłby widoczny (brak własnych stron 500 —
sprawdzone). Ale `src/pages/api/submissions.ts` nie zwraca **żadnego** kodu poza 302: sukces,
błąd walidacji, brak bazy, awaria zapisu i limit dobowy są w potoku nieodróżnialne
(`:77,82,99,123,125,146`). Alert oparty na kodzie odpowiedzi — jedyna rzecz, którą Cloudflare
daje bez linijki kodu — pozostaje płaski podczas pełnej awarii.

Paradoks potwierdzony przez dwa audyty niezależnie: **jedyne awarie zostawiające ślad są
najmniej istotne.** `confirm.ts:30` (zniekształcone body) i `dashboard.astro:80`
(`rows.data === null` bez `error` → wyjątek) trafiają do logów przez przypadek.

### RC-4 — `createClient` zwraca `null` po cichu; sześć ścieżek, sześć zachowań

`src/lib/supabase.ts:6-8` — brak `SUPABASE_URL`/`SUPABASE_KEY` (oba `optional: true`) daje
`null` bez jednego logu. Sześć miejsc wywołania rozchodzi się **każde inaczej**:

| Miejsce | Zachowanie przy `null` |
|---|---|
| `middleware.ts:28-29` | `user = null` → wygląda jak wygaśnięcie sesji |
| `signout.ts:6-8` | `if (supabase)` **bez `else`** → 302 na `/`, ekran udaje udane wylogowanie, ciasteczka zostają |
| `submissions.ts:81-83` | 302 `?error=config_missing` |
| `confirm.ts:43-44` | 302 `?error=config_missing` |
| `dashboard.astro:82-83` | „Baza danych nie jest skonfigurowana" |
| `status/[token].astro:30-32` | „Nie znaleziono zgłoszenia" — **kłamie** |

Jedyny sygnał to baner z `src/lib/config-status.ts:15-27` — renderowany, nie logowany.

`signout.ts` jest osobnym problemem bezpieczeństwa: widoczny stan rozjeżdża się z faktycznym.

### RC-5 — Brak wspólnego kształtu wpisu; logi i tak nie dałyby się skorelować

W żadnym przepływie nic nie niesie `user.id`, `submission.id`, tokenu ani identyfikatora żądania.
`Astro.locals.user` służy wyłącznie do wyrenderowania adresu (`dashboard.astro:109`) i do bramki.
`CF-Connecting-IP` nie jest odczytywany nigdzie.

Konwencja **istnieje i jest dobra** — `src/lib/email.ts:33-48`: stały wyszukiwalny prefiks,
kod przyczyny, szczegół techniczny, jawna reguła „treść do logu nie trafia nigdy". Komentarz
w `dashboard.astro:73-75` sam wskazuje `F-01` jako wycinek, który miał tę konwencję ustalić.
Konwencja powstała — i nie wyszła poza moduł e-mail.

### RC-6 — Klient jest poza granicą z definicji

Dwie wyspy React (`signin.astro:16`, `signup.astro:16`, obie `client:load`) to jedyny
interaktywny element ekranu logowania. Zero granic błędu. Wyjątek przy hydracji kasuje
formularz; po stronie serwera nie ma śladu, bo granica przechwytywania to runtime Workera.

Zakres wąski — dotyczy wyłącznie logowania księdza, nie ścieżki parafianina (czyste formularze
serwerowe). Dlatego `high`, nie `critical`.

### RC-7 — Trzy komentarze zapewniają o logowaniu, którego nie ma

- `src/pages/api/auth/reset-password.ts:33`: „Surowy komunikat Supabase (np. o polityce haseł)
  **zostaje w logach**, nie w adresie." — nie zostaje; w tej ścieżce nie ma logowania.
- `src/pages/api/auth/signin.ts:16-17` i `signup.ts:16` budują ten sam fałszywy obraz.

To nie jest luka obserwowalności, tylko **luka w wiedzy zespołu o niej**. Kolejny czytelnik
uzna temat za zamknięty.

## 5. Ustalenia według obszarów

### Zgłoszenie parafianina

| # | Lokalizacja | Kategoria | Ważność | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| Z-1 | `api/submissions.ts:109-126` | missing-throw, identity-lost | **critical** | Awaria RLS, zmiana schematu, timeout: parafianin wraca na formularz, logi puste. Przy 100% nieudanych zapisów status 302 i normalny czas odpowiedzi. Giną `code`, `details`, `hint` — czyli to, co odróżnia naruszenie polityki od naruszenia ograniczenia | `console.error` przed oboma `return`, z `error.code`, trasą i `access_token` |
| Z-2 | `api/submissions.ts:80-83` ← `lib/supabase.ts:6-8` | flattened-response | **critical** | Skasowany sekret = każde zgłoszenie kończy się „Spróbuj ponownie za chwilę". Nigdy nie zadziała. Zero sygnału | log w `createClient`; rozważyć 503 zamiast 302 |
| Z-3 | `api/submissions.ts:89-100` | coverage-gap | **high** | Odrzucenie przez filtr wulgaryzmów nie tworzy wiersza i nie loguje. Nowy rdzeń łapiący zwykłe słowo = zgłoszenia znikają bez metryki. Komentarz w `profanity.ts:9-11` sam nazywa fałszywe odrzucenie najgorszym skutkiem | log bez treści: dopasowany rdzeń, kategoria, długość |
| Z-4 | `api/submissions.ts:77,82,99,123,125,146` | flattened-response | **high** | Endpoint zwraca wyłącznie 302. Sukces i pełna awaria zapisu są w potoku identyczne | 5xx dla awarii infrastruktury albo `outcome=` w logu przy każdym wyjściu |
| Z-5 | `lib/email.ts:45-49` | missing-context | **high** | Jedyny log mówi **że** kanał padł, nie **kogo** dotyczy. Nie da się odpowiedzieć, które zgłoszenia zostały bez kodu. Log odrzucenia i log potwierdzenia są identyczne w formie | przekazać `purpose` i `access_token`; logować obiekt, nie string |
| Z-6 | `api/submissions.ts:122` vs `migrations/20261217122000:27` | identity-lost | **medium** | Limit rozpoznawany przez `includes("daily_submission_limit_reached")` — dopasowanie podłańcucha. Zmiana formatu PostgREST przenosi trafienia do gałęzi „nie udało się zapisać", niewidocznie na zawsze | dopasowywać po `P0001`; logować nieznany błąd zapisu |
| Z-7 | `lib/email.ts:87-91` | coverage-gap | **medium** | `await response.text()` leży **poza** `try` z `:64-85`. Zerwany strumień = wyjątek z `send()` → 500 → osierocone zgłoszenie bez tokenu. **Dokładnie scenariusz, który komentarz w `:80-82` opisuje jako już naprawiony** — poprawka objęła jedną z dwóch dróg wyjścia | objąć odczyt ciała tym samym `try` |
| Z-8 | `api/submissions.ts:43-57` (gałąź `default`) | swallowed | **medium** | Rozjazd kontraktu formularz↔schemat daje pętlę: parafianin wysyła, wraca, rezygnuje. Masowa awaria wygląda jak jedna literówka | logować `issue.path` i `issue.code`, bez wartości |
| Z-9 | `lib/email.ts:59-61` | identity-lost | **low** | `not_configured` — stan projektowy — loguje się jako `console.error`, tak samo jak awaria Brevo. Alert na liczbę wpisów nie odróżni wyłączonego kanału od awarii | zejść na `console.warn` |

### Potwierdzenie kodem i strona statusu

| # | Lokalizacja | Kategoria | Ważność | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| PO-1 | `api/submissions/confirm.ts:50-54` | swallowed, identity-lost | **critical** | `confirm_submission` nigdy nie zwraca NULL, więc **100% trafień w tę gałąź to awaria systemu** — brak funkcji po migracji, odebrany `grant`, timeout. Typ `error: unknown` (`:50`) czyni `error.code` niedostępnym bez kolejnego rzutowania. Bramka prywatności nie przepuszcza nikogo, nikt się nie dowiaduje | rozdzielić `result.error` od `!result.data`; logować kod Postgresa i token |
| PO-2 | `zgloszenie/status/[token].astro:24-26,30-32` | flattened-response | **critical** | Jedna gałąź na błąd RPC, brak klienta, brak tokenu i token nieistniejący. Usunięta funkcja = **każdy** parafianin widzi komunikat sugerujący jego własny błąd, HTTP 200, logi puste | rozdzielić trzy stany; błąd RPC → log + 5xx |
| PO-3 | `api/submissions/confirm.ts:56-58` | identity-lost | **critical** | Kod zwrotny spoza allow-listy jest podmieniany w ciszy. Dopisanie nowego kodu w SQL albo literówka = nieskończona pętla „Spróbuj ponownie", zero śladu. Wartość z bazy ginie bezpowrotnie — nie da się jej odtworzyć nawet po fakcie | log z surową wartością `result.data` w gałęzi `??` |
| PO-4 | `confirm.ts:43-44`, `status/[token].astro:14,30-32` | flattened-response | **critical** | Brak konfiguracji: endpoint przekierowuje, strona statusu **kłamie** „Nie znaleziono zgłoszenia". Cały przepływ martwy, odpowiedzi 302/200 | log w gałęzi `!supabase`; strona statusu ma oddać błąd serwera |
| PO-5 | `confirm.ts:39,53,58` | noise | **high** | Jedyny nośnik rozróżnienia „zły kod" vs „padła funkcja SQL" to parametr w nagłówku `Location`, a nagłówki nie trafiają do logów. Nie da się policzyć nieudanych potwierdzeń ani oddzielić literówek od awarii | stany oczekiwane na `console.log`, awaryjne na `console.error` |
| PO-6 | `confirm.ts:61` | missing-context | **high** | Udane przekroczenie bramki nie emituje sygnału. Przepływ nie ma pulsu — spadek do zera jest nieodróżnialny od normy. Awarię wykryje ksiądz po kilku dniach ciszy | jeden `console.log` na sukces; linia bazowa |
| PO-7 | `status/[token].astro:20` vs `confirm.ts:11` | noise | **medium** | Asymetria: endpoint waliduje `z.uuid()`, strona wrzuca surowy parametr do RPC. Każdy skan bota = wyjątek `22P02` w tej samej gałęzi co prawdziwa awaria. Kanał błędu byłby zaszumiony | walidować UUID przed RPC; zły format → cichy 404 |
| PO-8 | `migrations/20261217160000:26-57` | identity-lost | **medium** | Funkcja nie ma `raise log` ani bloku `exception`. Nie wiadomo, czy padł odczyt, czy zapis. `update` nie jest sprawdzany — `return 'ok'` to deklaracja, nie potwierdzenie | `get diagnostics` przed `return 'ok'`; osobny kod przy zerze wierszy |
| PO-9 | `confirm.ts:30` | missing-context | **medium** | `formData()` bez zabezpieczenia — **jedyna awaria w tym przepływie docierająca do logów**, i bez tokenu. Najmniej istotna, najgorzej opisana | `try/catch` z tokenem z body |
| PO-10 | `confirm.ts:34` | flattened-response | **low** | Brak pola `token` → cicha degradacja `backTo` do `/zgloszenie`; parafianin ląduje na pustym formularzu bez wyjaśnienia | osobna gałąź z logiem |

### Panel księdza

| # | Lokalizacja | Kategoria | Ważność | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| P-1 | `dashboard.astro:64,66` | swallowed, flattened-response | **critical** | `adminCheck.error` nie jest czytany **nigdzie** (zweryfikowane: 0 trafień). Awaria RPC → `data === null` → `isAdmin = false` → ramka „To konto nie ma uprawnień". **Awaria infrastruktury renderuje się jako zarzut wobec konta.** 200 OK, zero logów | trzeci stan obok `true`/`false`: log + `loadError`, nie ścieżka „brak uprawnień" |
| P-2 | `dashboard.astro:67-76` | swallowed, identity-lost | **critical** | Komentarz mówi wprost „szczegół obecnie nigdzie nie trafia". Odmowa uprawnień, wyczerpany pool, błąd po migracji, timeout — jedno zdanie i żaden ślad. Diagnoza wyłącznie ze zrzutu ekranu od księdza | maskowanie zachować, `console.error` z `code` i `message` dodać |
| P-3 | `api/submissions/handle.ts:96,102-106` | swallowed, missing-context | **critical** | Obiekt błędu odrzucony bez odczytania jednego pola. Jedyny ślad to kod w query stringu kolejnego GET-a — znika po przeładowaniu. Ksiądz klika piąty raz, sprawa nie zamyka się nigdy | logować `error.code`, `submission.id`, `user.id`; notatki do logu nie wpuszczać |
| P-4 | `middleware.ts:24-27` | missing-throw | **critical** | `getUser()` destrukturyzuje tylko `data`; `error` nie jest nawet nazwany. Awaria GoTrue = wszyscy zalogowani wylatują naraz, a w logach **dzień bez ruchu wygląda identycznie**. Middleware biegnie na każdym żądaniu — najdroższy wiersz tego raportu | odebrać i zalogować `error`; rozróżnić „brak sesji" od „weryfikacja nieudana" |
| P-5 | `handle.ts:98-106` | missing-throw | **high** | Odmowa RLS (konto wypadło z `parish_admins`), nieistniejący wiersz i awaria bazy sklejone w jeden `if` z jednym kodem. PostgREST na odmowę zwraca **sukces z zerem wierszy**, więc regresja uprawnień to seria 302 nieodróżnialnych od ruchu | rozdzielić w logu, nie w komunikacie; zero wierszy przy adminie = sygnał |
| P-6 | `dashboard.astro:17,47-84`; `handle.ts:49,59-108` | missing-context | **high** | Żadne wyjście nie niesie `user.id` ani `submission.id`. Nawet po dodaniu logów nie dałoby się odpowiedzieć „które konto, które zgłoszenie" bez korelacji po czasie | ustalić kształt wpisu wzorem `LOG_PREFIX` z `email.ts:33` |
| P-7 | `dashboard.astro:80,267,286` | missing-throw | **medium** | `submissions = rows.data` bez sprawdzenia `null`; komentarz wyżej sam przyznaje, że przypisanie niczego nie weryfikuje. `data === null` przy `error === null` → wyjątek → 500. **Jedyna ścieżka tu, która cokolwiek zostawia w logach — przez przypadek** | `rows.data ?? []` + log; albo wygenerować typy `Database` |
| P-8 | `handle.ts:64-68` | identity-lost | **medium** | Z `parsed.error.issues` czytany tylko `issues[0].path[0]`. Zepsute renderowanie `value={submission.id}` daje cichą pętlę przekierowań i nikt się nie dowie, że to regresja | logować ścieżki i kody `issues`, bez wartości notatki |

### Uwierzytelnianie, sesja, reset hasła

| # | Lokalizacja | Kategoria | Ważność | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| A-1 | `middleware.ts:16-21` | swallowed, flattened-response | **critical** | `exchangeCodeForSession` ma tylko gałąź sukcesu. Kod z e-maila jest jednorazowy, więc **każda awaria wygląda identycznie jak prawidłowe ponowne użycie linku**. Dotyczy każdego żądania z `?code=`, na dowolnej ścieżce. Tędy idzie zakładanie i odzyskiwanie konta księdza (S-07/FR-013) | gałąź `else` z logiem; własny kod błędu rozróżniający „zużyty" od „wymiana nieudana" |
| A-2 | `api/auth/forgot-password.ts:30` | missing-throw, flattened-response | **critical** | Wynik `resetPasswordForEmail` **nie jest w ogóle destrukturyzowany**. Endpoint zawsze mówi „link jest już w drodze". Wyłączony mailer, przekroczony limit, `redirectTo` spoza listy dozwolonych — ksiądz czeka na e-mail, który nie przyjdzie. To jedyna ścieżka odzyskania jedynego konta administratora | nadal oddawać `?sent=1` (maskowanie istnienia konta jest słuszne), ale logować `error` |
| A-3 | `api/auth/signin.ts:13-18`, `signup.ts:13-18`, `reset-password.ts:30-35` | noise, identity-lost | **critical** | „Pomylone hasło" i „Supabase zwraca 503 / rate limit / projekt zapauzowany" dają **bajt w bajt ten sam wynik**. Nie da się rozróżnić ani w logach (puste), ani w metrykach (oba 302) | wspólny `logAuthFailure(op, error, ctx)` w trzech gałęziach |
| A-4 | `components/auth/SignInForm.tsx:36-40`, `SignUpForm.tsx:51-55` | coverage-gap | **high** | Wyjątek przy hydracji kasuje całą wyspę: formularz znika, zostaje nagłówek i link. Po stronie serwera nic. Dodatkowo `handleSubmit` woła `preventDefault()` **tylko** gdy walidacja odrzuci dane, więc wyjątek w `validate()` propaguje, a formularz wyśle się natywnie | `ErrorBoundary` z fallbackiem; endpoint `POST /api/client-error` robiący `console.error` |
| A-5 | `api/auth/signout.ts:6-8` | missing-throw | **high** | `if (supabase)` bez `else` i wynik `signOut()` odrzucony. Nieudane wylogowanie daje 302 na `/`, nagłówek przestaje pokazywać sesję, **ale ciasteczka mogą przeżyć i token zostaje ważny**. Awaria z konsekwencją bezpieczeństwa, zero śladu | odebrać `error`; tak czy owak wyczyścić ciasteczka lokalnie |
| A-6 | `api/auth/*.ts` (brak `console.*`) | missing-context | **high** | Nie da się policzyć nieudanych logowań ani powiązać ich z kontem czy IP (`CF-Connecting-IP` nieodczytywany nigdzie). Jedna literówka i tysiąc prób credential stuffingu wyglądają tak samo | linia audytu na wyjściu każdego endpointu auth |
| A-7 | `middleware.ts:15` + `lib/form-errors.ts:87-93` | swallowed | **medium** | Supabase odsyła z `?error=access_denied&error_code=otp_expired`; middleware czyta tylko `code`, a `formErrorMessage` dla nieznanego kodu zwraca `null`. Ksiądz dostaje stronę **bez żadnego komunikatu** | odczytać `error`/`error_code`, zalogować, zmapować |
| A-8 | `api/auth/reset-password.ts:14-16`, `auth/reset-password.astro:53-64` | noise | **medium** | Cztery różne przyczyny zbiegają się w jedno zdanie „Ten link wygasł albo został już użyty". Zgłoszenie „link nie działa" nie pozwala wybrać żadnej | rozróżnić kodem po poprawce A-1 |

### Platforma / instalacja

| # | Lokalizacja | Kategoria | Ważność | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| I-1 | `api/auth/reset-password.ts:33`, `signin.ts:16-17`, `signup.ts:16` | — (wiedza) | **high** | Trzy komentarze zapewniają, że surowy komunikat „zostaje w logach". Nie zostaje. Następny czytelnik uzna obserwowalność za rozwiązaną i nie zajrzy głębiej | poprawić komentarze razem z dodaniem logów, nie osobno |
| I-2 | `lib/supabase.ts:9` | — | **low** | Klient tworzony bez typu `Database`, więc odpowiedzi są `any`. Komentarz w `dashboard.astro:34-36` sam ostrzega, że TypeScript niczego nie sprawdzi. Pośrednio zachęca do pomijania obsługi błędów | wygenerować typy `Database` |

## 6. Zalecana kolejność poprawek

Uporządkowane według usuniętej ślepoty na jednostkę wysiłku.

1. **Jeden helper logujący, wzorowany na `src/lib/email.ts:33-48`.** Stały prefiks, kod
   przyczyny, szczegół techniczny, jawna reguła o danych osobowych. Nic nie naprawia sam,
   ale bez niego każda kolejna poprawka wymyśla własny format. *Zamyka: RC-5, P-6.*
2. **Log w `createClient` przy zwrocie `null`** (`lib/supabase.ts:6-8`). Jedna linia, sześć
   ścieżek przestaje milczeć. *Zamyka: RC-4, Z-2, PO-4, część A-5.*
3. **Rozpatrzyć `error` w czterech miejscach, gdzie nie jest nawet destrukturyzowany**:
   `middleware.ts:24` (`getUser`), `forgot-password.ts:30`, `signout.ts:7`,
   `dashboard.astro:64` (`adminCheck.error`). To cztery najcięższe ślepe plamy i cztery
   najkrótsze poprawki. *Zamyka: P-1, P-4, A-2, A-5.*
4. **Rozdzielić „awaria" od „wina użytkownika" w czterech ekranach** — panel bez uprawnień,
   strona statusu, ekran resetu hasła, ekran logowania. To poprawka **produktowa**, nie tylko
   logowanie: dziś aplikacja mówi użytkownikowi nieprawdę o przyczynie. *Zamyka: RC-2, PO-2, A-1, A-8.*
5. **Dołożyć `console.error` do ośmiu gałęzi z RC-1**, każda z kodem Postgresa i identyfikatorem
   encji. *Zamyka: Z-1, PO-1, PO-3, P-2, P-3, A-3.*
6. **Jeden log sukcesu na przepływ** (potwierdzenie kodem, zamknięcie sprawy). Bez linii bazowej
   nie da się zauważyć, że coś przestało działać. *Zamyka: PO-6.*
7. **Naprawić `email.ts:87-91`** — objąć `await response.text()` blokiem `try`. To **realna
   usterka**, nie luka obserwowalności: odtwarza błąd, który komentarz obok opisuje jako
   naprawiony. *Zamyka: Z-7.*
8. **`ErrorBoundary` wokół dwóch wysp + endpoint na błędy klienta.** Najwięcej pracy, najwęższy
   zakres. *Zamyka: RC-6, A-4.*

**Ograniczenia, których implementacja musi dotrzymać:**

- Bariera prywatności z PRD obejmuje także logi. Do logu nigdy nie trafia treść zgłoszenia,
  notatka księdza ani adres parafianina. `access_token` i `submission.id` wystarczają do
  odnalezienia wiersza i nie są danymi osobowymi.
- Maskowanie komunikatów wobec użytkownika jest świadomą decyzją bezpieczeństwa i zostaje.
  Poprawki rozdzielają **odpowiedź dla użytkownika** od **sygnału dla operatora**, nie znoszą
  pierwszego.
- `forgot-password` musi nadal zawsze odpowiadać `?sent=1`, żeby nie stać się narzędziem do
  sprawdzania, kto ma konto.

## 7. Zmiany od ostatniego audytu

Pierwsze uruchomienie — brak poprzedniego raportu do porównania.

## 8. Metoda i ograniczenia

**Przebieg:** cztery równoległe audyty obszarowe (zgłoszenie, potwierdzenie, panel, auth),
każdy tylko do odczytu, z wklejonym modelem przechwytywania. Przeszukanie całego repozytorium
oraz model przechwytywania wykonane w głównym kontekście.

**Zweryfikowane ręcznie przed włączeniem do raportu** (5 twierdzeń):

| Twierdzenie | Wynik |
|---|---|
| `await response.text()` poza `try` w `email.ts` | **potwierdzone** — `try` obejmuje wyłącznie `fetch` (`:64-85`) |
| `adminCheck.error` nie jest czytany nigdzie | **potwierdzone** — 0 trafień w pliku |
| Strona statusu nie waliduje UUID, endpoint waliduje | **potwierdzone** — `status/[token].astro:20` vs `confirm.ts:11` |
| `forgot-password` nie destrukturyzuje wyniku | **potwierdzone** — `await` bez przypisania |
| Komentarz w `reset-password.ts:33` o logach | **potwierdzone jako nieprawdziwy** — brak logowania w tej ścieżce |

**Liczby z przeszukania repozytorium:**

- `console.*` w `src/`: **2** (oba `console.error`, oba w `lib/email.ts:47`)
- `catch` w `src/`: **1** (`lib/email.ts:79`)
- miejsca z obiektem `error` z Supabase: **6** destrukturyzowanych + **4** gdzie wynik jest
  odrzucany bez destrukturyzacji
- granice błędów React / `window.onerror` / `unhandledrejection`: **0**
- wyspy React wysyłane do przeglądarki: **2** (oba ekrany logowania)
- własne strony 404/500: **0** (wyjątek SSR propaguje — ścieżka widoczna działa)

**Czego nie zweryfikowano:**

- **Sondy środowiska uruchomieniowego nie zostały uruchomione.** Wszystkie ustalenia są
  **wyłącznie statyczne**. Tabela §3 opisuje, co *powinno* się stać, nie co zaobserwowano.
- Nie sprawdzono, czy ktokolwiek czyta Workers Logs, jaka jest retencja ani czy istnieją alerty.
- Nie sprawdzono zachowania w panelu Cloudflare ani konfiguracji poza repozytorium.

**Następny krok z dowodem:** uruchomienie sond w izolowanym worktree z lokalnym fałszywym
endpointem (`scripts/fake-ingest.mjs` przy skillu) zamieniłoby tabelę §3 ze statycznej
w obserwowaną i dałoby punkt odniesienia dla trybu `--verify` po poprawkach.
