# Evidence: structure

Pytanie: **jak daleko sięga zmiana w każdej możliwości i gdzie łamią się granice?**
Graf wyjaśnia możliwości — nie szereguje ich.

Zakres: pliki śledzone przez git, bez `.claude/**`, `public/**` i plików blokady
(zgodnie z `scan-contract.md`). Przeskanowano **76 plików** `.ts/.tsx/.astro/.mjs/.js`,
wyprodukowano **120 krawędzi** (`111 runtime`, `7 type`, `2 build`) →
`context/map/.work/edges-js.csv`.

## Graph sources

| Język | Źródło | Poziom | Pewność | Ślepe plamy |
|---|---|---|---|---|
| JS/TS/Astro | ekstrakcja `import`/`export … from`/`import()`/`require()` + ręczne rozwiązanie aliasu `@/` → `src/` i rozszerzeń (`.ts/.tsx/.astro/.mjs/.js`, `index.*`) | **4 (uniwersalny fallback)** | **medium** | dynamiczny `import()` ze zmienną; re-eksporty; moduły wirtualne; konwencja routingu Astro (patrz niżej) |
| SQL (`supabase/migrations/`) | dopasowanie po nazwach: `.from("…")` / `.rpc("…")` w `src/` i `tests/` wobec `create table|function|policy` w migracjach | **4 (po nazwach)** | **medium** | żaden graf importów tego nie widzi; brak narzędzia, które to sprawdza w CI |

**Dlaczego poziom 4, a nie wyżej** — `evidence`:

- Poziom 1 (narzędzie w repo): sprawdzono `package.json`, `eslint.config.js`,
  `tsconfig.json`, `.github/workflows/ci.yml` — **brak** reguł granic modułów,
  brak `no-restricted-imports`, brak skryptu grafowego.
- Poziom 2 (łańcuch narzędziowy): `typescript@^6.0.3` jest zainstalowany, ale
  **nie obejmuje `.astro`** — 20 z 76 plików i 14 z 31 punktów wejścia. Użycie
  samego `tsc` dałoby graf bez stron, czyli bez połowy warstwy wejściowej.
  Dlatego ekstrakcja tekstowa obejmująca frontmatter `.astro`.
- Poziom 3 (narzędzie na maszynie): `node_modules/` zawiera wyłącznie
  `typescript` — **brak** `dependency-cruiser`, `madge`, `skott`. Zgodnie
  z poleceniem nie instalowano niczego.

**Jakość tego przybliżenia jest mierzalna** (`evidence`): z 120 specyfikatorów
lokalnych **nierozwiązany pozostał 1** — `src/layouts/Layout.astro → ../styles/global.css`
(import CSS, celowo poza zakresem grafu kodu). Importy zewnętrzne (`astro`, `react`,
`zod`, `@supabase/*`, `@playwright/test`, `astro:env/server`) usunięto z grafu.

**Ślepa plama konwencji** (`unknown`): Astro wiąże `src/pages/**` z URL-ami
i `src/middleware.ts` z każdym żądaniem **przez konwencję katalogów, nie przez import**.
Żadna z tych krawędzi nie istnieje w grafie — dlatego `src/middleware.ts` i wszystkie
`src/pages/**` wychodzą jako „entry candidates" (Ca 0). To poprawny wynik, nie błąd.

## Capability graph

Krawędzie `runtime` między możliwościami, bez `tests/**`. 12 węzłów, 30 krawędzi
(`evidence`; pełna proweniencja plikowa każdej krawędzi niżej w *Broken boundaries*).

| Możliwość | Ca (kto zależy) | Ce (od czego zależy) | Niestabilność |
|---|--:|--:|--:|
| `fundamenty-wspolne` | **8** | 4 | 0.33 |
| `obserwowalnosc` | **7** | 1 | **0.13** |
| `dostep-i-sesja` | **5** | 2 | 0.29 |
| `panel-ksiedza` | 2 | 5 | 0.71 |
| `zgloszenie-wyslanie` | 2 | 4 | 0.67 |
| `obsluga-sprawy` | 2 | 3 | 0.60 |
| `kanal-email` | 2 | 1 | 0.33 |
| `prywatnosc-i-rls` | 1 | 1 | 0.50 |
| `zgloszenie-status` | 0 | 4 | 1.00 |
| `zgloszenie-potwierdzenie` | 0 | 3 | 1.00 |
| `strona-informacyjna` | 0 | 2 | 1.00 |
| `(unmapped)` | 1 | 0 | 0.00 |

