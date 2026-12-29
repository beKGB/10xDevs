---
title: 10xChampion — co zgłaszam i skąd wziąć dowody
created: 2026-12-29
type: submission-aid
---

# 10xChampion: dowody i gdzie je znaleźć

> Dokument operacyjny do wypełnienia formularza, nie raport. Zasady mówią, że odznakę
> zdobywa się **jednym** projektem praktycznym z dwóch. W tym repozytorium powstały **oba**,
> więc wybór należy do autora — niżej obie ścieżki z konkretnymi miejscami na zrzuty.
>
> Kategorie dowodów pochodzą z M5L1 (Krok 4) i są powtórzone w M5L3 oraz M5L4.
> **10xChampion nie wymaga publicznego repozytorium** — dowodem są zrzuty ekranu.

## Ścieżka A — Pipeline CI/CD do review kodu (M5L2 + M5L3)

Agent recenzujący pull requesty: `.github/actions/ai-reviewer/` (osobny pakiet, własny
`package.json`, lockfile, tsconfig i **74 testy**) plus workflow `.github/workflows/review.yml`.

| wymagany zrzut                                        | gdzie go zrobić                                                                                                  |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **widok pipeline'u i co najmniej jeden widoczny job** | zakładka **Actions** → przebieg **CI** na dowolnym PR-ze. Widać cztery joby: `ci`, `reviewer`, `smoke`, `deploy` |
| **logi z pipeline'u albo joba**                       | ten sam przebieg → job `reviewer` albo `ci` → rozwinięty krok z wyjściem                                         |
| **komentarz od LLM z review na PR**                   | dowolny PR z zakresu **#9–#19** → komentarz bota `github-actions` zaczynający się od `## AI Code Review:`        |

**Co warto pokazać, bo odróżnia to zgłoszenie od typowego:**

- komentarz z **banerem o modelu zapasowym** — dowód, że łańcuch awaryjny działa, a nie tylko
  istnieje (np. PR #15);
- **pierwszy werdykt `fail`** na PR #18 wraz z odpowiedzią na zarzut — pokazuje, że bramka
  potrafi zatrzymać, a autor nie nadpisał werdyktu po cichu, tylko dopisał dowód do kodu;
- przebieg **Reviewer Evals** (`eval-reviewer.yml`) — ewaluacje promptfoo porównujące trzy
  modele na spreparowanych diffach.

## Ścieżka B — Rejestr artefaktów zespołowych (M5L4)

Pakiet `@bekgb/ai-toolkit@0.1.0` w `packages/ai-toolkit/`, opublikowany do GitHub Packages
**2026-12-23** (przebieg `51296677163`, joby `validate` i `publish` zielone).

| wymagany zrzut                             | gdzie go zrobić                                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| **repozytorium albo rejestr z przepływem** | strona główna repozytorium → prawy panel **Packages** → `ai-toolkit`. Alternatywnie: zakładka Actions → workflow **Publish AI Toolkit** |
| **definicja paczki**                       | `packages/ai-toolkit/package.json` — widać `publishConfig.registry`, listę `files`, `postinstall` i oba polecenia `bin`                 |
| **lista wydanych wersji**                  | strona pakietu w GitHub Packages, sekcja **Versions** (dziś jedna: `0.1.0`)                                                             |

## Czego w tym zgłoszeniu nie ma i co o tym mówię

**Pakiet nie ma ani jednego konsumenta.** Jest opublikowany i działa, ale żadne drugie
repozytorium go nie instaluje. Jeśli wybierasz ścieżkę B, lepiej powiedzieć to samemu niż
pozwolić komuś to znaleźć — zasady mówią, że ocenia człowiek i że liczy się rzeczywisty wysiłek.

**Jedna niewiadoma techniczna**, opisana w `context/changes/ai-toolkit-package/change.md`:
krok sprawdzający wersję ma postać `if npm view … ; then`, więc awaria uwierzytelnienia
i odpowiedź „pakietu nie ma" prowadzą do tej samej gałęzi. Pierwsza publikacja poszła właśnie
tamtędy, więc o tokenie nie mówi nic. Rozstrzygnie to dopiero push bez podbicia wersji.

## Rekomendacja

**Ścieżka A.** Pipeline jest używany naprawdę — dziewiętnaście pull requestów, każdy z recenzją,
jeden werdykt odrzucający, łańcuch zapasowy uruchomiony w praktyce przy dławieniu dostawców.
Ścieżka B jest kompletna technicznie, ale jej dowód to mechanizm bez odbiorcy.

Nic nie stoi na przeszkodzie, żeby w opisie **wspomnieć o obu** i oznaczyć A jako zgłaszany
projekt. To uczciwe i pokazuje szerszy zakres pracy bez udawania, że pakiet ma użytkowników.
