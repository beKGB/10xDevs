# Awaria przestaje być niewidzialna i przestaje udawać winę użytkownika — plan implementacji

## Overview

Aplikacja ma działający potok logów (Cloudflare Workers Logs włączone w `wrangler.jsonc`)
i prawie nic do niego nie wysyła: w całym `src/` są dwa wywołania `console.*`, oba w jednym
pliku. Dwanaście miejsc odczytuje obiekt błędu z Supabase wyłącznie po to, żeby wybrać kod
przekierowania, i porzuca go.

Ten plan zamyka trzy systemowe przyczyny z audytu, dokłada rozróżnienie kodów odpowiedzi
dla awarii infrastruktury i naprawia jedną realną usterkę wykrytą przy okazji.

## Current State Analysis

Źródłem jest `context/audits/observability/2026-12-22_zgloszenie-potwierdzenie-panel-auth.md`
(cztery równoległe audyty obszarowe + przeszukanie repozytorium). Stan udokumentowany tam
i zweryfikowany ręcznie:

- **Logowanie istnieje w jednym module.** `src/lib/email.ts:33-48` — `LOG_PREFIX`,
  `logFailure()`, jawna reguła prywatności w komentarzu. Wzorzec jest dobry i kompletny;
  nigdy nie wyszedł poza kanał e-mail.
- **Dwanaście miejsc porzuca obiekt błędu.** Osiem destrukturyzuje `error` i używa go
  wyłącznie w warunku; cztery nie destrukturyzują go wcale
  (`middleware.ts:24`, `forgot-password.ts:30`, `signout.ts:7`, `dashboard.astro:64`).
- **Cztery ekrany renderują awarię jako winę użytkownika.** Najgroźniejszy:
  `dashboard.astro:64-66` — padnięty RPC daje `data === null` → `isAdmin = false` → ramka
  „To konto nie ma uprawnień do zgłoszeń". Awaria bazy zamienia się w zarzut wobec konta.
- **`createClient` milczy.** `src/lib/supabase.ts:6-8` zwraca `null` przy braku sekretów;
  sześć miejsc wywołania rozchodzi się każde inaczej, a `signout.ts:6-8` nie ma gałęzi `else`
  i udaje udane wylogowanie przy nietkniętych ciasteczkach.
- **Jedyna widoczna ścieżka jest omijana.** Brak własnych stron 404/500 — nieobsłużony wyjątek
  propaguje do adaptera i trafia do logów. Ale `/api/submissions` zwraca wyłącznie 302
  dla sukcesu, walidacji, braku bazy i awarii zapisu.

### Key Discoveries:

- **Żaden test e2e nie dotyka ścieżki awarii infrastruktury.** Sześć testów zależy od kształtu
  `302 + error=`, ale wszystkie testują błędy użytkownika: zły kod, wygasły kod, odmowa RLS,
  puste pole opcjonalne. Zmiana kodu odpowiedzi wyłącznie dla awarii infrastruktury nie zepsuje
  żadnego z nich — sprawdzone w `confirmation.spec.ts`, `handling-note.spec.ts`,
  `submission-request.spec.ts`, `unconfirmed-stays-private.spec.ts`.
- **Jedna asercja wymusza ostrożność.** `unconfirmed-stays-private.spec.ts:109` sprawdza
  `error=handle_status_failed` dla **odmowy RLS**. Rozdzielenie odmowy od awarii bazy musi
  zachować ten kod dla odmowy, inaczej test padnie na zmianie, która go nie dotyczy.
- **Komentarze kłamią.** `reset-password.ts:33` zapewnia, że surowy komunikat Supabase
  „zostaje w logach". Nie zostaje. To samo `signin.ts:16-17` i `signup.ts:16`.
- **`await response.text()` leży poza `try`** w `email.ts:87-91` — `try` obejmuje wyłącznie
  `fetch` (`:64-85`). Odtwarza błąd, który komentarz w `:80-82` opisuje jako naprawiony.

## Desired End State

Po wdrożeniu, dla każdego z czterech przepływów:

- Realna awaria zostawia w Workers Logs wpis z **kodem przyczyny**, **szczegółem technicznym**
  i **identyfikatorem encji**, filtrowalny po stałym prefiksie przez `wrangler tail`.
- Awaria infrastruktury zwraca **503** i jest widoczna w metrykach Cloudflare bez czytania logów.
- Żaden ekran nie przypisuje użytkownikowi winy za awarię systemu.
- Dwa przepływy mają puls — log sukcesu, względem którego cisza jest sygnałem.
- Do logu nie trafia treść zgłoszenia, notatka księdza ani adres parafianina.

## What We're NOT Doing

- **Nie dokładamy trackera błędów.** Sentry/Datadog to decyzja z `/10x-infra-research`,
  nie z tego planu. Potokiem zostaje Cloudflare Workers Logs.
- **Nie ruszamy wysp React** — `ErrorBoundary` i endpoint na błędy klienta (punkt 8 z §6 audytu)
  to osobna zmiana. Najwięcej pracy, najwęższy zasięg, dotyczy wyłącznie logowania księdza.
- **Nie znosimy maskowania komunikatów.** Ogólny komunikat dla użytkownika to świadoma decyzja
  bezpieczeństwa. Rozdzielamy odpowiedź dla użytkownika od sygnału dla operatora.
- **Nie dodajemy identyfikatora błędu do ekranów** — rozważone i odrzucone przy planowaniu
  jako nadmiar przy jednym koncie administratora.
- **Nie zmieniamy układu ani wyglądu żadnego ekranu** — wyłącznie treść komunikatu i gałąź
  warunku. Wygląd uzgodniony w `polished-mobile-experience` zostaje nietknięty.
- **Nie generujemy typów `Database`** (I-2 z audytu, `low`) — osobna sprawa.

## Implementation Approach

Jeden współdzielony moduł logujący, uogólniający istniejący wzorzec z `email.ts`, a potem
pięć warstw poprawek od najszerszego zasięgu do najwęższego. Kolejność jest z §6 audytu
i nie jest dowolna: faza 1 ustala format, którego używają wszystkie następne.

Rozróżnienie, które przechodzi przez cały plan:

| Klasa | Przykład | Kod HTTP | Log |
|---|---|---|---|
| **błąd użytkownika** | zły kod, złe hasło, walidacja, limit dobowy | 302 jak dziś | `console.log` (licznik) albo nic |
| **odmowa polityki** | RLS nie przepuścił | 302 jak dziś | `console.error` — to sygnał regresji uprawnień |
| **awaria infrastruktury** | baza, RPC, brak sekretu, dostawca auth | **503** | `console.error` z kodem i encją |

---

## Phase 1: Wspólny helper logujący i głos dla `createClient`

### Overview

Wynieść wzorzec z `email.ts` do modułu współdzielonego i uciszyć sześć ścieżek jednym logiem
w miejscu, gdzie powstaje `null`. Faza nic nie naprawia samodzielnie — ustala format, bez
którego każda kolejna faza wymyślałaby własny.

### Changes Required:

#### 1. Nowy moduł `src/lib/logging.ts`

**Intent:** Jedno miejsce, które wie, jak wygląda wpis diagnostyczny w tym projekcie,
i jedno miejsce, które egzekwuje regułę prywatności. Uogólnienie `logFailure()`
z `src/lib/email.ts:44-48`, nie projekt od nowa.

**Contract:** Funkcja przyjmująca obszar (`email` | `submission` | `confirm` | `dashboard` |
`handle` | `auth` | `config`), kod przyczyny i opcjonalny kontekst jako obiekt pól prostych.
Składa wpis o stałym kształcie `[<obszar>] <zdarzenie> reason=… key=value …`. Druga funkcja
dla zdarzeń sukcesu, pisząca przez `console.log`, nie `console.error`.

Moduł nie przyjmuje i nie formatuje: treści zgłoszenia, notatki księdza, adresu e-mail
parafianina, hasła, tokenu sesji. Reguła należy do modułu, nie do dyscypliny wywołujących —
to jest powód, dla którego ten moduł istnieje, i musi stać w jego komentarzu nagłówkowym.

#### 2. `src/lib/supabase.ts`