`platforma-i-wdrozenie` nie ma żadnej krawędzi `runtime` do `src/` — pojawia się
wyłącznie w krawędziach `build` i `type` (sekcja *Mechanical signals*).
`dokumentacja-i-planowanie` nie zawiera kodu i nie występuje w grafie.

```mermaid
graph TB
  n0["strona-informacyjna"]
  n1["panel-ksiedza"]
  n2["dostep-i-sesja"]
  n3["fundamenty-wspolne"]
  n4["(unmapped: Banner.astro)"]
  n5["prywatnosc-i-rls"]
  n6["kanal-email"]
  n7["zgloszenie-wyslanie"]
  n8["obserwowalnosc"]
  n9["obsluga-sprawy"]
  n10["zgloszenie-potwierdzenie"]
  n11["zgloszenie-status"]
  n0 --> n1
  n0 --> n3
  n1 --> n7
  n1 --> n3
  n1 --> n2
  n1 --> n8
  n1 --> n9
  n2 --> n3
  n2 --> n8
  n3 --> n4
  n3 --> n5
  n3 --> n6
  n3 --> n9
  n5 --> n3
  n6 --> n8
  n7 --> n2
  n7 --> n8
  n7 --> n6
  n7 --> n3
  n8 --> n3
  n9 --> n2
  n9 --> n8
  n9 --> n1
  n10 --> n2
  n10 --> n8
  n10 --> n3
  n11 --> n3
  n11 --> n2
  n11 --> n8
  n11 --> n7
```

### Prawdziwe huby w `src/lib/` — ranking promienia rażenia

Na poziomie plików (`runtime`, bez testów: 54 węzły, 89 krawędzi) — `evidence`:

| Plik | Ca | Ce | Niestabilność | Możliwość | Ile możliwości go importuje |
|---|--:|--:|--:|---|--:|
| `src/lib/logging.ts` | **14** | **0** | **0.00** | `obserwowalnosc` | 7 |
| `src/layouts/Layout.astro` | **14** | 3 | 0.18 | `fundamenty-wspolne` | 8 |
| `src/lib/supabase.ts` | **11** | 1 | 0.08 | `dostep-i-sesja` | 6 |
| `src/lib/form-errors.ts` | 8 | 1 | 0.11 | `fundamenty-wspolne` | 4 |
| `src/lib/categories.ts` | 6 | 0 | 0.00 | `zgloszenie-wyslanie` | 3 |
| `src/lib/handling-note.ts` | 5 | 0 | 0.00 | `obsluga-sprawy` | 3 |
| `src/lib/email.ts` | 4 | 1 | 0.20 | `kanal-email` | 1 |
| `src/lib/http-errors.ts` | 3 | 0 | 0.00 | `obserwowalnosc` | 3 |
| `src/lib/submission-filters.ts` | 3 | 1 | 0.25 | `panel-ksiedza` | 2 |
| `src/lib/utils.ts` | 3 | 0 | 0.00 | `fundamenty-wspolne` | 2 |

**Ustalenie** (`evidence` + `inference`): trzy moduły `src/lib/` są jedynymi hubami
o Ca ≥ 8 — `logging.ts`, `supabase.ts`, `form-errors.ts` — a czwarty hub,
`Layout.astro`, leży w `src/layouts/`. **`logging.ts` i `supabase.ts` to prawdziwe
centra nośne**: wysokie Ca przy niestabilności ≤ 0.08, czyli zależą od niczego albo
prawie niczego. Zmiana sygnatury `logFailure`/`errorFields` dotyka 14 plików
w 7 możliwościach; zmiana `createClient` — 11 plików w 6 możliwościach.

## Blast radius per capability

Dla możliwości o krytyczności `high` z kontraktu skanowania.

### `dostep-i-sesja` (high) — największy promień, i to niemierzalny grafem

- **Przychodzące (runtime)**: `zgloszenie-wyslanie`, `zgloszenie-potwierdzenie`,
  `zgloszenie-status`, `panel-ksiedza`, `obsluga-sprawy` — 5 możliwości, 11 plików,
  **wszystkie przez jeden plik `src/lib/supabase.ts`** (`evidence`, `--reaches`).
