---
project: parish-website
planned_at: 2026-12-15
platform: Cloudflare Workers
deploy_route: github-actions
worker_name: parish-website
status: live-ci-driven
deployed_at: 2026-12-15
url: https://parish-website.kris-devs.workers.dev
workers_dev_subdomain: kris-devs
version_id: 602d6911-5903-4b2a-a73d-e0dd46abd079
inputs:
  - context/foundation/infrastructure.md
  - context/foundation/tech-stack.md
---

# Deploy Plan — pierwsze wdrożenie produkcyjne

Zatwierdzony w Plan Mode plan pierwszego wdrożenia. Artefakt audytowy: zapis tego, **co miało się stać**, na wypadek gdyby rzeczywiste wykonanie poszło źle. Wsad do planowania milestone'ów — mówi, co już stoi i które sekrety są podłączone.

## Kontekst decyzji

Platforma pochodzi z `context/foundation/infrastructure.md` (Cloudflare Workers, runner-up Netlify, 5/5 Pass na kryteriach agent-friendly, $0/mies. na free tier). Stack z `context/foundation/tech-stack.md` (Astro 7 SSR + React islands + Supabase Auth).

Decyzje podjęte przy planowaniu:

| Pytanie | Odpowiedź |
|---|---|
| Konto Cloudflare | brak — rejestracja jest bramką ręczną |
| Produkcyjny Supabase | brak — założenie projektu jest bramką ręczną |
| Ścieżka wdrożenia | CI: push na `main` uruchamia job `deploy` |
| Nazwa Workera | `parish-website` |

## ⚠️ Pages vs Workers — to nie są te same komendy

`tech-stack.md` ma hint `deployment_target: cloudflare-pages`, ale projekt **nie jest projektem Pages**. `wrangler.jsonc` deklaruje `main: "@astrojs/cloudflare/entrypoints/server"` i binding `assets` — to Worker.

- ✅ `npx wrangler deploy`
- ❌ `npx wrangler pages deploy ./dist --project-name parish-website` — inna usługa, tu nie zadziała

Job `deploy` w `.github/workflows/ci.yml` używa `command: deploy`, czyli poprawnie.

## Podział odpowiedzialności

| Krok | Owner |
|---|---|
| Konto Cloudflare, subdomena workers.dev, token API, Account ID | **Człowiek** |
| Projekt Supabase + klucze | **Człowiek** |
| Cztery sekrety w GitHubie | **Człowiek** |
| Zmiany w repo, commit, push | **Agent** |
| `wrangler deploy` | **CI** (`cloudflare/wrangler-action@v3`) |
| Weryfikacja po deployu | **Agent + człowiek** |
| Usunięcie Workera, rotacja sekretu, drop bazy | **Tylko człowiek, ręcznie w panelu** |

Ostatni wiersz to zasada z `infrastructure.md` i z lekcji: minimalne uprawnienia, człowiek przy akcjach nieodwracalnych.

## Faza 0 — bramki ręczne

| # | Krok | Szczegóły |
|---|---|---|
| 0.1 | Konto Cloudflare | `dash.cloudflare.com/sign-up` + potwierdzenie e-maila. Free tier wystarcza. |
| 0.2 | Subdomena workers.dev | Jednorazowy wybór w panelu *Workers & Pages*. **Przed pierwszym deployem** — bez tego `wrangler deploy` z tokenem API przerywa pracę. |
| 0.3 | Token API | *My Profile → API Tokens*, szablon **„Edit Cloudflare Workers"**. Tylko Workers, **bez DNS, bez billingu**. Pokazywany raz. |
| 0.4 | Account ID | Panel Cloudflare, prawa kolumna strony konta. |
| 0.5 | Projekt Supabase | `supabase.com` → *New project*, region EU. Z *Settings → API*: **Project URL** + klucz **anon public**. |
| 0.6 | Sekrety w GitHubie | repo `beKGB/10xDevs` → *Settings → Secrets and variables → Actions*. |
| 0.7 | GitHub CLI (opcjonalnie) | `winget install --id GitHub.cli`, potem `gh auth login`. Nie jest wymagany. |

