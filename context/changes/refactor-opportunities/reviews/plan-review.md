<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Granica TypeScript ↔ Postgres przestaje być domyślna

- **Plan**: context/changes/refactor-opportunities/plan.md
- **Mode**: Deep
- **Date**: 2026-12-23
- **Verdict**: REVISE w chwili przeglądu; wszystkie 6 ustaleń naprawionych w planie 2026-12-23
- **Findings**: 2 critical, 3 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | PASS |
| Architectural Fitness | WARNING |
| Blind Spots | FAIL |
| Plan Completeness | WARNING |

## Grounding

9/9 ścieżek ✓, 2/2 symbole ✓, brief↔plan ✓, Progress↔Phase ✓ (5 faz, 5 sekcji, 30 kryteriów 1:1)

## Findings

### F1 — Premisa planu o lokalnej regeneracji jest nieprawdziwa

- **Severity**: ❌ CRITICAL
- **Impact**: 🔬 HIGH — stawka architektoniczna; przemyśl zanim zdecydujesz
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details; faza 1, kryterium 1.1; brief, wiersz „Regeneracja u dewelopera"
- **Detail**: Plan twierdzi, że `supabase gen types --db-url` nie wymaga Dockera, i opiera na tym
  cały obieg regeneracji u dewelopera. **Zweryfikowane empirycznie — twierdzenie jest fałszywe.**
  Uruchomienie `npx supabase gen types typescript --db-url <parish-test> --schema public`
  na maszynie deweloperskiej kończy się kodem 1 i błędem:

  ```
  {"_tag":"Error","error":{"code":"LegacyDockerRunError",
   "message":"docker: command not found (podman also not found)"}}
  ```

  Ta wersja CLI uruchamia generowanie w kontenerze niezależnie od wybranego źródła, więc
  **żaden** wariant (`--local`, `--db-url`, prawdopodobnie też `--project-id`) nie zadziała
  bez Dockera. Kryterium 1.1 („`npm run db:types` odtwarza plik bez zmian") jest dziś
  niewykonalne, a skrypt `db:types` byłby martwy od pierwszego dnia.

  CI (`ubuntu-latest`) Dockera ma, więc sama bramka pozostaje wykonalna. Pytanie brzmi:
  **czym deweloper odtwarza plik po zmianie migracji.**
- **Fix A ⭐ Recommended**: CI jako jedyne miejsce generowania — przy czerwonej bramce job
  wystawia świeżo wygenerowany plik jako artefakt przebiegu, deweloper go pobiera i commituje.
  - Strength: Zero wymagań wobec maszyny deweloperskiej; bramka pozostaje twardą bramką,
    a nie cichym naprawiaczem. Wzorzec „CI wystawia artefakt" już w repo jest (`playwright-report`).
  - Tradeoff: Pętla zwrotna wydłuża się do jednego przebiegu CI; aktualizacja typów wymaga
    pobrania pliku z GitHuba zamiast jednej komendy lokalnie.
  - Confidence: HIGH — jedyne nieznane to format artefaktu, a to szczegół implementacyjny.
  - Blind spot: Nie zweryfikowano, czy `--project-id` (Management API) też wymaga Dockera;
    gdyby nie wymagał, otwierałby trzecią drogę kosztem nowego sekretu.
- **Fix B**: Zainstalować Docker Desktop na maszynie deweloperskiej.
  - Strength: Odblokowuje nie tylko `db:types`, ale też `supabase start`, lokalny stos e2e
    i wariant `--local`; plan zostaje bez zmian.
  - Tradeoff: Decyzja o środowisku, nie o kodzie — ciężki program, licencja Docker Desktop
    i kilka GB; poza zakresem tej zmiany.
  - Confidence: HIGH — rozwiązuje przyczynę wprost.
  - Blind spot: Czy użytkownik w ogóle chce Dockera na tej maszynie.
- **Decision**: FIXED 2026-12-23 — Fix A (CI generuje, deweloper commituje)

### F2 — Bramka zapaliłaby się na czerwono na stałe przez `eslint --fix` przy commicie

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Blind Spots
- **Location**: Faza 1, punkt 2 (plik `src/db/database.types.ts`)
- **Detail**: `lint-staged` puszcza `eslint --fix` na **każdym** `*.{ts,tsx,astro}` przy commicie,
  a `npm run lint` to `eslint .` bez wyjątku dla `src/`. `.prettierignore` nie istnieje.
  Wygenerowany plik typów jest zwykłym `.ts` w `src/`, więc przy commicie zostałby
  automatycznie poprawiony — podczas gdy CI regeneruje **surowe** wyjście z `gen types`.
  Pierwsza różnica w formatowaniu zamienia `git diff --exit-code` w bramkę, której **nie da
  się przejść**, bo każda próba naprawy jest cofana przez hook przy kolejnym commicie.

  Repozytorium ma na to gotowy precedens: `eslint.config.js:137` ignoruje
  `.github/actions/ai-reviewer/dist/**` — dokładnie z tego powodu, że to artefakt generowany.
- **Fix**: Dodać `src/db/**` do ignorowanych w `eslint.config.js` (obok istniejącego wyjątku
  dla `dist/`) i założyć `.prettierignore` z tą samą ścieżką, zanim plik typów zostanie
  zacommitowany po raz pierwszy. Faza 1 musi to zrobić **przed** commitem pliku, nie po.
- **Decision**: FIXED 2026-12-23

### F3 — Wariant `--local` w jobie `smoke` opiera się na niezweryfikowanym założeniu

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Blind Spots
- **Location**: Faza 1, punkt 3 (bramka w CI)
- **Detail**: Job `smoke` podnosi stos z wyłączonymi usługami
  (`-x studio,imgproxy,mailpit,edge-runtime,logflare,vector,realtime,storage-api,postgres-meta,supavisor`),
  w tym **`postgres-meta`** — usługę, przez którą Supabase odczytuje metadane schematu.
  Plan zakłada, że `gen types --local` mimo to zadziała, i sam oznacza to jako otwarte ryzyko.
  Założenia nie trzeba jednak podejmować: job **już wyciąga `DB_URL` lokalnego stosu**
  do pliku `supabase.env` (`ci.yml:77`) i używa go w kroku e2e.
- **Fix**: Użyć w bramce `--db-url "$DB_URL"` z `supabase.env` zamiast `--local`. Usuwa
  zależność od wyłączonych usług i zrównuje mechanizm z tym, którego i tak używa reszta joba.
- **Decision**: FIXED 2026-12-23

### F4 — Kryterium 1.5 stoi pod „Automated", a nie da się go uruchomić poleceniem

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Plan Completeness
- **Location**: Faza 1, Success Criteria → Automated Verification
- **Detail**: „Bramka wywraca się po celowej edycji zacommitowanego pliku typów daje czerwony
  krok w `smoke`" wymaga wypchnięcia gałęzi i odczekania na przebieg CI. Pozostałe kryteria
  w tej sekcji to polecenia uruchamiane lokalnie. Implementator pracujący z listy zobaczy
  pozycję, której nie ma jak odhaczyć bez wyjścia poza maszynę.
- **Fix**: Przenieść kryterium do „Manual Verification" i dopisać, że dowodem jest adres
  czerwonego przebiegu CI.
- **Decision**: FIXED 2026-12-23

### F5 — Kryterium 2.2 jest w fazie 2 samozwrotne

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Plan Completeness
- **Location**: Faza 2, Success Criteria → Automated Verification
- **Detail**: „Test wywraca się po celowej zamianie dwóch pól tego samego typu miejscami" —
  w fazie 2 nie istnieje jeszcze żadne odwzorowanie produkcyjne do zamienienia. Jedyne, co
  można zamienić, to odwzorowanie wewnątrz samego testu, co dowodzi wyłącznie tego, że test
  czyta własne stałe. Sens tego sprawdzenia pojawia się dopiero wobec listy kolumn z zapytania.
- **Fix**: Przeformułować na: „zamiana dwóch kolumn tego samego typu **w liście kolumn
  używanej przez zapytanie panelu** czerwieni test".
- **Decision**: FIXED 2026-12-23

### F6 — `src/db/` wprowadza trzecią konwencję rozmieszczenia typów

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąska
- **Dimension**: Architectural Fitness
- **Location**: Faza 1, punkt 2
- **Detail**: `CLAUDE.md` wymienia dwa miejsca: `src/types.ts` dla typów współdzielonych
  i `src/lib/` dla serwisów i helperów. Plan dokłada trzecie — `src/db/` — i uzasadnia to
  tym, że ścieżka ma sygnalizować „nie edytować ręcznie". Uzasadnienie jest sensowne, ale
  konwencja nieudokumentowana staje się długiem w chwili powstania.
- **Fix**: Zostawić `src/db/`, ale dopisać jedno zdanie do `CLAUDE.md` w tej samej fazie —
  obok istniejących akapitów o `dist/review.js`, który jest dokładnie tym samym przypadkiem
  artefaktu generowanego i commitowanego.
- **Decision**: FIXED 2026-12-23