- **Wychodzące**: `fundamenty-wspolne` (11 krawędzi: `Layout.astro`, `form-errors.ts`,
  `utils.ts`, `ui/button.tsx`), `obserwowalnosc` (7 krawędzi: `logging.ts`).
- **Kontrakt eksportowany**: `createClient(requestHeaders, cookies)` — jedyny eksport
  `supabase.ts`. Jedna funkcja niesie całą warstwę dostępu do danych produktu.

**`src/middleware.ts` — oddzielnie, bo graf go nie pokazuje** (`evidence` + `inference`):

- Importuje **dokładnie dwa** moduły repo: `@/lib/supabase` (`createClient`)
  i `@/lib/logging` (`errorFields`, `logFailure`). Plus moduł wirtualny
  `astro:middleware`. Nic więcej.
- Graf importów przypisuje mu Ca = 0 i klasyfikuje jako „entry candidate".
  **To fałszywy odczyt.** Astro uruchamia `src/middleware.ts` na **KAŻDYM żądaniu**
  — przed każdą stroną i każdym endpointem. Jego prawdziwe Ca to cała aplikacja.
- **Konsekwencja**: `supabase.ts` i `logging.ts` są na gorącej ścieżce każdego
  żądania — również anonimowego ruchu na stronie głównej. To podnosi ich promień
  rażenia ponad to, co pokazuje tabela: awaria w `createClient` albo wyjątek
  w `logFailure` nie degraduje jednej możliwości, tylko kładzie serwis.
- `middleware.ts` robi przy tym trzy rzeczy spoza swojej nazwy, każda z własnym
  zasięgiem: wymianę kodu Supabase na sesję (`exchangeCodeForSession`,
  przekierowanie na `/auth/reset-password`), logowanie błędów dostawcy z adresu,
  oraz bramkę `PROTECTED_ROUTES = ["/dashboard"]`. **Lista chronionych tras jest
  literałem w tym pliku** — jedyne miejsce, gdzie `panel-ksiedza` jest chroniony
  po stronie aplikacji.

### `zgloszenie-wyslanie` (high)

- **Przychodzące**: `panel-ksiedza` i `zgloszenie-status` — obie wyłącznie przez
  `src/lib/categories.ts` (`evidence`).
- **Wychodzące**: `dostep-i-sesja` (`supabase.ts`), `obserwowalnosc`
  (`logging.ts`, `http-errors.ts`), `kanal-email` (`email.ts` ×3),
  `fundamenty-wspolne` (`Layout.astro` ×3, `form-errors.ts`).
- **Kontrakt eksportowany**: `CATEGORY_GROUPS` / identyfikatory kategorii
  z `categories.ts`. Komentarz w pliku nazywa to wprost: „`id` trafia do kolumny
  `submissions.category_id` i jest stabilnym kontraktem". Punkt wejścia
  `src/pages/api/submissions.ts` ma Ce = 6 — najszerszy endpoint zapisu w repo.

### `zgloszenie-potwierdzenie` (high)

- **Przychodzące: zero** (`evidence`). Bramka prywatności jest liściem grafu.
- **Wychodzące**: `dostep-i-sesja`, `obserwowalnosc`, `fundamenty-wspolne`.
- **Kontrakt**: cała logika potwierdzenia siedzi w **funkcji SQL**
  `public.confirm_submission(uuid, text)`, nie w TypeScripcie
  (`src/pages/api/submissions/confirm.ts:51`). Promień rażenia tej możliwości biegnie
  więc przez warstwę, której graf nie widzi — patrz *Broken boundaries*, granica SQL.

### `prywatnosc-i-rls` (high)

- **W grafie importów praktycznie nie istnieje**: Ca 1, Ce 1 — obie krawędzie
  to `Layout.astro ↔ PrivacyNotice.astro`/`prywatnosc.astro`, czyli **komponent
  informacyjny o ciasteczkach**, nie bariera ochronna.
- **Prawdziwa bariera to 4 pliki SQL** i nie ma żadnej krawędzi importu
  (`evidence`). To największa rozbieżność między grafem a rzeczywistością w tym
  repo: możliwość o krytyczności `high` wygląda w grafie na peryferyjną.

## Cycles