### Sekrety do skonfigurowania

| Sekret | Źródło | Gdzie |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | krok 0.3 | GitHub repository secrets |
| `CLOUDFLARE_ACCOUNT_ID` | krok 0.4 | GitHub repository secrets |
| `SUPABASE_URL` | Project URL z 0.5 | GitHub repository secrets |
| `SUPABASE_KEY` | klucz anon public z 0.5 | GitHub repository secrets |

Nazwy muszą się zgadzać co do znaku — tak są zapisane w `.github/workflows/ci.yml`. Wartości nigdy nie trafiają do repo ani do rozmowy z agentem.

## Faza 1 — zmiany w repo (wykonane 2026-12-15)

| # | Krok | Status |
|---|---|---|
| 1.1 | `wrangler.jsonc`: `name` `10x-astro-starter` → `parish-website` | ✅ zrobione |
| 1.2 | Lokalne uruchomienie bramek joba `ci` | ✅ zrobione — wykryło blokadę, patrz niżej |
| 1.3 | Ten plik | ✅ zrobione |
| 1.4 | Korekta nieaktualnych wierszy rejestru ryzyk w `infrastructure.md` | ✅ zrobione |

### Blokada wykryta w kroku 1.2 i jej rozwiązanie

Job `deploy` ma `needs: [ci, smoke]`, a job `ci` uruchamia `npm audit --audit-level=high`. Audyt zwracał **exit 1** — 29 podatności, w tym 10 high i 1 critical (`cross-spawn`, command injection na Windows). Deploy przez CI nigdy by nie wystartował.

Rozwiązanie:

1. `npm audit fix` (bez `--force`) — 29 → 6 podatności. Bumpy w granicach semver minor: `astro` 7.3.2→7.5.1, `wrangler` 4.131.1→4.171.0, `eslint` 10.10.0→10.17.0, `typescript-eslint` 8.70.0→8.76.0, `vitest` 5.0.1→5.1.2.
2. Został 1 high: `devalue@5.9.2` ciągnięte przez `@astrojs/react@6.0.5`. Każda wersja z zakresu `^6` pinuje `devalue ^5.8.1`.
3. `@astrojs/react` podbite do `^7.1.10` — ta wersja nie ma już zależności od `devalue`. Peer deps (`react ^19`, `react-dom ^19`, `@types/react ^19`) zgodne z zainstalowanymi.

Stan po zmianach — wszystkie bramki joba `ci` zielone lokalnie:

| Bramka | Wynik |
|---|---|
| `npm audit --audit-level=high` | ✅ exit 0 (zostało 5 moderate) |
| `npm run lint` | ✅ |
| `npx astro check` | ✅ 0 błędów, 0 ostrzeżeń |
| `npm run build` | ✅ |
| `npm test` (vitest) | ✅ 3/3 |

Pozostałe 5 moderate: `@astrojs/cloudflare`, `astro`, `css-select`, `css-what`, `svgo` — poniżej progu bramki, świadomie zaakceptowane.

## Faza 2 — wdrożenie

1. Commit i push na `main`.
2. CI uruchamia równolegle `ci` (audit → lint → astro check → build) i `smoke` (lokalny Supabase → build → preview → `scripts/smoke.mjs`).
3. Po obu zielonych rusza `deploy`:

```
npm ci
npm run build          # z SUPABASE_URL / SUPABASE_KEY z sekretów
wrangler deploy        # przez cloudflare/wrangler-action@v3
```

**Od momentu ustawienia sekretów `main` jest gałęzią wdrożeniową** — każdy kolejny push na `main` idzie na produkcję.

## Komendy operacyjne

```bash
npx wrangler whoami                     # na jakie konto leci deploy
npm run build && npx wrangler deploy    # wdrożenie ręczne (ścieżka awaryjna)
npx wrangler deployments list           # historia: co, kiedy, z jakiego commita
npx wrangler rollback [deployment-id]   # cofnięcie kodu Workera
npx wrangler tail                       # logi produkcyjne na żywo
npx wrangler secret list                # nazwy sekretów (bez wartości)
```

