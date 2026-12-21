<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Widoczność nieudanej wysyłki e-maila

- **Plan**: `context/changes/email-failure-visibility/plan.md`
- **Mode**: Deep
- **Date**: 2026-12-21
- **Verdict**: REVISE → wszystkie cztery ustalenia naprawione w planie tego samego dnia
- **Findings**: 1 critical, 3 warnings, 0 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | FAIL |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

7/7 ścieżek ✓ (`email.ts`, `submissions.ts`, `wyslane.astro`, `odrzucone.astro`, `config-status.ts`, `eslint.config.js`, `.env.example`), nowy plik testowy poprawnie nieistniejący ✓, 4/4 symbole ✓ (`EmailResult`, `isEmailConfigured`, `no-console`, `configStatuses`), brief↔plan ✓. `docs/reference/contract-surfaces.md` nie istnieje — kontrola powierzchni kontraktowych pominięta.

Promień rażenia zweryfikowany: moduł `@/lib/email` importuje **dokładnie jeden plik** (`submissions.ts:6`), typ `EmailResult` nie jest importowany nigdzie, a jedyne odczytanie wyniku to `result.ok` (`submissions.ts:138`). Dodanie czwartego wariantu do unii nie zepsuje żadnego dopasowania — nikt nie czyta `reason` ani `detail`.

## Findings

### F1 — Plan obiecuje ślad dla ścieżki, której sam sobie uniemożliwia zalogowanie

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: End-State Alignment
- **Location**: Implementation Approach + zmiana #3; Desired End State
- **Detail**: Desired End State mówi, że wpis zostawi „**także ta, której wynik nikt nie sprawdza**", a Implementation Approach uzasadnia logowanie w `send()` właśnie tą ścieżką. Tyle że `submissions.ts:90` woła `send()` **wyłącznie pod strażnikiem** `isEmailConfigured()`:

  ```ts
  if (isEmailConfigured()) {
    const mail = rejectionEmail();
    await send({ to: email, subject: mail.subject, text: mail.text });
  }
  ```

  Przy wyłączonym kanale `send()` nie wykonuje się wcale, więc log nie powstaje. Dokładnie ta ścieżka, dla której plan wybrał miejsce logowania, zostaje niewidoczna — plan przeczy sam sobie.

  Strażnik jest przy tym **w pełni redundantny**: `send()` ma wewnątrz identyczny warunek (`email.ts:31-33`), a `isEmailConfigured()` (`email.ts:20`) sprawdza tę samą parę zmiennych. Jedyne wywołanie w całym `src/` jest w tym miejscu, więc usunięcie strażnika osieroca też eksport.
- **Fix**: Usunąć strażnik z `submissions.ts:90` i eksport `isEmailConfigured()` z modułu. `send()` zostaje wywołane zawsze, zwraca `not_configured` i loguje. Poprawka **usuwa** kod zamiast dokładać.
- **Decision**: FIXED — kontrakt zmiany #3 opisuje usunięcie strażnika i przekazanie wyniku na `/zgloszenie/odrzucone`; kontrakt zmiany #1 opisuje usunięcie osieroconego eksportu; akapit Implementation Approach przepisany, bo jego uzasadnienie („bez dotykania tamtego kodu") przestało być prawdziwe po tej poprawce.

### F2 — Migration Notes przeczy kontraktowi zmiany #1

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Plan Completeness
- **Location**: Migration Notes vs zmiana #1
- **Detail**: Kontrakt zmiany #1 mówi, że wartość `mail` **obecna, ale nieznana** daje komunikat ogólny o nieudanej wysyłce. Migration Notes twierdziło, że stare adresy `&mail=0` „przestaną być rozpoznawane jako awaria i pokażą ścieżkę sukcesu". `0` jest obecne i nieznane nowemu mapowaniu, więc według kontraktu da komunikat ogólny — notatka migracyjna opisywała zachowanie, którego plan nie przewiduje.

  Potwierdzone, że `mail` ma dziś dokładnie jednego czytelnika (`wyslane.astro:7`, porównanie ścisłe z `"0"`) i jednego producenta (`submissions.ts:138`), więc żaden inny konsument nie komplikuje obrazu.
- **Fix**: Przepisać Migration Notes na faktyczne zachowanie. Przy okazji odnotować, że jest ono poprawne — stare `0` naprawdę oznaczało awarię, więc komunikat ogólny jest właściwą odpowiedzią.
- **Decision**: FIXED — Migration Notes opisuje teraz komunikat ogólny i wskazuje, że pierwotna wersja była sprzeczna z kontraktem.

