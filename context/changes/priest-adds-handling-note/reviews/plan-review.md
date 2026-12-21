<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Notatka księdza przy zamykaniu sprawy

- **Plan**: `context/changes/priest-adds-handling-note/plan.md`
- **Mode**: Deep
- **Date**: 2026-12-21
- **Verdict**: REVISE → wszystkie cztery ustalenia naprawione w planie tego samego dnia
- **Findings**: 0 critical, 3 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING |
| Lean Execution | FAIL |
| Architectural Fitness | WARNING |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

6/6 ścieżek ✓, 3 nowe pliki poprawnie nieistniejące ✓, 4/4 symbole ✓ (`SUBMISSION_COLUMNS`, `SubmissionListItem`, `handleSchema`, `submission_status`), brief↔plan ✓. `docs/reference/contract-surfaces.md` nie istnieje — kontrola powierzchni kontraktowych pominięta.

Weryfikacja kotwic: **wszystkie 14 numerów linii cytowanych w planie potwierdzone** względem `HEAD 8dd4c75`. Dwa niuanse bez wpływu na plan: `dashboard.astro:291` to komentarz, a samo ukryte pole `filters` jest na `:292`; `handle.ts` ma pięć przekierowań, ale piąte (`:35`) prowadzi na `/auth/signin` i słusznie filtrów nie niesie, więc „cztery przekierowania wracające na dashboard" jest poprawne.

## Findings