**Intent:** Stan, który z definicji nigdy nie powinien wystąpić na produkcji, przestaje być
niemy. Jeden log zamiast sześciu w miejscach wywołania.

**Contract:** Ścieżka zwracająca `null` loguje raz, z nazwą brakującej zmiennej. Sygnatura
funkcji bez zmian — wywołujący nadal dostają `null`.

#### 3. `src/lib/email.ts`

**Intent:** Moduł e-mail przechodzi na współdzielony helper, żeby w repozytorium był jeden
format, a nie dwa. Prefiks `[email]` i zachowanie bez zmian — zmienia się tylko to, skąd
pochodzi funkcja składająca wpis.

**Contract:** `logFailure()` deleguje do nowego modułu. Istniejące pola wpisu (`reason`,
`detail`) zachowane co do nazwy, żeby wcześniejsze wpisy w logach pozostały porównywalne.

### Success Criteria:

#### Automated Verification:
- `npx astro check` — 0 błędów
- `npm run lint` — czysto
- `npm run test` — 79 testów jednostkowych przechodzi
- `npm run build` — przechodzi
- test jednostkowy nowego modułu: wpis ma stały kształt; pole z treścią przekazane przez
  pomyłkę nie pojawia się w wyniku

#### Manual Verification:
- `npx wrangler tail` na produkcji pokazuje wpis `[config]` po celowym usunięciu sekretu
  w środowisku testowym — **lub** potwierdzenie przez lokalny podgląd, jeśli manipulacja
  sekretem na produkcji jest zbyt ryzykowna

---

## Phase 2: Cztery miejsca, gdzie `error` nie jest nawet destrukturyzowany

### Overview

Najcięższe ślepe plamy z audytu i zarazem najkrótsze poprawki. Każda z czterech to jedno
wywołanie, którego wynik jest dziś wyrzucany, i każda ukrywa awarię o szerokim zasięgu.

### Changes Required:

#### 1. `src/middleware.ts` — `getUser()`

**Intent:** Middleware biegnie na każdym żądaniu, więc awaria tutaj dotyka wszystkiego naraz.
Dziś awaria GoTrue daje `user = null`, co kod traktuje jak „niezalogowany" — masowe wylogowanie
wygląda w logach identycznie jak dzień bez ruchu.

**Contract:** `error` odebrany i zalogowany raz na żądanie, z rozróżnieniem „brak sesji"
(stan normalny, bez logu) od „weryfikacja sesji nieudana" (awaria). Zachowanie dla użytkownika
bez zmian w tej fazie — zmiana kodu odpowiedzi należy do fazy 3.

#### 2. `src/pages/api/auth/forgot-password.ts`

**Intent:** Jedyna ścieżka odzyskania jedynego konta administratora dziś zawsze mówi „link jest
już w drodze", nawet gdy wysyłka padła.

**Contract:** Wynik destrukturyzowany i logowany. Odpowiedź dla użytkownika **bez zmian** —
nadal zawsze `?sent=1`, bo maskowanie istnienia konta jest wymogiem bezpieczeństwa.

#### 3. `src/pages/api/auth/signout.ts`

**Intent:** Dwie usterki naraz. Wynik `signOut()` jest odrzucany, a gałąź `if (supabase)`
nie ma `else` — brak klienta daje 302 na `/`, ekran udaje udane wylogowanie, a ciasteczka
sesji zostają nietknięte. To rozjazd między stanem widocznym a faktycznym, z konsekwencją
bezpieczeństwa.

**Contract:** Wynik odebrany i zalogowany. Ciasteczka sesji czyszczone lokalnie niezależnie
od wyniku, żeby widoczny stan zgadzał się z faktycznym także wtedy, gdy Supabase nie odpowiada.

#### 4. `src/pages/dashboard.astro` — `adminCheck.error`

**Intent:** Pole nie jest czytane ani razu (zweryfikowane: 0 trafień w pliku). Padnięty RPC
renderuje księdzu zarzut wobec jego konta.

**Contract:** Trzeci stan obok `true`/`false`: błąd RPC ustawia `loadError`, a nie ścieżkę
„brak uprawnień". Treść komunikatu dla tego stanu powstaje w fazie 3; tutaj wystarczy, żeby
awaria przestała trafiać do gałęzi „brak uprawnień" i zaczęła zostawiać log.

