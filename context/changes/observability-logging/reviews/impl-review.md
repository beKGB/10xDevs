<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Awaria przestaje być niewidzialna i przestaje udawać winę użytkownika

- **Plan**: context/changes/observability-logging/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-12-23
- **Verdict**: REJECTED w chwili przegladu; wszystkie 10 ustalen naprawione 2026-12-23
- **Findings**: 3 critical, 6 warnings, 1 observation

## Uwaga o metodzie

Dwaj recenzenci-subagenci byli ze sobą **sprzeczni** co do rozpoznawania limitu dobowego
(`src/pages/api/submissions.ts`): jeden zgłosił pozostawione dopasowanie podłańcucha, drugi
uznał rozpoznanie po `P0001` za poprawne i czyste. Rozstrzygnięte bezpośrednim odczytem kodu —
rację ma pierwszy, warunek jest koniunkcją. Wszystkie trzy ustalenia CRITICAL zweryfikowane
empirycznie, nie przyjęte na słowo; sposób weryfikacji podany przy każdym.

Kod jest już na produkcji, więc werdykt REJECTED opisuje stan przeglądu, a nie bramkę
scalenia — ustalenia są pracami następczymi, nie blokadą.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | FAIL |
| Scope Discipline | WARNING |
| Safety & Quality | FAIL |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

### Success Criteria — zweryfikowane dzisiaj, nie przepisane z Progress

| Kryterium | Plan | Wynik 2026-12-23 |
|---|---|---|
| `npx astro check` | 0 błędów | 0 błędów, 3 podpowiedzi |
| `npm run lint` | czysto | czysto |
| `npm run test` | 79 testów | 102 przechodzą |
| `npm run build` | przechodzi | przechodzi |
| `npm run test:e2e` | 18 bez zmian w asercjach | 20 przechodzą, asercje nietknięte |
| zły token → 404, nie 500 | — | 404 na produkcji (także dla poprawnego UUID bez wiersza) |
| jeden format logu, zero obejść | — | potwierdzone: `console.*` występuje wyłącznie w `src/lib/logging.ts` |

## Findings

### F1 — Każdy zwykły błąd użytkownika produkuje wpis ERROR w cudzym obszarze

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — realny kompromis; zatrzymaj się i przemyśl
- **Dimension**: Safety & Quality
- **Location**: src/middleware.ts:36-42
- **Detail**: Warunek `searchParams.get("error_code") ?? searchParams.get("error")` łapie
  **własne przekierowania aplikacji**, nie tylko błędy Supabase. Każdy kod z `form-errors.ts`
  wraca do przeglądarki w `?error=` i przy następnym GET przechodzi przez to miejsce.
  Zmierzone na `npm run preview`: `/?error=submission_daily_limit` i
  `/zgloszenie?error=profanity_detected` dają po jednym wpisie `console.error`, a żądanie bez
  parametru nie daje żadnego. Wpis trafia do obszaru `[auth]`, nawet gdy dotyczy zgłoszenia.
  Drugi, osobny problem: warunek działa na dowolnej ścieżce i bez uwierzytelnienia, więc
  `GET /?error=cokolwiek` w pętli to nieograniczona produkcja wpisów ERROR przez anonimowego gościa.
- **Fix**: Zawęzić warunek do rzeczywistego callbacku dostawcy — wymagać `error_code` razem
  z `error_description` — albo odrzucać wartości należące do `FORM_ERROR_MESSAGES`, i zejść
  na `logWarning`.
  - Strength: Zamyka obie ścieżki jednym warunkiem; `logWarning` już istnieje i powstał
    dokładnie po to, żeby nie zanieczyszczać licznika błędów (`email.ts:45-47`).
  - Tradeoff: Prawdziwy błąd dostawcy przychodzący jako samo `?error=` bez opisu przestanie
    być logowany.
  - Confidence: HIGH — zachowanie zmierzone, nie wywnioskowane.
  - Blind spot: Nie ustalono, w jakim dokładnie kształcie Supabase odsyła błąd w adresie
    w tym projekcie; warunek dobrany z dokumentacji, nie z zaobserwowanego ruchu.
