# Artefakty AI zespołu jako pakiet npm — plan implementacji

> **PLAN ODTWORZONY PO FAKCIE, 2026-12-28.** Implementacja powstała 2026-12-22 wprost
> z czterech specyfikacji lekcji, z pominięciem `/10x-plan`. Ten dokument uzupełnia brakujące
> ogniwo łańcucha, żeby `/10x-impl-review` miało z czym porównywać.
>
> **Wyprowadzony wyłącznie ze specyfikacji, celowo NIE z kodu** — plan odtworzony
> z implementacji zgadzałby się z nią zawsze i byłby artefaktem, który nie potrafi zawieść.
> Źródła: `m5l4-github-packages-spec-pack.md`, `m5l4-github-packages-spec-cicd.md`,
> `m5l4-shared-spec-skill.md`, `m5l4-shared-conventions.md`.

## Overview

Spakować artefakty AI zespołu — skill przeglądu kodu i reguły inżynieryjne — do pakietu npm,
który inne repozytoria instalują z GitHub Packages. Instalacja ma sama wstrzyknąć skill
do `.claude/skills/` konsumenta i dopisać reguły do jego `CLAUDE.md`.

## Current State Analysis

Repozytorium jest aplikacją Astro. Nie ma żadnego pakietu przeznaczonego do publikacji
ani niczego, co instalowałoby się u kogoś innego.

Skill przeglądu kodu istnieje dziś wyłącznie jako wiedza rozproszona po `lessons.md`
i komentarzach — nie da się go przekazać innemu repozytorium.

## Desired End State

`npm install @<zakres>/ai-toolkit` w cudzym projekcie kładzie skill we właściwym miejscu,
dopisuje reguły między znacznikami w `CLAUDE.md` i zostawia manifest pozwalający to cofnąć.
Push do gałęzi głównej publikuje nową wersję, a push bez podbicia wersji nie czerwieni CI.

## What We're NOT Doing

**Ścieżka AWS CodeArtifact + Terraform pominięta** (`m5l4-codeartifact-spec-*`). Wymaga konta
AWS i płatnych zasobów, a specyfikacja wskazuje GitHub Packages jako wariant domyślny.
Decyzja jest odwracalna: z rejestrem wiąże pakiet jedna linia `publishConfig.registry`.

---

## Faza 1: Skill przeglądu kodu

`skills/code-review/SKILL.md` z frontmatterem YAML (`name`, `description`), sześcioma
kategoriami wprost z dokumentu konwencji (Nazewnictwo, Obsługa błędów, TypeScript,
Projektowanie funkcji, Bezpieczeństwo, Testowanie) i formatem wyniku: ustalenia
uporządkowane Critical → Warning → Suggestion, odniesienia `file:line`, jedna rekomendacja
końcowa z trzech.

**Specyfikacja mówi wprost: „Traktuj go jako punkt wyjścia, a nie uniwersalną prawdę".**
Treść ma więc nieść reguły wypracowane w tym projekcie, nie przepisany szablon.

**Success criteria:** `name` we frontmatterze równa się nazwie katalogu skilla — to kontrakt,
po którym rozpoznaje go konsument.

## Faza 2: Metadane pakietu

`package.json` z `publishConfig.registry` wskazującym GitHub Packages, listą `files`
ograniczoną do pięciu pozycji, `postinstall` wołającym instalator, dwoma poleceniami `bin`
i `engines.node >= 22`.

**Zakres pakietu musi równać się właścicielowi repozytorium** — GitHub Packages nie przyjmie
innego. Szablonowe `@twoj-zespol` jest więc miejscem do wypełnienia, nie wartością.

**Success criteria:** `npm pack --dry-run` daje dokładnie zadeklarowaną zawartość, bez testów.

## Faza 3: Instalator i deinstalator

Instalator ma: znaleźć katalog główny projektu konsumenta, położyć skille w
`.claude/skills/<nazwa>/`, dopisać reguły do `CLAUDE.md` **między znacznikami**, zapisać
manifest z wersją odczytaną z `package.json` (nigdy wpisaną na sztywno), być idempotentny
i **zatrzymać się z komunikatem**, gdy znacznik jest tylko jeden — bo to znaczy, że ktoś
ręcznie zmodyfikował zarządzany blok.

Osobno: awaria sprzątania po `postinstall` **nie może wywrócić całego `npm install`**
u konsumenta.

**Success criteria:** druga instalacja aktualizuje blok, zamiast dopisywać drugi; treść
konsumenta poza blokiem zostaje nietknięta; deinstalacja usuwa dokładnie to, co manifest
wymienia.

**Ryzyko do pilnowania:** instalator edytuje pliki w cudzym repozytorium. To kod, który
psuje czyjąś pracę, jeśli się myli — więc mimo że specyfikacja testów nie żąda, muszą
tu być.

## Faza 4: Workflow walidujący i publikujący

`publish-ai-toolkit.yml` z dwoma jobami.

**Walidacja — pięć kontroli przed publikacją:** istnienie `package.json` z `name`, `version`
i rejestrem; istnienie `SKILL.md`; frontmatter z `name` i `description`; zgodność `name`
z nazwą katalogu; `npm pack --dry-run`.

**Publikacja przy pushu:** pominięta, gdy `name@version` jest już w rejestrze — inaczej każdy
push bez podbicia wersji kończyłby się 409 i czerwonym jobem bez powodu.