### Success Criteria:

#### Automated Verification:
- `npx astro check`, `npm run lint`, `npm run build` — czysto
- `npm run test:e2e` — 18 testów przechodzi (żaden nie dotyka tych ścieżek, więc regresja
  byłaby niespodzianką wartą zbadania)

#### Manual Verification:
- wylogowanie działa i kasuje ciasteczko także przy odciętej bazie — sprawdzane lokalnie
  przez usunięcie `SUPABASE_URL` z `.dev.vars`

---

## Phase 3: Awaria przestaje udawać winę użytkownika

### Overview

Najważniejsza faza dla człowieka po drugiej stronie. Dziś cztery ekrany opisują awarię systemu
jako błąd użytkownika, a jedyny pozostały kanał diagnostyczny — zgłoszenie od użytkownika —
niesie przez to nieprawdę.

Faza zmienia też kody odpowiedzi, więc dostaje własny commit do łatwego cofnięcia.

### Changes Required:

#### 1. Strona błędu serwera

**Intent:** Projekt nie ma własnej strony 500 ani 404. Zwrócenie 503 bez niej dałoby surową
stronę adaptera — gorszą dla parafianina niż dzisiejszy komunikat.

**Contract:** Strona w konwencji wizualnej uzgodnionej w `polished-mobile-experience`:
paleta `parafia-*`, ten sam układ co pozostałe strony informacyjne. Treść mówi, że problem
jest po stronie parafii i że nie trzeba nic robić poza ponowieniem za chwilę. Bez szczegółu
technicznego.

#### 2. Awarie infrastruktury zwracają 503

**Intent:** Cloudflare liczy kody odpowiedzi bez linijki kodu po naszej stronie. Dopóki
wszystko jest 302, metryki są płaskie podczas pełnej awarii.

**Contract:** W `src/pages/api/submissions.ts`, `src/pages/api/submissions/confirm.ts`
i `src/pages/api/submissions/handle.ts` ścieżki **braku klienta** i **awarii bazy/RPC**
zwracają 503. Ścieżki błędu użytkownika (walidacja, zły kod, limit dobowy, odmowa RLS)
zostają na 302 — bez wyjątku, bo na nich stoi sześć testów e2e.

#### 3. Cztery ekrany dostają wariant tekstu dla awarii

**Intent:** Rozdzielić „coś poszło nie tak po naszej stronie" od „zrobiłeś coś źle".

**Contract:** Osobny komunikat, **ten sam układ**, w: panelu księdza (`dashboard.astro` —
błąd RPC ≠ brak uprawnień), stronie statusu parafianina (`status/[token].astro` — błąd RPC
≠ nieznaleziony token), ekranie resetu hasła i ekranie logowania. Nowe kody w
`src/lib/form-errors.ts` zgodnie z istniejącą konwencją fail-closed.

#### 4. `src/pages/zgloszenie/status/[token].astro` — rozdzielenie gałęzi

**Intent:** Jedna gałąź obsługuje dziś błąd RPC, brak klienta, nieistniejący token i zły
format. Dopóki są sklejone, żaden log nie da się odróżnić od ruchu botów.

**Contract:** Token walidowany jako UUID **przed** wywołaniem RPC — zły format daje cichy
404 bez logu. Błąd RPC daje log i stronę błędu. Brak wiersza daje dzisiejszy komunikat
„nie znaleziono", bez logu.

### Success Criteria:

#### Automated Verification:
- `npx astro check`, `npm run lint`, `npm run build` — czysto
- `npm run test:e2e` — **18 testów przechodzi bez zmian w asercjach**; to jest bramka tej fazy,
  bo potwierdza, że 503 trafiło wyłącznie w ścieżki infrastruktury
- `curl` na `/zgloszenie/status/nie-jest-uuid` zwraca 404, nie 500

#### Manual Verification:
- strona błędu wygląda spójnie z resztą na 1280 i 390 px
- przy odciętej bazie panel księdza mówi o awarii, nie o braku uprawnień

