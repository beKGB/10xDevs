<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Sortowanie i filtrowanie listy zgłoszeń

- **Plan**: `context/changes/priest-sorts-and-filters/plan.md`
- **Scope**: Full plan
- **Reviewed phases**: 1
- **Date**: 2026-12-21
- **Verdict**: REJECTED (triage zamknięty 2026-12-21 — 5 ustaleń naprawionych, 1 świadomie pominięte)
- **Findings**: 1 critical, 3 warnings, 2 observations

Werdykt REJECTED wynika z jednego ustalenia o danych na produkcji, nie z jakości implementacji. Sama implementacja jest zgodna z planem w komplecie: pięć zmian kontraktu, pięć werdyktów MATCH, zero pominięć. Blokada jest usuwalna jedną migracją.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | WARNING |
| Safety & Quality | FAIL |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Kryteria sukcesu — uruchomione

| # | Polecenie | Wynik |
|---|---|---|
| 1.1 | `npm test` | PASS — 27/27, 4 pliki |
| 1.2 | `npm run lint` | PASS — exit 0 |
| 1.3 | `npx astro check` | PASS — 0 błędów |
| 1.4 | `npm run build` | PASS — exit 0 |
| 1.5 | `npm audit --audit-level=high` | PASS — exit 0 |
| 1.6 | lockfile `@emnapi` | PASS — oba wpisy w lockfile i w `dependencies` |

Ręczne 1.7–1.13: odhaczone i potwierdzone przez użytkownika 2026-12-21. Dowody obserwowalne w diffie dla każdego z nich.

## Findings

### F1 — Dane testowe na produkcji bez migracji sprzątającej, nieodróżnialne od prawdziwych pilnych spraw

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Safety & Quality
- **Location**: `supabase/migrations/20261221103000_test_submissions_for_s01.sql:25-60`
- **Detail**: Migracja jest technicznie czysta — kolejność kolumn poprawna, wszystkie `category_id` istnieją, wszystkie `status` przechodzą CHECK, wyzwalacz limitu dziennego nie zadziała (różne adresy). Problem jest operacyjny. W produkcyjnej bazie leży teraz dziewięć wierszy z prawdziwie brzmiącymi nazwiskami i treścią kryzysową, trzy z nich oznaczone jako pilne: „Mama jest w szpitalu w stanie ciezkim… jeszcze dzis", „sytuacja w domu jest bardzo trudna", „Po smierci meza nie radze sobie zupelnie". W panelu nic ich nie odróżnia od prawdziwych — ten sam układ, ta sama plakietka „Pilne", wliczone do licznika. Jedynym znacznikiem jest domena e-mail drobnym drukiem.

  Ryzyko nie polega na tym, że ksiądz na nie odpowie, tylko że prawdziwa pilna sprawa utonie wśród trzech fałszywych — czyli dokładnie to, przed czym broni FR-011, realizowane przez tę zmianę.

  Druga połowa: sprzątanie istnieje wyłącznie jako komentarz (`:22-23`), a komentarz nie jest mechanizmem. Repozytorium ma pięć precedensów migracji sprzątających (`20261217120000`, `20261217140000`, `20261217150000`, `20261217170000`, `20261217180000`) — ta jedna ich nie ma. Co gorsza, `20261217150000` kasuje `email like '%.test'`, a `@test.parafia.example` kończy się na `.example`: przy odtworzeniu bazy od zera stara migracja czyszcząca tych wierszy nie złapie i zostaną na stałe.

  Łagodzące: aplikacja nie ma jeszcze prawdziwych parafian, a dane powstały na wyraźne żądanie, świadomie. Promień rażenia jest dziś mały — ale rośnie z każdym dniem, w którym migracja zostaje w historii.