**Uprawnienia:** domyślnie `contents: read`, a `packages: write` **wyłącznie w jobie
publikującym**. Każda akcja zewnętrzna przypięta do pełnego SHA, z tagiem w komentarzu.

Pakiet nie ma zależności ani lockfile'a, więc **nie wolno wołać `npm ci`**.

**Success criteria:** publikacja bez podbicia wersji kończy się pominięciem, nie błędem.

## Faza 5: Instrukcja dla konsumenta

Zacommitowany `.npmrc` u konsumenta zawiera **wyłącznie mapowanie zakresu na rejestr**.
Token nigdy nie trafia do repozytorium — lokalnie `npm login` albo `~/.npmrc`, w CI sekret.

**Success criteria:** instrukcja nie zawiera `_authToken` w pliku commitowanym.

---

## Progress

> Odhaczenia ustawione **retrospektywnie 2026-12-28**, przez odczyt plików wynikowych,
> nie przez zaufanie zapisowi w `change.md`.

### Pokrycie specyfikacji

| wymaganie                                            | stan | gdzie                                                     |
| ---------------------------------------------------- | ---- | --------------------------------------------------------- |
| struktura katalogów pakietu                          | [x]  | `packages/ai-toolkit/`                                    |
| `publishConfig.registry` → GitHub Packages           | [x]  | `package.json`                                            |
| `files` ogranicza zawartość do pięciu pozycji        | [x]  | `package.json` — `skills/`, `rules/`, oba skrypty, README |
| `postinstall` woła instalator                        | [x]  | `package.json`                                            |
| dwa polecenia `bin`                                  | [x]  | `ai-toolkit`, `ai-toolkit-uninstall`                      |
| `engines.node >= 22`                                 | [x]  | `package.json`                                            |
| zakres równy właścicielowi repozytorium              | [x]  | `@bekgb`                                                  |
| skill: frontmatter `name` + `description`            | [x]  | `skills/code-review/SKILL.md:1-4`                         |
| skill: sześć kategorii z dokumentu konwencji         | [x]  | sekcje 1-6 w `SKILL.md`                                   |
| skill: frazy wyzwalające                             | [x]  | `SKILL.md:8`                                              |
| skill: Critical → Warning → Suggestion + `file:line` | [x]  | sekcja „Format wyniku"                                    |
| skill: jedna rekomendacja z trzech                   | [x]  | `SKILL.md:126-128`                                        |
| instalator: manifest z wersją z `package.json`       | [x]  | `install.js`, pokryte testem                              |
| instalator: idempotentny                             | [x]  | pokryte testem                                            |
| instalator: zatrzymanie przy niesparowanym znaczniku | [x]  | pokryte testem                                            |
| instalator: awaria nie wywraca `npm install`         | [x]  | `install.js`                                              |
| walidacja: pięć kontroli                             | [x]  | job `validate` — kontrole 3 i 4 przez `npm test`          |
| publikacja pominięta przy istniejącej wersji         | [x]  | krok `sprawdz, czy ta wersja jest juz opublikowana`       |
| `packages: write` tylko w jobie publikującym         | [x]  | `publish-ai-toolkit.yml:69-71`                            |
| akcje przypięte do pełnego SHA z tagiem              | [x]  | `:35-36`, `:73-74`                                        |
| brak `npm ci` (pakiet bez lockfile'a)                | [x]  | job `validate` go nie woła                                |
| `.npmrc` konsumenta bez tokenu                       | [x]  | README pakietu — samo mapowanie zakresu                   |

**Dwa wymagania sprawdzone osobno, bo budziły wątpliwość**, i oba okazały się spełnione:
przypięcie akcji do pełnych SHA (nie do tagów `@v4`) oraz zawężenie `packages: write`
wyłącznie do joba publikującego.

### Weryfikacja techniczna (zapis z `change.md`, 2026-12-22)

- [x] `npm test` w pakiecie — 8/8
- [x] celowe zepsucie: `applyRulesBlock` omija gałąź aktualizacji → 2 testy czerwone
      _(przy pierwszej próbie czerwony był tylko jeden — asercja „plik się nie zmienił"
      jest spełniona także przez instalację, która się wywróciła i nic nie zrobiła.
      Test wzmocniony, dopiero wtedy łapie regresję.)_
- [x] `npm pack --dry-run` — dokładnie 6 plików, bez `test/`
- [x] pełny obieg na realnym tarballu: `npm pack` → instalacja w pustym projekcie →
      deinstalacja; treść konsumenta nietknięta
- [x] `node install.js` we własnym katalogu — nic nie instaluje

---

## Czego ten plan NIE dowodzi

**Nie jest dowodem, że implementacja powstała zgodnie z planem** — plan powstał sześć dni
później. Jest dowodem węższym: **każde wymaganie z czterech specyfikacji ma dziś odpowiednik
w kodzie**, sprawdzony przez odczyt pliku wynikowego.

**Cztery rzeczy pozostają niezweryfikowane i żaden plan tego nie zmieni**, bo wymagają
pierwszej publikacji: czy `GITHUB_TOKEN` wystarcza do publikacji pod tym zakresem, czy
`npm view` działa tym samym tokenem, czy instalacja z rejestru u konsumenta przechodzi,
oraz czy pakiet wyszedł publiczny. Lista jest w `change.md` i zostaje otwarta.