`wrangler rollback` cofa **tylko kod Workera** — nie sekrety i nie schemat Supabase.

## Weryfikacja end-to-end

1. Trzy joby w GitHub Actions zielone: `ci`, `smoke`, `deploy`.
2. `npx wrangler deployments list` pokazuje deployment z hashem pushniętego commita.
3. `https://parish-website.<subdomena>.workers.dev` zwraca 200 i renderuje stronę główną.
4. `BASE_URL=https://parish-website.<subdomena>.workers.dev npm run smoke` przechodzi — realny dowód, że sekrety Supabase dojechały do runtime'u.
5. `/dashboard` bez zalogowania przekierowuje na `/auth/signin` (middleware).
6. Publiczny URL otwarty w przeglądarce.

## Rzeczywisty przebieg — 2026-12-15

Plan zakładał wdrożenie przez CI. **Wykonane inaczej:** ręczny `wrangler deploy` z lokalnej maszyny z tokenem API w zmiennej środowiskowej, bo token był już dostępny, a projekt Supabase jeszcze nie istniał. Ścieżka CI pozostaje do domknięcia.

### Stan infrastruktury

| Element | Wartość |
|---|---|
| Account ID | w panelu Cloudflare; w CI jako sekret `CLOUDFLARE_ACCOUNT_ID` (nie zapisywany w tym repo — jest publiczne) |
| Subdomena workers.dev | `kris-devs` |
| Publiczny URL | https://parish-website.kris-devs.workers.dev |
| Version ID pierwszego wdrożenia | `dde0722a-1de1-4ffc-9e3f-13300de4b61f` |
| Token API | szablon „Edit Cloudflare Workers" (tylko Workers, bez DNS i billingu) |

Wrangler automatycznie zaprowizjonował **KV namespace `parish-website-session`** (`9d7917f29ce04082bc029f0dd8e843b4`) pod binding `env.SESSION`. Dodatkowe bindingi aktywne: `env.IMAGES`, `env.ASSETS`. Upload: 8 plików, 2002 KiB (gzip 460 KiB), startup Workera 11 ms.

### Weryfikacja wykonana

| Sprawdzenie | Wynik |
|---|---|
| `GET /` | ✅ 200, 643 ms |
| `GET /dashboard` bez sesji | ✅ 302 → `/auth/signin` (middleware działa) |
| `GET /auth/signin` | ✅ 200, `astro-island` obecny w HTML |

Trzeci wiersz zamyka ryzyko majora `@astrojs/react` 6→7: React islands renderują się poprawnie w runtime produkcyjnym. Build i testy jednostkowe tego nie dowodziły.

### Smoke test przeciwko produkcji — 6/8, obie porażki z jednej przyczyny

`BASE_URL=https://parish-website.kris-devs.workers.dev npm run smoke`

| Krok | Wynik |
|---|---|
| home renders | ✅ 200 |
| dashboard redirects anonymous user | ✅ 302 → `/auth/signin` |
| signup creates account | ❌ 302 → `/auth/signup?error=Supabase is not configured` |
| signin rejects wrong password | ⚠️ „PASS" pozorny |
| signin accepts correct password | ⚠️ „PASS" pozorny |
| dashboard renders for signed-in user | ❌ 302 → `/auth/signin` (brak sesji) |
| signout clears session | ✅ 302 → `/` |
| dashboard redirects after signout | ✅ 302 → `/auth/signin` |

Obie porażki mają jedną przyczynę: brak sekretów Supabase. Aplikacja degraduje się czysto — zwraca `?error=Supabase is not configured` zamiast się wywalać.

Dwa kroki raportowane jako PASS są **pozorne**: przechodzą tylko dlatego, że błąd konfiguracji przekierowuje pod ten sam adres, którego test oczekuje. Po podłączeniu Supabase trzeba je przebiec ponownie — dopiero wtedy będą cokolwiek dowodzić.

## Supabase podłączony — 2026-12-16

