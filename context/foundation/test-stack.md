# Test Stack

> Warstwy testowe tego projektu i sposób ich uruchamiania.
> Czytaj przed dodaniem nowego testu. Strategia i mapa ryzyk: `context/foundation/test-plan.md`.
>
> Last updated: 2026-12-22

## Unit

| Pozycja | Wartość |
| --- | --- |
| Narzędzie | Vitest + jsdom |
| Lokalizacja | obok modułu, `src/lib/<moduł>.test.ts` |
| Zakres zbierania | `src/**/*.{test,spec}.{ts,tsx}` — `tests/e2e/` jest poza nim |
| Uruchomienie | `npm run test` |
| Bramka | job `ci` w `.github/workflows/ci.yml` |

Konfiguracja stubuje `astro:env/server`, eksportując `undefined` dla każdego sekretu (`vitest.config.ts:31`). Moduł czytający sekret przy imporcie trafia pod Vitestem w gałąź „nieskonfigurowane": `createClient()` zwraca `null`, `send()` zwraca `not_configured`. **Testy oparte o bazę nie mieszczą się tutaj** — mieszkają w warstwie E2E.

## Smoke

| Pozycja | Wartość |
| --- | --- |
| Narzędzie | `scripts/smoke.mjs`, zero zależności |
| Zakres | ścieżka logowania, 8 kroków |
| Asercje | wyłącznie kod statusu i prefiks nagłówka `location` |
| Uruchomienie | `BASE_URL=http://localhost:4321 npm run smoke` |
| Bramka | job `smoke`, przeciw zbudowanemu podglądowi |

## E2E

<!-- Written by /10x-e2e-setup. Re-run it to change this section; other skills only read it. -->

- runner: Playwright Test, @playwright/test 1.66.1
- config: playwright.config.ts
- single-spec command: npx playwright test tests/e2e/<name>.spec.ts
- full-suite command: npm run test:e2e
- base URL: http://localhost:4321
- port: 4321 (detected from `--port 4321` in .github/workflows/ci.yml; override with E2E_PORT)
- web server command: npm run build && npm run preview -- --port 4321; reuseExistingServer **also in CI** (see the notes section below — the smoke job raises the server itself)
- auth setup project: setup (tests/e2e/auth.setup.ts); konto zakładane przez API administracyjne Supabase kluczem SUPABASE_SERVICE_ROLE_KEY z .env.test, logowanie przez formularz
- storageState: tests/e2e/.auth/user.json (gitignored)
- seed: tests/e2e/submission-anonymous.spec.ts — protects ryzyko #1 (anonimowa połowa: zgłoszenie parafianina bez konta dociera do strony z tokenem)
- browser CLI: playwright-cli 0.1.27, command skill at .claude/skills/playwright-cli/SKILL.md
- updated: 2026-12-22

## E2E — uwagi projektowe

Ta sekcja NIE jest własnością `/10x-e2e-setup`. Trzyma ustalenia, które powstały
przy planowaniu i badaniu, żeby ponowne uruchomienie skilla ich nie nadpisało.

### Dwa środowiska

| Gdzie | Baza | Skąd konfiguracja |
| --- | --- | --- |
| CI | efemeryczny lokalny stos, który job `smoke` sam podnosi i niszczy | `.env`, zapisywane przez job z `supabase status` |
| Lokalnie | osobny projekt Supabase `parish-test` | `.env.test`, poza repozytorium |

**CI nie korzysta z projektu testowego.** Dwa równoległe przebiegi uderzające w jedną zdalną bazę kolidowałyby: trigger limitu dobowego liczy wiersze po adresie e-mail, a testy potwierdzania mutują status tych samych wierszy. Dałoby to losowe czerwone przebiegi bez wady w kodzie.

### Dwa bezpieczniki

**Lista dozwolonych celów** (`tests/e2e/guards.ts`). Testy zapisują wiersze do bazy, a domyślny `.env` tego repozytorium wskazuje na **produkcję** — samo `npx playwright test` bez konfiguracji celowałoby w bazę z prawdziwymi zgłoszeniami. Przechodzi wyłącznie host lokalny albo projekt jawnie wypisany w `E2E_ALLOWED_PROJECT_REF` w `.env.test`. Lista dozwolonych, nie zakazanych: nowy projekt produkcyjny jest odrzucany domyślnie. Kontrola biegnie przy ładowaniu `playwright.config.ts`, zanim wystartuje serwer, i powtórnie w `global-setup.ts`.

**Kontrola dryfu schematu** (`tests/e2e/guards.ts`). Zdalna baza testowa może zostać w tyle za `supabase/migrations/`. Zielone testy przeciw nieaktualnemu schematowi są gorsze niż brak testów, bo dają fałszywą pewność. Przebieg przerywa się z listą brakujących migracji i poleceniem wypychającym. Nie dotyczy hosta lokalnego — tam stos stosuje migracje przy starcie.

### Konwencja serwera, odwrotna do idiomu

`reuseExistingServer: true` **także w CI**, nie `!process.env.CI`. Job `smoke` sam podnosi `npm run preview -- --port 4321` w tle i czeka na niego curlem, zanim Playwright wystartuje. Startowanie drugiego serwera na zajętym porcie by się wywróciło. To ten sam artefakt, który sprawdza smoke — ponowne użycie jest poprawne, nie jest obejściem.

### Ograniczenia, o których trzeba wiedzieć

- **Rola `service_role` nie ma uprawnień do `submissions`.** Sprawdzone 2026-12-22: `select` i `insert` zwracają `42501`. `20261217101500_grant_table_privileges.sql` nadaje je wyłącznie rolom `anon` i `authenticated`. Dostęp do bazy spoza PostgREST idzie przez `DB_URL`, nie przez klucz serwisowy. Nadanie grantu rozwiązałoby to jedną linią, ale dotknęłoby też produkcji i zdjęło warstwę chroniącą treść zgłoszeń — świadomie odrzucone.
- **Dostęp do bazy idzie przez `pg` na `DB_URL`, nie przez rolę serwisową.** W CI zmienna wskazuje lokalny stos i ustawia ją job `smoke`. Lokalnie wskazuje **session pooler** projektu testowego — połączenie bezpośrednie `db.<ref>.supabase.co` rozwiązuje się wyłącznie po IPv6 i jest nieosiągalne z maszyny dewelopera. `DB_URL` przechodzi przez ten sam bezpiecznik co adres Supabase: połączenie bezpośrednie omija RLS, więc nie może celować w produkcję.
- **Konto z `auth.setup.ts` nie jest księdzem.** Migracja promująca administratora działa tylko przy dokładnie jednym użytkowniku i wykonała się przy pustej bazie. Dla ryzyka #1 bez znaczenia — liczy się sama obecność sesji, bo to ona zmienia rolę bazodanową.
- **Formularze auth to wyspy React.** Wartość wpisana przed hydratacją przepada bez śladu, a objaw jest niedeterministyczny — przy ciepłym serwerze test przechodzi. Stąd `fillHydrated` z `tests/e2e/helpers.ts` zamiast gołego `fill` wszędzie, gdzie formularz jest wyspą. Formularz zgłoszenia jest zwykłym serwerowym HTML-em i helpera nie potrzebuje.
- **Kanał e-mail jest wyłączony.** Bez `BREVO_API_KEY` `send()` zwraca `not_configured`. Testy asertują ścieżkę zapisu, nie dostarczenie wiadomości.
