---
subagent: 3 z 3 — wykonalność i odwracalność
change: refactor-opportunities (M4L4)
date: 2026-12-23
branch: refactor-opportunities
input: context/changes/submission-flow-analysis/research.md (M4L3), sekcje 3 i 4
tryb: eksploracja — zero zmian w kodzie
---

# Czego wymagałaby inkrementalna, odwracalna ścieżka naprawy

Pytanie: **co musi istnieć, zanim refaktor ruszy, i czym się go cofa.** Nie: jak ma
wyglądać docelowy kształt.

Trzy sondy kompilatora (`src/lib/__probe{1,2,3}.ts`) zostały utworzone, zmierzone
i **skasowane w tym samym wywołaniu**; `git status` po każdej czysty. Drzewo robocze
nietknięte poza tym plikiem.

---

## 0. Co faktycznie pilnuje CI — zmierzone, nie założone

`.github/workflows/ci.yml`, cztery joby. `evidence` dla każdego wiersza:

| Job | Kiedy biegnie | Co faktycznie uruchamia | Czy dotyka bazy |
|---|---|---|---|
| `ci` | każdy push i PR na `main` | `npm audit --audit-level=high`, `astro sync`, `npm run lint`, **`npx astro check`**, **`npm run test` (102 testy)**, `npm run build` | **nie** |
| `reviewer` | j.w. | osobny pakiet `.github/actions/ai-reviewer`: audit, typecheck, test, **`git diff --exit-code -- dist/`** | nie |
| `smoke` | j.w. | podnosi **efemeryczny lokalny Supabase**, `npm run smoke`, **`npm run test:e2e` (20 testów)** | tak — na świeżej bazie |
| `deploy` | tylko push na `main`, po `ci` + `smoke` | build, `wrangler secret put`, `wrangler deploy` | nie |

### [STRUKTURALNE] Trzy ustalenia, które rozstrzygają o wszystkich kandydatach bazodanowych

1. **W CI nie ma ani jednego odwołania do `supabase db push` ani do `migration`.**
   `grep -rn "db push\|migration" .github/workflows/` → **zero trafień**. `evidence`.

2. **`assertNoSchemaDrift` nie biegnie w CI.** Kod (`tests/e2e/guards.ts:130-133`)
   zaczyna się od `if (projectRefOf(env.SUPABASE_URL) === null) return;`, a job `smoke`
   podaje adres lokalnego stosu (`127.0.0.1`). Kontrola dryfu wychodzi natychmiast.
   Jest to **celowe i poprawne** — stos lokalny stosuje migracje przy starcie — ale
   skutek jest taki, że **jedyne miejsce, w którym ta osłona działa, to maszyna
   dewelopera** z `.env.test` wskazującym `parish-test`. `evidence`.

3. **Wszystkie bramki bazodanowe dowodzą, że migracje działają na ŚWIEŻEJ bazie.**
   Żadna nie dowodzi, że `parish-test` ani produkcja mają stan zgodny
   z `supabase/migrations/`. To jest dokładnie luka, przez którą F-02 leżało
   niewdrożone dobę (M4L3 §4). `evidence` + `inference` co do przyczyny.

### Zmierzona korekta: `astro check` sprawdza więcej, niż twierdzi kod

Baseline: `npx astro check` → **0 errors, 0 warnings, 3 hints (81 plików)**. `evidence`.

Sondy pokazały, że `supabase-js` **parsuje łańcuch `select()` na poziomie typów nawet
bez parametru `Database`**:

```
.select("id, created_at, email")  →  { id: any; created_at: any; email: any }[]
```

Trzy sondy, wszystkie `evidence`:

| Sonda | Co sprawdzała | Wynik |
|---|---|---|
| 1 | kolumna w `select()` nieznana typowi docelowemu | `TS2322` — **błąd kompilacji** |
| 2 | kolumna wymagana przez typ, **nieobecna** w `select()` | `TS2322` — **błąd kompilacji** |
| 3 | to samo, ale łańcuch podany przez `const`, nie inline | `TS2322` — **błąd kompilacji** |

