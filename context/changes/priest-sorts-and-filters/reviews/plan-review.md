<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Sortowanie i filtrowanie listy zgłoszeń

- **Plan**: `context/changes/priest-sorts-and-filters/plan.md`
- **Mode**: Deep
- **Date**: 2026-12-17
- **Verdict**: REVISE
- **Findings**: 1 critical, 3 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | FAIL |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

6/6 ścieżek ✓ (`dashboard.astro`, `types.ts`, `categories.ts`, `zgloszenie.astro`, `profanity.test.ts`, migracja `20261217090000`), 2 nowe pliki poprawnie nieistniejące ✓, 5/5 symboli ✓ (`SubmissionStatus`, `CATEGORY_GROUPS`/`CATEGORY_IDS`, `statusLabels`, `is_parish_admin`, `submissions_created_at_idx`), brief↔plan ✓, nagłówki faz ↔ `## Progress` ✓. `docs/reference/contract-surfaces.md` nie istnieje — kontrola powierzchni kontraktowych pominięta.

## Co plan potwierdził

- `statusLabels` (`dashboard.astro:38-42`) pokrywa dokładnie trzy wartości z `submissions_status_check` (migracja `:61-63`) i jest wymuszony przez `Record<Submission["status"], string>`.
- `CATEGORY_GROUPS` nadaje się na `<optgroup>` bez zmian — wzorzec gotowy w `zgloszenie.astro:79-88`.
- Żaden istniejący moduł w `src/` nie parsuje `URLSearchParams` (zero wystąpień), więc nowy moduł niczego nie dubluje.
- RLS (`admin_select_submissions`) daje księdzu pełny SELECT, więc `.eq()` po stronie serwera nie dotyka granicy bezpieczeństwa.
- Panel nie ma `<script>` ani `client:*` — założenie „bez JavaScriptu" jest zgodne ze stanem faktycznym.

## Findings

### F1 — „Oznacz jako obsłużone" kasuje ustawione filtry

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — realny kompromis; zatrzymaj się i przemyśl
- **Dimension**: End-State Alignment
- **Location**: Faza 1 — brak zmiany w `src/pages/api/submissions/handle.ts`
- **Detail**: Formularz „Oznacz jako obsłużone" siedzi w każdym wierszu listy (`dashboard.astro:122`) i POST-uje na `/api/submissions/handle`. Wszystkie cztery wyjścia tego endpointu przekierowują na gołe `/dashboard` — `handle.ts:24`, `:29`, `:35`, `:38` — i żadne nie przenosi query stringa. Scenariusz, dla którego wycinek powstaje (zawęź do „Nowe + pilne", przerób po kolei), wymusza więc ustawianie filtrów od nowa przy każdej sprawie. Plan nie wymienia `handle.ts` ani razu, a żadne z kryteriów ręcznych 1.7–1.13 nie obsługuje zgłoszenia przy aktywnym filtrze, więc weryfikacja tego nie wyłapie.
- **Fix A ⭐ Recommended**: ukryte pole z kanonicznym query stringiem w formularzu wiersza; `handle.ts` dokleja je do wszystkich czterech przekierowań.
  - Strength: deterministyczne, działa bez JS, a składanie adresu już dziś istnieje w ścieżce `?error=`.
  - Tradeoff: drugi plik w fazie i dodatkowa pozycja w `## Progress`.
  - Confidence: HIGH — cztery miejsca, wszystkie krótkie, przeczytane.
  - Blind spot: trzeba zdecydować, czy `?error=` i filtry składają się w jeden adres (tak — `dashboard.astro:34` czyta `error` osobno).
- **Fix B**: przekierowanie na nagłówek `Referer`.
  - Strength: jedno miejsce do zmiany, zero zmian w formularzu.
  - Tradeoff: `Referer` bywa wycinany przez politykę referrera, a bez walidacji domeny to otwarte przekierowanie.
  - Confidence: MED — zachowanie zależy od przeglądarki i nagłówków.
  - Blind spot: nie sprawdzono, czy Cloudflare/Astro nie modyfikują `Referer` przy SSR.
- **Decision**: ACCEPTED — Fix A. Plan uzupełniony o zmianę #5 (`handle.ts`) i ukryte pole w formularzu wiersza (zmiana #4); nowe kryterium ręczne 1.12. Query string odbudowywany serwerowo ze zwalidowanego stanu filtrów, nie przepisywany surowo z `Astro.url.search`.

### F2 — Nazwy parametrów URL nigdzie nie ustalone, a dwa przykłady w planie były wzajemnie niespójne

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Plan Completeness
- **Location**: Desired End State vs kryterium ręczne „Ręcznie zepsuty adres"
- **Detail**: Desired End State używał `?status=submitted&urgent=1`, a kryterium `?status=nieistnieje&kategoria=bzdura` — raz po angielsku, raz po polsku. Nazwa parametru kolejności nie padała nigdzie. Plan obiecuje adresy do zapisania w zakładkach, więc te nazwy są kontraktem widocznym dla użytkownika. Skutek uboczny: gdyby implementacja wybrała `category`, to `kategoria=bzdura` byłby zwykłym nieznanym parametrem — kryterium przechodziłoby, nie dotknąwszy ścieżki „nieprawidłowa kategoria".
- **Fix**: zamknąć komplet nazw i dopuszczalnych wartości w kontrakcie zmiany #1 i przepisać kryterium na rzeczywistą pisownię.
- **Decision**: ACCEPTED — tabela parametrów (`status`, `urgent`, `category`, `sort`) dopisana do kontraktu zmiany #1; kryterium 1.13 używa `?status=nieistnieje&urgent=moze&category=bzdura&sort=byle-co`.