**Na poziomie plików, `runtime`, bez testów: 0 cykli** (54 węzły, 89 krawędzi).
Graf plików jest DAG-iem. To ustalenie, nie brak danych (`evidence`).

`graph-metrics` raportuje na poziomie możliwości **1 cykl obejmujący 8 węzłów**.
Rozłożony na najmniejsze pętle i odniesiony do plików:

| Najmniejsza pętla | Krawędzie plikowe | Ocena |
|---|---|---|
| `fundamenty-wspolne` ↔ `prywatnosc-i-rls` (2 węzły) | `Layout.astro → PrivacyNotice.astro` / `prywatnosc.astro → Layout.astro` | **artefakt złożenia** — układ importuje komponent, strona importuje układ |
| `panel-ksiedza` ↔ `obsluga-sprawy` (2 węzły) | `dashboard.astro → handling-note.ts` / `api/submissions/handle.ts → submission-filters.ts` | **artefakt złożenia** — dwa różne pliki, przeciwne kierunki |
| `fundamenty-wspolne → kanal-email → obserwowalnosc → fundamenty-wspolne` (3 węzły) | `Layout.astro → config-status.ts`, `email.ts → logging.ts`, `500.astro → Layout.astro` | **artefakt złożenia** — trzy rozłączne pary plików |

**Wniosek** (`evidence`): **w tym repo nie ma ani jednego cyklu runtime między
plikami.** Cykl na poziomie możliwości powstaje wyłącznie przez fałdowanie —
żadna para plików nie importuje się wzajemnie. Nie wolno go raportować jako ryzyka
architektonicznego. Mówi on co innego, i to warto nazwać: **możliwości nie mają
w tym repo rozłącznych katalogów** — `panel-ksiedza` i `obsluga-sprawy` mieszają
pliki w `src/lib/` i `src/pages/`, więc każde ich złożenie będzie wyglądało
na splątane.

## Broken boundaries