- **Decision**: FIXED 2026-12-23 — poprawka + weryfikacja opisane nizej

### F2 — `provider_code` zawsze trafia do logu jako `<pominieto>`

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Safety & Quality
- **Location**: src/lib/logging.ts:41-65, 84-92 × src/middleware.ts:39
- **Detail**: `ZAKAZANE_KLUCZE` zawiera `"code"`, a dopasowanie jest **podłańcuchem**;
  `DOZWOLONE_MIMO_WSZYSTKO` dopasowuje **dokładnie** i nie zawiera `provider_code`. Wpis
  `provider_error_in_url` nie niesie więc żadnej informacji poza ścieżką — traci jedyny powód
  swojego istnienia. Zmierzone wywołaniem `logFailure` z `provider_code`: wynik to
  `provider_code=<pominieto>`.
  Klasa błędu jest szersza niż jedno pole: asymetria „zakaz = podłańcuch / zgoda = klucz
  dokładny" sprawia, że **każdy nowy klucz z członem zakazanym cicho wpada w redakcję**,
  a widać to dopiero w produkcyjnym logu. Autor złapał to ręcznie raz (`error_message`,
  komentarz `logging.ts:69-77`) i raz przeoczył.
- **Fix**: Dopisać `provider_code` do `DOZWOLONE_MIMO_WSZYSTKO` oraz dodać test, który
  przepuszcza przez `sanitizeContext()` komplet kluczy faktycznie używanych w `src/`
  i asercją pilnuje, że żaden nie wychodzi jako `<pominieto>`.
  - Strength: Test zamienia klasę błędu w bramkę — dzisiejszy `logging.test.ts` sprawdza
    wyłącznie klucze wymyślone w teście, więc tej klasy nie wykryje nigdy.
  - Tradeoff: Test trzeba aktualizować przy każdym nowym kluczu; to jest jego cel.
  - Confidence: HIGH — zachowanie zmierzone.
  - Blind spot: Nie przeszukano, czy inne klucze używane w `src/` już dziś wpadają w redakcję.
- **Decision**: FIXED 2026-12-23 — poprawka + weryfikacja opisane nizej

### F3 — Znak nowej linii w wartości rozbija wpis logu na dwa

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Safety & Quality
- **Location**: src/lib/logging.ts:107-117
- **Detail**: `sanitizeContext()` robi `String(value)` bez usuwania znaków sterujących,
  a `compose()` skleja wszystko w jedną linię. Workers Logs traktuje linię jako wpis.
  Zmierzone: `error_message` o wartości `"400 Bad Request\n[confirm] confirmed access_token=PODROBIONY"`
  daje wpis zawierający dosłowny znak nowej linii — w potoku rozpadnie się na dwa, z których
  drugi wygląda jak autentyczne zdarzenie aplikacji.
  **Korekta wobec zgłoszenia recenzenta:** proponowana przez niego ścieżka anonimowa
  (`?error=` z `%0A`) **nie działa**, bo `provider_code` jest redagowany (F2). Realne kanały
  to `error_message` (tekst od Supabase/Brevo) i `detail` (ciało odpowiedzi Brevo, w praktyce
  JSON z nowymi liniami) — więc wpisy rozpadają się już dziś przy zwykłym ruchu, niezależnie
  od tego, czy ktokolwiek próbuje je podrabiać.
