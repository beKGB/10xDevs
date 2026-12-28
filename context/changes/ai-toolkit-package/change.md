---
change_id: ai-toolkit-package
title: Artefakty AI zespołu jako pakiet npm w GitHub Packages
status: implemented
created: 2026-12-22
updated: 2026-12-22
archived_at: null
---

## Notes

Moduł 5, lekcja 4 — ścieżka **GitHub Packages** (Model 1 z lekcji). Wymagania:
`.claude/prompts/m5l4-github-packages-spec-pack.md`,
`.claude/prompts/m5l4-github-packages-spec-cicd.md`,
`.claude/prompts/m5l4-shared-spec-skill.md`,
`.claude/prompts/m5l4-shared-conventions.md`.

`plan.md` **dopisany 2026-12-28** — odtworzony z tych czterech specyfikacji, nie z kodu,
żeby `/10x-impl-review` miało z czym porównywać. Jego nagłówek mówi wprost, że powstał
po implementacji.

Ścieżka AWS CodeArtifact + Terraform (`m5l4-codeartifact-spec-*`) **pominięta**:
wymaga konta AWS i płatnych zasobów, a lekcja wskazuje GitHub Packages jako wariant
domyślny. Decyzja do odwrócenia, gdyby pojawił się powód — nic w tym pakiecie nie
jest związane z rejestrem poza jedną linią `publishConfig.registry`.

### Co powstało

| Element                                       | Ścieżka                                            |
| --------------------------------------------- | -------------------------------------------------- |
| pakiet                                        | `packages/ai-toolkit/` (`@bekgb/ai-toolkit@0.1.0`) |
| skill przeglądu kodu                          | `packages/ai-toolkit/skills/code-review/SKILL.md`  |
| reguły wstrzykiwane do `CLAUDE.md` konsumenta | `packages/ai-toolkit/rules/CLAUDE.md`              |
| instalator / deinstalator                     | `packages/ai-toolkit/{install,uninstall}.js`       |
| testy (8, bez zależności i bez sieci)         | `packages/ai-toolkit/test/install.test.js`         |
| workflow walidujący i publikujący             | `.github/workflows/publish-ai-toolkit.yml`         |

### Decyzje, których wymagania nie rozstrzygały

1. **Pakiet leży w `packages/ai-toolkit/`, nie w korzeniu.** Specyfikacja dopuszcza
   korzeń repozytorium albo `packages/ai-toolkit/` w monorepo — korzeń tego repo jest
   aplikacją Astro, więc wybór był wymuszony. Workflow ustawia
   `defaults.run.working-directory`, żeby nie powtarzać ścieżki w każdym kroku.

2. **Zakres `@bekgb`, nie `@twoj-zespol` z szablonu.** GitHub Packages przyjmuje pakiet
   npm **wyłącznie pod zakresem równym nazwie konta lub organizacji** — właścicielem
   `beKGB/10xDevs` jest `beKGB`, a zakresy npm są małymi literami.

3. **Pakiet będzie publiczny, nie prywatny.** Lekcja mówi o „prywatnym pakiecie npm",
   ale pakiet w GitHub Packages dziedziczy widoczność repozytorium, a
   `beKGB/10xDevs` jest publiczne — mimo `"license": "UNLICENSED"`. Odnotowane
   w README pakietu: to nie jest kanał na cokolwiek poufnego.

4. **Skill `code-review` jest dostrojony do tego zespołu, nie przepisany z szablonu.**
   Wymagania mówią wprost: „Traktuj go jako punkt wyjścia, a nie uniwersalną prawdę".
   Sześć kategorii i format wyniku zostały; treść niesie reguły wypracowane w tym
   projekcie — rozdzielenie odpowiedzi dla użytkownika od sygnału dla operatora i 5xx
   dla awarii infrastruktury (L-04), `.nullish()` zamiast `.optional()` na granicy
   przeglądarka↔serwer (L-02), znacznik i migracja sprzątająca przy danych testowych
   (L-03), zabezpieczenie w warstwie danych zamiast w aplikacji, treść od użytkownika
   w prompcie jako dane, nie polecenia. Doszła też kalibracja wagi ustaleń i reguła
   „zielony test, którego nikt nie widział na czerwono, nie jest dowodem".

5. **Instalator nie instaluje się sam w sobie.** `npm install` uruchomiony **w katalogu
   pakietu** (praca nad toolkitem, nie konsumpcja) nie ma nad sobą `node_modules`, więc
   `findProjectRoot()` z szablonu zwracał `cwd`, czyli sam pakiet — i zasiałby
   `.claude/skills/` w źródle toolkitu przy każdej instalacji. Dołożona bramka
   `isSelfInstall()`.

6. **Ścieżki w manifeście są zapisywane w formie POSIX.** Szablon zapisywał
   `path.relative()` bez normalizacji, więc manifest utworzony na Windowsie zawierał
   `.claude\skills\code-review\SKILL.md`. Manifest ląduje w repozytorium konsumenta
   i może zostać zacommitowany — odczytany na Linuksie dałby nazwę pliku z backslashem
   i **deinstalacja nie usunęłaby niczego**. Znalezione przez realną instalację
   spakowanego tarballa, nie przez czytanie kodu.

