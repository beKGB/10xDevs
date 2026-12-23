# Granica TypeScript ↔ Postgres przestaje być domyślna — Plan Brief

> Pełny plan: `context/changes/refactor-opportunities/plan.md`
> Badanie: `context/changes/refactor-opportunities/research.md`

## What & Why

Klient Supabase powstaje bez parametru typu, więc każde `from()` i `rpc()` zwraca `any` —
schemat bazy nie istnieje dla TypeScriptu. Ten plan generuje typy ze schematu, zakłada bramkę
pilnującą ich aktualności i parametryzuje klienta. To pozycja #1 rankingu z badania: jedyny
kandydat, który materializuje granicę będącą wspólną przyczyną czterech pozycji listy
(D-2, D-3, D-8, B-1), i jedyny z werdyktem **przypadkowa złożoność** — nie cofamy niczyjej decyzji.

## Starting Point

`Database` występuje dziś w `src/` **raz i to w komentarzu** (`dashboard.astro:36`), w dodatku
z nieaktualnym odnośnikiem. Dostępu do danych jest w całym repozytorium sześć miejsc — trzy
`from("submissions")` i trzy `rpc()`. CLI Supabase jest już w `devDependencies`, a job `smoke`
w CI już podnosi lokalne Supabase z migracji; brakuje pliku typów, polecenia, wyjątków dla lintera
i kroku w CI.

## Desired End State

Każde wywołanie bazy zwraca typ wyprowadzony ze schematu zamiast `any`, a rozjazd między
typami a migracjami zapala CI na czerwono, zanim dojdzie do awarii w działaniu. Ręcznie
utrzymywana lista kolumn panelu znika. Dla użytkownika **nic się nie zmienia** — panel, formularz
i strona statusu działają dokładnie tak samo.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Która pozycja rankingu | #1 — materializacja granicy TS↔Postgres | Zamyka cztery długi naraz i jest jedyną pozycją o werdykcie „przypadkowa złożoność" | Research |
| Źródło prawdy dla typów | Lokalny stos postawiony z migracji | Certyfikuje dokładnie to, co leży w repo, i nie wymaga żadnego nowego sekretu | Plan |
| Miejsce bramki | Krok w jobie `smoke` | Baza już tam stoi — zero nowej infrastruktury, wzorzec skopiowany z joba `reviewer` | Plan |
| Zakres parametryzacji | Pilotaż na `dashboard.astro`, potem reszta | Guard-first: koszt widać na najgęstszym pliku, zanim ruszymy pozostałe cztery | Plan |
| `SUBMISSION_COLUMNS` (B-1) | W zakresie, ostatnia faza | Badanie ustaliło, że B-1 zamyka się sam po D-2 | Research |
| Kto generuje plik typów | Wyłącznie CI; deweloper commituje wynik | Generowanie wymaga Dockera, którego nie ma na maszynie — zmierzone, nie założone | Plan-review |

## Scope

**In scope:** wygenerowany plik typów i skrypt do jego odtwarzania; bramka „wygenerowane ==
zacommitowane" w CI; test wartowniczy odwzorowania kolumn na pola; parametryzacja klienta
i wszystkie sześć miejsc dostępu do danych; usunięcie `SUBMISSION_COLUMNS`.

**Out of scope:** klucz obcy i ograniczenia `check` z D-3; odwrócenie predykatu RLS (D-1);
`ZAKAZANE_KLUCZE` (D-8, odrzucone w rankingu); jakakolwiek zmiana migracji; nowe sekrety w CI;
rozjazd produkcja ↔ migracje; jakakolwiek zmiana zachowania widocznego dla użytkownika.

## Architecture / Approach

Guard-first w pięciu fazach. Fazy 1 i 2 nie zmieniają zachowania ani o linię — budują osłony.
Dopiero faza 3 rusza kod, gdy bramka już stoi i potrafi zapalić się na czerwono.

Osobliwość warta uwagi: **generuje wyłącznie CI**. Pierwotny plan zakładał regenerację
lokalną przez `--db-url`; przegląd planu obalił to pomiarem — ta wersja CLI uruchamia
generowanie w kontenerze niezależnie od źródła, a Dockera na maszynie nie ma. Gdy bramka
wykryje różnicę, przebieg wystawia poprawny plik jako artefakt, a deweloper go commituje.
Bramka pozostaje twardą bramką, a nie cichym naprawiaczem.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Typy i bramka | Wyjątki dla lintera, plik typów, krok w CI | Wyjątki muszą wejść **przed** commitem pliku, inaczej bramka jest nieprzechodnia |
| 2. Test wartowniczy | Test wykrywający zamianę kolumn miejscami | Test musi sprzątać po sobie także przy czerwonej asercji |
| 3. Pilotaż: panel | Sparametryzowany klient + `dashboard.astro` | Nieznana liczba błędów kompilacji po parametryzacji |
| 4. Pozostałe wywołania | Cztery miejsca spoza panelu | `rpc()` może wymusić jawne zawężenie przy odczycie `data` |
| 5. Usunięcie `SUBMISSION_COLUMNS` | Koniec ręcznej listy kolumn | Przypadkowe dociągnięcie `access_token` do zapytania panelu |

**Prerequisites:** CLI Supabase w `devDependencies` (jest); zielone CI na `main` (jest);
dostęp do artefaktów przebiegu w GitHub Actions (jest).
**Estimated effort:** ~1-2 sesje, pięć commitów.

## Open Risks & Assumptions

- **Nie wiadomo, ile miejsc przestanie się kompilować** po parametryzacji klienta. Sześć
  wywołań to mało, ale typy generowane przez Supabase bywają ostrzejsze od ręcznych —
  szczególnie dla `rpc()` zwracających `json`.
- **Pętla zwrotna przy aktualizacji typów idzie przez CI.** Zmiana migracji oznacza:
  push → czerwona bramka → pobranie artefaktu → commit. To świadomy koszt decyzji „bez Dockera";
  alternatywą pozostaje instalacja Dockera, która skraca tę pętlę do jednej komendy.
- **Nie zweryfikowano, czy `--project-id` (Management API) również wymaga Dockera.** Gdyby nie
  wymagał, otwierałby trzecią drogę — kosztem nowego sekretu w CI.
- **Plan zakłada, że zbiór kolumn panelu zostaje bez zmian.** Gdyby wyprowadzenie typu
  z zapytania okazało się wymagać dociągnięcia `access_token`, jest to sygnał do zatrzymania
  się — ten token celowo nie trafia do panelu.

## Success Criteria (Summary)

- Ksiądz i parafianin nie zauważają żadnej różnicy — panel, formularz i strona statusu działają
  identycznie, a 20 testów e2e przechodzi bez zmiany ani jednej asercji.
- Zmiana kolumny w migracji bez regeneracji typów wywraca CI, zamiast dojechać na produkcję.
- W `dashboard.astro` nie ma już listy kolumn utrzymywanej ręcznie ani komentarza
  ostrzegającego, że trzeba ją pilnować.