### F3 — Cała weryfikacja ręczna opiera się na nieuzasadnionym założeniu o środowisku

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — realny kompromis; zatrzymaj się i przemyśl
- **Dimension**: Blind Spots
- **Location**: Implementation Note + Manual Testing Steps; kryteria 1.7–1.9
- **Detail**: Plan kazał weryfikować log przez `npm run dev` i „wpis w konsoli serwera". **Nic w repozytorium tego nie uzasadnia**: `package.json` definiuje `dev` jako goły `astro dev` i żaden skrypt npm nie wywołuje `wrangler`; `astro.config.mjs:16` woła adapter Cloudflare **bez opcji**; `wrangler.jsonc` opisuje zbudowanego Workera (`main` wskazuje entrypoint adaptera, `assets.directory` to `./dist`), czyli artefakt, który przed `npm run build` nie istnieje.

  `CLAUDE.md:92` twierdzi „start dev server (Cloudflare workerd runtime)", ale żadna konfiguracja w repo tego nie potwierdza. Czy `console.error` trafi do terminala w `astro dev` i czy trafi do Workers Logs to dwa osobne pytania — plan zakładał odpowiedź na oba.

  Konsekwencja praktyczna: trzy z siedmiu kryteriów ręcznych (1.7, 1.8, 1.9) mogłyby okazać się niewykonalne dokładnie w momencie, w którym implementacja jest gotowa.
- **Fix**: Weryfikować przez `npm run build && npm run preview` — to uruchamia artefakt z `dist/`, czyli ten sam build, który jedzie na produkcję, i tego samego używa job `smoke` w CI. Dopisać ścieżkę awaryjną: jeśli log nie pojawi się i tam, kryteria 1.7–1.9 weryfikować przez `npx wrangler tail` na wdrożonym Workerze, bo Outcome dotyczy Workers Logs i to jest środowisko docelowe.
- **Decision**: FIXED — Implementation Note przepisana z uzasadnieniem i kotwicami, krok 1 Manual Testing Steps używa `preview`, ścieżka awaryjna przez `wrangler tail` dopisana.

### F4 — Zmiana `.env.example` unieważnia trzy dokumenty, których plan nie wymienia

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — szybka decyzja; poprawka oczywista i wąsko ograniczona
- **Dimension**: Plan Completeness
- **Location**: zmiana #8
- **Detail**: `README.md:119`, `CLAUDE.md:112` i `AGENTS.md:43` wymieniają dziś **zamkniętą listę** „Env vars: `SUPABASE_URL`, `SUPABASE_KEY`". README dodatkowo instruuje `cp .env.example .dev.vars` (`:41`) i `cp .env.example .env` (`:85`), więc po dopisaniu `BREVO_*` programista skopiuje zmienne, których żaden dokument nie opisuje. Plan wymieniał tylko `.env.example`.

  Zweryfikowane, że CI zmian **nie** wymaga: `.github/workflows/ci.yml` nie korzysta z `.env.example` — job `smoke` generuje `.env` przez `printf` dla dwóch zmiennych Supabase, a job `deploy` bierze sekrety Brevo z GitHuba. `astro.config.mjs:23-25` już deklaruje wszystkie trzy `BREVO_*`.
- **Fix**: Rozszerzyć kontrakt zmiany #8 o jedną linię w każdym z trzech dokumentów i odnotować, że CI pozostaje nietknięte.
- **Decision**: FIXED — kontrakt zmiany #8 wymienia trzy dokumenty i stwierdza wprost, że CI nie wymaga zmian; Scope w briefie zaktualizowany.

## Czego nie znaleziono

Kontrakt `## Progress` jest poprawny: jeden nagłówek, 6 kryteriów automatycznych i 7 ręcznych mapujących się 1:1 na 13 wierszy, numeracja ciągła, zero checkboxów w bloku fazy. Granice z `## What We're NOT Doing` nie są nigdzie przekraczane — żadna zmiana nie dotyka `dashboard.astro`, schematu bazy ani nie dokłada timeoutu czy retry. Bariera prywatności jest trzymana konsekwentnie: kontrakt zmiany #1 zakazuje wpisywania treści do logu, a decyzja o możliwym adresie odbiorcy w echu błędu Brevo jest nazwana jawnie.

Zweryfikowane i zgodne z planem: zmiana reguły `no-console` na `["warn", { allow: ["error"] }]` nie dotknie żadnego istniejącego pliku (zero `console.` w `src/`, a `scripts/**` ma już `no-console: "off"`); dodanie drugiego wpisu do `configStatuses` nie wymaga niczego poza tablicą, bo `Layout.astro` mapuje po `missingConfigs` bez warunku na ścieżkę; `odrzucone.astro` jest dziś w 100% statyczne, więc parametr będzie jego pierwszym wejściem w `searchParams` — plan to przewiduje.
