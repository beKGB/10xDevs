# Inwentaryzacja dokumentów domenowych i celów produktu

> Czytany **wyłącznie** przez agenta `docs-language` i przez syntezę. Agenci kodowi
> go nie dostają — ich ustalenia mają być niezależne od słownictwa stąd.

- repo_root: `C:\NODE\szkolenie_10xdevs\10xDevs`
- HEAD: `59a4b3f`, drzewo robocze czyste
- listowanie: `git ls-files --cached --others --exclude-standard`
- język raportu: polski; terminy domenowe zostają po polsku, tak jak w źródłach

## Dokumenty według rodzaju

| Rodzaj | Plik | Waga dla destylacji |
|---|---|---|
| **wymagania produktu (kanon)** | `context/foundation/prd.md` (118 w.) | **najwyższa** — jedyne źródło FR-001…FR-013, US-01, Business Logic, Guardrails, Access Control, Non-Goals |
| wejście do PRD (shaping) | `context/foundation/shape-notes.md` (132 w.) | wysoka — wcześniejsza warstwa tych samych sekcji; miejsca różniące się od PRD są śladem decyzji |
| planowanie kamieni milowych | `context/foundation/roadmap.md` (213 w.) | wysoka — nazywa wycinki po efekcie dla użytkownika i wiąże je z FR; zawiera dwa wycinki **wycofane** (`F-03`, `S-03`) |
| lekcje projektowe | `context/foundation/lessons.md` (107 w.) | średnia — L-02, L-03, L-04 niosą reguły, które zapadły w kodzie |
| plan testów | `context/foundation/test-plan.md` (212 w.) | średnia — §2 mapa ryzyk i §6.5 „reguła domenowa na bazie" nazywają reguły wprost |
| stos technologiczny | `context/foundation/tech-stack.md` (24 w.) | niska — bez domeny |
| infrastruktura i wdrożenie | `context/foundation/infrastructure.md` (111 w.), `context/deployment/deploy-plan.md` | niska — bez domeny |
| kondycja projektu | `context/foundation/health-check.md` (110 w.) | niska — zależności, CI, testy |
| audyt obserwowalności | `context/audits/observability/2026-12-22_zgloszenie-potwierdzenie-panel-auth.md` | średnia — opisuje przepływy nazwami domenowymi i cytuje `path:line` |
| mapa repozytorium | `context/map/repo-map.md` + `context/map/evidence/*` | średnia — czternaście „możliwości" to niezależna próba nazwania domeny |
| zmiany aktywne | `context/changes/observability-logging/{change,plan,plan-brief}.md`, `context/changes/bootstrap-verification/verification.md` | niska–średnia |
| zmiany zarchiwizowane | `context/archive/2026-12-*/**` (9 folderów, 26 plików) | **wysoka dla reguł** — `research.md` w `unconfirmed-stays-out`, `urgent-notification-throttled`, `testing-critical-path-coverage` opisują stan faktyczny bazy i endpointów |
| instrukcje dla agentów | `CLAUDE.md`, `AGENTS.md` | niska — konwencje kodu, nie domena |
| pozostałe | `README.md`, `TODO.md`, `context/*/README.md` | niska |

**Dokumenty wycofane, które nadal leżą w repo.** `context/archive/2026-12-22-unconfirmed-stays-out/`
i `context/archive/2026-12-22-urgent-notification-throttled/` opisują mechanizmy, których
**nie ma i nie będzie** w kodzie — decyzją użytkownika z 2026-12-22. Reguły stamtąd nie są
„brakujące w kodzie", tylko porzucone. Roadmapa oznacza oba wycinki jako `dropped`.

## Cele produktu — cytaty ze źródła

**Problem.** `context/foundation/prd.md:18`:

> „Parafianin musi dziś załatwiać prywatne sprawy z księdzem wyłącznie osobiście, w ramach
> jego sztywnych godzin przyjęć parafian — co oznacza czekanie w kolejce, gdy jest więcej
> osób, niedogodność terminową oraz konieczność dojazdu autem do parafii. Nie istnieje dziś
> żaden kanał, który pozwoliłby przekazać sprawę księdzu bez fizycznej obecności."

**Użytkownik.** `prd.md:22`:

> „Parafianin — członek jednej, konkretnej parafii, który chce przekazać księdzu prywatną
> sprawę bez konieczności czekania w kolejce w godzinach przyjęć lub dojazdu do parafii
> specjalnie w tym celu."

**Kryterium sukcesu — główne.** `prd.md:28`:

> „Pełny przepływ działa: parafianin wysyła zgłoszenie (email, opcjonalnie imię i nazwisko,
> rodzaj sprawy, treść, opcjonalne oznaczenie „pilne"), potwierdza je kodem wysłanym
> e-mailem, zgłoszenie trafia do systemu i parafianin dostaje link do sprawdzania jego
> statusu. Ksiądz loguje się do panelu, widzi zgłoszenie (przy „pilnym" — dodatkowo dostaje
> e-mail) i może oznaczyć je jako obsłużone."

**Kryterium drugorzędne.** `prd.md:32`: „Estetyczny, dopracowany wizualnie wygląd strony."

**Bariery ochronne.** `prd.md:36-37`:

> „Treść prywatnej wiadomości parafianina nie jest widoczna dla nikogo poza księdzem."
> „Strona działa poprawnie na telefonie (urządzenia mobilne)."

**Non-goal.** `prd.md:114`:

> „**Obsługa wielu parafii naraz** — system obsługuje jedną, konkretną parafię i jednego
> księdza, nie platformę wieloparafialną."

**Otwarte pytania.** `prd.md:118`: „Brak otwartych pytań."

## Gdzie w dokumentach leżą reguły

| Co | Gdzie |
|---|---|
| wymagania funkcjonalne FR-001…FR-013 z priorytetem i kontrargumentem sokratejskim | `prd.md:52-87` |
| lista kategorii „rodzaju sprawy" — 4 grupy, 16 podkategorii, pełne brzmienie | `prd.md:60-64` (wewnątrz FR-002) |
| historia użytkownika US-01 + kryteria akceptacji | `prd.md:41-50` |
| wymagania niefunkcjonalne (ważność kodu, prywatność treści, cookies) | `prd.md:89-93` |
| reguła biznesowa (wulgaryzmy, ograniczenie oznaczenia „pilne") | `prd.md:95-103`, równolegle `shape-notes.md:103-111` |
| model dostępu (parafianin bez konta vs ksiądz zalogowany) | `prd.md:105-110` |
| zakres kamienia milowego M-2 i statusy wycinków | `roadmap.md:24-50` |
| reguły wyniesione z pomyłek (dane testowe, granica przeglądarka↔serwer, log a maskowanie) | `lessons.md:45-107` |

## Rozbieżności widoczne już na poziomie dokumentów

Do rozstrzygnięcia w syntezie, nie tutaj:

1. **PRD mówi „wiadomość", roadmapa i interfejs mówią „zgłoszenie".** `prd.md:36` ma
   „treść prywatnej **wiadomości**", a `prd.md:91` — „treść prywatnego **zgłoszenia**".
   To ten sam byt pod dwiema nazwami w jednym dokumencie.
2. **FR-010 i połowa `## Business Logic` opisują mechanizm, który nie powstał.**
   Powiadomienie e-mail o sprawie pilnej (najwyżej raz dziennie) jest w PRD jako wymaganie,
   a w roadmapie jako wycinek `S-03` ze statusem `dropped`.
3. **FR-005 mówi o „źródle" zgłoszeń, nie o parafianinie.** „maksymalnie 3 dziennie
   z tego samego źródła" — PRD świadomie zostawia mechanizm identyfikacji źródła jako
   „decyzję techniczną na później" (`prd.md:71`).
