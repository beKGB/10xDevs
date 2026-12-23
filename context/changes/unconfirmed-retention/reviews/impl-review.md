<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Retencja niepotwierdzonych zgłoszeń

- **Plan**: `context/changes/unconfirmed-retention/plan.md`
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-23
- **Verdict**: APPROVED (wyjsciowo NEEDS ATTENTION; wszystkie 8 ustalen rozstrzygniete 2026-12-23)
- **Findings**: 0 critical, 3 warnings, 5 observations (F8 zgloszone przez uzytkownika podczas triage)

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | WARNING |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Kryteria sukcesu zweryfikowane ponownie przy recenzji: trzy migracje zaaplikowane na
`parish-test` (`supabase migration list`), `npm run test:e2e` 20/20, `npm run lint` czysty,
`npx astro check` 0 błędów i 0 ostrzeżeń, `npm run build` przechodzi. Wszystkie 16 wierszy
Progress zamknięte, przy czterech ręcznych zapisane, kto je sprawdził.

## Findings

### F1 — Test asercjonuje licznik wbrew własnemu nagłówkowi i jest przez to podatny na wyścig

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: tests/e2e/unconfirmed-retention.spec.ts:139
- **Detail**: Nagłówek pliku (`:32-36`) stwierdza wiążąco: „asercje stoją wyłącznie na
  tokenach założonych w tym przebiegu, **nigdy** na liczbie zwróconej przez funkcję".
  Dwadzieścia pięć wierszy niżej stoi `expect(removed).toBeGreaterThanOrEqual(1)`.
  To nie jest tylko niespójność opisu. Od fazy 3 `parish-test` ma zadanie `0 * * * *`,
  więc cron może skasować wiersz A **pomiędzy** `setSubmissionCreatedAt(tokenA, 13 h)`
  (`:129`) a `purgeUnconfirmedSubmissions()` (`:134`). Wtedy funkcja nie znajduje już nic
  do skasowania, `removed` wynosi 0 i test pada — bez żadnego związku z regułą, której
  dowodzi. Faza 3 wprowadziła tę kruchość do testu z fazy 1.
- **Fix**: Usunąć asercję na `removed` wraz z jej komentarzem. Dowód niosą cztery asercje
  na losie konkretnych tokenów (`:143-149`) — one są deterministyczne i mówią dokładnie to,
  co test ma mówić.
  - Strength: Przywraca zgodność z własnym nagłówkiem pliku i usuwa jedyne miejsce,
    w którym przebieg zależy od tego, co akurat robi harmonogram.
  - Tradeoff: Znika sprawdzenie, że funkcja „w ogóle cokolwiek kasuje" — ale pokrywa je
    asercja na wierszu A, która jest mocniejsza i węższa.
  - Confidence: HIGH — wyścig jest strukturalny, nie hipotetyczny; zadanie na `parish-test`
    potwierdzone zapytaniem do `cron.job`.
  - Blind spot: Nie zmierzyłem, jak często okno faktycznie się trafia; przy godzinnym
    harmonogramie rzadko, co czyni to gorszym rodzajem usterki — testem, który pada raz
    na jakiś czas bez powodu.
- **Decision**: FIXED — asercja na liczniku usunieta, komentarz wyjasnia oba zrodla niedeterminizmu

### F2 — `fillHydrated` pomija oczekiwanie, gdy pole nie jest jeszcze w DOM

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tests/e2e/helpers.ts:37-42
- **Detail**: `locator("astro-island[ssr]").filter({ has: locator })` daje zero trafień
  w dwóch różnych sytuacjach: pole nie leży w żadnej wyspie (zamierzona degradacja dla
  serwerowych formularzy) **albo wyspy jeszcze nie ma w drzewie**. W drugim przypadku
  `toHaveCount(0)` przechodzi natychmiast, oczekiwanie na hydratację jest pomijane
  i wraca dokładnie ten wyścig, który ta zmiana miała zamknąć (L-05).
  Awaria jest głośna, nie cicha — domykające `toHaveValue` (`:49`) ją złapie — ale wraca
  jako niezrozumiały timeout zamiast czytelnej przyczyny.
  **To jest luka w kodzie, który zweryfikowałem jako udowodniony.** Eksperymenty pod
  dławionym CPU tego przypadku nie objęły, bo `page.goto` czeka domyślnie na `load`,
  więc wyspa zawsze była już w drzewie.