Sonda 3 jest kluczowa: odtwarza dokładnie konstrukcję z `dashboard.astro:38,53`.

**ESLint tego nie łapie** — `npx eslint src/pages/dashboard.astro` → exit 0, mimo
`tseslint.configs.strictTypeChecked`. Powód: `no-unsafe-assignment` reaguje na goły
`any`, a tu wartością jest obiekt o polach `any`. `evidence`.

---

## 1. Tabela zbiorcza

| Kandydat | Abstrakcja | Zasięg (M4L3 §4/§5) | Istniejące osłony | **Brakujące osłony** | Pierwszy krok-prerekwizyt | Odwracalność |
|---|---|---|---|---|---|---|
| **D-1** RLS negatywne | **istniejąca** — para polityk w jednej migracji + `FilterableSubmissionStatus` jako wzorzec TS | 2 polityki, 1 nowa migracja, 0 plików TS | 9 testów e2e (`unconfirmed-stays-private` 1, `handling-note` 8) — ale tylko w jobie `smoke`, na świeżej bazie | nic nie dowodzi własności, którą naprawa kupuje; nic nie pilnuje, że polityka wylądowała na produkcji | **osłona dryfu produkcja ↔ migracje** | wysoka — swap polityki, bez danych; nagłówek migracji F-02 podaje cel wycofania |
| **D-2** brak typów z bazy | **nowa** (plik typów + generic) **ale narzędzie jest** — `supabase gen types --project-id\|--db-url` działa bez Dockera | 6 miejsc wywołań (3× `.from`, 3× `.rpc`) + `supabase.ts`, `types.ts` | `astro check` w jobie `ci`, baseline zielony; nazwy kolumn z `select()` już sprawdzane (sondy 1-3) | typy wartości to `any`; `.rpc()` bez kontroli; nic nie pinuje wygenerowanego pliku do wdrożonego schematu | **bramka „wygenerowane == zacommitowane"** wzorowana na `git diff --exit-code -- dist/` z joba `reviewer` | **pełna** — zmiana wyłącznie TS, `git revert` wystarcza |
| **D-3** zod bez SQL | **nowa** dla słownika kategorii; **istniejąca** dla `check` długości | 1 migracja; po stronie TS zero — ale walidacja istniejących wierszy na produkcji | `categories.test.ts` (4), `submission-filters.test.ts` (16), 4 testy e2e przepuszczają realną kategorię przez bazę | zero testów strony **odrzucenia** przez bazę; etap 3 rolloutu `not started`; D-6 | **inwentarz wierszy łamiących przyszłe ograniczenie na produkcji** (`select count(*) where not (<predykat>)`) | `check` — tak (`drop constraint`); **FK z backfillem — nie** (brak PITR) |
| **D-8** `ZAKAZANE_KLUCZE` | **istniejąca** — `logging.ts` + `logging.test.ts` (11 testów) + idiom `satisfies Record<K,…>` z `submission-filters.ts:53` | 1 plik źródłowy + 1 plik testu | 11 testów jednostkowych, job `ci`, **każdy push** | nic nie łączy listy ze zbiorem kolumn — dowód historyczny: `handling_note` dopisany dobę później, wstecz | **żaden** — osłona już stoi i biegnie | **pełna** — czysty TS |
| **B-1** `SUBMISSION_COLUMNS` ↔ `SubmissionListItem` | **istniejąca podwójnie**: idiom `satisfies` + `Object.keys()` (filtry) **oraz już działająca bramka kompilacji** | 1 plik, 2 linie (`dashboard.astro:38,40`) | **`astro check` już to łapie** — sondy 1-3; dodatkowo 9 testów e2e renderujących listę | nic nie łapie kolumny obecnej w łańcuchu i w typie, a **nieobecnej w bazie** → to domena D-2 | **żaden** | **pełna** |
| **B-2** `satisfies` wybiórczo | **istniejąca** — dwa użycia w `submission-filters.ts:53,62` | ≤5 plików, po jednym sufiksie typu | `astro check` + 102 testy jednostkowe; naruszenie `satisfies` **jest** błędem kompilacji | dla `FORM_ERROR_MESSAGES` `satisfies` nic nie da — `FormErrorCode = keyof typeof FORM_ERROR_MESSAGES` jest **cykliczne** | **decyzja, czym jest zbiór kodów**, niezależnie od mapy komunikatów — to decyzja, nie osłona | **pełna** |