**Zakładana warstwowość** (`inference` — nigdzie nie zapisana, odtworzona z układu
katalogów i z `CLAUDE.md` „Services/helpers go in `src/lib/`", „Shared types go in
`src/types.ts`"):

```
0  fundamenty-wspolne   src/types.ts, src/lib/utils.ts, src/lib/form-errors.ts, src/layouts, src/components/ui
1  obserwowalnosc       src/lib/logging.ts, src/lib/http-errors.ts
2  dostep-i-sesja       src/lib/supabase.ts  (warstwa dostępu do danych)
3  możliwości biznesowe src/lib/{categories,profanity,email,handling-note,submission-filters,config-status}.ts
4  punkty wejścia       src/pages/**, src/middleware.ts
```

Krawędzie `runtime` **przeciw** tej warstwowości (`evidence` — każda z pliku):

| # | Krawędź | Warstwy | Co to znaczy |
|---|---|---|---|
| 1 | `src/lib/form-errors.ts:21 → src/lib/handling-note.ts` | 0 → 3 | **Fundament importuje możliwość.** `form-errors.ts` ma Ca 8 i jest importowany przez 4 możliwości; ciągnie za sobą `handling-note.ts` (`obsluga-sprawy`) tylko po to, żeby wstawić `HANDLING_NOTE_MAX_LENGTH` w jeden komunikat. Celowe i udokumentowane w komentarzu (jedno źródło limitu), ale odwraca kierunek zależności. |
| 2 | `src/layouts/Layout.astro:5 → src/lib/config-status.ts` | 0 → 3 | **Układ globalny importuje `kanal-email`.** Layout ma Ca 14, więc *każda* strona w serwisie zależy tranzytywnie od `kanal-email` i od sekretów `BREVO_*`. |
| 3 | `src/layouts/Layout.astro → src/components/PrivacyNotice.astro` | 0 → 3 | j.w., dla `prywatnosc-i-rls`. Te dwie krawędzie razem sprawiają, że „zmiana w układzie" nie jest zmianą lokalną. |
| 4 | `src/components/Welcome.astro:2 → src/components/Topbar.astro` | 3 → 3, w poprzek | **Strona publiczna importuje komponent panelu księdza.** `strona-informacyjna` (low) zależy od `panel-ksiedza` (medium) — jedyna krawędź wchodząca do `Welcome.astro`. |
| 5 | `src/pages/api/submissions/handle.ts → src/lib/submission-filters.ts` | 4 → 3, w poprzek | **Endpoint zapisu zależy od modułu filtrów panelu odczytu.** Zmiana w `submission-filters.ts` (np. `FilterableSubmissionStatus`) dotyka ścieżki zapisu, nie tylko listy. |
| 6 | `src/pages/zgloszenie/{wyslane,odrzucone}.astro:3 → src/lib/email.ts` | 4 → 3, w poprzek | Strony `zgloszenie-wyslanie` importują `emailFailureMessage` z `kanal-email`. `email.ts` czyta `astro:env/server` na poziomie modułu, więc renderowanie tych dwóch stron ładuje moduł sekretów Brevo. |

Jedyny plik **nieprzypisany** (`unmapped`): `src/components/Banner.astro` — importowany
przez `src/layouts/Layout.astro`, czyli obecny na każdej stronie. `capabilities.tsv`
nie ma dla niego wzorca (`src/components/ui`, `src/layouts`, `src/styles` są, ale
`src/components/Banner.astro` nie). **Rekomendacja dla inwentarza: `fundamenty-wspolne`.**

### Granica SQL ↔ kod — zależność niewidoczna dla każdego narzędzia

To **najważniejsza granica w tym repo**, a nie widzi jej żaden graf importów.
Dopasowanie po nazwach (`evidence`):

| Wywołanie w kodzie | Obiekt SQL | Zdefiniowany w |
|---|---|---|
| `src/pages/api/submissions.ts:115` `.from("submissions")` | `public.submissions` | `20261217090000_create_submissions.sql` |
| `src/pages/api/submissions/handle.ts:98` `.from("submissions")` | j.w. + polityka `admin_update_submissions` | `20261217090000…`, nadpisana w `20261222110000_hide_unconfirmed_from_admin.sql` |
| `src/pages/dashboard.astro:53` `.from("submissions")` | j.w. + polityka `admin_select_submissions` | j.w. |
| `src/pages/dashboard.astro:65` `.rpc("is_parish_admin")` | `public.is_parish_admin()` | `20261217090000_create_submissions.sql` |
| `src/pages/api/submissions/confirm.ts:51` `.rpc("confirm_submission")` | `public.confirm_submission(uuid, text)` | `20261217160000_confirmation_code.sql` |
| `src/pages/zgloszenie/status/[token].astro:39` `.rpc("submission_status")` | `public.submission_status(uuid)` | `20261217121000_submission_access_token.sql` |
| `tests/e2e/db-client.ts:94,112,125,140,161,169` surowy SQL | `public.submissions`, `public.parish_admins` | j.w. |

Trzy ustalenia (`evidence`):

1. **Nie istnieje żaden wygenerowany typ bazy.** Brak `src/db/database.types.ts`,
   brak skryptu `supabase gen types` w `package.json`, brak wzmianki w CI
   (przeszukano całe repo). `src/types.ts` — interfejs `Submission` (11 pól)
   i `SubmissionStatusView` (4 pola) — jest **ręcznym lustrem schematu**.
   Dodanie kolumny do `public.submissions` nie wywoła żadnego błędu kompilacji.
   `dashboard.astro:38` powtarza listę kolumn **jako string**:
   `"id, created_at, email, full_name, category_id, message, is_urgent, status, handling_note"`
   — zmiana nazwy kolumny jest tu niewidoczna dla `tsc` i dla ESLint.
2. **`src/lib/categories.ts` jest kontraktem bez egzekucji.** Kolumna
   `category_id text not null` **nie ma** klucza obcego ani `check` wobec listy
   kategorii (sprawdzono `create_submissions.sql`). Zmiana `id` kategorii
   unieważnia istniejące wiersze po cichu — komentarz w pliku ostrzega przed tym,
   ale nic tego nie pilnuje.
3. **Jedna strona tej granicy ma jednak strażnika.** `tests/e2e/guards.ts:115`
   `assertNoSchemaDrift()` przerywa testy E2E, gdy zdalna baza testowa nie ma
   wszystkich migracji z `supabase/migrations/`. To **nie jest** strażnik typów
   — porównuje identyfikatory migracji, nie kształt tabeli wobec `src/types.ts`.
   Zgodnie z `false-signals.md` #3: korytarz „migracja ↔ instancja bazy" jest
   pilnowany głośno; korytarz „schemat ↔ `src/types.ts`" **nie jest pilnowany
   wcale**. Tylko ten drugi jest ustaleniem.

## Test risks

| Moduł / możliwość | Co utrudnia izolację | Poziom testu, który to złapie |
|---|---|---|
| `src/middleware.ts` (`dostep-i-sesja`) | **Zero testów na dowolnym poziomie** (`evidence`: brak `middleware.test.ts`, `vitest.config.ts` zbiera tylko `src/**/*.{test,spec}.{ts,tsx}`). Importuje `astro:middleware` (moduł wirtualny, niedostępny w Vitest), `createClient` (sieć) i `logFailure` (globalna `console`). Biegnie na każdym żądaniu. | tylko E2E, i to pośrednio (`auth.setup.ts`, `dashboard-home-link.spec.ts`) |
| `src/lib/supabase.ts` | Brak testu jednostkowego. Importuje `astro:env/server` — `vitest.config.ts` musi podstawiać ten moduł wtyczką `astro-env-server-stub`, co jest udokumentowanym obejściem, nie rozwiązaniem. | integracyjny / E2E |
| `src/lib/config-status.ts`, `src/lib/http-errors.ts` | Brak testów jednostkowych. `config-status.ts` czyta sekrety przy imporcie modułu — i wisi pod `Layout.astro`, czyli pod każdą stroną. | jednostkowy po wstrzyknięciu zależności |
| `prywatnosc-i-rls` | Logika jest w SQL. **Niemożliwa do przetestowania jednostkowo z definicji** — polityki RLS egzekwuje baza. | E2E z prawdziwą bazą; repo ma to: `tests/e2e/unconfirmed-stays-private.spec.ts` + `db-client.ts` |
| `zgloszenie-potwierdzenie` | j.w. — rdzeń to `confirm_submission()`. | `tests/e2e/confirmation.spec.ts` (jest) |
| `zgloszenie-status` | **Brak testu E2E** (`evidence`: `ls tests/e2e/*.spec.ts` — 7 plików, żaden nie dotyczy statusu). Rdzeń to `submission_status()` w SQL, więc test jednostkowy jest z zasady niemożliwy. | luka: E2E |
| `panel-ksiedza` | Testy jednostkowe pokrywają tylko `submission-filters.ts`. `dashboard.astro` ma Ce 7 — ciągnie `supabase`, `logging`, `categories`, `handling-note`, `form-errors`, `submission-filters`, `Layout`. Najszerszy plik w repo. | E2E; częściowo pokryty przez `handling-note.spec.ts` |
| `kanal-email` | `email.ts` woła Brevo przez HTTP. Testy jednostkowe (`email.test.ts`) testują wyłącznie czyste funkcje (`odczytajCialo`, `emailFailureMessage`) — **`send()` nie jest pokryty**. | mock HTTP albo kontrakt |

Infrastruktura testowa sama jest skupiona: `tests/e2e/guards.ts` jest importowany
przez 6 z 13 plików testowych, `fixtures.ts` przez 7 (`evidence`, krawędzie
w `edges-js.csv`). Zmiana w `guards.ts` może położyć cały zestaw E2E — ale to
jest wzorzec współdzielonego setupu, nie usterka.

## Mechanical signals

Zgodnie z `false-signals.md`, poniższe **nie są** ryzykami:

| Sygnał | Liczba | Reguła | Dlaczego mechaniczny |
|---|--:|---|---|
| Krawędzie `build` | **2** | #1 | `playwright.config.ts → tests/e2e/{fixtures,guards}.ts` — konfiguracja czyta stałą `STORAGE_STATE` i strażnik środowiska. Kolejność budowania, nie architektura. |
| Krawędzie `type` (compile-time only) | **7** | #9 | 5 × `… → src/types.ts` (`Submission`, `SubmissionStatus`, `SubmissionStatusView`), 1 × `… → src/lib/form-errors.ts` (`FormErrorCode`), 1 × `tests/e2e/supabase-admin.ts → guards.ts` (`TestEnv`). Trzymane osobno od `runtime`. Gdyby je doliczyć, Ca `fundamenty-wspolne` wzrosłoby z 8 do 13 — **wyłącznie z importów typów**. |
| Cykl 8-węzłowy na poziomie możliwości | 1 | #9 + artefakt złożenia | 0 cykli między plikami. Szczegóły w *Cycles*. |
| `LogArea` jako unia 8 nazw w `src/lib/logging.ts:23` | 1 | #2 | Nowa możliwość wymaga dopisania nazwy do unii. To konfiguracja-jako-kod: `tsc` wywala się głośno przy rozjeździe. Tanie sprzężenie — odnotować, nie szeregować. |
| `src/pages/**` i `src/middleware.ts` jako „entry candidates" (31 plików, Ca 0) | 31 | — | Konwencja routingu Astro. Poprawny odczyt grafu, mylący wniosek. |

## Centres and thin entry points

**Centra nośne** (wysokie Ca, niska niestabilność — `evidence` + `inference`):

1. **`src/lib/logging.ts`** — Ca 14, Ce 0, I = 0.00. **Najtwardsze centrum w repo.**
   Nie zależy od niczego, zależy od niego 7 z 10 możliwości biznesowych. Eksportuje
   `logFailure`, `logWarning`, `logSuccess`, `errorFields` i unię `LogArea`.
   Siedzi na ścieżce każdego żądania przez `middleware.ts`.
2. **`src/lib/supabase.ts`** — Ca 11, Ce 1, I = 0.08. Jedyne wejście do danych
   w całym produkcie, jedna eksportowana funkcja `createClient`. Pod nim nie ma
   żadnej warstwy repozytoriów — endpointy wołają PostgREST wprost.
3. **`src/layouts/Layout.astro`** — Ca 14, Ce 3, I = 0.18. Centrum warstwy
   prezentacji, ale **nieczyste**: ciągnie `config-status.ts` i `PrivacyNotice.astro`
   (granice #2 i #3 wyżej), więc nie jest liściem tak jak dwa poprzednie.
4. **`src/lib/form-errors.ts`** — Ca 8, Ce 1, I = 0.11. Jedyne źródło komunikatów
   błędów formularzy; jedyna zależność wychodząca to granica #1.

**Cienkie punkty wejścia** — `evidence`: w tym repo praktycznie ich nie ma.
Punkty wejścia o najwyższym Ce — `dashboard.astro` (7), `api/submissions.ts` (6),
`api/submissions/handle.ts` (5) — **nie delegują, tylko zawierają logikę**:
`dashboard.astro` buduje zapytanie PostgREST, sortuje, obsługuje trzy stany błędu
i renderuje; `handle.ts` waliduje zodem, aktualizuje wiersz i interpretuje pustą
odpowiedź jako odmowę RLS. **Nie istnieje warstwa serwisów** — `CLAUDE.md` przewiduje
`src/lib/services/`, ale ten katalog nie istnieje (`evidence`: `git ls-files src`).
Logika biznesowa mieszka w plikach tras.

Jedyne **prawdziwie cienkie** punkty wejścia to 5 endpointów `src/pages/api/auth/*`
(Ce = 2 każdy: `supabase.ts` + `logging.ts`) — delegują do Supabase Auth.

## Unknowns

1. **Routing Astro i middleware nie są krawędziami** (`unknown`, nie „brak zależności").
   `src/middleware.ts` → wszystko, `URL` → `src/pages/**` to wiązania konwencją.
   Żadne narzędzie grafowe dla JS/TS ich nie odtworzy; wymagałoby to parsera
   konwencji Astro.
2. **Warstwa SQL jest poza grafem.** 20 plików `.sql`, 4 funkcje, 6 polityk RLS,
   1 trigger (`enforce_daily_submission_limit`), granty per rola. Powiązanie
   z kodem jest **wyłącznie po stringach** (`.from("…")`, `.rpc("…")`, lista kolumn
   w `dashboard.astro:38`). Nic tego nie weryfikuje w CI.
3. **`.astro` nie jest widoczny dla `tsc`** — gdyby ktoś zbudował graf samym
   kompilatorem TypeScript, straciłby 20 plików, 14 punktów wejścia i obie
   krawędzie `Layout.astro → {config-status, PrivacyNotice}`.
4. **Dynamiczne importy ze zmienną, re-eksporty, `astro:content`** — nie wykryto
   żadnego wystąpienia, ale metoda tekstowa nie daje tu gwarancji (`unknown`).
   Jeden nierozwiązany specyfikator lokalny: import CSS w `Layout.astro`.
5. **Konsumenci zewnętrzni** (`unknown (external)`, reguła #10): aplikacja wystawia
   `/api/submissions`, `/api/submissions/confirm`, `/api/submissions/handle`
   i `/api/auth/*`. Jedynymi konsumentami w repo są własne formularze i testy E2E.
   Czy coś poza repo woła te endpointy — nie wiadomo z grafu.
6. **Ciasteczka i `context.locals`** — `middleware.ts` ustawia `context.locals.user`,
   a strony i endpointy go czytają. To zależność przez stan globalny żądania,
   nie przez import; graf jej nie pokazuje.

### Narzędzia warte instalacji (nie instalowano)

| Narzędzie | Co doda | Uwaga |
|---|---|---|
| **`dependency-cruiser`** | **Najmocniejsza rekomendacja.** Poziom 3 + egzekucja granic: reguły `forbidden` zapisane w repo i uruchamiane w CI zamieniłyby granice #1–#6 z tej sekcji w błąd budowania. Rozumie `tsconfig.paths`, więc alias `@/` zadziała bez obejść. | wymaga wtyczki/rozszerzenia dla `.astro` — frontmatter trzeba wyekstrahować; bez tego ominie 20 plików |
| `madge` | szybkie cykle i graf, zero konfiguracji | `.astro` nieobsługiwany; alias `@/` wymaga `--webpack-config`/`--ts-config` |
| `supabase gen types typescript` | **zamknęłoby lukę #1 z granicy SQL** — wygenerowany typ bazy zamiast ręcznego `src/types.ts`; `supabase@^2.23.4` **jest już w `devDependencies`**, więc nie wymaga instalacji, tylko skryptu i kroku w CI | wymaga uruchomionej bazy albo `--project-ref` |
| `eslint-plugin-boundaries` lub `no-restricted-imports` | taniej niż dependency-cruiser: ESLint już jest w repo i w `lint-staged`; zakazałby np. importu z `src/lib/handling-note` wewnątrz `src/lib/form-errors` | nie zobaczy `.astro` bez `eslint-plugin-astro` w trybie procesora (plugin **jest** w repo) |

## Commands

```sh
git ls-files                                                      # inwentarz plików śledzonych
cat package.json tsconfig.json vitest.config.ts                   # manifest, alias @/ , konfiguracja testów
ls node_modules/.bin/ ; ls -d node_modules/{dependency-cruiser,madge,skott,typescript}
node <scratchpad>/graph.mjs                                       # ekstrakcja importów -> context/map/.work/edges-js.csv
node .claude/skills/10x-repo-map/scripts/graph-metrics.mjs context/map/.work/edges-js.csv \
     --modules context/map/.work/capabilities.tsv --kind runtime --exclude '^tests/' --unmapped group --top 20
node … graph-metrics.mjs … --kind runtime --exclude '^tests/' --top 25            # poziom plików
node … graph-metrics.mjs … --kind runtime --exclude '^tests/' --unmapped group --emit mermaid
node … graph-metrics.mjs … --kind type  --modules … --emit mermaid                # krawędzie type-only
node … graph-metrics.mjs … --kind build --modules … --emit mermaid                # krawędzie build
node … graph-metrics.mjs … --kind runtime --reaches src/lib/supabase.ts --emit mermaid
node … graph-metrics.mjs … --kind runtime --focus src/middleware.ts --direction both --depth 2 --emit mermaid
node <scratchpad>/fold.mjs runtime                                # proweniencja plikowa każdej krawędzi między możliwościami
rg -n '\.(from|rpc)\(\s*"[^"]+"' src tests scripts -o             # nazwy tabel i funkcji wołane z kodu
rg -n -i 'create (or replace )?(table|function|policy|trigger|index|view)|grant |alter table' supabase/migrations
rg -n 'database.types|gen types|supabase gen' .                   # brak wygenerowanych typów bazy
rg -n 'astro:env/server|astro:middleware' src                     # moduły wirtualne (przeszkoda w testach)
rg -n 'SUBMISSION_COLUMNS|SubmissionListItem|HANDLING_NOTE_MAX_LENGTH' src
rg -n '^export' src/lib/*.ts tests/e2e/{guards,fixtures,db-client}.ts   # powierzchnie publiczne modułów
cat src/middleware.ts src/types.ts supabase/migrations/20261217090000_create_submissions.sql
```