### F1 — Mechanizm odsyłania notatki do formularza obsługuje ścieżkę, do której nie da się dojść

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — realny kompromis; zatrzymaj się i przemyśl
- **Dimension**: Lean Execution (skutek uboczny w Plan Completeness)
- **Location**: Implementation Approach; zmiana #5 i #6; kryterium ręczne 1.10
- **Detail**: Plan zakładał, że odrzucona notatka wraca w adresie, żeby ksiądz nie stracił tekstu. Trzy niezależne fakty to podważają.

  Po pierwsze, `maxlength="500"` w przeglądarce **nie pozwala przekroczyć limitu**, więc walidacja serwerowa jest nieosiągalna z formularza. Kryterium 1.10 w pierwotnym brzmieniu („wklejenie 600 znaków daje komunikat o błędzie i nie kasuje wpisanego tekstu") było niewykonalne w przeglądarce — dałoby się je sprawdzić wyłącznie spreparowanym żądaniem.

  Po drugie, **żaden endpoint w repo nie zwraca wpisanych danych**. `zgloszenie.astro` nie ma ani jednego `value=` na polach `email`, `full_name`, `message` — po błędzie walidacji parafianin przepisuje całą wiadomość od nowa. Plan wprowadzałby pierwszy taki mechanizm w projekcie, dla przypadku, który nie zachodzi.

  Po trzecie, `dashboardUrl` (`handle.ts:25-31`) ma w JSDoc (`:21-23`) świadomą barierę: do adresu trafia wyłącznie to, co przeszło przez parser filtrów. Wpuszczenie tam surowej, odrzuconej treści użytkownika łamałoby tę zasadę i otwierało pytanie o limit długości URL-a.
- **Fix**: Usunąć mechanizm odsyłania treści. Zachować `maxlength` (repo trzyma regułę „limit w zod ma lustrzany atrybut HTML" w 2/2 przypadków: `zgloszenie.astro:105` i `zgloszenie/potwierdz/[token].astro:36`). Limit serwerowy zostaje jako bariera dla klientów spoza przeglądarki, weryfikowana testem jednostkowym stałej, nie krokiem ręcznym. Przepisać kryterium 1.10 na to, co faktycznie da się sprawdzić.
- **Decision**: FIXED — Implementation Approach przepisany z uzasadnieniem i kotwicami; zmiana #5 nie odsyła treści; zmiana #6 nie odtwarza wartości z adresu; kryterium 1.10 brzmi teraz „Pole nie przyjmuje więcej niż 500 znaków, a etykieta podaje ten limit przed wpisywaniem".

### F2 — Puste pole przy sprawie z notatką kasuje ją po cichu; plan nie rozstrzygał tego przypadku

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — realny kompromis; zatrzymaj się i przemyśl
- **Dimension**: Blind Spots / End-State Alignment
- **Location**: zmiana #2 (normalizacja) i #5 (zapis)
- **Detail**: Normalizacja `""` → `null` jest bezwarunkowa, a zapis nadpisuje kolumnę. Przy sprawie nieobsłużonej puste pole znaczy „ksiądz nie zostawił notatki". Przy sprawie, która notatkę już ma, dokładnie to samo wejście **ją usuwa**. To samo działanie użytkownika, dwa różne skutki, a plan nigdzie nie mówił, który jest zamierzony — implementator musiałby zgadnąć, a ksiądz dowiedziałby się z działającego panelu.
- **Fix**: Rozstrzygnąć wprost na „puste kasuje" i zapisać to w kontrakcie oraz w kryterium ręcznym. Uzasadnienie: przy decyzji „notatka w pełni edytowalna" kasowanie jest jedynym sposobem wycofania źle napisanej notatki, a przycisk „Zapisz notatkę" czyni zapis pustego pola czytelnym działaniem, nie przypadkiem.
- **Decision**: FIXED — rozstrzygnięcie dopisane do Desired End State i do kontraktu zmiany #5 (`null` nadpisuje, czyli kasuje); doszło kryterium ręczne 1.11 i krok 7 w Manual Testing Steps.

### F3 — Dwa walidatory dla jednego pola, bez podziału odpowiedzialności

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Architectural Fitness
- **Location**: zmiany #2 i #5
- **Detail**: Plan mówił jednocześnie „schemat zod rozszerza się o notatkę" i „pole przechodzi przez moduł **przed** zod", a kontrakt modułu kazał mu zwracać „wynik rozstrzygający: albo znormalizowaną notatkę, albo informację, że jest za długa". Czyli limit miał być sprawdzany w obu miejscach, bez powiedzenia, które z nich jest źródłem prawdy.

  Dodatkowo plan wprowadzałby nowy wariant wzorca. Jedyny precedens wyniku rozstrzygającego w `src/lib/` to `EmailResult` (`src/lib/email.ts:15-16`), ale on niesie `reason` — kod techniczny mapowany na komunikat dopiero na granicy — a nie gotowy tekst dla użytkownika. Pozostałe moduły (`submission-filters.ts`, `profanity.ts`, `categories.ts`) nie mają kanału błędu w ogóle: `parseSubmissionFilters` jest totalna i ciche odsiewa nieznane wartości.
- **Fix**: Rozłączyć role. Moduł wyłącznie normalizuje i jest totalny (jak `parseSubmissionFilters`); zod wyłącznie odrzuca, przez `.max(<stała>)` i `.nullable()`. Stała z limitem mieszka w module i zasila zarówno zod, jak i `maxlength`.
- **Decision**: FIXED — kontrakt zmiany #2 ogranicza moduł do normalizacji i nazywa go totalnym; kontrakt zmiany #5 opisuje podział jako rozłączny; lista testów jednostkowych straciła przypadki odrzucania, zyskała przypięcie stałej.

### F4 — `maxlength` ucina wklejony tekst bez żadnego komunikatu

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Blind Spots
- **Location**: zmiana #6
- **Detail**: `maxlength` blokuje pisanie powyżej limitu, ale wklejenie dłuższego tekstu przycina go **po cichu**. Przy 5000 znakach w formularzu zgłoszenia to abstrakcja; przy 500 ksiądz wklejający fragment korespondencji realnie straci końcówkę i nie dowie się o tym.
- **Fix**: Podać limit w etykiecie pola („Notatka (do 500 znaków)"). Licznik znaków byłby droższy i wymagał JavaScriptu.
- **Decision**: FIXED — dopisane do kontraktu zmiany #6, do kryterium 1.10 i do Open Risks w briefie.

## Czego nie znaleziono

Kontrakt `## Progress` jest poprawny: jeden nagłówek, kryteria mapują się 1:1 na wiersze, numeracja ciągła, zero checkboxów w blokach faz. Granice z `## What We're NOT Doing` nie są nigdzie przekraczane przez fazę. Bariera prywatności jest konsekwentnie trzymana — plan nie dotyka `submission_status` ani `SubmissionStatusView`. Promień rażenia typu `Submission` jest mały: importują go trzy pliki, a jedynym realnym konsumentem jest `dashboard.astro`; nie ma w repo ani jednego spreadu wiersza, iteracji po polach `Submission` ani `select("*")` na `submissions` z poziomu aplikacji. Wzorzec `add column` odpowiada jedynemu precedensowi w repo 1:1. Lekcja L-02 jest w planie traktowana jako przesłanka pierwszej klasy, a L-03 słusznie uznana za niemającą zastosowania (nic nie zasiewamy).