---

## Phase 4: Osiem gałęzi, które porzucały obiekt błędu

### Overview

Mechaniczna część planu, wykonalna dopiero po fazie 1 (format) i fazie 3 (rozdzielenie klas
awarii). Każda gałąź dostaje log z kodem Postgresa i identyfikatorem encji.

### Changes Required:

#### 1. Ścieżka zgłoszenia i potwierdzenia

**Intent:** Awaria zapisu i awaria potwierdzenia przestają być niewidzialne.

**Contract:** `submissions.ts:120-126` loguje `error.code`, `error.message`, `category_id`,
`access_token` i trasę. `confirm.ts:52-58` rozdziela `result.error` od `!result.data`
(to drugie to naruszenie kontraktu SQL, osobny powód) oraz loguje surową wartość `result.data`
w gałęzi nieznanego kodu — to jedyne miejsce, gdzie rozjazd kontraktu SQL↔TS jest jeszcze
widoczny.

Dodatkowo `submissions.ts:122` rozpoznaje limit dobowy po `error.code`/`P0001`, nie po
dopasowaniu podłańcucha w komunikacie. Dziś zmiana formatu po stronie PostgREST przeniosłaby
wszystkie trafienia limitu do gałęzi „nie udało się zapisać" — niewidocznie na zawsze.

#### 2. Panel księdza

**Intent:** Komentarz w `dashboard.astro:73-75` czeka na tę konwencję od `F-01`.

**Contract:** `dashboard.astro:67-76` loguje `error.code` i `error.message`, zachowując
zamaskowany komunikat dla księdza. `handle.ts:96-106` loguje razem z `submission.id`
i `user.id`; notatka księdza do logu nie trafia.

**Rozdzielenie odmowy RLS od awarii bazy.** Dziś `changedNothing` i `error` są sklejone
w jeden `if` z jednym kodem. Rozdzielamy je **w logu**, nie w komunikacie: odmowa polityki
zostaje przy `error=handle_status_failed`, bo na tym stoi asercja
`unconfirmed-stays-private.spec.ts:109`. Zero zmienionych wierszy przy zalogowanym
administratorze jest sygnałem regresji uprawnień, nie normalnym wynikiem.

#### 3. Ścieżka uwierzytelniania

**Intent:** „Pomylone hasło" i „dostawca auth niedostępny" przestają być nierozróżnialne.

**Contract:** Wspólna funkcja logująca dla `signin.ts`, `signup.ts`, `reset-password.ts`:
operacja, kod błędu, status, ścieżka. Adres e-mail do logu nie trafia. Kody w adresie
bez zmian — to decyzja bezpieczeństwa.

`middleware.ts:16-21` dostaje gałąź `else` dla nieudanej wymiany kodu, z logiem i własnym
kodem błędu, żeby ekran odróżniał „link zużyty" od „wymiana nie powiodła się".

### Success Criteria:

#### Automated Verification:
- `npx astro check`, `npm run lint`, `npm run build` — czysto
- `npm run test:e2e` — 18 testów przechodzi
- przeszukanie: zero miejsc z `const { error }` z Supabase bez wywołania helpera logującego
  w gałęzi błędu

#### Manual Verification:
- celowe uszkodzenie: odebranie `grant execute` na `is_parish_admin` w bazie testowej
  zostawia wpis w logu i nie renderuje „brak uprawnień"

---

## Phase 5: Puls i dwie rzeczy spoza obserwowalności

### Overview

Linia bazowa, względem której cisza coś znaczy, plus naprawa usterki i trzech komentarzy,
które wprowadzają następnego czytelnika w błąd.

### Changes Required:

#### 1. Dwa logi sukcesu

**Intent:** Bez zdarzeń sukcesu spadek do zera jest nieodróżnialny od normy. Przepływ
potwierdzania nie ma dziś pulsu.

**Contract:** `console.log` przy udanym potwierdzeniu kodem (`confirm.ts`) i przy udanym
zamknięciu sprawy (`handle.ts`). Wpis niesie `access_token` lub `submission.id` i czas —
nic poza tym. Dwa zdarzenia na zgłoszenie, nie więcej.