---

## 2. Kandydat po kandydacie

### D-1 · Polityki RLS zapisane negatywnie

**Abstrakcja — istniejąca.** `evidence`. Obie polityki żyją w jednym pliku
(`supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:31-44`), a wzorzec
`drop policy if exists` + `create policy` jest w repozytorium ustalony. Naprawa to nowa
migracja tego samego kształtu — nie powstaje żadne nowe miejsce. Co więcej,
**odpowiednik po stronie TypeScriptu już istnieje i jest zapisany pozytywnie**:
`FilterableSubmissionStatus` + `STATUS_VALUES satisfies Record<…, true>`
(`src/lib/submission-filters.ts:48-53`). SQL miałby tylko odwzorować to, co TS już robi.

**Zasięg.** M4L3 §4: czwarty stan to **10 literałów w 6 migracjach** + 3 bramki
kompilacji + 4 miejsca ciche. Uznaję za aktualne. Sama naprawa D-1 dotyka **2 polityk
w 1 nowej migracji i zera plików TS** (`inference` — wynika z tego, że predykat
`status <> 'pending_confirmation'` nie występuje w `src/`).

**Istniejące osłony — sprawdzone realnie.** `evidence`:
- `tests/e2e/unconfirmed-stays-private.spec.ts` — 1 test: niepotwierdzone jest dla
  księdza niewidoczne **i niezamykalne**. Pokrywa `using` obu polityk.
- `tests/e2e/handling-note.spec.ts` — 8 testów przeprowadzających `submitted → handled`
  przez panel. Biała lista pomijająca któryś widoczny stan wywaliłaby je wszystkie.
- `tests/e2e/dashboard-home-link.spec.ts` — 1 test, sesja księdza w panelu.

To jest **najlepiej osłonięty kandydat bazodanowy**: przepisanie na
`status in ('submitted','handled')` ma regresję pilnowaną z obu stron przez 9 testów.

**Brakujące osłony.** `inference`:
- Nic nie dowodzi **własności, którą naprawa kupuje** — że czwarty stan domyślnie nie
  dociera do księdza. Taki test musiałby wstawić wiersz o czwartym statusie, a
  `submissions_status_check` (`20261217090000:65-66`) na to nie pozwala. Osłona dla tej
  własności wymagałaby **rozluźnienia innego ograniczenia** albo testu na samym SQL-u
  (np. asercja na `pg_policies.qual`). To nietrywialne i trzeba to wyceniać osobno.
- Nic nie pilnuje, że nowa polityka **wylądowała na produkcji**.

**Wpływ ustalenia o D-6, nazwany wprost.** Raport M4L3 ustalił, że reguł wyłącznie
bazodanowych nie pilnuje żaden test. Dla D-1 to oznacza konkretnie: **po wypchnięciu
migracji na produkcję nie istnieje żaden automatyczny sygnał, że polityka jest
poprawna.** Zielone CI po mergu świadczy wyłącznie o tym, że migracja wykonuje się na
pustej bazie. Jedyną drogą potwierdzenia jest ręczny przebieg e2e przeciwko
`parish-test` — czyli człowiek, nie potok.

**Pierwszy krok-prerekwizyt.** `inference`: osłona, nie zmiana — **kontrola dryfu
produkcja ↔ `supabase/migrations/`**. `assertNoSchemaDrift` już robi dokładnie to dla
zdalnego projektu; brakuje jej uruchomienia dla `ref` produkcyjnego. Incydent z 23-12
(F-02 niewdrożone dobę) jest dowodem, że to jest realna, a nie teoretyczna luka.
Bez tego kroku wdrożenie D-1 jest nieobserwowalne.