- **Fix**: Dopisać migrację `..._cleanup_test_submissions_for_s01.sql` z `delete from public.submissions where email like '%@test.parafia.example';` i wypchnąć ją przez `supabase db push`. Weryfikacja ręczna jest zakończona, więc dane nie są już potrzebne. Na przyszłość: treść danych testowych powinna zaczynać się jawnym prefiksem `[DANE TESTOWE]`, żeby były rozpoznawalne w panelu, a nie tylko w bazie.
- **Decision**: FIXED (fix differently) — zamiast kasowania dane zostają, ale migracja `20261221110000_mark_test_submissions.sql` dopisuje im prefiks `[DANE TESTOWE]` w treści, więc w panelu są rozpoznawalne na pierwszy rzut oka. Zastosowana na produkcji 2026-12-21. Idempotentna (`not like '[DANE TESTOWE]%'`). Polecenie kasujące zostaje w komentarzu na moment, gdy dane przestaną być potrzebne.

### F2 — `SUBMISSION_COLUMNS` pobiera `access_token` i obiecuje nieistniejącą ochronę typów

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Safety & Quality
- **Location**: `src/pages/dashboard.astro:26`, `:54-56`
- **Detail**: Dwa zrosłe problemy w sąsiadujących liniach.

  **Pobieranie tokena.** `access_token` nie trafia do renderowanego HTML — sprawdzony cały szablon, a panel nie ma islandu, więc Astro nie serializuje frontmattera. Wycieku nie ma. Ale token jest pobierany do pamięci strony bez powodu, i to akurat on: to klucz zdolności do `public.submission_status(token)` i do `/zgloszenie/potwierdz/<token>`. Ironia polega na tym, że jawna lista kolumn powstała po to, by NIE ciągnąć rzeczy spoza typu `Submission` (i poprawnie odsiewa `confirmation_code` oraz `code_expires_at`), po czym ciągnie jedyną faktycznie sekretną kolumnę — wyłącznie po to, żeby dopasować się do typu. Jedna wyspa React dodana kiedyś do tej listy i tokeny wszystkich zgłoszeń lądują w HTML.

  **Nieprawdziwy komentarz.** Linie `:54-56` głoszą: „jawna lista kolumn sprawia, że supabase-js wnioskuje dokładnie kształt `Submission`". To nieprawda. `src/lib/supabase.ts:9` woła `createServerClient` bez parametru generycznego, a w `src/` nie istnieje żaden typ `Database` (sprawdzone: zero trafień). Klient jest `any`-typowany, więc `rows.data` nie niesie żadnej informacji o kształcie — przypisanie przechodzi dlatego, że `any` przechodzi wszędzie. Deklarowana bariera nie istnieje: usunięcie kolumny z `SUBMISSION_COLUMNS` nie zepsuje kompilacji, da `undefined` w runtime. To gorzej niż poprzednie jawne `as Submission[]`, bo komentarz przekonuje następnego czytającego, że kontrola jest.
- **Fix**: Usunąć `access_token` z `SUBMISSION_COLUMNS`, zadeklarować `submissions` jako `Pick<Submission, "id" | "created_at" | "email" | "full_name" | "category_id" | "message" | "is_urgent" | "status">[]` z jawnym rzutowaniem i przepisać komentarz tak, żeby nie obiecywał nieistniejącego wnioskowania. Widok nie używa `access_token` nigdzie, więc zmiana jest bezkosztowa.
- **Decision**: FIXED — `access_token` usunięty z `SUBMISSION_COLUMNS`, lista typowana przez `SubmissionListItem = Pick<Submission, …>`, komentarz przepisany tak, by mówił wprost, że klient jest `any` i zgodność listy z typem trzeba trzymać ręcznie.