- **Fix**: Dodać `await locator.waitFor({ state: "attached" })` przed asercją liczności.
- **Decision**: FIXED — `locator.waitFor({ state: "attached" })` przed asercja licznosci

### F3 — Wiersz D osiąga status `handled` zapisem w bazie, a plan żądał prawdziwej ścieżki

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: tests/e2e/unconfirmed-retention.spec.ts:121
- **Detail**: Plan (`plan.md:202-204`) wymagał, żeby wiersze C i D przeszły potwierdzenie
  kodem i zamknięcie przez panel, powołując się na politykę UPDATE jako powód kolejności.
  C idzie prawdziwą ścieżką, D dostaje status zapisem przez `setSubmissionStatus`.
  Odchylenie świadome i zgłoszone użytkownikowi w trakcie przebiegu: pełna ścieżka UI
  dokładała trzeci formularz logowania do zestawu i wystawiała go na wyścig z hydratacją
  (wywrócił wtedy trzy testy naraz). Po naprawie `fillHydrated` ten powód już nie
  obowiązuje — zostaje jednak argument mocniejszy: **sposób dojścia do statusu `handled`
  nie jest przedmiotem tego testu**. Sprzęganie testu retencji z panelem księdza
  sprawiłoby, że zmiana w dashboardzie wywraca test, który dashboardu nie dotyczy.
  Prawdziwą ścieżkę zamykania pokrywają `handling-note.spec.ts` i
  `unconfirmed-stays-private.spec.ts`.
- **Fix**: Zaktualizować plan, żeby opisywał to, co faktycznie jest — zapis statusu jako
  warunek wstępny — zamiast zostawiać w nim nieaktualne żądanie.
- **Decision**: FIXED — plan opisuje teraz zapis statusu jako warunek wstepny, z uzasadnieniem zakresu testu

### F4 — Termin 12 godzin dociera do parafianina dopiero po skasowaniu danych

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: src/pages/zgloszenie/status/[token].astro:74
- **Detail**: Strona statusu dla zgłoszenia `pending_confirmation` mówi „Potwierdź je kodem
  z e-maila" i nie wspomina, że po dwunastu godzinach zgłoszenie zniknie. Termin pojawia
  się wyłącznie w komunikacie 404 — czyli dopiero wtedy, gdy treść została już usunięta
  i nic nie da się z tym zrobić. Parafianin, który zajrzy na swój link po kilku godzinach,
  nie dostaje ostrzeżenia, tylko zachętę bez terminu.
- **Fix**: Dopisać termin do opisu statusu oczekującego, żeby ostrzeżenie wyprzedzało
  skutek zamiast go tłumaczyć.
- **Decision**: FIXED — termin 12 h dopisany do opisu statusu oczekujacego