**Odwracalność — wysoka, ale nie przez `git revert`.** `evidence`: nagłówek migracji
F-02 sam podaje cel wycofania („odtworzyć definicje z
`20261217090000_create_submissions.sql:90-97`"). Swap polityki jest idempotentny
i **nie dotyka danych**, więc odtworzenie starego `using` jest pełnym cofnięciem i nie
potrzebuje PITR. `git revert` cofa tylko plik `.sql` — bazę cofa się **nową migracją
wypchniętą ręcznie przez `supabase db push --project-ref`**.

---

### D-2 · Brak typów generowanych z bazy

**Abstrakcja — nowa, ale płytka.** `evidence`: trzeba nowego pliku (typy) i parametru
generycznego w `src/lib/supabase.ts:21`. Istniejące `Submission` i `SubmissionStatus`
w `src/types.ts` to ręczna deklaracja tego samego — po wprowadzeniu generowanych typów
trzeba rozstrzygnąć, czy `src/types.ts` staje się pochodną, czy zostaje równoległy.
Ten wybór jest realnym kosztem, nie sam plik.

**Narzędzie jest dostępne mimo braku Dockera.** `evidence` — zmierzone:
`npx supabase gen types --help` wymienia `--linked`, `--db-url`, `--project-id`.
Tylko `--local` wymaga Dockera. CLI jest `devDependency` (`package.json:65`,
`supabase@^2.23.4`), więc wersję pinuje lockfile. **To jedyny kandydat bazodanowy,
którego prerekwizyt da się w całości wykonać na tej maszynie.**

**Zasięg.** M4L3 §5: 3 × `.from("submissions")` (`submissions.ts:115`, `handle.ts:98`,
`dashboard.astro:53`) i 3 × `.rpc(` (`confirm.ts:51`, `dashboard.astro`,
`status/[token].astro`). Uznaję za aktualne. Plus `supabase.ts` i `types.ts`.

**Istniejące osłony — sprawdzone realnie.** `evidence`:
- `npx astro check` biegnie w jobie `ci` na **każdym push i PR**, baseline **0 błędów**.
- **Nazwy kolumn z `select()` są już sprawdzane** (sondy 1-3). To znaczy, że D-2 nie
  startuje z zera: część bramki, którą miałby dać, już stoi.
- ESLint **nie jest** tu osłoną (exit 0 na `dashboard.astro`).

**Brakujące osłony.** `evidence` + `inference`:
- Typy wartości to `any` → zmiana `is_urgent` z `boolean` na `text` nie zatrzyma niczego.
- Kolumna obecna w `select()` i w typie, ale **nieobecna w bazie**, kompiluje się i pada
  dopiero jako błąd PostgREST w runtime — łapie to wyłącznie job `smoke`.
- Wszystkie trzy `.rpc()` są poza kontrolą.
- **Nic nie pinowałoby wygenerowanego pliku do wdrożonego schematu.** Wygenerowanie
  przeciwko `parish-test` zapisuje schemat **bazy testowej**, a (patrz §0) nic nie
  dowodzi, że produkcja jest taka sama. Typy dawałyby wtedy pewność co do złego celu.

**Pierwszy krok-prerekwizyt.** `inference`, dwuczęściowy:
1. **Rozstrzygnięcie źródła prawdy** — `--project-id parish-test` czy `--db-url`.
   Bez tego bramka certyfikuje nie ten schemat (patrz wyżej).
2. **Bramka „wygenerowane == zacommitowane"** w jobie `ci`. Wzorzec już w repozytorium
   istnieje i działa: job `reviewer` robi `npm run build` + `git diff --exit-code -- dist/`
   dla zacommitowanego bundla. Dokładnie ta konstrukcja przeniesiona na plik typów.
   To jest osłona, nie zmiana — zgodnie z regułą „zwykle prerekwizytem jest osłona".

**Odwracalność — pełna.** `evidence`: zmiana wyłącznie po stronie TypeScriptu, bez
migracji, bez wdrożenia stanu do bazy. `git revert` cofa ją w całości. **To czyni D-2
jedynym kandydatem z tej grupy, który można wdrożyć i cofnąć bez konsekwencji poza
repozytorium** — mimo że jest największy objętościowo.

---

### D-3 · Reguły zod bez odpowiednika w SQL

**Abstrakcja — mieszana.** `evidence`:
- **Długość treści 10-5000**: istniejąca. Tabela ma już `submissions_message_not_blank`
  (`20261217090000:68`), nowy `check` to ten sam kształt w tym samym miejscu.
- **Słownik kategorii**: nowa. `category_id` to goły `text` (`:59`), nie ma tabeli
  słownikowej. FK wymaga nowej tabeli **i seeda**, a `src/lib/categories.ts` nazywa się
  w komentarzu „jedyne źródło prawdy" — więc albo powstaje generator seeda z tego pliku,
  albo lista się dubluje i problem wraca w nowym miejscu.

**Zasięg.** M4L3 §4: „zmiana reguły zod → 1 plik i rozjazd z bazą po cichu". Dodanie
strony SQL odwraca ten bilans: 1 migracja po stronie repozytorium, ale **walidacja
wszystkich istniejących wierszy na produkcji** w chwili wykonania.

**Istniejące osłony.** `evidence`:
- `src/lib/categories.test.ts` — 4 testy: liczba grup (FR-002) i **brak duplikatów id**.
- `src/lib/submission-filters.test.ts` — 16 testów, korzystają z `CATEGORY_IDS`.
- E2E: `submission-anonymous` (1), `submission-authenticated` (1), `submission-request` (2)
  przepuszczają realny `category_id` przez realną bazę — zły seed słownika wywaliłby je.
- Wszystkie DB-owe tylko w jobie `smoke`, na świeżej bazie.

**Brakujące osłony.** `evidence`:
- **Zero testów strony odrzucenia przez bazę.** Nic nie sprawdza, że za krótka treść
  albo nieznana kategoria zostaje odrzucona przez Postgresa, a nie tylko przez zod.
- `context/foundation/test-plan.md`: etap 3 rolloutu (limit + filtr treści) ma status
  `not started` (M4L3 §3).
- D-6 w pełnej mocy.

**Wpływ ustalenia o D-6, nazwany wprost.** Dla D-3 to oznacza: **po dodaniu ograniczenia
nie powstaje żaden sygnał, czy ono faktycznie odrzuca.** Ograniczenie wypchnięte
z literówką w predykacie (np. przepuszczające wszystko) wygląda w potoku identycznie
jak ograniczenie działające — a to jest stan, który D-3 ma usunąć, więc naprawa bez
własnej osłony odtwarza swój własny problem o poziom niżej.

**Pierwszy krok-prerekwizyt.** `evidence` co do mechanizmu, `unknown` co do danych:
**inwentarz wierszy produkcyjnych, które złamałyby przyszłe ograniczenie.**
`alter table … add constraint` waliduje istniejące wiersze i **przerywa migrację**, gdy
choć jeden nie przechodzi. Dowód, że takie wiersze w tym projekcie powstawały:
`supabase/migrations/20261221160000_cleanup_diagnostic_row.sql:2-4` opisuje wiersz
utworzony „przez bezposredni POST do PostgREST rola anon". Aktualna zawartość produkcji:
**`unknown`** — nie mam do niej dostępu z tej sesji. Pierwszy krok to więc
`select count(*) from public.submissions where not (<predykat>)` na produkcji, **przed**
napisaniem migracji — nie po.

**Odwracalność — najsłabsza z całej szóstki.** `inference`:
- `check`: odwracalny nową migracją `drop constraint`, bez utraty danych.
- **FK + słownik z backfillem: nieodwracalny.** Jeśli istniejące wartości `category_id`
  zostaną przepisane, żeby zmieścić się w słowniku, stare wartości znikają, a Supabase
  na planie darmowym nie ma przywracania do punktu w czasie. Jedynym cofnięciem byłby
  eksport wykonany **przed** migracją.
- Wniosek dla sesji planowania: `check` i FK to **dwie różne zmiany o różnym profilu
  ryzyka** i nie powinny iść w jednej migracji.

---

### D-8 · `ZAKAZANE_KLUCZE` jako ręczna lista

**Abstrakcja — istniejąca, komplet.** `evidence`: obie listy stoją w jednym pliku
(`src/lib/logging.ts:41-64` i `:70-78`), mają 11 testów jednostkowych
(`src/lib/logging.test.ts`), a idiom czasu kompilacji — `satisfies Record<K, …>` —
jest w repozytorium już używany (`src/lib/submission-filters.ts:53,62`). Zbiór kolumn,
do którego listę trzeba przypiąć, też już istnieje jako `Submission` w `src/types.ts`.
**Nic nowego nie musi powstać.**

**Zasięg.** `inference`: 1 plik źródłowy + 1 plik testu. Najmniejszy kandydat.

**Istniejące osłony.** `evidence`: 11 testów jednostkowych w jobie `ci`, na **każdym
push i PR**. Nie wymagają bazy, Dockera ani przeglądarki — biegną w 1,8 s
(cały zestaw 102 testy, zmierzone).

**Brakujące osłony.** `evidence` (dowód historyczny z M4L3 D-8): **nic nie łączy listy
ze zbiorem kolumn**. `src/lib/logging.ts` nigdy nie zmienił się w tym samym commicie co
dodanie kolumny; `handling_note` trafił na listę dobę później, wstecz.

**Pierwszy krok-prerekwizyt — żaden.** `inference`. Osłona już stoi i już biegnie na
każdym push. To **jedyny kandydat z tej szóstki, który nie potrzebuje niczego przed
sobą** — mapa `keyof Submission → zakazany | dozwolony` jest jednocześnie naprawą
i osłoną, bo jej naruszenie jest błędem kompilacji wyłapywanym przez `astro check`.

**Odwracalność — pełna.** `evidence`: czysty TypeScript, zero migracji, zero sprzężenia
z wdrożeniem. `git revert`.

---

### B-1 · `SUBMISSION_COLUMNS` kontra `SubmissionListItem`

**Korekta przesłanki — zmierzona.** `evidence`. `src/pages/dashboard.astro:34-36`
twierdzi:

> „ta lista i typ poniżej muszą być trzymane w zgodzie RĘCZNIE. Klient Supabase powstaje
> bez typu `Database` […], więc jego odpowiedź jest `any` i TypeScript niczego tu nie
> sprawdzi za nas."

**Druga część tego zdania jest nieprawdziwa dla rozjazdu nazw.** Sondy 1-3 pokazują, że
`supabase-js` parsuje łańcuch `select()` na poziomie typów nawet bez `Database`, a sonda 3
odtwarza dokładnie konstrukcję z tego pliku (łańcuch przez `const`, przypisanie do
`SubmissionListItem[]`) i daje **`TS2322`**. Rozjazd w którąkolwiek stronę — kolumna
w łańcuchu bez odpowiednika w typie, kolumna w typie bez odpowiednika w łańcuchu —
**zatrzymuje `npx astro check`, czyli job `ci`, czyli każdy PR.**

To jest **czwarte wystąpienie wzorca D-4** z raportu M4L3 (komentarz twierdzi coś
o pokryciu, co nie jest prawdą) — tym razem w kierunku pesymistycznym: komentarz
zaniża istniejącą osłonę, a nie zawyża.

**Abstrakcja — istniejąca, podwójnie.** `evidence`: (a) idiom `satisfies Record<K,true>`
+ `Object.keys()` z `submission-filters.ts:51-56` daje gotowy wzorzec na wyprowadzenie
łańcucha z typu zamiast trzymania dwóch rzeczy ręcznie; (b) bramka kompilacji, którą
naprawa miałaby zbudować, **już działa**.

**Zasięg.** `evidence`: 1 plik, 2 deklaracje (`dashboard.astro:38` i `:40-43`).

**Istniejące osłony.** `evidence`: `astro check` (job `ci`, każdy push) + 9 testów e2e
renderujących listę (`handling-note` 8, `dashboard-home-link` 1).

**Brakujące osłony.** `evidence`: nic nie łapie kolumny obecnej **i** w łańcuchu, **i**
w typie, a **nieobecnej w bazie** — kompiluje się, pada jako błąd PostgREST w runtime,
łapie to dopiero job `smoke`. To już jest zakres D-2, nie B-1.

**Pierwszy krok-prerekwizyt — żaden.** `inference`. Osłona stoi, zasięg to jeden plik.

**Odwracalność — pełna.** `git revert`.

---

### B-2 · `satisfies` wybiórczo

**Abstrakcja — istniejąca.** `evidence`: dokładnie dwa użycia w całym `src/`, oba
w `src/lib/submission-filters.ts:53,62`, oba z komentarzem tłumaczącym, czego pilnują.

**Zasięg i inwentarz miejsc.** `evidence` — `grep -rn "Record<" src/`:

| Miejsce | Stan dzisiaj | Co da `satisfies` |
|---|---|---|
| `submission-filters.ts:53,62` | `satisfies` | — wzorzec odniesienia |
| `email.ts:143` `EMAIL_FAILURE_MESSAGES` | adnotacja `Record<EmailFailureReason, string>` | **wyczerpalność już jest**; `satisfies` doda tylko zachowanie typów literalnych |
| `dashboard.astro:112` `statusLabels` | adnotacja `Record<Submission["status"], string>` | j.w. |
| `status/[token].astro:70` `statusCopy` | adnotacja `Record<SubmissionStatusView["status"], …>` | j.w. |
| `form-errors.ts:30` `FORM_ERROR_MESSAGES` (26 kluczy) | **brak jakiejkolwiek deklaracji zbioru kluczy** | **nic — patrz niżej** |

Czyli realna luka B-2 to **jedno miejsce**, nie pięć. Trzy adnotacje `Record<K,V>` są
już wyczerpujące; `satisfies` byłby tam kosmetyką.

**Dlaczego `FORM_ERROR_MESSAGES` nie da się naprawić samym `satisfies`.** `evidence`:
`src/lib/form-errors.ts:101` definiuje `export type FormErrorCode = keyof typeof
FORM_ERROR_MESSAGES`. Typ jest **wyprowadzony z mapy**, więc `satisfies
Record<FormErrorCode, string>` jest **cykliczne i tautologiczne** — przeszłoby zawsze.
To jest dokładny powód, dla którego D-5 (26 kluczy w mapie kontra 25 w `ZNANE_KODY`,
`reset_link_invalid` bez testu, `submission_save_failed` bez producenta) nie został
wyłapany przez kompilator.

**Istniejące osłony.** `evidence`: `astro check` + 102 testy jednostkowe, oba w jobie
`ci`. Dla B-2 jest to sytuacja wyjątkowa: **naruszenie `satisfies` jest błędem
kompilacji, więc osłoną dla tej zmiany jest ta zmiana.** Nie ma luki czasowej między
wprowadzeniem a możliwością jej złamania.

**Brakujące osłony.** `inference`: dla kodów błędów potrzebna jest kontrola
**producent ↔ konsument**, a nie wyczerpalność mapy. `satisfies` jej nie da, dopóki
zbiór kodów nie zostanie zadeklarowany **niezależnie** od mapy komunikatów.

**Pierwszy krok-prerekwizyt — decyzja, nie osłona.** `inference`. Trzeba rozstrzygnąć,
czym jest kanoniczny zbiór kodów błędów: osobnym typem wyliczeniowym, z którego mapa
komunikatów jest pochodną (odwrócenie dzisiejszego kierunku), czy czymś wyprowadzonym
z miejsc produkujących przekierowania. **To jedyny kandydat z szóstki, którego
prerekwizytem nie jest osłona.** Dopóki ta decyzja nie zapadnie, B-2 sprowadza się do
trzech kosmetycznych sufiksów.

**Odwracalność — pełna.** `git revert`.

---

## 3. Co z tego wynika dla kolejności (propozycja, nie decyzja)

`inference` w całości. Kryterium: **ile osłony trzeba dobudować, zanim zmiana ruszy.**

| Grupa | Kandydaci | Dlaczego razem |
|---|---|---|
| **Zero prerekwizytów, pełna odwracalność** | **B-1**, **D-8** | osłona już biegnie w jobie `ci` na każdym push; zasięg 1-2 plików; `git revert` wystarcza |
| **Prerekwizyt = osłona czysto repozytoryjna** | **D-2** | potrzebuje bramki „wygenerowane == zacommitowane" (wzorzec z joba `reviewer` już w repo) **i** rozstrzygnięcia źródła prawdy; wdrożenie nadal w pełni odwracalne |
| **Prerekwizyt = decyzja projektowa** | **B-2** | sam `satisfies` nic nie da bez odwrócenia kierunku `FormErrorCode` |
| **Prerekwizyt = osłona, której w repozytorium w ogóle nie ma** | **D-1**, **D-3** | obie wymagają wiedzy o stanie **produkcji**, a jej nie pilnuje nic (§0). D-1 cofa się nową migracją bez utraty danych; D-3 w wariancie FK **nie cofa się wcale** |

Jedna obserwacja międzykandydacka: **D-2 i B-1 to częściowo ten sam problem widziany
z dwóch stron**, a zmierzona bramka (sondy 1-3) pokazuje, że granica między nimi leży
gdzie indziej, niż zakładał komentarz w `dashboard.astro`. Nazwy kolumn są już pilnowane;
niepilnowane są **typy wartości** i **istnienie kolumny w bazie**. Jeżeli sesja
planowania rozdzieli te dwie rzeczy, B-1 może zniknąć jako osobny kandydat.

---

## 4. Białe plamy

- **`unknown`**: zawartość tabeli `submissions` na produkcji — ile wierszy złamałoby
  nowy `check` długości albo FK na kategorie. Bez tego D-3 nie da się wycenić.
- **`unknown`**: czy `parish-test` ma dziś ten sam schemat co produkcja. `assertNoSchemaDrift`
  odpowiada tylko na pytanie „czy `parish-test` ma wszystkie lokalne migracje", nigdy
  na pytanie o produkcję.
- **`unknown`**: czy przy D-2 wygenerowane typy dla `.rpc()` (`confirm_submission`,
  `submission_status`, `is_parish_admin`, `purge_unconfirmed_submissions`) wyjdą użyteczne
  — nie uruchamiałem generatora, bo wymagałby poświadczeń do zdalnej bazy.
- **`unknown`**: koszt testu dowodzącego własności D-1 (czwarty stan domyślnie niewidoczny)
  — wymagałby albo rozluźnienia `submissions_status_check`, albo asercji na `pg_policies`,
  a żadnej z tych dróg nie wyceniałem.
- **`inference`, nie `evidence`**: twierdzenie, że ESLint nie wyłapie niczego po
  wprowadzeniu typów z bazy. Zmierzyłem stan **dzisiejszy** (exit 0), nie stan po zmianie.

## Metoda i dowody

- `.github/workflows/ci.yml` — przeczytane w całości, 4 joby.
- `tests/e2e/guards.ts`, `tests/e2e/db-client.ts`, `tests/e2e/global-setup.ts`,
  `playwright.config.ts` — przeczytane w całości.
- 20 testów e2e (19 w 8 plikach `*.spec.ts` + `auth.setup.ts`) — tytuły wypisane,
  przypisane do obszarów kandydatów.
- 102 testy jednostkowe — **uruchomione**: `npm run test` → 8 plików, 102 passed, 1,77 s.
- `npx astro check` — **uruchomione**: 0 błędów, 0 ostrzeżeń, 3 podpowiedzi, 81 plików.
- `npx eslint src/pages/dashboard.astro` — **uruchomione**: exit 0.
- `npx supabase gen types --help` — **uruchomione**: `--linked`, `--db-url`,
  `--project-id` dostępne bez Dockera.
- 3 sondy kompilatora (`tsc --noEmit -p tsconfig.json`) — utworzone, zmierzone,
  skasowane w tym samym wywołaniu; `git status` czysty po każdej.
- `grep -rn "db push\|migration" .github/workflows/` → zero trafień.