7. **Pakiet ma testy, choć wymagania ich nie żądały.** Instalator edytuje `CLAUDE.md`
   w cudzym repozytorium — to jest kod, który psuje cudze pliki, jeśli się myli.
   Osiem testów na `node --test`, bez zależności, bez sieci: kopiowanie skilla, manifest
   z wersją z `package.json`, blok między znacznikami bez zjadania treści konsumenta,
   idempotencja, nadpisanie ręcznej edycji bloku, niesparowany znacznik, deinstalacja,
   deinstalacja bez manifestu, zgodność frontmatteru z nazwą katalogu.

8. **Walidacja w CI uruchamia te testy zamiast powtarzać ich treść.** Specyfikacja
   wymienia pięć kontroli przed publikacją; punkty 3 i 4 (frontmatter i zgodność nazwy
   z katalogiem) pokrywa ostatni test pakietu, więc job `validate` woła `npm test`
   zamiast dublować logikę w `run:`.

9. **Publikacja przy niezmienionej wersji jest pomijana, nie jest błędem.** Krok
   `npm view` sprawdza rejestr i ustawia flagę; bez tego każdy push bez podbicia wersji
   kończyłby się 409 i czerwonym jobem bez żadnego powodu. Workflow ma też filtr
   `paths`, więc nie rusza przy zmianach w aplikacji.

### Weryfikacja

- `npm test` w pakiecie — 8/8
- **celowe zepsucie**: `applyRulesBlock` przestał trafiać w gałąź aktualizacji →
  2 testy na czerwono, po przywróceniu 8/8.
  Przy pierwszej próbie czerwony był tylko jeden test, bo asercja „plik się nie
  zmienił" jest spełniona również przez instalację, która się wywróciła i nic nie
  zrobiła. Test wzmocniony o sprawdzenie, że drugi przebieg **nie** poszedł gałęzią
  ostrzeżenia — dopiero wtedy łapie regresję.
- `npm pack --dry-run` — dokładnie 6 plików (`README.md`, `install.js`, `package.json`,
  `rules/CLAUDE.md`, `skills/code-review/SKILL.md`, `uninstall.js`), bez `test/`
- **pełny obieg na realnym npm**, nie tylko przez `PROJECT_ROOT`: `npm pack` →
  `npm install ./bekgb-ai-toolkit-0.1.0.tgz` w pustym projekcie → skill w
  `.claude/skills/code-review/`, manifest z wersją `0.1.0`, blok w `CLAUDE.md`,
  własna treść konsumenta nietknięta → `npx ai-toolkit-uninstall` → zarządzane pliki
  i blok zniknęły, `# Repozytorium konsumenta` zostało. To tą drogą wyszedł defekt
  z punktu 6.
- `node install.js` we własnym katalogu — „nic nie instaluje", zero plików
- trzy pliki YAML sparsowane (`publish-ai-toolkit.yml`: joby `validate`, `publish`)
- `npm run lint` w katalogu głównym — czysto (pakiet dopisany do ignorowanych
  w `eslint.config.js` razem z uzasadnieniem)

### Czego NIE zweryfikowano

Stan na 2026-12-28. Lista z 2026-12-22 zweryfikowana przeciw realnemu przebiegowi
publikacji — dwie pozycje zamknięte, dwie zostają otwarte.

- [x] czy `GITHUB_TOKEN` z `packages: write` wystarcza do publikacji pakietu pod
      zakresem `@bekgb` z repozytorium `beKGB/10xDevs` — **TAK**. Przebieg
      `51296677163` z 2026-12-23: joby `validate` i `publish` zielone, a log niesie
      `npm notice 📦 @bekgb/ai-toolkit@0.1.0` z dokładnie sześcioma plikami.
- [ ] czy `npm view` w kroku sprawdzającym wersję działa z tym samym tokenem —
      **NADAL NIEROZSTRZYGNIĘTE i trzeba wiedzieć dlaczego.** Krok ma postać
      `if npm view ... >/dev/null 2>&1; then`, więc awaria uwierzytelnienia i odpowiedź
      „pakietu nie ma" prowadzą do **tej samej gałęzi** — publikuj. Pierwszy przebieg
      poszedł właśnie tamtędy i niczego o tokenie nie dowodzi. Rozstrzygnie dopiero
      push bez podbicia wersji: wtedy `npm view` MUSI zwrócić wersję, żeby publikacja
      została pominięta. Dopóki tego nie było, krok może być cichym „zawsze publikuj".
- [ ] instalacja u konsumenta **z rejestru**, czyli `.npmrc` z mapowaniem zakresu
      plus uwierzytelnienie do odczytu; instrukcja jest w README pakietu.
      Pakiet nie ma dziś żadnego konsumenta.
- [ ] czy pakiet faktycznie wyszedł publiczny (patrz decyzja 3) — niesprawdzone,
      bo token `gh` w tym środowisku nie ma zakresu `read:packages`.

Workflow odpala się wyłącznie przy zmianie w `packages/ai-toolkit/**` albo w samym
pliku workflow — stąd dokładnie jeden przebieg od 2026-12-22.