### F3 — Importy relatywne łamią konwencję `@/` używaną przez 29 plików

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — realny kompromis; zatrzymaj się i przemyśl
- **Dimension**: Pattern Consistency
- **Location**: `src/lib/submission-filters.ts:14-15`
- **Detail**: Uzasadnienie podane przy implementacji było w połowie fałszywe. Prawdziwa połowa: `vitest.config.ts` faktycznie nie ma ani `resolve.alias`, ani `vite-tsconfig-paths`, więc `@/` naprawdę by się nie rozwiązało w teście. Fałszywa połowa: twierdzenie, że „pozostałe pliki w `src/lib/` robią tak samo". Nie robią — nie ma z czym porównywać. To jedyne dwa importy relatywne w całym `src/` poza plikami testowymi; żaden inny moduł w `src/lib/` nie importuje niczego z `src/` (`categories.ts` i `profanity.ts` nie mają importów, `email.ts` i `config-status.ts` tylko `astro:env/server`, `utils.ts` tylko npm). Tymczasem 29 plików w `src/` używa `@/`, a `CLAUDE.md` wymienia alias jako konwencję projektu.

  Ograniczenie jest samonałożone i znika po trzech linijkach w `vitest.config.ts`.
- **Fix A ⭐ Recommended**: Dodać `resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } }` do `vitest.config.ts` i przełączyć oba importy na `@/lib/categories` i `@/types`.
  - Strength: przywraca jedyną konwencję importów w repo i usuwa przyczynę, nie objaw; następny moduł w `src/lib/` z testami nie skopiuje wariantu relatywnego.
  - Tradeoff: dotyka konfiguracji testów, która dotąd była minimalna; trzeba przebiec testy po zmianie.
  - Confidence: HIGH — alias to standardowa konfiguracja Vitest, a tsconfig ma już to mapowanie.
  - Blind spot: nie sprawdzono, czy Astro nie wstrzykuje własnego resolvera przy `astro check` w sposób kolidujący z aliasem Vitest.
- **Fix B**: Zostawić importy relatywne i dopisać do `CLAUDE.md`, że moduły z kolokowanymi testami używają ścieżek relatywnych.
  - Strength: zero zmian w konfiguracji, zero ryzyka regresji w testach.
  - Tradeoff: utrwala dwie konwencje importów zamiast jednej, a reguła „moduły z testami inaczej" jest trudna do zapamiętania i łatwa do złamania.
  - Confidence: MED — działa, ale rozjazd będzie się powtarzał.
  - Blind spot: brak.
- **Decision**: FIXED (Fix A) — alias `@` dodany do `vitest.config.ts`, oba importy w module przełączone na `@/lib/categories` i `@/types`. Plik testowy celowo ZOSTAJE przy imporcie relatywnym `./submission-filters` — tak robią `categories.test.ts` i `profanity.test.ts`, więc to spójna konwencja kolokowanych testów.

### F4 — Komentarz w kodzie uzasadnia przycisk zniesionym już założeniem o braku JS

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Plan Adherence
- **Location**: `src/pages/dashboard.astro:211`
- **Detail**: Komentarz nadal głosi „Panel nie ma żadnego skryptu — bez tego przycisku nic nie wyśle formularza". Plan po korekcie (`plan.md:135`) mówi odwrotnie: „Przycisk jest decyzją o liczbie żądań, **nie obejściem braku JavaScriptu**". Commit `a5f5d49`, który formalnie zdjął to założenie, zmienił `global.css`, migrację i dokumenty, ale nie dotknął `dashboard.astro` — komentarz został i uzasadnia istniejący przycisk nieobowiązującą przesłanką. Zachowanie kodu jest poprawne; rozjeżdża się wyłącznie uzasadnienie.
- **Fix**: Przepisać komentarz na aktualne uzasadnienie: ksiądz ustawia zwykle dwa–trzy filtry naraz, więc autowysyłka przy każdej zmianie pola to tyleż przeładowań i zapytań zamiast jednego.
- **Decision**: FIXED — komentarz przepisany na aktualne uzasadnienie (liczba żądań, nie brak JavaScriptu).