### F3 — Trójstan pilności nierozstrzygnięty, a istniejący wzorzec `"on"` go nie udźwignie

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — realny kompromis; zatrzymaj się i przemyśl
- **Dimension**: Blind Spots
- **Location**: Faza 1, zmiany #1 i #4
- **Detail**: Plan wymieniał „pilność" jako wymiar filtrowania i `.eq()` dla każdego aktywnego wymiaru, ale nie rozstrzygał, ile stanów ma to pole. `is_urgent boolean not null default false` (migracja `:59`), więc „tylko niepilne" jest sensownym zapytaniem i musi być odróżnialne od „brak filtru". Pułapka: formularz zgłoszenia czyta tę kolumnę przez `z.unknown().transform((v) => v === "on")` (`api/submissions.ts:29`), co skleja „nieobecne" i „false" w jedno — dla checkboxa poprawne, dla filtru błędne. Ten sam rodzaj pułapki co lekcja L-02.
- **Fix A ⭐ Recommended**: trzy jawne stany (dowolna / tylko pilne / tylko niepilne), brak parametru = brak filtru, własne mapowanie wartości.
  - Strength: pole i tak musi mieć „dowolna", trzeci stan to jeden `<option>`; kształt oczekiwany po liście rozwijanej.
  - Tradeoff: jedna wartość więcej do pokrycia testem.
  - Confidence: HIGH — kolumna `not null`, zapytanie trywialne.
  - Blind spot: brak.
- **Fix B**: dwa stany (dowolna / tylko pilne).
  - Strength: najchudsze; roadmapa przy S-01 ostrzega przed panelem filtrów, z którego nikt nie skorzysta.
  - Tradeoff: „pokaż niepilne" niedostępne, a dwupozycyjna lista rozwijana wygląda jak źle zrobiony checkbox.
  - Confidence: HIGH.
  - Blind spot: brak.
- **Decision**: ACCEPTED — Fix A. Kontrakt zmiany #1 ma `urgent` ∈ {`1`, `0`} z brakiem parametru jako trzecim stanem i jawny zakaz reużycia koercji `"on"`; kontrakt zmiany #4 wymienia trzy pozycje listy; testy pokrywają `urgent=0` jako filtr aktywny.

### F4 — Kontrakt paska filtrów nie wymieniał przycisku zatwierdzenia, a kryterium „bez JS" na nim stoi

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Plan Completeness
- **Location**: Faza 1, zmiana #4 vs kryterium ręczne „Panel działa z wyłączonym JavaScriptem"
- **Detail**: Kontrakt wyliczał cztery `<select>`, link czyszczący i dwa komunikaty pustej listy — bez przycisku submit. Bez JS formularz `GET` nie wyśle się sam po zmianie pola (dashboard nie ma dziś żadnego `<script>` ani `client:*`), więc kryterium nie miałoby jak przejść.
- **Fix**: dopisać przycisk `type="submit"` do kontraktu zmiany #4.
- **Decision**: ACCEPTED — dopisany, wraz z uwagą, że formularz filtrów musi być rodzeństwem istniejących formularzy POST (`dashboard.astro:53`, `:122`), bo formularzy HTML nie wolno zagnieżdżać.
- **Uzupełnienie 2026-12-21**: przycisk zostaje, ale jego uzasadnienie się zmieniło. Projekt zniósł założenie, że interfejs ma działać bez JavaScriptu (nie było ono wymaganiem PRD, tylko konwencją wyprowadzoną z zastanego kodu). Przycisk bronią teraz liczby żądań: ksiądz ustawia zwykle dwa–trzy filtry naraz, więc autowysyłka przy każdej zmianie pola oznaczałaby tyleż przeładowań i zapytań do bazy. Kryterium ręczne „Panel działa z wyłączonym JavaScriptem" zostało z planu usunięte.

### F5 — `select("*")` ciąga `confirmation_code` na przepisywanej linii

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Blind Spots
- **Location**: Faza 1, zmiana #3 (`dashboard.astro:21`)
- **Detail**: Zapytanie pobiera wszystkie kolumny, w tym `confirmation_code` i `code_expires_at` (migracja `20261217160000`). `src/types.ts` ich nie deklaruje, a rzutowanie `rows.data as Submission[]` (`dashboard.astro:28`) to ukrywa. To **nie** jest wyciek do przeglądarki — panel nie ma islandu, więc dane nie są serializowane do klienta, renderuje się tylko HTML. Rzecz w tym, że zmiana #3 i tak przepisuje dokładnie to wyrażenie, więc jawna lista kolumn kosztuje jedną linię.
- **Fix**: przy przepisywaniu zapytania wymienić kolumny jawnie.
- **Decision**: ACCEPTED — dopisane do kontraktu zmiany #3.

## Nie podniesione do ustaleń

- Trzecia mapa status→etykieta istnieje już w `src/pages/zgloszenie/status/[token].astro:34-50` (`statusCopy`, inna treść: „Czeka na potwierdzenie" / „U księdza"). Plan słusznie reużywa `statusLabels` zamiast tworzyć kolejną — a tamta mapa jest celowo innym tekstem dla innego odbiorcy. Ekstrakcja byłaby scalaniem rzeczy, które tylko wyglądają tak samo.
- Nowy moduł `src/lib/submission-filters.ts` odchodzi od konwencji „schemat zod przy konsumencie" (wszystkie obecne schematy siedzą w trasach API). Odstępstwo jest w planie uzasadnione — konsumentem jest strona `.astro`, a logika ma mieć testy — więc nie jest to dryf.