### F5 — Punkt 2 decyzji w `change.md` czytany w izolacji brzmi nieprawdziwie

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/changes/unconfirmed-retention/change.md:17
- **Detail**: „NIE dokładamy żadnego mechanizmu zwalniającego limit wcześniej" jest prawdą
  co do intencji, ale kasowanie wiersza **jest** takim mechanizmem w skutku: wyzwalacz
  liczy wiersze, więc po 12 h miejsce w limicie wraca. Recenzent oznaczył to jako
  nieprawdziwą deklarację — **obniżam ocenę**, bo punkt 3 bezpośrednio pod spodem mówi
  to wprost („do 6 niepotwierdzonych zgłoszeń na dobę zamiast 3. Uznane za akceptowalne").
  Dokument czytany w całości nie wprowadza w błąd; w izolacji punkt 2 brzmi absolutnie.
- **Fix**: Dopisać w punkcie 2 odnośnik do punktu 3, żeby zdania nie dało się czytać osobno.
- **Decision**: FIXED — punkt 2 odsyla do punktu 3 i rozroznia cel od skutku ubocznego

### F6 — Migracja odbiera uprawnienia szerzej, niż wymagał plan

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: supabase/migrations/20261223090000_purge_unconfirmed_submissions.sql:72
- **Detail**: Plan wymagał `revoke execute ... from public` i żadnego `grant`. Implementacja
  dokłada `revoke execute ... from anon, authenticated, service_role`, bo domyślne
  uprawnienia Supabase zostawiają jawny grant dla `anon`, którego `revoke from public`
  nie zdejmuje (dowód w komentarzu `:64-71`, sprawdzony na ACL `is_parish_admin()`).
  Odchylenie **wzmacnia** zakaz z planu zamiast go łamać. Potwierdzone na produkcji:
  `has_function_privilege` zwraca `false` dla wszystkich trzech ról.
- **Fix**: Bez zmian w kodzie; odnotować w planie, że kontrakt grantów okazał się
  niewystarczający na Supabase.
- **Decision**: FIXED — plan zapisuje, ze revoke from public nie wystarcza na Supabase

### F7 — Dwa pomocniki testowe spoza planu

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: tests/e2e/db-client.ts:162, tests/e2e/db-client.ts:219
- **Detail**: `setSubmissionStatus` i `deleteSubmissions` nie były w planie. Pierwszy
  obsługuje warunek wstępny wiersza D (F3), drugi sprzątanie w `afterEach` — dopisane
  w trakcie przebiegu na prośbę użytkownika, gdy okazało się, że testy e2e nie sprzątają
  po sobie zgłoszeń. Oba w konwencji sąsiadów, oba wołane wyłącznie z testów.
- **Fix**: Bez zmian; dopisać do planu jako zakres dodany w trakcie.
- **Decision**: FIXED — oba pomocniki dopisane do planu jako zakres dodany w trakcie

### F8 — Limit dobowy nigdzie nie jest zapowiedziany, a komunikat po jego przekroczeniu kłamie

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: src/lib/form-errors.ts:43, src/pages/zgloszenie.astro:45
- **Detail**: Zgłoszone przez użytkownika podczas triage, po F4 — ten sam wzorzec, tylko
  starszy. Dwie rzeczy naraz:
  1. **Reguła nigdzie nie jest zapowiedziana.** `grep` po `zgloszenie.astro`
     i `Welcome.astro` nie znajduje ani słowa o limicie; parafianin dowiaduje się o nim
     dopiero wtedy, gdy zostanie zablokowany.
  2. **Komunikat po przekroczeniu jest nieprawdziwy, z dwóch niezależnych powodów.**
     Brzmiał „Kolejne będzie można wysłać **jutro**", a okno wyzwalacza jest przesuwne
     i 24-godzinne (`created_at >= now() - interval '1 day'`, `20261217122000:22-25`), nie
     kalendarzowe — kto wyczerpał limit o 23:50, odzyska miejsce następnego dnia o 23:50.
     To rozbieżność **D-05** z `context/domain/domain-distillation.md`, wykryta dzień
     wcześniej i nigdy nienaprawiona. Retencja z tej zmiany pogorszyła sprawę: dla zgłoszeń
     niepotwierdzonych wiersz znika po 12 h, więc miejsce wraca wcześniej i „jutro" myli
     teraz w obie strony naraz.
- **Fix**: (a) jedno zdanie pod polem e-mail zapowiadające regułę; (b) komunikat bez słowa
  „jutro" — „gdy od najstarszego z nich minie 24 godziny". Świadomie **nie** obiecujemy
  krótszego terminu dla niepotwierdzonych, choć bywa 12 h: lepiej, żeby parafianin spróbował
  przed czasem i mu się udało, niż żeby czekał na termin, którego nie umiemy dotrzymać.
- **Decision**: FIXED — oba punkty; komentarz w `form-errors.ts` zakazuje wrócenia do „jutro"

## Uwaga o zakresie recenzji

W tym samym oknie commitów powstały trzy naprawy **spoza** tej zmiany: nadpisania
zależności odblokowujące bramkę audytu (`8c92aaa`), usunięcie promptfoo z zależności
agenta recenzującego (`2ac7dbb`) i przepisanie `fillHydrated` (`03ad1ec`). Każda była
zgłoszona użytkownikowi i zacommitowana osobno, z własnym uzasadnieniem. Recenzja
obejmuje je wyłącznie w zakresie, w jakim dotykają retencji — czyli `fillHydrated` (F2).
Pozostałe dwie nie wchodzą w zakres i nie były oceniane.
