# Pokrycie ścieżki krytycznej parafianina — plan implementacji

## Overview

Faza 1 wdrożenia z `context/foundation/test-plan.md` dokłada warstwę e2e opartą o Playwright i pokrywa nią dwa ryzyka ze ścieżki krytycznej parafianina: zapis zgłoszenia dla **obu** ról bazodanowych (#1) oraz zachowanie statusu przy błędnym, wygasłym i poprawnym kodzie (#2). Plan **nie zmienia ani jednej linii kodu produkcyjnego** — dokłada testy, konfigurację narzędzia i kroki w CI.

## Current State Analysis

Projekt ma siedem testów jednostkowych, wszystkie w `src/lib/`, wszystkie czysto funkcyjne (`vitest.config.ts:43`). Zero testów dotyka `src/pages/`, `src/middleware.ts` ani `src/lib/supabase.ts`. `scripts/smoke.mjs` pokrywa wyłącznie ścieżkę logowania i asertuje tylko kod statusu oraz prefiks nagłówka `location` (`scripts/smoke.mjs:35`) — nigdy nie czyta ciała odpowiedzi i nigdy nie dotyka `/zgloszenie`.

Ograniczenia zastane, w których trzeba się zmieścić:

- **Docker jest zablokowany na maszynie dewelopera** — polityka środowiska, nie brak chęci. `docker: command not found`, podman też nie, więc `npx supabase start` nie ma czego podnieść. CLI Supabase jest przy tym podlinkowany do **zdalnego projektu produkcyjnego** `parish-website`, a `.env` wskazuje na produkcję. Konsekwencja: uruchomienia lokalne wymagają osobnej zdalnej bazy testowej, a jedyną bazą, jaką testy mogłyby trafić przez pomyłkę, jest produkcja. Obie rzeczy kształtują ten plan.
- **Rola bazodanowa jest funkcją ciasteczka, nie trasy.** `createClient` przekazuje nagłówek `Cookie` żądania do `createServerClient` (`src/lib/supabase.ts:9-14`), a `/zgloszenie` i `/api/submissions` nie są w `PROTECTED_ROUTES` (`src/middleware.ts:4`). Ten sam publiczny formularz trafia do Postgresa jako `anon` albo `authenticated`, zależnie od sesji w przeglądarce. Ta różnica wywołała awarię produkcyjną opisaną w `supabase/migrations/20261221170000_authenticated_insert_submissions.sql:4-12` i dziś nie chroni jej żaden test.
- **Kod weryfikacyjny nie opuszcza serwera inaczej niż przez HTTP API Brevo** (`src/lib/email.ts:17`, `:58`). Przekierowanie niesie sam `access_token` (`src/pages/api/submissions.ts:146`). Lokalny inbucket widzi wyłącznie pocztę autoryzacyjną Supabase, a CI wyklucza mailpit (`.github/workflows/ci.yml:43`). Gałąź pozytywna potwierdzenia wymaga odczytu wiersza rolą serwisową.
- **Stub `astro:env/server` w Vitest eksportuje `undefined` dla każdego sekretu** (`vitest.config.ts:31`), więc `createClient()` zwraca tam `null`. Testy oparte o bazę nie zmieszczą się w obecnej konfiguracji Vitest bez jej rozszczepienia — dlatego mieszkają w Playwright.
- **`npm run test` nie pada w żadnym jobie CI** (`.github/workflows/ci.yml:10-57`).
- **Trigger limitu dobowego** przerywa czwarty insert na ten sam adres w ciągu 24 h (`supabase/migrations/20261217122000_daily_submission_limit.sql:21-29`).
- **Filtr wulgaryzmów zwiera obieg przed insertem** (`src/pages/api/submissions.ts:89-100`) — treść fixture'a nie może w niego trafić, bo wtedy wiersz w ogóle nie powstanie.

### Key Discoveries:

- `.github/workflows/ci.yml:41-57` — **job `smoke` już dziś sam podnosi lokalnego Supabase i niszczy go po przebiegu** (`npx supabase stop --no-backup`, `:57`). Istnieje więc gotowe, izolowane środowisko bazodanowe, którego nikt nie musi instalować. To przesądza o kształcie planu bardziej niż cokolwiek innego.
- `src/pages/api/submissions.ts:146` kontra `:120-126` — **powodzenie i porażka zapisu są rozróżnialne po samym przekierowaniu**. Ryzyko #1 jest w całości testowalne bez dostępu do bazy.
- `supabase/migrations/20261217121000:19-32` — `public.submission_status(uuid)` jest `security definer`, nadana roli `anon`, i zwraca status **bez treści wiadomości**. Gotowa wyrocznia dla testu, nie naruszająca bariery prywatności z PRD.
- `supabase/migrations/20261217160000_confirmation_code.sql:39-41` — wygaśnięcie porównywane w SQL, fail-closed na `NULL`. TTL 30 minut (`src/pages/api/submissions.ts:12`), więc wygaśnięcia nie da się doczekać w teście — trzeba cofnąć `code_expires_at` rolą serwisową.
- `src/pages/dashboard.astro:49-52` — panel **nie filtruje** domyślnie po statusie, więc niepotwierdzone zgłoszenia są w nim widoczne. Asercja „nie ma tego w panelu" byłaby czerwona od pierwszego uruchomienia i nie z powodu wady.
- `scripts/smoke.mjs:5` — wzorzec unikalnego adresu na przebieg, do powtórzenia w fixture'ach.
- **Sprawdzone na żywo w `parish-test` 2026-12-22, po zastosowaniu wszystkich 19 migracji:**
  - `anon` dostaje `42501 permission denied` na `select` z `submissions` — bariera prywatności z PRD działa.
  - `anon` **może** wołać `submission_status` (HTTP 200). Wyrocznia statusu dla gałęzi negatywnych jest potwierdzona empirycznie, nie wywnioskowana z lektury migracji.
  - **`service_role` nie ma żadnych uprawnień do `submissions`** — ani `select`, ani `insert` (`42501`). `20261217101500_grant_table_privileges.sql` nadaje je wyłącznie rolom `anon` i `authenticated`. Założenie „rola serwisowa odczyta wiersz" było **błędne** i jest tu skorygowane.
  - Połączenie bezpośrednie `db.<ref>.supabase.co:5432` rozwiązuje się **wyłącznie po IPv6** i jest nieosiągalne z maszyny dewelopera. Dostęp do bazy spoza PostgREST wymaga poolera albo lokalnego stosu.

## Desired End State

Job `smoke` w CI uruchamia testy Playwright przeciw efemerycznemu Supabase, który sam podnosi, i pokrywa:

- anonimowe zgłoszenie dochodzące do strony z tokenem,
- to samo zgłoszenie wysłane z aktywną sesją — czyli regresję z produkcji,
- żądanie z **pominiętym** polem opcjonalnym,
- błędny kod nieruszający statusu,
- wygasły kod nieruszający statusu,
- poprawny kod przestawiający status,
- ponowne użycie poprawnego kodu.

Weryfikacja: zepsucie polityki INSERT dla `authenticated` w migracji musi zapalić test z Fazy 2 na czerwono; cofnięcie `confirm_submission` do akceptowania wygasłego kodu musi zapalić test z Fazy 3.

Lokalnie te same testy chodzą przeciw **drugiemu projektowi Supabase**, poświadczanemu przez `.env.test`.

**Produkcyjna baza nie jest dotykana przez żaden test, nigdy.** Bezpiecznik przepuszcza wyłącznie dwa cele — adres lokalny (CI) albo identyfikator projektu testowego — i przerywa przebieg, zanim wystartuje pierwszy test. Lista dozwolonych, nie lista zakazanych.

`context/foundation/test-stack.md` opisuje warstwę e2e. §6 planu testów przestaje być zbiorem `TBD` dla wzorców, które ta faza dostarczyła.

## What We're NOT Doing

- **Nie zmieniamy kodu produkcyjnego.** Decyzja użytkownika. Wada „niepotwierdzone zgłoszenie dociera do księdza z pełną treścią" jest zapisana jako `F-02` w roadmapie i ma własny wycinek. Ten plan asertuje **status**, a nie nieobecność w panelu.
- **Nie uruchamiamy testów przeciw bazie produkcyjnej.** Decyzja użytkownika po przedstawieniu kosztów: wiersze testowe w panelu księdza obok prawdziwych spraw (to samo, co opisuje L-03 i czego dziewięć wierszy wciąż tam siedzi), produkcyjny klucz serwisowy omijający całe RLS w GitHub Actions, konta testowe w Supabase Auth.
- **Nie instalujemy Dockera** — zablokowany przez politykę środowiska. Stąd drugi projekt Supabase zamiast lokalnego stosu.
- **Nie kierujemy CI na projekt testowy.** Job `smoke` zostaje przy własnym efemerycznym stosie. Powód: dwa równoległe przebiegi uderzające w jedną zdalną bazę kolidują — trigger limitu dobowego liczy wiersze po adresie e-mail, a testy potwierdzania mutują status tych samych wierszy. Dałoby to losowe czerwone przebiegi bez wady w kodzie.
- **Nie naprawiamy braku warunku na stan wyjściowy w ścieżce oznaczania jako obsłużone** (`src/pages/api/submissions/handle.ts:88-91`). Należy do `F-02`.
- **Nie dokładamy ograniczenia prób zgadywania kodu.** Badanie wykryło brak licznika i blokady; kandydat do dopisania przy `--refresh`, nie zakres Fazy 1.
- **Nie usuwamy dziewięciu wierszy `[DANE TESTOWE]` z produkcji.** Osobna sprawa.
- **Nie piszemy testów wizualnych ani a11y** — §7 planu testów wyklucza je świadomie.
- **Nie rozszczepiamy konfiguracji Vitest.** Testy oparte o bazę mieszkają w Playwright.
- **Nie ruszamy `scripts/smoke.mjs`.** Działa, jest bramką i pokrywa inną ścieżkę.
- **Nie nadajemy uprawnień roli `service_role` na tabeli `submissions`.** Migracja rozwiązałaby problem Fazy 3 jedną linią, ale zastosowałaby się także do produkcji. Dziś wyciek produkcyjnego klucza serwisowego **nie** daje dostępu do treści zgłoszeń, bo `service_role` nie ma grantu — to przypadkowa, ale realna warstwa ochrony nad tabelą z prywatnymi sprawami parafian. Nie zdejmujemy jej dla wygody testu.

## Implementation Approach

**Dwa środowiska, każde z innego powodu.** W CI job `smoke` już podnosi własnego Supabase i niszczy go przez `supabase stop --no-backup` — czysta baza na każdy przebieg, za darmo, bez niczyjej instalacji. Lokalnie, gdzie Docker jest zablokowany, tę samą rolę pełni **drugi projekt Supabase** (darmowy plan daje dwa aktywne projekty; produkcja zajmuje jeden). Testy są identyczne, zmienia się wyłącznie adres bazy.

**Dryf schematu dostaje mechanizm, nie ostrzeżenie.** Projekt testowy to zdalna baza, więc migracje trzeba do niego wypchnąć osobno — a zapomniana migracja daje testy zielone przeciw schematowi, którego produkcja już nie ma. To gorsze niż brak testów, bo daje fałszywą pewność. Dlatego przebieg lokalny **przerywa się**, gdy lista migracji zastosowanych w projekcie testowym nie zgadza się z `supabase/migrations/`. Ciche kłamstwo zamienia się w głośną awarię z instrukcją, co uruchomić.

**Link CLI jest foot-gunem i plan go nie używa.** `supabase link` przestawia cel wszystkich kolejnych poleceń, a dziś wskazuje na produkcję. Każda operacja na bazie testowej adresuje ją **jawnie**, bez przestawiania linku — inaczej pierwsze `db push` z pamięci poleci na produkcję.

**Playwright mimo że koszt × sygnał wskazywałby HTTP.** Uczciwy zapis: formularz to zwykły serwerowy `POST` bez JavaScriptu (`src/pages/zgloszenie.astro:28`), więc przeglądarka nie dokłada sygnału dla tych dwóch ryzyk — rozbudowa `scripts/smoke.mjs` byłaby tańsza i dawała ten sam sygnał. Wybór wynika z trzech rzeczy spoza osi koszt × sygnał: jest treścią lekcji M3L4; Faza 2 wdrożenia (bramka auth, ryzyko #3) naprawdę skorzysta z przeglądarki; a wymóg certyfikacyjny „test weryfikujący działanie z perspektywy użytkownika" czyta się jednoznaczniej przy teście przeglądarkowym. Decyzja użytkownika, podjęta świadomie wobec przedstawionego kompromisu.

**Dwie warstwy wewnątrz Playwright.** Testy przeglądarkowe (`page`) tam, gdzie liczy się ścieżka użytkownika i sesja. Testy na poziomie żądania (`request`) tam, gdzie przeglądarka nie potrafi wyrazić przypadku — pole **pominięte** w ładunku to taki przypadek, bo puste pole tekstowe w przeglądarce wysyła pusty ciąg, a nie brak pola. To jest różnica, na której wyłożyło się L-02.

**Wyrocznia statusu bez poświadczeń.** Gałęzie negatywne ryzyka #2 czytają status przez stronę `/zgloszenie/status/<token>`, która opiera się na `submission_status(uuid)`. Żadnych kluczy, zero ryzyka, że test obejdzie barierę prywatności, której broni.

**Rola serwisowa wyłącznie tam, gdzie nie ma alternatywy** — odczytanie kodu i cofnięcie `code_expires_at` w przeszłość. Klucz pochodzi z efemerycznego stosu w runnerze i nie opuszcza joba.

**Bezpiecznik lokalności jest tu ważniejszy niż w pierwotnym szkicu.** CLI Supabase na maszynie dewelopera jest podlinkowany do projektu produkcyjnego, a `.env` wskazuje na produkcję. Pomyłka w konfiguracji oznaczałaby zapis testowych zgłoszeń do panelu księdza — czyli dokładnie L-03. Bezpiecznik przerywa przebieg, zanim wystartuje pierwszy test, jeśli adres Supabase nie jest lokalny. Znacznik `[TEST E2E]` w treści zostaje mimo to: jest tani, a gdyby bezpiecznik kiedyś zawiódł, wiersz będzie rozpoznawalny w panelu.

## Critical Implementation Details

**Kolejność serwera w CI jest odwrotna do idiomu Playwright.** Typowe `reuseExistingServer: !process.env.CI` zakłada, że w CI nikt jeszcze nie słucha na porcie. Tutaj jest przeciwnie: job `smoke` sam podnosi `npm run preview -- --port 4321` w tle i czeka na niego curlem (`.github/workflows/ci.yml:53-55`), zanim cokolwiek się uruchomi. Playwright musi więc **ponownie użyć** tego serwera, a nie startować drugiego na zajętym porcie. To ten sam zbudowany artefakt, który sprawdza smoke — ponowne użycie jest tu poprawne, nie jest obejściem.

**Ślady są jedyną powierzchnią debugowania.** Bez uruchomień lokalnych nikt nie zobaczy nieudanego testu na własnym ekranie. Wrzucanie `trace` i zrzutów jako artefaktu przy niepowodzeniu nie jest udogodnieniem — jest warunkiem, żeby czerwony przebieg dało się w ogóle zdiagnozować. Dlatego ląduje w Fazie 1, nie na końcu.

**Weryfikacja ręczna też kosztuje push.** Kryteria w stylu „usuń politykę i zobacz czerwony test" wymagają gałęzi jednorazowej: zmiana w migracji, push, obserwacja czerwonego CI, usunięcie gałęzi. To jest realna cena wyboru „tylko CI" i jest zapisana wprost w kryteriach, zamiast udawać, że da się to zrobić lokalnie.

## Faza 1: Infrastruktura Playwright, uruchomienie w CI i test zalążkowy

### Bramka ręczna — przed rozpoczęciem fazy

Dwie rzeczy należą do użytkownika i agent ich nie wykona:

1. **Założenie drugiego projektu Supabase** w panelu (darmowy plan daje dwa aktywne; produkcja zajmuje jeden). Region dowolny — to baza testowa.
2. **Wypchnięcie migracji z `supabase/migrations/` do tego projektu** oraz wpisanie jego adresu, klucza publikowalnego i klucza serwisowego do `.env.test`. **Żadna z tych wartości nie trafia do rozmowy ani do repozytorium.**

Faza jest wykonalna bez tego — testy pojadą w CI — ale lokalne uruchomienia i kontrola dryfu zaczną działać dopiero po tej bramce.

### Overview

Jednorazowa konfiguracja Playwright przez `/10x-e2e-setup` **wraz z podłączeniem do CI** — bo bez tego żaden test z tego planu nie jest weryfikowalny. Testem zalążkowym jest **anonimowa połowa ryzyka #1**, żeby nie powstał test na wyrzucenie.

### Changes Required:

#### 1. Konfiguracja Playwright

**File**: `playwright.config.ts` (nowy)

**Intent**: Dać testom zbudowany artefakt produkcyjny zamiast serwera deweloperskiego — tę samą rzecz, którą sprawdza smoke i którą wdraża `deploy`.

**Contract**: `testDir: "tests/e2e"`, `use.baseURL` na porcie 4321 (port z `.github/workflows/ci.yml:53`), `webServer` oparty o build + preview, `trace` i `screenshot` przy niepowodzeniu, projekt `setup` zapisujący `storageState`. `reuseExistingServer: true` — uzasadnienie w Critical Implementation Details.

#### 2. Bezpiecznik lokalności

**File**: `tests/e2e/guards.ts` (nowy) lub równoważny krok w projekcie `setup`

**Intent**: Uczynić fizycznie niemożliwym uruchomienie tych testów przeciw produkcji. CLI jest podlinkowany do produkcji, `.env` też na nią wskazuje, a testy zapisują wiersze — L-03 opisuje, co się dzieje, gdy takie wiersze wylądują w bazie z prawdziwymi danymi.

**Contract**: Odczyt adresu Supabase ze środowiska i przerwanie, jeśli cel nie jest na **liście dozwolonych**: host lokalny (`localhost`, `127.0.0.1`) albo identyfikator projektu testowego. Lista dozwolonych, nigdy lista zakazanych — nowy projekt produkcyjny ma być odrzucony domyślnie, nie przepuszczony przez przeoczenie. Uruchamiany raz, przed jakimkolwiek testem. Przerwanie, nie pominięcie.

#### 3. Logowanie raz, do `storageState`

**File**: `tests/e2e/auth.setup.ts` (nowy)

**Intent**: Oddzielić koszt logowania od testów, które sesji potrzebują — Faza 2 używa go do odtworzenia regresji produkcyjnej.

**Contract**: Rejestracja albo logowanie przez istniejące endpointy (`src/pages/api/auth/signup.ts`, `signin.ts`), zapis stanu do pliku poza repozytorium. Lokalne potwierdzenia e-mail są wyłączone (`supabase/config.toml:209`), więc rejestracja wystarcza bez skrzynki.

#### 4. Test zalążkowy — anonimowe zgłoszenie

**File**: `tests/e2e/submission-anonymous.spec.ts` (nowy)

**Intent**: Udowodnić, że parafianin bez konta przechodzi formularz i dostaje stronę ze swoim tokenem.

- **Asertowane zachowanie**: po wysłaniu formularza przeglądarka ląduje na `/zgloszenie/wyslane` z niepustym parametrem `token`.
- **Łapana regresja**: zerwanie ścieżki zapisu dla roli `anon` — brak polityki, brak grantu, zmiana defaultu kolumny `status` łamiąca `with check`.
- **Źródło z badania**: `src/pages/api/submissions.ts:146` (sukces) kontra `:120-126` (porażka).
- **Przypadek brzegowy**: unikalny adres na przebieg (wzorzec z `scripts/smoke.mjs:5`), żeby trigger limitu dobowego nie wywrócił czwartego uruchomienia.
- **Unikany antywzorzec**: asercja na samym kodzie 200. Strona błędu też zwraca 200 — rozstrzyga cel przekierowania i obecność tokenu.

#### 5. Poświadczenia bazy testowej

**File**: `.env.test` (nowy, poza repozytorium) i `.env.example`

**Intent**: Oddzielić adres bazy testowej od `.env`, które wskazuje na produkcję. Jeden plik, jedno przeznaczenie — zmniejsza szansę, że ktoś uruchomi testy z produkcyjnym adresem w środowisku.

**Contract**: `.env.test` niesie adres projektu testowego, jego klucz publikowalny i klucz serwisowy; jest w `.gitignore`. `.env.example` zyskuje zakomentowany blok opisujący te trzy zmienne i wskazujący, skąd je wziąć. **Żadna wartość nie trafia do repozytorium ani do rozmowy.**

#### 6. Kontrola dryfu schematu

**File**: `tests/e2e/guards.ts` albo osobny skrypt wołany przez projekt `setup`

**Intent**: Projekt testowy jest zdalny, więc jego schemat może zostać w tyle za `supabase/migrations/`. Testy zielone przeciw nieaktualnemu schematowi są gorsze niż brak testów.

**Contract**: Porównanie migracji zastosowanych w bazie testowej z plikami w `supabase/migrations/` i **przerwanie** przy rozbieżności, z komunikatem podającym polecenie wypychające. Krok pomijany, gdy celem jest baza lokalna w CI — tam migracje stosuje sam start stosu. Adresowanie bazy testowej **jawne**, bez `supabase link`.

#### 7. Uruchomienie testów w CI

**File**: `.github/workflows/ci.yml`

**Intent**: Dać testom jedyne miejsce, w którym mogą biec. Bez tego kroku Fazy 1–3 nie mają żadnego sposobu weryfikacji.

**Contract**: W jobie `smoke`, po `npm run smoke` i przed `supabase stop`: instalacja przeglądarki Playwright i uruchomienie testów przeciw już działającemu podglądowi. Zachowanie istniejącego `if: always()` na kroku zatrzymującym Supabase.

#### 8. Adres bazy w CI

**File**: `.github/workflows/ci.yml`

**Intent**: Udostępnić Fazie 3 odczyt wiersza. Przeniesione tutaj z końcowej fazy, bo gałęzie wymagające bazy nie mają innego miejsca uruchomienia niż ten job.

**Contract**: Rozszerzenie istniejącej ekstrakcji (`:44`) o `DB_URL` obok `API_URL` i `ANON_KEY`. Wskazuje lokalny stos w runnerze, nie jest sekretem repozytorium i nie opuszcza joba. `SERVICE_ROLE_KEY` **nie jest potrzebny** — rola serwisowa nie ma uprawnień do tej tabeli.

#### 9. Ślady jako artefakt

**File**: `.github/workflows/ci.yml`

**Intent**: Bez uruchomień lokalnych ślad z CI jest jedynym sposobem zobaczenia, dlaczego test padł.

**Contract**: Krok wrzucający raport i ślady Playwright przy niepowodzeniu joba.

#### 10. Skrypt uruchomieniowy

**File**: `package.json`

**Intent**: Jedno polecenie dla CI i dla człowieka w dniu, w którym pojawi się lokalna baza.

**Contract**: Skrypt `test:e2e`.

#### 11. Pliki poza repozytorium

**File**: `.gitignore`

**Intent**: `storageState` niesie żywy token sesji, a raporty Playwright to artefakty budowania.

**Contract**: Wpisy na katalog raportów, katalog wyników i plik stanu sesji.

#### 12. Zapis warstwy

**File**: `context/foundation/test-stack.md` (nowy)

**Intent**: Utrwalić, czym ta warstwa jest i jak ją uruchomić — `/10x-e2e` z Fazy 2 wdrożenia będzie to czytać. Musi odnotować dwa środowiska uruchomieniowe — efemeryczny stos w CI i drugi projekt Supabase lokalnie — oraz dlaczego CI nie korzysta z tego drugiego.

**Contract**: Sekcja `## E2E` wg schematu `/10x-e2e-setup`.

### Success Criteria:

#### Automated Verification:

- Job `smoke` zielony na pushu, z krokiem Playwright wykonanym po `npm run smoke`
- Test zalążkowy przechodzi w CI — anonimowe zgłoszenie dociera do strony z tokenem
- `npm run lint` i `npx astro check` przechodzą
- `npm run test` nadal przechodzi — konfiguracja Vitest nie zbiera plików z `tests/e2e/`
- Bezpiecznik przerywa przebieg, gdy cel nie jest na liście dozwolonych — w szczególności przy adresie produkcyjnym
- Kontrola dryfu przerywa przebieg, gdy schemat projektu testowego nie zgadza się z `supabase/migrations/`

#### Manual Verification:

- Ponowne uruchomienie `/10x-e2e-setup` nie zmienia żadnego pliku
- Po celowo zepsutym teście artefakt ze śladami jest do pobrania z nieudanego przebiegu
- Po bramce ręcznej: `npm run test:e2e` przechodzi lokalnie przeciw projektowi testowemu
- `.env.test` nie jest śledzony przez git, a `.env.example` opisuje jego trzy zmienne bez wartości

---

## Faza 2: Ryzyko #1 domknięte — druga rola i pominięte pole

### Overview

Faza 1 pokryła połowę anonimową. Ta faza dokłada połowę, która faktycznie wywaliła się na produkcji, oraz przypadek brzegowy z L-02.

### Changes Required:

#### 1. Zgłoszenie z aktywną sesją

**File**: `tests/e2e/submission-authenticated.spec.ts` (nowy)

**Intent**: Odtworzyć regresję produkcyjną z 2026-12-21 i trwale ją zabramkować.

- **Asertowane zachowanie**: z `storageState` z Fazy 1, ten sam formularz kończy się tą samą stroną z niepustym tokenem.
- **Łapana regresja**: dokładnie ta z `supabase/migrations/20261221170000_authenticated_insert_submissions.sql:4-12` — usunięcie polityki albo grantu INSERT dla `authenticated` musi zapalić ten test.
- **Źródło z badania**: `src/lib/supabase.ts:9-14` (ciasteczko zmienia rolę), `src/middleware.ts:4` (trasa niechroniona, więc sesja dociera).
- **Przypadek brzegowy**: adres inny niż użyty w Fazie 1 i inny niż adres konta z `storageState` — limit dobowy liczy po adresie z formularza, nie po koncie.
- **Unikany antywzorzec**: uznanie jednej roli za pokrycie obu. Oba testy muszą istnieć osobno i osobno móc paść.

#### 2. Pole opcjonalne pominięte

**File**: `tests/e2e/submission-request.spec.ts` (nowy)

**Intent**: Pokryć przypadek, którego przeglądarka nie potrafi wyrazić. Puste pole tekstowe wysyła pusty ciąg; L-02 dotyczy pola **nieobecnego** w ładunku.

- **Asertowane zachowanie**: `POST /api/submissions` bez klucza `full_name` kończy się przekierowaniem na stronę z tokenem, nie komunikatem walidacji.
- **Łapana regresja**: powrót do `.optional()` zamiast `.nullish()` w schemacie, albo każda nowa walidacja myląca `null` z `undefined`.
- **Źródło z badania**: `context/foundation/lessons.md:45-55` (L-02) — „testuj endpoint realnym żądaniem z pominiętym polem opcjonalnym, nie tylko z kompletem danych".
- **Przypadek brzegowy**: ten sam test w wariancie z `full_name` jako pustym ciągiem — obie drogi muszą kończyć się sukcesem, bo PRD oznacza pole jako opcjonalne (`prd.md:49`).
- **Unikany antywzorzec**: przepisanie schematu zod w asercji. Test sprawdza odpowiedź endpointu, nie kształt schematu.

#### 3. Treść fixture'ów

**File**: `tests/e2e/fixtures.ts` (nowy)

**Intent**: Jedno miejsce na adres unikalny per przebieg, treść wiadomości i identyfikator kategorii.

**Contract**: Treść z prefiksem `[TEST E2E]`, nietrafiająca w `src/lib/profanity.ts`, dłuższa niż minimum formularza (`src/pages/zgloszenie.astro:102`). Kategoria z `src/lib/categories.ts`, nie wpisana z palca.

### Success Criteria:

#### Automated Verification:

- Job `smoke` zielony — wszystkie cztery scenariusze zapisu przechodzą w CI
- `npm run lint` przechodzi

#### Manual Verification:

- Na gałęzi jednorazowej: migracja usuwająca politykę `authenticated_insert_submissions` daje czerwony job `smoke`, i czerwony jest **wyłącznie** test z sesją — test anonimowy zostaje zielony. Gałąź usuwana po obserwacji.

---

## Faza 3: Ryzyko #2 — kod błędny, wygasły i poprawny

### Overview

Cztery gałęzie decyzji z `confirm_submission`. Dwie przez samo HTTP, dwie wymagające roli serwisowej, której klucz podłączyła Faza 1.

### Changes Required:

#### 1. Klient z rolą serwisową dla testów

**File**: `tests/e2e/db-client.ts` (nowy), `package.json`

**Intent**: Dać testom jedyne dwie rzeczy, których nie da się osiągnąć przez HTTP: odczyt kodu i cofnięcie czasu wygaśnięcia. Droga przez `service_role` i PostgREST jest **zamknięta** (brak grantu, sprawdzone 2026-12-22), więc idziemy połączeniem do Postgresa.

**Contract**: Klient `pg` (nowa zależność deweloperska) na connection stringu z `DB_URL`. W CI wartość pochodzi z `npx supabase status -o env` i wskazuje lokalny stos — adres prywatny, bez sekretu w repozytorium. Klient przechodzi przez ten sam bezpiecznik co reszta: odmawia połączenia do hosta spoza listy dozwolonych.

**Ograniczenie zakresu, wprost**: gałęzie wymagające bazy (pozytywna i wygaśnięcia) uruchamiają się **wyłącznie tam, gdzie `DB_URL` istnieje** — czyli dziś w CI. Lokalnie przerywają z czytelnym komunikatem „brak DB_URL", nie pomijają się po cichu. Powód: bezpośrednie połączenie do `parish-test` jest tylko po IPv6 i nieosiągalne z maszyny dewelopera. Wklejenie connection stringu poolera z panelu odblokowuje je także lokalnie — to jedna zmienna w `.env.test`, nie zmiana w kodzie.

#### 2. Błędny kod nie rusza statusu

**File**: `tests/e2e/confirmation.spec.ts` (nowy)

- **Asertowane zachowanie**: po `POST` z kodem `000000` strona statusu nadal pokazuje stan oczekiwania.
- **Łapana regresja**: `confirm_submission` zmieniające status przed porównaniem kodu, albo endpoint tłumaczący odmowę na sukces.
- **Źródło z badania**: `supabase/migrations/20261217160000_confirmation_code.sql:31-45` (kolejność rozstrzygania), `20261217121000:19-32` (wyrocznia statusu).
- **Przypadek brzegowy**: trzy nieudane próby pod rząd — status nadal niezmieniony, kod nadal działa. Badanie ustaliło, że licznika prób nie ma; test utrwala **obecne** zachowanie, nie udaje, że bronimy przed zgadywaniem.
- **Unikany antywzorzec**: asercja na nieobecności zgłoszenia w panelu księdza. Panel pokazuje niepotwierdzone (`src/pages/dashboard.astro:49-52`) — obserwowalną wartością jest status.

#### 3. Wygasły kod nie rusza statusu

**File**: `tests/e2e/confirmation.spec.ts`

- **Asertowane zachowanie**: po cofnięciu `code_expires_at` w przeszłość, **poprawny** kod zostaje odrzucony, a status nie drgnie.
- **Łapana regresja**: usunięcie porównania wygaśnięcia; zmiana `is null or ... < now()` na samo porównanie, co otworzyłoby bezterminowe kody dla wierszy bez daty.
- **Źródło z badania**: `20261217160000_confirmation_code.sql:39-41`, fail-closed na `NULL`.
- **Przypadek brzegowy**: drugi wariant z `code_expires_at` ustawionym na `NULL` — musi dać ten sam wynik. To asercja na fail-closed, nie na porównaniu dat.
- **Unikany antywzorzec**: czekanie 30 minut albo mockowanie zegara. Przesuwamy dane, nie czas.

#### 4. Poprawny kod przestawia status, ponowne użycie nie

**File**: `tests/e2e/confirmation.spec.ts`

- **Asertowane zachowanie**: kod odczytany z bazy przestawia status na potwierdzony; ten sam kod użyty drugi raz nie zmienia niczego.
- **Łapana regresja**: zerwanie jedynego strzeżonego przejścia statusu; utrata jednorazowości kodu.
- **Źródło z badania**: `20261217160000_confirmation_code.sql:49-53` (przejście i wyzerowanie kodu), `:32-33` (straż `already_confirmed`).
- **Przypadek brzegowy**: ponowne użycie jest tu **osobną asercją**, nie wariantem — badanie pokazało, że blokują je dwa niezależne mechanizmy, więc test musi paść, gdy padnie którykolwiek.
- **Unikany antywzorzec**: test wyłącznie happy path. Gałąź pozytywna jest ostatnia z czterech, nie jedyna.

### Success Criteria:

#### Automated Verification:

- Job `smoke` zielony — wszystkie gałęzie potwierdzenia przechodzą w CI
- Brak `DB_URL` daje czytelny błąd przy gałęziach wymagających bazy, nie ciche pominięcie testów

#### Manual Verification:

- Na gałęzi jednorazowej: migracja usuwająca warunek wygaśnięcia z `confirm_submission` zapala test wygaśnięcia, a pozostałe zostają zielone. Gałąź usuwana po obserwacji.

---

## Faza 4: Domknięcie bramek i cookbook

### Overview

Zastana luka: siedem testów jednostkowych nie chodzi dziś w CI. Plus wypełnienie §6 planu testów wzorcami, które te fazy dostarczyły.

### Changes Required:

#### 1. Testy jednostkowe w CI

**File**: `.github/workflows/ci.yml`

**Intent**: Zamknąć lukę wykrytą przez badanie — siedem istniejących testów chodzi wyłącznie lokalnie, a `npm run test` nie pada w żadnym jobie.

**Contract**: Krok `npm run test` w jobie `ci`, po lincie i kontroli typów.

#### 2. Cookbook

**File**: `context/foundation/test-plan.md`

**Intent**: Zamienić placeholdery `TBD` na wzorce, które te fazy faktycznie dostarczyły. §6 jest tym, co `/10x-tdd` i `/10x-e2e` czytają później.

**Contract**: §6.2, §6.3 i §6.4 wypełnione lokalizacją, nazewnictwem, testem referencyjnym i poleceniem uruchomienia. §6.6 dostaje notatkę o czterech rzeczach: dlaczego środowiska są dwa i czemu CI nie używa projektu testowego, dlaczego bezpiecznik na liście dozwolonych zastępuje tu migrację sprzątającą z L-03, po co kontrola dryfu schematu, i że weryfikacja przez celowe zepsucie kosztuje gałąź jednorazową. §5 — wiersz testów jednostkowych przestaje być oznaczony jako niepodłączony w CI, wiersz e2e staje się bramką.

### Success Criteria:

#### Automated Verification:

- Job `ci` wykonuje `npm run test` i jest zielony
- Wszystkie trzy joby CI zielone na pushu

#### Manual Verification:

- §6 planu testów nie zawiera już `TBD` dla wzorców dostarczonych przez Fazy 1–3

---

## Testing Strategy

Plan **jest** strategią testowania; ta sekcja mówi, czego ta warstwa świadomie nie pokrywa.

### Co pokrywa warstwa e2e

Ścieżkę parafianina od formularza do potwierdzenia, dla obu ról bazodanowych, z czterema gałęziami decyzji o kodzie.

### Czego nie pokrywa

- Ścieżki księdza poza logowaniem — ryzyko #3, Faza 2 wdrożenia.
- Limitu dobowego i throttle'a powiadomień — ryzyko #5, Faza 3 wdrożenia. Fixture'y są tak zbudowane, żeby limitu **nie** uruchamiać.
- Reguły wulgaryzmów w prawdziwej ścieżce — ryzyko #6, Faza 3 wdrożenia.
- Kanału e-mail. W CI Brevo jest wyłączone i tak zostaje; `send()` zwraca `not_configured`, a testy asertują ścieżkę zapisu, nie dostarczenie wiadomości.

### Testowanie ręczne

1. Wyłącz sieć i wyślij zgłoszenie — ścieżka wyjątku z F-01, nadal niezweryfikowana ręcznie.
2. Po każdej z Faz 2 i 3: gałąź jednorazowa z celowo zepsutą migracją, obserwacja czerwonego CI, usunięcie gałęzi.

## Migration Notes

Brak trwałych migracji bazy danych. Plan nie zmienia schematu, polityk ani uprawnień. Jedyny zapis do bazy pochodzi z testów i wyłącznie do dwóch miejsc: efemerycznego stosu w runnerze CI oraz drugiego projektu Supabase przeznaczonego na testy. Wymusza to bezpiecznik z Fazy 1, działający na liście dozwolonych celów. Migracje do projektu testowego wypycha użytkownik, adresując go jawnie — bez `supabase link`, który dziś wskazuje na produkcję. Migracje tworzone na potrzeby weryfikacji ręcznej żyją wyłącznie na gałęziach jednorazowych i nigdy nie trafiają na `main`.

## References

- Related research: `context/changes/testing-critical-path-coverage/research.md`
- Plan testów: `context/foundation/test-plan.md` §2 (ryzyka #1 i #2), §3 (Faza 1), §6 (cookbook)
- Reguły projektowe: `context/foundation/lessons.md` L-02 (pole pominięte), L-03 (dane testowe w bazie)
- Wzorzec unikalnego adresu: `scripts/smoke.mjs:5`
- Istniejący lokalny Supabase w CI: `.github/workflows/ci.yml:41-57`
- Wada wyłączona z zakresu: `context/foundation/roadmap.md` → `F-02`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Infrastruktura Playwright, uruchomienie w CI i test zalążkowy

#### Automated

- [x] 1.1 Job `smoke` zielony na pushu, z krokiem Playwright wykonanym po `npm run smoke` — 788fe32
- [x] 1.2 Test zalążkowy przechodzi w CI — anonimowe zgłoszenie dociera do strony z tokenem — 788fe32
- [x] 1.3 `npm run lint` i `npx astro check` przechodzą — ed3c8a0
- [x] 1.4 `npm run test` nadal przechodzi — konfiguracja Vitest nie zbiera plików z `tests/e2e/` — ed3c8a0
- [x] 1.5 Bezpiecznik przerywa przebieg, gdy cel nie jest na liście dozwolonych — w szczególności przy adresie produkcyjnym — ed3c8a0
- [x] 1.6 Kontrola dryfu przerywa przebieg, gdy schemat projektu testowego nie zgadza się z `supabase/migrations/` — ed3c8a0

#### Manual

- [x] 1.7 Ponowne uruchomienie `/10x-e2e-setup` nie zmienia żadnego pliku — 7176f0a
- [ ] 1.8 Po celowo zepsutym teście artefakt ze śladami jest do pobrania z nieudanego przebiegu
- [x] 1.9 Po bramce ręcznej: `npm run test:e2e` przechodzi lokalnie przeciw projektowi testowemu — a2e01ac
- [x] 1.10 `.env.test` nie jest śledzony przez git, a `.env.example` opisuje jego trzy zmienne bez wartości — a2e01ac

### Phase 2: Ryzyko #1 domknięte — druga rola i pominięte pole

#### Automated

- [x] 2.1 Job `smoke` zielony — wszystkie cztery scenariusze zapisu przechodzą w CI — 411e044
- [x] 2.2 `npm run lint` przechodzi — 411e044

#### Manual

- [x] 2.3 Na gałęzi jednorazowej: usunięcie polityki `authenticated_insert_submissions` zapala wyłącznie test z sesją, a test anonimowy zostaje zielony — f0de50a

### Phase 3: Ryzyko #2 — kod błędny, wygasły i poprawny

#### Automated

- [x] 3.1 Job `smoke` zielony — wszystkie gałęzie potwierdzenia przechodzą w CI — d47746b
- [x] 3.2 Brak `DB_URL` daje czytelny błąd przy gałęziach wymagających bazy, nie ciche pominięcie testów — d47746b

#### Manual

- [x] 3.3 Na gałęzi jednorazowej: usunięcie warunku wygaśnięcia z `confirm_submission` zapala test wygaśnięcia, a pozostałe zostają zielone — f0de50a

### Phase 4: Domknięcie bramek i cookbook

#### Automated

- [x] 4.1 Job `ci` wykonuje `npm run test` i jest zielony — f0de50a
- [x] 4.2 Wszystkie trzy joby CI zielone na pushu — f0de50a

#### Manual

- [x] 4.3 §6 planu testów nie zawiera już `TBD` dla wzorców dostarczonych przez Fazy 1–3 — f0de50a