- **Fix**: W `sanitizeContext()` zastąpić `String(value)` wersją czyszczącą znaki sterujące.
  - Strength: Jedno miejsce zamyka wszystkie kanały naraz, zgodnie z deklarowaną zasadą
    modułu („reguła należy do modułu, nie do dyscypliny wywołujących").
  - Tradeoff: Wieloliniowe komunikaty dostawcy staną się mniej czytelne w jednej linii.
  - Confidence: HIGH — zachowanie zmierzone.
  - Blind spot: Nie sprawdzono, czy Workers Logs faktycznie dzieli rekord po znaku nowej linii,
    czy zachowuje go w jednym wpisie — mechanizm potwierdzony tylko po stronie aplikacji.
- **Decision**: FIXED 2026-12-23 — poprawka + weryfikacja opisane nizej

### F4 — Limit dobowy nadal rozpoznawany po podłańcuchu, wbrew planowi i wbrew komentarzowi nad sobą

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Plan Adherence
- **Location**: src/pages/api/submissions.ts:141-142
- **Detail**: Plan żądał: „rozpoznaje limit dobowy po `error.code`/`P0001`, **nie po dopasowaniu
  podłańcucha w komunikacie**". Komentarz bezpośrednio nad kodem powtarza to słowo w słowo.
  Kod robi jedno **i** drugie:
  `code === "P0001" && error.message.includes("daily_submission_limit_reached")`.
  W całych migracjach jest **jeden** `raise exception`
  (`20261217122000_daily_submission_limit.sql:27`), więc sam `P0001` jest jednoznaczny.
  Skutek jest dziś **gorszy niż przed zmianą**: przy zmianie formatu komunikatu po stronie
  PostgREST trafienie limitu nie wpada już w 302 z wyjaśnieniem, tylko w `serviceUnavailable()`
  — parafianin z wyczerpanym limitem zobaczy stronę awarii zamiast informacji, ile zgłoszeń mu
  zostało. Komentarz staje się przy tym czwartym w tym repozytorium opisem nieistniejącego
  mechanizmu (wzorzec D-4 z `context/changes/submission-flow-analysis/research.md`).
- **Fix**: Usunąć drugi człon koniunkcji; zostawić `code === "P0001"`.
- **Decision**: FIXED 2026-12-23

### F5 — Ekran logowania nie dostał wariantu dla awarii; krok odhaczony jako zrobiony

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — realny kompromis; zatrzymaj się i przemyśl
- **Dimension**: Plan Adherence
- **Location**: src/pages/api/auth/signin.ts:28-29, src/lib/form-errors.ts:84
- **Detail**: Faza 3 punkt 3 wymieniała **cztery** ekrany; trzy dostały wariant, ekran
  logowania nie. `signin.ts` ma dwa kody: `config_missing` i `signin_failed`. Awaria Supabase
  Auth i pomylone hasło dają ten sam komunikat: „Nie udało się zalogować. Sprawdź adres e-mail
  i hasło." Czyli na jednym z czterech ekranów awaria **nadal udaje winę użytkownika** — a to
  jest tytuł całej tej zmiany. Rozdzielenie zrobiono wyłącznie w logu.
  Plan sam sobie przy tym przeczy: faza 4 mówi „kody w adresie bez zmian — to decyzja
  bezpieczeństwa". Implementacja rozstrzygnęła konflikt na korzyść fazy 4, co jest obronne,
  ale sprzeczność nie została nigdzie zapisana, a krok odhaczono jako wykonany.
- **Fix A ⭐ Recommended**: Dodać osobny kod dla awarii dostawcy auth (np. `auth_unavailable`)
  i użyć go, gdy błąd nie jest odmową poświadczeń.
  - Strength: Domyka tytułową obietnicę zmiany; „dostawca niedostępny" nie jest wyrocznią
    o istnieniu konta, więc decyzja bezpieczeństwa z fazy 4 tego nie zabrania.
  - Tradeoff: Trzeba rozróżnić klasy błędu GoTrue, co wymaga sprawdzenia, jaki `status`
    zwraca przy odmowie, a jaki przy awarii.
  - Confidence: MED — nie zweryfikowano, jak GoTrue rozróżnia te przypadki w tym projekcie.
  - Blind spot: Czy któryś test e2e opiera się na dzisiejszym `signin_failed`.
- **Fix B**: Zostawić kod i poprawić plan — zapisać, że faza 4 unieważnia ekran logowania
  z fazy 3, wraz z powodem.
  - Strength: Zero ryzyka regresji; usuwa fałszywe odhaczenie zamiast kodu.
  - Tradeoff: Jeden z czterech ekranów zostaje z komunikatem obwiniającym użytkownika.
  - Confidence: HIGH — zmiana wyłącznie w dokumencie.
  - Blind spot: Brak.
- **Decision**: FIXED 2026-12-23

### F6 — `500.astro` zapewnia o odpowiedzi 503, której nie ustawia

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Plan Adherence
- **Location**: src/pages/500.astro:16-21
- **Detail**: Komentarz nagłówkowy: „Odpowiedź 503, nie 500". Plik ustawia wyłącznie nagłówki
  `Cache-Control` i `Retry-After`; `Astro.response.status` nie występuje w pliku ani razu,
  w odróżnieniu od `dashboard.astro` i `status/[token].astro`, gdzie status jest przypisywany
  jawnie. Astro serwuje tę stronę z kodem 500. Nagłówek `Retry-After` na odpowiedzi 500 jest
  przy tym niespójny sam w sobie.
  To ta sama klasa usterki, którą faza 5 punkt 3 miała wytępić — wprowadzona w tej samej zmianie.
- **Fix**: Ustalić, czy adapter Cloudflare honoruje nadpisanie statusu na stronie błędu Astro.
  Jeśli tak — dopisać `Astro.response.status = 503`. Jeśli nie — poprawić komentarz i usunąć
  `Retry-After`.
- **Decision**: FIXED 2026-12-23

### F7 — Ciało odpowiedzi Brevo trafia do logu pod kluczem bez żadnej reguły

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — realny kompromis; zatrzymaj się i przemyśl
- **Dimension**: Safety & Quality
- **Location**: src/lib/email.ts:52, 120-121
- **Detail**: `detail` niesie `${response.status}: ${ciało.slice(0, 300)}` — dosłowny fragment
  odpowiedzi Brevo. Klucz `detail` nie zawiera żadnego zakazanego członu, więc osłona go nie
  dotyka. Odbiorcą żądania jest adres parafianina, a część odpowiedzi 4xx potrafi cytować
  adres we własnym komunikacie. Ten sam kanał dotyczy `error_message` z GoTrue.
  Osłona modułu działa wyłącznie **po nazwie klucza** — wartość nie jest sprawdzana nigdy.
- **Fix**: W `sanitizeContext()` dodać skrub wartości wzorcem adresu e-mail.
  - Strength: Jedna linijka w jedynym miejscu, które o barierze pamięta, zgodnie z deklarowaną
    zasadą modułu.
  - Tradeoff: Fałszywe trafienia na tekstach zawierających coś w kształcie adresu.
  - Confidence: MED — ryzyko strukturalne, nie zaobserwowany wyciek.
  - Blind spot: **Nie zweryfikowano empirycznie**, czy Brevo odsyła adres w ciele błędu dla
    tego konta — wymagałoby wywołania API prawdziwym kluczem.
- **Decision**: FIXED 2026-12-23

### F8 — Cztery endpointy auth zostały na 302 przy braku klienta, gdy reszta daje 503

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Pattern Consistency
- **Location**: src/pages/api/auth/signin.ts:12, signup.ts:12, forgot-password.ts:28, reset-password.ts:28
- **Detail**: Reguła z `http-errors.ts:11-14` mówi: brak klienta = awaria infrastruktury = 503.
  Zastosowano w `submissions.ts`, `confirm.ts`, `handle.ts`, pominięto we wszystkich czterech
  endpointach auth. Przy skasowanym sekrecie logowanie księdza i odzyskiwanie hasła pozostają
  w metrykach Cloudflare nieodróżnialne od poprawnej pracy — czyli w stanie, który ta zmiana
  miała zlikwidować. Niespójność jest nieudokumentowana: ani plan, ani komentarze nie podają
  powodu wyłączenia ścieżki auth.
- **Fix**: Albo 503 również tam, albo jedno zdanie uzasadnienia w `http-errors.ts`.
- **Decision**: FIXED 2026-12-23

### F9 — Latentne wstrzyknięcie HTML w `serviceUnavailable()`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Safety & Quality
- **Location**: src/lib/http-errors.ts:29, 37-38, 63
- **Detail**: `${dopisek}` interpolowany do HTML bez ucieczki. Dziś nieszkodliwe — wszystkie
  siedem wywołań `serviceUnavailable()` nie przekazuje `hint`, więc parametr jest martwy.
  Zostawia jednak gotową dziurę dla pierwszego wywołania, które wpuści tam cokolwiek z żądania
  lub z błędu dostawcy. Projekt wymusza `astro/no-set-html-directive` w `eslint.config.js:71`,
  a ta funkcja obchodzi tę samą zasadę poza zasięgiem reguły.
- **Fix**: Usunąć martwy parametr `hint`.
- **Decision**: FIXED 2026-12-23

### F10 — Pozostałości po zmianie: martwy kod błędu i niedociągnięta reguła lintera

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Scope Discipline
- **Location**: src/lib/form-errors.ts:59, eslint.config.js:27
- **Detail**: (a) `submission_save_failed` nie ma już żadnego producenta — `submissions.ts`
  zastąpił go `serviceUnavailable()`. Kod został w słowniku i w teście, więc test go zieleni,
  a `/zgloszenie?error=submission_save_failed` renderuje komunikat, którego aplikacja nigdy
  nie wystawi. (b) Wyjątek `no-console` dla modułu logującego jest **poprawnie zawężony do
  jednego pliku**, ale reguła bazowa nadal brzmi `["warn", { allow: ["error"] }]` — każdy plik
  w `src/` może wywołać `console.error` z własnym formatem i lint tego nie zatrzyma. To jest
  droga, którą wracają dwa formaty wpisu.
- **Fix**: Usunąć `submission_save_failed` razem z wpisem w teście; zmienić bazę na
  `"no-console": "error"`.
- **Decision**: FIXED 2026-12-23

## Co zweryfikowano, a czego nie

**Zmierzone w tej sesji:** wszystkie bramki automatyczne planu (tabela wyżej); zachowanie
redakcji kluczy i przejście znaku nowej linii (bezpośrednie wywołania `logFailure`);
wyzwalanie wpisu `provider_error_in_url` przez własne kody błędów (`npm run preview` + `curl`,
z żądaniem kontrolnym bez parametru); liczba `raise exception` w migracjach; kody HTTP dla
złego tokenu na produkcji; brak obejść `console.*` w całym `src/`.

**Niezweryfikowane:** czy Brevo odsyła adres parafianina w ciele błędu (F7); czy adapter
Cloudflare honoruje nadpisanie statusu na stronie błędu Astro (F6); czy Workers Logs dzieli
rekord po znaku nowej linii (F3 — mechanizm potwierdzony tylko po stronie aplikacji);
w jakim kształcie Supabase odsyła błąd w adresie w tym projekcie (F1).

## Triage 2026-12-23 — trzy ustalenia krytyczne naprawione

| | poprawka | dowod |
|---|---|---|
| F1 | `middleware.ts`: warunek zawezony do `error_code` **i** sciezki `/auth/`, poziom zmieniony na `logWarning` | podglad + `curl`: callback auth zostawia wpis, `/zgloszenie?error=profanity_detected` i `/?error=submission_daily_limit` nie zostawiaja; kontrola — serwer obsluzyl wszystkie trzy zadania |
| F2 | `provider_code` dopisany do `DOZWOLONE_MIMO_WSZYSTKO` | ten sam przebieg: `provider_code=otp_expired` zamiast `<pominieto>` |
| F3 | `sanitizeContext()` czysci znaki sterujace przez `jednaLinia()`; punktowy wyjatek `no-control-regex` z uzasadnieniem | 18 nowych testow w `src/lib/logging.keys.test.ts` |

**Nowy test pilnuje klasy bledu, nie pojedynczego pola.** `logging.keys.test.ts` przepuszcza
przez oslone **komplet kluczy faktycznie uzywanych w `src/`** (15 pozycji) i sprawdza, ze zaden
nie wychodzi jako `<pominieto>`. Dotychczasowy `logging.test.ts` testowal klucze wymyslone
w tescie, wiec tej klasy nie wykrylby nigdy — i dlatego F2 przezylo wdrozenie.

Zweryfikowane celowym zepsuciem: zdjecie `provider_code` z listy czerwieni 1 test, usuniecie
`jednaLinia()` czerwieni 3.

Bramki po poprawce: `astro check` 0 bledow, lint czysto, 120 testow jednostkowych (18 nowych),
build przechodzi, 20 testow e2e przechodzi bez zmian w asercjach.

**Blad w mojej wlasnej weryfikacji, odnotowany jako ostrzezenie.** Pierwsza proba potwierdzenia
F1 po poprawce dala „zero wpisow" i wygladala na sukces. Byla bezwartosciowa: stary serwer
podgladu z poprzedniej sondy nadal dzialal i serwowal kod SPRZED poprawki, a ja czytalem swiezy,
pusty plik logu. Wykryte dopiero przez kontrole „czy serwer w ogole odpowiadal". Cisza w logu
jest dowodem tylko wtedy, gdy osobno wykazano, ze bylo co logowac.

## Triage, czesc druga — ostrzezenia i obserwacja

| | poprawka | dowod |
|---|---|---|
| F4 | `submissions.ts`: rozpoznanie limitu wylacznie po `code === "P0001"`; komentarz przestal zaprzeczac kodowi pod soba | jeden `raise exception` w calych migracjach |
| F5 | nowy kod `auth_unavailable`; kryterium wyniesione do `src/lib/auth-errors.ts` | 8 nowych testow; celowe zepsucie predykatu czerwieni 1 |
| F6 | komentarz poprawiony, `Retry-After` usuniety | **sonda**: strona rzucajaca wyjatek daje `500` nawet z jawnym `Astro.response.status = 503` |
| F7 | `sanitizeContext()` wycina adresy e-mail z WARTOSCI, nie tylko po nazwie klucza | 3 nowe testy; celowe zepsucie czerwieni 2 |
| F8 | cztery endpointy auth zwracaja 503; `config_missing` usuniety jako martwy | `grep`: zero producentow po zmianie |
| F9 | martwy parametr `hint` usuniety razem z interpolacja do HTML | 7 wywolan, zadne go nie uzywalo |
| F10 | `submission_save_failed` usuniety; `no-console` podniesione do `error` z waskim wyjatkiem dla `tests/` | lint czysty po zmianie |

**Dwie decyzje warte zapisania.**

*F8 kosztuje widoczna zmiane.* Ksiadz przy skasowanym sekrecie zobaczy teraz strone awarii
zamiast formularza logowania z komunikatem. Uznane za poprawe: formularz, ktory nie ma jak
zadzialac, jest dokladnie tym interfejsem udajacym sprawnosc, ktory ta zmiana miala wytepic.
Przyczyne loguje `createClient`, a kod odpowiedzi widac w metrykach Cloudflare bez czytania logow.

*F6 nie da sie naprawic tak, jak zapowiadal komentarz.* Sonda z tymczasowa strona rzucajaca
wyjatek pokazala, ze Astro serwuje `500.astro` z wlasnym statusem i ignoruje nadpisanie.
Zamiast naciagac kod do komentarza, poprawiony zostal komentarz — i usuniety `Retry-After`,
ktory na odpowiedzi 500 nic nie znaczy, a sugerowal, ze status jest inny niz jest.

**Weryfikacja laczna po obu czesciach triage:** `astro check` 0 bledow, lint czysto,
130 testow jednostkowych (28 nowych w tym przegladzie), build przechodzi, 20 testow e2e
przechodzi bez zmian w asercjach.