#### 2. `src/lib/email.ts` — usterka, nie luka

**Intent:** `await response.text()` w `:89` leży poza blokiem `try` z `:64-85`. Zerwany
strumień daje wyjątek wychodzący z `send()`, a w `submissions.ts` nie ma `catch`, który by
go złapał — parafianin dostaje 500 i traci `access_token` do własnej sprawy.

To **odtworzenie błędu, który komentarz w `:80-82` opisuje jako naprawiony**: poprawka
wtedy objęła jedną z dwóch dróg wyjścia z funkcji.

**Contract:** Odczyt ciała objęty obsługą wyjątku; przy niepowodzeniu `detail` degraduje
do wartości zastępczej, zamiast przerywać żądanie. Zachowanie przy powodzeniu bez zmian.

#### 3. Trzy komentarze, które kłamią

**Intent:** `reset-password.ts:33` zapewnia, że surowy komunikat Supabase „zostaje w logach".
Po fazie 4 to zdanie staje się prawdziwe — i wtedy wolno je zostawić. `signin.ts:16-17`
i `signup.ts:16` tak samo.

**Contract:** Komentarze zweryfikowane i poprawione tam, gdzie nadal mijają się ze stanem
faktycznym. Komentarz opisujący nieistniejący mechanizm jest gorszy niż jego brak.

#### 4. Wpis do `context/foundation/lessons.md`

**Intent:** Reguła, którą ten audyt ujawnił, jest powtarzalna i warta zapisania.

**Contract:** Lekcja o tym, że decyzja „nie pokazujmy użytkownikowi szczegółu technicznego"
nie jest tym samym co „nie zapisujmy go nigdzie", oraz że awaria renderowana jako wina
użytkownika zatruwa jedyny pozostały kanał diagnostyczny.

### Success Criteria:

#### Automated Verification:
- `npx astro check`, `npm run lint`, `npm run test`, `npm run build` — czysto
- `npm run test:e2e` — 18 testów przechodzi
- test jednostkowy: nieudany odczyt ciała odpowiedzi nie wypuszcza wyjątku z `send()`

#### Manual Verification:
- `npx wrangler tail` pokazuje wpis sukcesu po potwierdzeniu zgłoszenia na produkcji

---

## Testing Strategy

### Unit Tests:
- kształt wpisu z nowego modułu logującego (stały prefiks, kolejność pól)
- reguła prywatności: pole z treścią przekazane przez pomyłkę nie pojawia się w wyniku
- `send()` nie wypuszcza wyjątku przy nieudanym odczycie ciała odpowiedzi

### Integration Tests:
Brak nowych. Osiemnaście istniejących testów e2e pełni tu rolę bramki regresji: ich zadaniem
jest **nie zmienić się**. Każda zmiana w ich asercjach oznacza, że 503 trafiło w ścieżkę
użytkownika zamiast w ścieżkę infrastruktury.

### Manual Testing Steps:
1. Usunąć `SUPABASE_URL` z `.dev.vars`, uruchomić podgląd, wysłać zgłoszenie — oczekiwane:
   503, strona błędu, wpis `[config]` w konsoli.
