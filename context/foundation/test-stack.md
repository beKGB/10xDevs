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

| Pozycja | Wartość |
| --- | --- |
| Narzędzie | Playwright (`@playwright/test`) |
| Lokalizacja | `tests/e2e/` |
| Przeglądarka | Chromium |
| Uruchomienie | `npm run test:e2e` |
| Bramka | job `smoke`, krok „Run e2e tests" |
| Serwer | `npm run build && npm run preview` — zbudowany artefakt produkcyjny, nie serwer deweloperski |
| Sesja | `tests/e2e/auth.setup.ts` → `tests/e2e/.auth/user.json` (poza repozytorium) |
| Ślady | `trace: retain-on-failure`, zrzuty przy niepowodzeniu; w CI wrzucane jako artefakt `playwright-report` |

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
- **Połączenie bezpośrednie do `parish-test` jest tylko po IPv6** i nieosiągalne z maszyny dewelopera. Gałęzie wymagające bazy (Faza 3) biegną dziś **wyłącznie w CI**, gdzie `DB_URL` wskazuje lokalny stos. Odblokowanie lokalne: connection string session poolera z panelu, dopisany do `.env.test`.
- **Konto z `auth.setup.ts` nie jest księdzem.** Migracja promująca administratora działa tylko przy dokładnie jednym użytkowniku i wykonała się przy pustej bazie. Dla ryzyka #1 bez znaczenia — liczy się sama obecność sesji, bo to ona zmienia rolę bazodanową.
- **Kanał e-mail jest wyłączony.** Bez `BREVO_API_KEY` `send()` zwraca `not_configured`. Testy asertują ścieżkę zapisu, nie dostarczenie wiadomości.