Projekt założony na supabase.com (region Europe, Free, Data API włączone, auto-RLS na nowych tabelach). Oba sekrety wgrane do Workera przez `wrangler secret put`, co samo wypchnęło nową wersję:

```
$ npx wrangler secret list
[ { "name": "SUPABASE_KEY", "type": "secret_text" },
  { "name": "SUPABASE_URL", "type": "secret_text" } ]
```

`SUPABASE_URL` to **bazowy** adres projektu (`https://<ref>.supabase.co`), bez ścieżki `/rest/v1/` — `createServerClient` dokleja ją sam. `SUPABASE_KEY` to klucz `sb_publishable_…` (odpowiednik `anon`), jawny z założenia i chroniony przez RLS, nie przez tajność. Klucz `service_role` nie jest nigdzie używany.

Te same wartości wylądowały w lokalnych `.env` i `.dev.vars` (oba w `.gitignore`), żeby `npm run dev` działał.

Konfiguracja auth projektu: `mailer_autoconfirm: false` — **potwierdzanie adresu e-mail jest wymagane**, zgodnie z FR-007/FR-013 z PRD.

### Smoke przeciwko produkcji nadal 6/8 — ale z zupełnie innego powodu

Integracja **działa**: komunikaty błędów zmieniły się z `Supabase is not configured` na realne odpowiedzi Supabase. Pozostałe dwie porażki wynikają z ograniczeń chmurowego Supabase, których lokalna instancja nie ma:

| Domena testowa | Odpowiedź produkcyjnego Supabase |
|---|---|
| `@example.com` (tej używa `scripts/smoke.mjs`) | `Email address "…@example.com" is invalid` — odrzucana wprost |
| `@mailinator.com`, `@gmail.com` | `email rate limit exceeded` — limit maili potwierdzających na free tier |

**`scripts/smoke.mjs` jest testem pod lokalną instancję w CI, nie pod produkcję.** W CI działa, bo `supabase/config.toml` ma `enable_confirmations = false`, a lokalny GoTrue przyjmuje `@example.com` i nie limituje maili. Przeciwko chmurze kroki `signup` → `signin` → `dashboard` nie mogą przejść niezależnie od poprawności wdrożenia.

Cztery kroki, które realnie weryfikują produkcję, przechodzą: `home renders`, `dashboard redirects anonymous user`, `signout clears session`, `dashboard redirects after signout`.

### ✅ Weryfikacja end-to-end — 2026-12-16

**Site URL** ustawiony w *Authentication → URL Configuration* na `https://parish-website.kris-devs.workers.dev`.

**Pełna ścieżka auth przeszła na produkcji**, potwierdzona ręcznie przez człowieka: rejestracja przez `/auth/signup` prawdziwym adresem → mail potwierdzający → kliknięcie linku → logowanie przez `/auth/signin`. To był jedyny dostępny sposób weryfikacji, bo `scripts/smoke.mjs` nie może przejść przeciwko chmurowemu Supabase (patrz wyżej).

Potwierdzone tym samym pośrednio: sekrety dojechały do runtime'u Workera, `@supabase/ssr` poprawnie zarządza ciasteczkami sesji na edge, a major `@astrojs/react` 6→7 nie zepsuł formularzy logowania (to są islands `client:load`).

Uwaga na przyszłość: aplikacja **nie ma handlera callbacku** (brak `exchangeCodeForSession` w `src/`). Link z maila potwierdza konto po stronie GoTrue i przekierowuje na `Site URL` **bez ustanowienia sesji** — użytkownik musi następnie zalogować się ręcznie. Taki jest zamysł startera; strona `confirm-email.astro` wprost kieruje „Back to sign in".

### Do domknięcia