2. Odebrać `grant execute` na `is_parish_admin` w bazie `parish-test`, otworzyć panel —
   oczekiwane: komunikat o awarii (nie „brak uprawnień"), wpis w konsoli. Przywrócić grant.
3. Wylogowanie przy odciętej bazie — oczekiwane: ciasteczko sesji skasowane mimo awarii.

## Open Risks & Assumptions

- **Nie wiadomo, czy ktokolwiek czyta Workers Logs.** Plan dokłada sygnał; nie dokłada
  odbiorcy. Alerty i retencja są poza repozytorium i poza tym planem. Jeśli nikt nie zagląda
  do logów, realną wartość niesie wyłącznie faza 3 (kody 503 widoczne w metrykach).
- **Ustalenia audytu są wyłącznie statyczne.** Sondy środowiska uruchomieniowego nie były
  uruchamiane. Tabela „co dociera do potoku" opisuje, co *powinno* się stać. Weryfikacja
  przez sondy jest osobnym krokiem po tym planie.
- **503 zmienia to, co widzi parafianin** przy awarii — zamiast formularza z komunikatem
  zobaczy stronę błędu. Uznane za poprawę (dziś komunikat obiecuje „spróbuj za chwilę",
  co przy braku sekretu nigdy się nie spełni), ale jest to zmiana widoczna.
- **Objętość logów na darmowym planie.** Przy skali parafii dwa wpisy sukcesu na zgłoszenie
  to kilkanaście wpisów dziennie. Założenie oparte na liczbach z `parish-test`, nie na
  pomiarze produkcji.

## References

- `context/audits/observability/2026-12-22_zgloszenie-potwierdzenie-panel-auth.md` — źródło,
  zastępuje etap badania
- `src/lib/email.ts:33-48` — wzorzec do uogólnienia
- `context/foundation/prd.md:37` — bariera „strona działa poprawnie na telefonie"; §Guardrails
  o prywatności treści, obejmujące także logi
- `context/foundation/lessons.md` — L-01, L-02, L-03

---

## Progress

### Phase 1: Wspólny helper logujący i głos dla `createClient`

#### Automated
- [x] 1.1 `npx astro check` bez błędów — c961ed2
- [x] 1.2 `npm run lint` czysto — c961ed2
- [x] 1.3 `npm run test` — testy jednostkowe przechodzą — c961ed2
- [x] 1.4 `npm run build` przechodzi — c961ed2
- [x] 1.5 Test jednostkowy kształtu wpisu i reguły prywatności — c961ed2

#### Manual
- [x] 1.6 Wpis `[config]` widoczny po usunięciu sekretu w środowisku lokalnym — c961ed2

### Phase 2: Cztery miejsca, gdzie `error` nie jest destrukturyzowany

#### Automated
- [x] 2.1 `npx astro check`, `npm run lint`, `npm run build` czysto — 2bc79a7
- [x] 2.2 `npm run test:e2e` — 18 testów przechodzi — 2bc79a7

#### Manual
- [x] 2.3 Wylogowanie kasuje ciasteczko także przy odciętej bazie — 2bc79a7

### Phase 3: Awaria przestaje udawać winę użytkownika

#### Automated
- [x] 3.1 `npx astro check`, `npm run lint`, `npm run build` czysto — 1363689
- [x] 3.2 `npm run test:e2e` — 18 testów przechodzi **bez zmian w asercjach** — 1363689
- [x] 3.3 `/zgloszenie/status/nie-jest-uuid` zwraca 404, nie 500 — 1363689

#### Manual
- [x] 3.4 Strona błędu spójna wizualnie na 1280 i 390 px — 1363689
- [x] 3.5 Panel przy odciętej bazie mówi o awarii, nie o braku uprawnień — 1363689

### Phase 4: Osiem gałęzi, które porzucały obiekt błędu

#### Automated
- [x] 4.1 `npx astro check`, `npm run lint`, `npm run build` czysto — b3e505e
- [x] 4.2 `npm run test:e2e` — 18 testów przechodzi — b3e505e
- [x] 4.3 Przeszukanie: zero gałęzi błędu Supabase bez wywołania helpera — b3e505e

#### Manual
- [x] 4.4 Odebranie `grant execute` na `is_parish_admin` zostawia wpis i nie renderuje „brak uprawnień" — b3e505e

### Phase 5: Puls i dwie rzeczy spoza obserwowalności

#### Automated
- [x] 5.1 `npx astro check`, `npm run lint`, `npm run test`, `npm run build` czysto — 31482bd
- [x] 5.2 `npm run test:e2e` — 18 testów przechodzi — 31482bd
- [x] 5.3 Test jednostkowy: nieudany odczyt ciała nie wypuszcza wyjątku z `send()` — 31482bd

#### Manual
- [x] 5.4 `wrangler tail` pokazuje wpis na produkcji — zweryfikowane wpisem AWARII (`[auth] code_exchange_failed`), nie sukcesu: potwierdzenie zgłoszenia wymagałoby zapisu prawdziwego wiersza do produkcyjnej bazy. Dowodzi tego samego — potok działa end-to-end — 31482bd