### F5 — Trzy pliki poza kontraktem planu, plan nigdy nie zaktualizowany

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Scope Discipline
- **Location**: `src/styles/global.css`, `eslint.config.js`, `supabase/migrations/20261221103000_*.sql`
- **Detail**: Plan zamawiał cztery pliki; w diffie jest siedem. Trzy dodatkowe wjechały commitem `a5f5d49` podczas weryfikacji ręcznej, każdy z dobrego powodu i każdy uzgodniony: `global.css` naprawia ciemny motyw natywnych kontrolek (bezpośrednio powiązane z czterema nowymi `<select>`), `eslint.config.js` odblokowuje bramkę lintu psutą przez wendorowane skrypty CLI, migracja zasiewa dane do testów ręcznych. Żadna granica z `## What We're NOT Doing` nie została przekroczona — brak stronicowania, wyszukiwania pełnotekstowego, zmian RLS i schematu, brak React island, brak zapisu preferencji.

  Odnotowane nie jako błąd, lecz jako fakt: sekcja „Changes Required" planu nie opisuje już całości zmiany, więc przyszły przegląd używający planu jako źródła prawdy zobaczy niepełny obraz.
- **Fix**: Dopisać do planu krótki aneks wymieniający trzy pliki i powód każdego, albo świadomie zostawić — commit `a5f5d49` opisuje je wyczerpująco i jest wskazany z planu.
- **Decision**: FIXED — dopisana sekcja `## Aneks: zmiany poza kontraktem fazy` w `plan.md`, z tabelą trzech plików i powodem każdego.

### F6 — Brak `.limit()`: ciche obcięcie listy na 1000 wierszy

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Safety & Quality
- **Location**: `src/pages/dashboard.astro:36`
- **Detail**: Zapytanie nie ma górnej granicy; chroni je wyłącznie domyślny `max-rows` PostgREST (w Supabase 1000), który obcina **po cichu** — ksiądz nie dostanie żadnego sygnału, że lista jest niepełna. Przy skali z PRD (kilkadziesiąt zgłoszeń miesięcznie) to kwestia lat, nie miesięcy, a plan świadomie odłożył stronicowanie. Warto jednak wiedzieć, że granica istnieje i jest niema.

  Osobno, bez związku z tą zmianą: brak indeksów na `status`, `is_urgent`, `category_id` jest przy tej skali nieszkodliwy i **nie należy ich teraz dodawać** — przy kilkuset wierszach Postgres i tak wybierze seq scan, a indeksy kosztowałyby przy każdym wstawieniu.
- **Fix**: Nic teraz. Odnotować przy pracy nad stronicowaniem, gdyby lista kiedykolwiek urosła.
- **Decision**: SKIPPED — świadomie. Przy skali z PRD granica 1000 wierszy to kwestia lat, a stronicowanie plan odrzucił celowo. Wróci razem ze stronicowaniem.

## Czego nie znaleziono

Zweryfikowane i czyste: żadnej możliwości wstrzyknięcia do przekierowania w `handle.ts` (query string budowany od zera z białych list), otwartego przekierowania (ścieżka jest literałem `/dashboard`), nadpisania parametru `error` przez pole `filters`, XSS, wycieku `access_token` ani `confirmation_code` do HTML, naruszenia ograniczeń bazy przez migrację, zapytań N+1. `Promise.all` zachowane zgodnie z kontraktem. Lekcja L-02 przestrzegana wzorowo we wszystkich czterech funkcjach parsujących i w obsłudze `FormData.get()`. Lekcja L-01 nietknięta.

Pre-existing, poza zakresem tej zmiany: `dashboard.astro:62` renderuje `error` wprost z URL — XSS nie ma (Astro escapuje), ale dowolny tekst da się księdzu pokazać linkiem, co jest powierzchnią pod phishing. Wzorzec słownika komunikatów istnieje już w `confirm.ts:17-22`, gdyby kiedyś porządkować.