1. **Ścieżka CI jest zepsuta niezależnie od sekretów — ustalenie z 2026-12-16.** Commity zostały wypchnięte na `main`. W repo istnieją dotąd **dwa** przebiegi GitHub Actions i **oba zakończyły się porażką na kroku `npm ci`**, w obu jobach (`ci` i `smoke`):

   | Run | Commit | Data | Wynik |
   |---|---|---|---|
   | 35631396038 | `e4ded7b` | 2026-09-21 | ❌ `npm ci` |
   | 49847502001 | `07605c3` | 2026-12-16 | ❌ `npm ci` |

   Pierwszy z nich jest **sprzed jakichkolwiek zmian w zależnościach** — CI w tym projekcie nigdy nie przeszło, a job `deploy` nie uruchomił się ani razu (`skipped`, bo `needs: [ci, smoke]`). Konfiguracja sekretów Cloudflare sama z siebie niczego nie odblokuje.

   Co już wykluczono:
   - lockfile jest spójny z `package.json` — `npm ci` z czystego katalogu przechodzi lokalnie (741 pakietów)
   - `package-lock.json` jest w repo zdalnym (470 KB) i nie jest ignorowany
   - lockfile zawiera warianty natywnych binarek dla Linuksa (`@astrojs/compiler-binding-linux-*`), nie tylko Windows
   - brak `.npmrc`, `engine-strict=false`, więc ostrzeżenia EBADENGINE nie przerywają instalacji
   - najnowszy Node 22 (22.24.0) spełnia wymóg `astro@7.5.1` (`>=22.23.4`)

   **Naprawione tego samego dnia.** Po `gh auth login` log pokazał prawdziwy błąd:

   ```
   npm error code EUSAGE
   npm error Missing: @emnapi/runtime@1.11.3 from lock file
   npm error Missing: @emnapi/core@1.11.3 from lock file
   ```

   To znany błąd npm ([npm/cli#4828](https://github.com/npm/cli/issues/4828)): zależności opcjonalne i ich tranzytywne zależności trafiają do lockfile'a zależnie od platformy, na której go wygenerowano. Lockfile powstał na Windowsie, gdzie te dwa pakiety (przychodzące przez `@img/sharp-wasm32` i `@tailwindcss/oxide-wasm32-wasi`) nie są potrzebne. `npm ci` wymaga ścisłej zgodności, więc na Linuksie przerywał pracę.

   Trzy próby regeneracji lockfile'a na Windowsie nie pomogły — także z `--os=linux --cpu=x64`. Rozwiązanie: tymczasowy workflow `workflow_dispatch`, który uruchomił `npm install` na ubuntu i wystawił wynik jako artefakt. Różnica to **dokładnie dwa dodane pakiety na najwyższym poziomie**, zero usuniętych, żadna wersja niepodbita. Lockfile zweryfikowany po obu stronach: czyste `npm ci` przeszło na Linuksie (w tym samym jobie) i na Windowsie.

   Drugi blokeer ujawnił się zaraz po tym: `supabase/setup-cli@v1` z `version: latest` odpytywał API GitHuba bez autoryzacji i dostawał `rate limit exceeded`. Akcja była zbędna — `supabase` jest devDependency (2.117.0 w lockfile), więc instaluje je `npm ci`. Zastąpiona wywołaniami `npx supabase`, co usuwa zewnętrzną akcję, usuwa ten tryb awarii i przypina wersję CLI lockfile'em.

   ### Stan CI po naprawie — run 49855989375

   | Job | Wynik |
   |---|---|
   | `ci` (audit → lint → astro check → build) | ✅ |
   | `smoke` (lokalny Supabase → build → preview → pełna ścieżka auth) | ✅ |
   | `deploy` | ❌ `CLOUDFLARE_API_TOKEN` nie jest ustawiony |

   **Zielony `smoke` zamyka ostatnie otwarte ryzyko techniczne tego wdrożenia.** To jedyne środowisko, w którym ścieżka `signup → signin → dashboard` przechodzi automatycznie (lokalny Supabase: potwierdzenia wyłączone, `@example.com` akceptowane, brak limitów maili). Jej zaliczenie dowodzi, że bumpy `astro` 7.3.2→7.5.1 i major `@astrojs/react` 6→7 nie zepsuły formularzy auth — czego nie dowodziły ani build, ani testy jednostkowe, ani smoke przeciwko produkcji.

   ### ✅ Pipeline domknięty — run 49857005100, 2026-12-16

   Cztery sekrety ustawione w repo. Ponowne uruchomienie tego samego runu dało **komplet zieleni**:

   ```
   RUN: success
     ci     → success
     smoke  → success
     deploy → success
   ```

   `deploy` wypchnął na produkcję wersję `602d6911-5903-4b2a-a73d-e0dd46abd079` (2004 KiB, gzip 461 KiB, upload 4,23 s). Weryfikacja żywej produkcji po wdrożeniu z CI: `/` → 200 w 357 ms, `<title>Strona Parafii</title>`, `lang="pl"`, sekcje parafialne obecne, `/dashboard` → 302 na `/auth/signin`, `POST /api/auth/signin` → `?error=Invalid login credentials` (Supabase odpowiada).

   **Ścieżka wdrożeniowa jest od tej chwili zgodna z pierwotnym planem: push na `main` → `ci` + `smoke` → `deploy`.** Ręczne `wrangler deploy` z lokalnej maszyny nie jest już potrzebne i pozostaje wyłącznie jako ścieżka awaryjna.

   ⚠️ **`main` jest gałęzią produkcyjną.** Każdy push, który przejdzie obie bramki, trafia na publiczny adres bez dodatkowego potwierdzenia.
2. **Token API Cloudflare został wyeksponowany** w transkrypcie sesji i w pliku cache obrazów (ekspozycja lokalna — zweryfikowano, że nie ma go w żadnym pliku repo ani w historii gita). Zalecana kolejność: `wrangler login` zamiast tokena do wdrożeń lokalnych → Roll tokena → nowy wyłącznie do GitHub Secrets.
3. **Treść strony głównej** — `src/components/Welcome.astro` wciąż ma branding startera (`<h1>10x Astro Starter</h1>`). Decyzja produktowa.
4. **Rozważyć urealnienie smoke testu** — np. domena akceptowana przez Supabase i tryb pomijający kroki wymagające maila, gdy test leci przeciwko chmurze. Dziś to test CI-only i tak należy go traktować.

## Znane ryzyka tego planu

| Ryzyko | Mitygacja |
|---|---|
| Subdomena workers.dev niezarejestrowana — najczęstsza przyczyna wywrotki pierwszego deployu z tokenem API | Osobna bramka 0.2 przed resztą |
| `npm audit --audit-level=high` może znów zczerwienieć od zmiany w upstreamie, bez zmiany w kodzie, i zablokować deploy | Uruchamiać bramki lokalnie przed pushem na `main` |
| `@astrojs/react` podbite o major (6 → 7) — build i unity nie dowodzą poprawności renderowania islands w runtime | Job `smoke` w CI przechodzi ścieżkę auth przez `/auth/signin`, która zawiera island `client:load`. Docker nie jest zainstalowany lokalnie, więc smoke z Supabase wykonuje się dopiero w CI |
| Brak preview per PR | Świadomy follow-up z `infrastructure.md` (ścieżka Workers, nie Pages); poza zakresem tej lekcji |
| Każdy push na `main` wdraża | Świadoma konsekwencja wybranej ścieżki CI |
| **Projekt Supabase na free tier jest wstrzymywany po 7 dniach bez ruchu.** Logowanie przestanie wtedy działać do czasu ręcznego wznowienia w panelu | Dla strony parafii z ruchem „kilkadziesiąt osób miesięcznie" to realne ryzyko, nie teoretyczne. Monitorować albo zaplanować okresowy ping; przy wzroście znaczenia — upgrade planu |
| Limit maili potwierdzających na free tier (kilka na godzinę) ogranicza rejestracje w szczycie | Akceptowalne przy zakładanej skali; przy kampanii ogłoszeniowej w parafii warto podpiąć własny SMTP (*Authentication → Emails → SMTP Settings*) |

Brak migracji w `supabase/migrations/` jest tu nieszkodliwy — aplikacja nie wykonuje żadnych zapytań do tabel (brak `.from(` w `src/`), używa wyłącznie Supabase Auth.
