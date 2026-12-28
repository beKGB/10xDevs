# Granica TypeScript ↔ Postgres przestaje być domyślna — plan implementacji

## Overview

Klient Supabase powstaje dziś bez parametru typu, więc każde `from()` i `rpc()` zwraca `any`.
Ten plan generuje typy ze schematu, zakłada bramkę pilnującą, że wygenerowane równa się
zacommitowanemu, i dopiero potem parametryzuje klienta — najpierw w jednym pliku, potem
w pozostałych.

Pozycja #1 rankingu z `research.md`. Wybrana, bo jest jedynym kandydatem, który materializuje
granicę będącą wspólną przyczyną czterech pozycji listy (D-2, D-3, D-8, B-1), a jej werdykt
intencjonalności brzmi **przypadkowa złożoność** — nie cofamy niczyjej decyzji.

## Current State Analysis

- **`Database` występuje w `src/` raz i to w komentarzu** (`src/pages/dashboard.astro:36`),
  w dodatku z nieaktualnym odnośnikiem: mówi `supabase.ts:9`, a `createServerClient` stoi
  w `src/lib/supabase.ts:19`.
- **Sześć miejsc dostępu do danych w całym repozytorium** — mniej, niż sugeruje rozmiar
  problemu:

  | plik:linia | wywołanie |
  |---|---|
  | `src/pages/dashboard.astro:53` | `from("submissions")` |
  | `src/pages/dashboard.astro:65` | `rpc("is_parish_admin")` |
  | `src/pages/api/submissions.ts:115` | `from("submissions")` |
  | `src/pages/api/submissions/handle.ts:98` | `from("submissions")` |
  | `src/pages/api/submissions/confirm.ts:51` | `rpc("confirm_submission")` |
  | `src/pages/zgloszenie/status/[token].astro:39` | `rpc("submission_status")` |

- **CLI `supabase@^2.23.4` jest już w `devDependencies`**; brakuje pliku typów, polecenia,
  wyjątków dla lintera i kroku w CI.
- **Job `smoke` w CI już podnosi lokalne Supabase z migracji**
  (`.github/workflows/ci.yml:74-77`, `npx supabase start`). Bramka nie potrzebuje więc
  żadnego nowego sekretu ani nowej infrastruktury.
- **Wzorzec bramki istnieje w repozytorium**: job `reviewer` sprawdza przez
  `git diff --exit-code -- dist/`, czy zacommitowany bundle nie rozjechał się ze źródłem.
- **`SUBMISSION_COLUMNS` i `SubmissionListItem`** (`dashboard.astro:38` i `:40-43`) są dwiema
  ręcznie utrzymywanymi listami tych samych dziewięciu kolumn, z komentarzem „muszą być
  trzymane w zgodzie RĘCZNIE".

### Key Discoveries:

- **Komentarz `dashboard.astro:34-36` jest nieprawdziwy.** Twierdzi „TypeScript niczego tu
  nie sprawdzi za nas"; weryfikacja w `research.md` (sekcja korekt) wykazała trzema sondami
  `tsc`, że supabase-js typuje łańcuch `select()` nawet bez parametru `Database` — rozjazd
  nazw kolumn daje `TS2322` i łapie go `astro check`. Czego **nie** sprawdza, to zgodność
  listy kolumn z kształtem `SubmissionListItem`, czyli dokładnie to, co pilnuje faza 2.
- **Na maszynie deweloperskiej nie ma Dockera, a generowanie typów go wymaga.** Zmierzone
  2026-12-23: `supabase gen types typescript --db-url <parish-test>` kończy się kodem 1
  i błędem `LegacyDockerRunError: docker: command not found`. Ta wersja CLI uruchamia
  generowanie w kontenerze niezależnie od źródła, więc **żaden** wariant (`--local`,
  `--db-url`) nie zadziała lokalnie. Generuje wyłącznie CI.
- **`assertNoSchemaDrift` nie biegnie w CI** (ustalenie z `research.md`) — chroni
  `parish-test` wyłącznie lokalnie, przed testami e2e.

## Desired End State

- W repozytorium leży wygenerowany `src/db/database.types.ts`, a `createServerClient` jest
  nim sparametryzowany.
- Każde z sześciu wywołań `from()`/`rpc()` zwraca typ wyprowadzony ze schematu, nie `any`.
- Rozjazd między typami a migracjami **zapala CI na czerwono**, zamiast czekać na awarię
  w działaniu.
- `SUBMISSION_COLUMNS` znika; listę kolumn pilnują typy i test wartowniczy.
- Zachowanie aplikacji dla użytkownika jest **identyczne** — to refaktoryzacja, nie zmiana
  funkcji.

Weryfikacja końcowa: ręczna edycja zacommitowanego pliku typów wywraca job `smoke`;
`astro check`, `npm run test`, `npm run test:e2e` i `npm run build` przechodzą; 20 testów
e2e przechodzi bez zmian w asercjach.

## What We're NOT Doing

- **Nie dokładamy klucza obcego dla `category_id` ani żadnego `check` z pozycji D-3.**
  To osobna zmiana; część nieodwracalna (FK + backfill) wymaga inwentarza wierszy
  produkcyjnych przed napisaniem migracji.
- **Nie odwracamy predykatu RLS (D-1).** Pozycja #2 rankingu, osobny plan.
- **Nie ruszamy `ZAKAZANE_KLUCZE` (D-8)** — ranking odrzucił tę pozycję: 4 z 23 wpisów to
  nazwy kolumn, więc lista nie jest projekcją schematu.
- **Nie zmieniamy żadnej migracji.** Schemat bazy pozostaje nietknięty; plan wyłącznie go
  odczytuje.
- **Nie dodajemy sekretów do CI** i nie czytamy w CI z `parish-test` ani z produkcji.
- **Nie zamykamy rozjazdu produkcja ↔ migracje.** Bramka certyfikuje zgodność typów
  z migracjami i — ubocznie — `parish-test` z migracjami. Produkcja pozostaje poza zasięgiem;
  to znana luka opisana w `research.md`.
- **Nie zmieniamy zachowania widocznego dla użytkownika.** Jeśli któraś faza zmusza do zmiany
  zachowania, żeby kod się skompilował, jest to sygnał do zatrzymania się i zapytania, a nie
  do cichego dostosowania.

## Implementation Approach

Guard-first. Fazy 1 i 2 nie zmieniają zachowania aplikacji ani jednej linii — tworzą wyłącznie
osłony. Zmiany w kodzie zaczynają się w fazie 3, gdy bramka już stoi i potrafi zapalić się
na czerwono. Test z fazy 2 powstaje **przed** zmianą, którą ma chronić (faza 5).

Każda faza to osobny commit, który da się wycofać niezależnie.

## Critical Implementation Details

**Generowanie typów wymaga Dockera, a na maszynie deweloperskiej go nie ma.** Zweryfikowane
2026-12-23: `supabase gen types typescript --db-url <parish-test>` kończy się kodem 1 i błędem
`LegacyDockerRunError: docker: command not found`. Ta wersja CLI uruchamia generowanie
w kontenerze **niezależnie** od źródła, więc nie działa ani `--local`, ani `--db-url`.

Stąd podział ról: **generuje wyłącznie CI** (`ubuntu-latest` ma Dockera), a deweloper
commituje wynik. Gdy bramka wykryje różnicę, job wystawia świeżo wygenerowany plik jako
artefakt przebiegu — deweloper go pobiera i commituje. Bramka pozostaje twardą bramką,
a nie cichym naprawiaczem: rozjazd zatrzymuje zmianę, zamiast być po cichu poprawiany.

**Źródłem w CI jest `DB_URL` lokalnego stosu, nie `--local`.** Job `smoke` wyłącza
`postgres-meta` (`ci.yml:75`), czyli usługę odczytującą metadane schematu, a jednocześnie
wyciąga `DB_URL` stosu do `supabase.env` (`ci.yml:77`). Użycie tego adresu usuwa zależność
od wyłączonych usług i zrównuje mechanizm z tym, którego i tak używa krok e2e.

**Wyjątki dla pliku generowanego muszą powstać PRZED jego pierwszym commitem.** `lint-staged`
puszcza `eslint --fix` na każdym `*.{ts,tsx,astro}`, a `npm run lint` to `eslint .` bez
wyjątku dla `src/`. Plik typów zostałby więc automatycznie poprawiony przy commicie, podczas
gdy CI regeneruje surowe wyjście — pierwsza różnica w formatowaniu zamienia
`git diff --exit-code` w bramkę, której **nie da się przejść**, bo każda próba naprawy jest
cofana przez hook. Precedens istnieje: `eslint.config.js:137` ignoruje `dist/` recenzenta
dokładnie z tego powodu.

## Phase 1: Typy i bramka

### Overview

Powstaje plik typów, wyjątki chroniące go przed automatycznym formatowaniem, polecenie
regeneracji i krok w CI pilnujący, że plik nie rozjechał się ze schematem. Aplikacja nie
zmienia się ani o linię — klient nadal jest nieparametryzowany.

### Changes Required:

#### 1. Wyjątki dla pliku generowanego

**File**: `eslint.config.js`, `.prettierignore` (nowy)

**Intent**: Plik generowany nie może być automatycznie poprawiany, bo CI porównuje go
z surowym wyjściem `gen types`. Bez tego bramka staje się nieprzechodnia. Ten punkt jest
pierwszy w fazie **celowo** — musi wejść przed commitem pliku typów.

**Contract**: `src/db/**` dopisane do ignorowanych w `eslint.config.js`, obok istniejącego
wyjątku dla `.github/actions/ai-reviewer/dist/**`. Nowy `.prettierignore` z tą samą ścieżką.

#### 2. Polecenie regeneracji

**File**: `package.json`

**Intent**: Jedna definicja polecenia, z której korzysta CI — żeby komenda nie była
przepisywana w workflow i w dokumentacji osobno.

**Contract**: Skrypt `db:types` generuje typy ze wskazanego adresu bazy do
`src/db/database.types.ts`, schemat ograniczony do `public`. Adres przychodzi ze środowiska,
nigdy jako argument i nigdy na wyjście. Skrypt **wymaga Dockera**, więc na maszynie bez niego
kończy się błędem — i to jest poprawne zachowanie, nie usterka.

#### 3. Wygenerowany plik typów

**File**: `src/db/database.types.ts` (nowy)

**Intent**: Materializacja schematu jako typu TypeScript. Osobny katalog `src/db/`, a nie
`src/types.ts`, żeby z samej ścieżki było widać, że pliku nie wolno edytować ręcznie.

**Contract**: Plik generowany, zacommitowany, z nagłówkiem mówiącym czym jest, że powstaje
w CI i że ręczna edycja zostanie wykryta.

#### 4. Bramka w CI

**File**: `.github/workflows/ci.yml`

**Intent**: Rozjazd między zacommitowanym plikiem a schematem ma wywracać przebieg, a nie
czekać na awarię w działaniu. Przy czerwonej bramce przebieg ma od razu dawać deweloperowi
to, co powinien zacommitować — inaczej bez Dockera nie ma jak jej przejść.

**Contract**: Krok w jobie `smoke`, po `npx supabase start`, przed budowaniem. Regeneruje typy
z `DB_URL` odczytanego z `supabase.env` (nie `--local`) i kończy się
`git diff --exit-code -- src/db/database.types.ts`, wzorem `reviewer` → `dist/`. Przy różnicy:
krok wystawia wygenerowany plik jako artefakt przebiegu i w komunikacie mówi, że należy go
pobrać i zacommitować.

#### 5. Zapis konwencji

**File**: `CLAUDE.md`

**Intent**: `src/db/` to trzecie miejsce na typy w tym projekcie, obok `src/types.ts`
i `src/lib/`. Konwencja nieudokumentowana staje się długiem w chwili powstania.

**Contract**: Akapit obok istniejących uwag o `dist/review.js` — ten sam przypadek artefaktu
generowanego i commitowanego: czym jest plik, że generuje go CI, że jest wyłączony z lintowania
i co zrobić, gdy bramka zapali się na czerwono.

### Success Criteria:

#### Automated Verification:

- `npx astro check` — 0 błędów
- `npm run lint` — czysto; plik typów nie jest lintowany (`eslint . --debug` nie wymienia `src/db/`)
- `npm run build` — przechodzi
- Krok bramki w CI przechodzi: regeneracja nie wykazuje różnicy wobec zacommitowanego pliku

#### Manual Verification:

- Celowa edycja zacommitowanego pliku typów czerwieni job `smoke`, a przebieg wystawia artefakt
  z poprawnym plikiem (dowodem jest adres czerwonego przebiegu)
- Pobrany artefakt po zacommitowaniu zieleni bramkę bez żadnej dodatkowej zmiany

---

## Phase 2: Test wartowniczy kształtu wiersza

### Overview

Osłona dla fazy 5. Dziś nic nie sprawdza, czy lista kolumn w `SUBMISSION_COLUMNS` odpowiada
polom `SubmissionListItem` — a to właśnie tę listę faza 5 usuwa. Test powstaje przed zmianą,
nie po niej.

### Changes Required:

#### 1. Test odwzorowania kolumn na pola

**File**: `tests/e2e/dashboard-column-mapping.spec.ts` (nowy)

**Intent**: Wykryć zamianę dwóch kolumn miejscami — przypadek, którego nie łapie ani
`astro check` (nazwy się zgadzają), ani test „zapisz i odczytaj" (odczyt idzie po nazwach,
więc kolejność nie ma znaczenia).

**Contract**: Wiersz zakładany z **unikalną wartością-wartownikiem w każdym polu tekstowym**
(rozpoznawalny prefiks + nazwa pola), czytany tą samą listą kolumn, której używa panel.
Asercja sprawdza dla każdego pola, że trafiła w nie wartość przeznaczona właśnie dla niego.
Test sprząta po sobie bezwarunkowo — także gdy asercja padnie.

### Success Criteria:

#### Automated Verification:

- `npm run test:e2e` — wszystkie testy przechodzą, łącznie z nowym
- Test wywraca się po celowej zamianie dwóch kolumn tego samego typu miejscami **w liście kolumn używanej przez zapytanie panelu**
- Po przebiegu w bazie nie zostaje żaden wiersz z prefiksem wartownika

#### Manual Verification:

- Brak

---

## Phase 3: Pilotaż — sparametryzowany klient i panel księdza

### Overview

Pierwsza faza zmieniająca kod. Klient dostaje parametr typu, a naprawiamy wyłącznie to, co
przestanie się kompilować w `dashboard.astro` — pliku z najgęstszym użyciem danych. Reszta
repozytorium zostaje na fazę 4.

### Changes Required:

#### 1. Parametryzacja klienta

**File**: `src/lib/supabase.ts`

**Intent**: Od tego miejsca wszystkie odpowiedzi Supabase przestają być `any`. Sygnatura
funkcji i zachowanie przy braku sekretów bez zmian.

**Contract**: `createServerClient<Database>` z typem z `src/db/database.types.ts`. Zwracana
wartość nadal `null` przy braku konfiguracji.

#### 2. Panel księdza

**File**: `src/pages/dashboard.astro`

**Intent**: Naprawić to, co przestanie się kompilować, i usunąć komentarz, który mówi
nieprawdę.

**Contract**: Komentarz `:34-36` traci zdanie „TypeScript niczego tu nie sprawdzi za nas"
(weryfikacja w `research.md` dowiodła, że rozjazd nazw kolumn łapie `astro check`) oraz
nieaktualny odnośnik `supabase.ts:9`. Ostrzeżenie o ręcznym utrzymaniu listy zostaje do
fazy 5, bo do tego czasu nadal obowiązuje. `SubmissionListItem` i `SUBMISSION_COLUMNS` w tej
fazie **nie znikają**.

### Success Criteria:

#### Automated Verification:

- `npx astro check` — 0 błędów
- `npm run lint` — czysto
- `npm run build` — przechodzi
- `npm run test` — testy jednostkowe przechodzą
- `npm run test:e2e` — 20 testów przechodzi **bez zmian w asercjach**

#### Manual Verification:

- Panel księdza po zalogowaniu wyświetla listę zgłoszeń tak samo jak przed zmianą: te same
  kolumny, filtry i sortowanie

---

## Phase 4: Pozostałe wywołania

### Overview

Cztery miejsca spoza panelu. Faza jest mechaniczna — kształt rozwiązania ustaliła faza 3.

### Changes Required:

#### 1. Ścieżka zgłoszenia i potwierdzenia

**File**: `src/pages/api/submissions.ts`, `src/pages/api/submissions/confirm.ts`

**Intent**: Zapis zgłoszenia i wywołanie `confirm_submission` przestają operować na `any`.

**Contract**: Wywołania bez zmian co do zachowania. Jeśli typ zwracany przez `rpc` wymusi
jawne zawężenie przy odczycie `result.data`, zawężenie idzie obok istniejącej obsługi błędu,
nie zamiast niej.

#### 2. Panel — zamykanie sprawy

**File**: `src/pages/api/submissions/handle.ts`

**Intent**: Aktualizacja statusu i notatki przestaje operować na `any`.

**Contract**: Zachowanie bez zmian, w szczególności rozróżnienie odmowy RLS od awarii bazy
i kod `handle_status_failed` w adresie — na tym stoi asercja
`unconfirmed-stays-private.spec.ts:109`.

#### 3. Strona statusu parafianina

**File**: `src/pages/zgloszenie/status/[token].astro`

**Intent**: `submission_status` przestaje zwracać `any`.

**Contract**: Trzy rozłączne ścieżki (zły format tokenu → 404 bez logu, błąd RPC → log i 503,
brak wiersza → komunikat „nie znaleziono") zostają nietknięte.

### Success Criteria:

#### Automated Verification:

- `npx astro check` — 0 błędów
- `npm run lint` — czysto
- `npm run build` — przechodzi
- `npm run test` — testy jednostkowe przechodzą
- `npm run test:e2e` — 20 testów przechodzi **bez zmian w asercjach**
- Przeszukanie: zero wywołań `from(`/`rpc(` operujących na nieparametryzowanym kliencie

#### Manual Verification:

- Wysłanie zgłoszenia i potwierdzenie kodem działa tak samo jak przed zmianą
- Strona statusu dla istniejącego tokenu pokazuje ten sam stan co przed zmianą

---

## Phase 5: Usunięcie SUBMISSION_COLUMNS

### Overview

Domknięcie pozycji B-1 z rankingu. Ręcznie utrzymywana lista kolumn znika; pilnują jej teraz
typy z fazy 1 i test z fazy 2.

### Changes Required:

#### 1. Lista kolumn i typ lokalny

**File**: `src/pages/dashboard.astro`

**Intent**: Usunąć jedno z dwóch miejsc, które trzeba było trzymać w zgodzie ręcznie, razem
z ostrzegawczym komentarzem, który przestaje być potrzebny.

**Contract**: `SUBMISSION_COLUMNS` znika. Zapytanie wybiera kolumny bezpośrednio, a
`SubmissionListItem` wyprowadza się z typu zwracanego przez zapytanie zamiast z ręcznego
`Pick<Submission, …>`. Zbiór kolumn pozostaje **dokładnie ten sam** — w szczególności
`access_token` nadal NIE jest pobierany; powód stoi w komentarzu `:30-31` i zostaje.

### Success Criteria:

#### Automated Verification:

- `npx astro check` — 0 błędów
- `npm run lint` — czysto
- `npm run build` — przechodzi
- `npm run test:e2e` — 20 testów przechodzi bez zmian w asercjach, w tym test wartowniczy
- Przeszukanie: `SUBMISSION_COLUMNS` nie występuje nigdzie w `src/`
- Przeszukanie: `access_token` nie występuje w zapytaniu panelu

#### Manual Verification:

- Panel wyświetla te same dane co przed zmianą; żadna kolumna nie zniknęła ani nie doszła

---

## Testing Strategy

### Unit Tests:

Brak nowych. Zmiana jest typowa, a typy weryfikuje `astro check`, nie test uruchomieniowy.

### Integration Tests:

- **Nowy**: test wartowniczy odwzorowania kolumn na pola (faza 2) — jedyny nowy test w planie.
- **Istniejące 20 testów e2e pełni rolę bramki regresji**: ich zadaniem jest **nie zmienić
  się**. Każda zmiana w ich asercjach oznacza, że refaktoryzacja zmieniła zachowanie, czego
  ten plan jawnie zabrania.

### Manual Testing Steps:

1. Zalogować się do panelu i porównać listę zgłoszeń z widokiem sprzed zmiany: kolumny,
   filtry, sortowanie.
2. Wysłać zgłoszenie z formularza i potwierdzić je kodem.
3. Otworzyć stronę statusu dla istniejącego tokenu.
4. Celowo zepsuć zacommitowany plik typów i potwierdzić, że job `smoke` zapala się na czerwono.

## Migration Notes

Brak. Plan nie zmienia schematu bazy — wyłącznie go odczytuje. Wycofanie dowolnej fazy to
`git revert` jej commita; żadna faza nie zostawia stanu w bazie.

## References

- Badanie i ranking: `context/changes/refactor-opportunities/research.md`
- Analiza wejściowa (M4L3): `context/changes/submission-flow-analysis/research.md`
- Wzorzec bramki: `.github/workflows/ci.yml`, job `reviewer`, krok z `git diff --exit-code -- dist/`
- Reguły powtarzalne: `context/foundation/lessons.md` (L-06 — stała przycinająca musi cytować pomiar)
- Zasady pull requestów: `CONTRIBUTING.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Typy i bramka

#### Automated

- [x] 1.1 `npx astro check` — 0 błędów — 6b56411
- [x] 1.2 `npm run lint` — czysto; plik typów nie jest lintowany — 6b56411
- [x] 1.3 `npm run build` — przechodzi — 6b56411
- [x] 1.4 Krok bramki w CI przechodzi: regeneracja nie wykazuje różnicy — zielony przebieg https://github.com/beKGB/10xDevs/actions/runs/52295687105. Dowodzi przy okazji **symetrii Windows ↔ Linux**: ten sam plik powstaje lokalnie i na runnerze, co było największym ryzykiem tego projektu

#### Manual

- [x] 1.5 Celowa edycja pliku typów czerwieni bramkę — *(przeformułowane: pierwotny opis zakładał porzucony wariant z artefaktem z joba `smoke`; artefaktu nie ma)*. Wstawiona linia komentarza, przy której `astro check` NADAL przechodził — więc winowajcą mogła być wyłącznie bramka. Czerwony przebieg https://github.com/beKGB/10xDevs/actions/runs/52292269422, padł krok `Verify generated DB types`, a log wypisał dokładnie wstrzykniętą linię
- [x] 1.6 `npm run db:types` zieleni bramkę bez dodatkowych zmian — *(przeformułowane jak wyżej)*. Po cofnięciu zepsucia regeneracja dała plik identyczny z zacommitowanym (`git diff --exit-code` czysty), a CI wróciło na zielone: https://github.com/beKGB/10xDevs/actions/runs/52295687105

### Phase 2: Test wartowniczy kształtu wiersza

#### Automated

- [x] 2.1 `npm run test:e2e` — wszystkie testy przechodzą, łącznie z nowym (21) — 57130b8
- [ ] 2.2 ~~Test wywraca się po zamianie dwóch kolumn tego samego typu w liście kolumn zapytania~~ — **ZAŁOŻENIE OBALONE POMIAREM**: po zamianie `email` i `full_name` miejscami test pozostaje ZIELONY, i słusznie. PostgREST zwraca obiekt kluczowany nazwami, więc kolejność w `select` nie niesie znaczenia i nie ma tam czego pilnować. Zastąpione przez 2.2a
- [x] 2.2a Test wywraca się po USUNIĘCIU kolumny z listy przy zachowaniu pola w typie — zmierzone, czerwieni się nazywając `handling_note` — 57130b8
- [x] 2.3 Po przebiegu w bazie nie zostaje żaden wiersz z prefiksem wartownika — zapytanie wprost do parish-test: 0 wierszy z wartownikami, przy 216 wierszach w tabeli jako kontrola, że zapytanie i połączenie działają — 57130b8

### Phase 3: Pilotaż — sparametryzowany klient i panel księdza

#### Automated

- [x] 3.1 `npx astro check` — 0 błędów — b772516
- [x] 3.2 `npm run lint` — czysto — b772516
- [x] 3.3 `npm run build` — przechodzi — b772516
- [x] 3.4 `npm run test` — testy jednostkowe przechodzą — b772516
- [x] 3.5 `npm run test:e2e` — 20 testów przechodzi bez zmian w asercjach — b772516

#### Manual

- [x] 3.6 Panel wyświetla listę tak samo jak przed zmianą — pokryte automatycznie przez `dashboard-column-mapping.spec.ts` (jedna asercja na każdą z dziewięciu kolumn) oraz przez 21 testów e2e bez zmian w asercjach — b772516

### Phase 4: Pozostałe wywołania

#### Automated

- [x] 4.1 `npx astro check` — 0 błędów — f893a17
- [x] 4.2 `npm run lint` — czysto — f893a17
- [x] 4.3 `npm run build` — przechodzi — f893a17
- [x] 4.4 `npm run test` — testy jednostkowe przechodzą — f893a17
- [x] 4.5 `npm run test:e2e` — 20 testów przechodzi bez zmian w asercjach — f893a17
- [x] 4.6 Przeszukanie: zero wywołań na nieparametryzowanym kliencie — f893a17

#### Manual

- [x] 4.7 Wysłanie zgłoszenia i potwierdzenie kodem działa jak przed zmianą — pokryte przez `confirmation.spec.ts` (3 testy) i ścieżkę w `dashboard-column-mapping.spec.ts` — f893a17
- [x] 4.8 Strona statusu dla istniejącego tokenu pokazuje ten sam stan — pokryte przez `handling-note.spec.ts` 1.14 i `unconfirmed-stays-private.spec.ts` — f893a17

### Phase 5: Usunięcie SUBMISSION_COLUMNS

#### Automated

- [x] 5.1 `npx astro check` — 0 błędów — f7bcfe6
- [x] 5.2 `npm run lint` — czysto — f7bcfe6
- [x] 5.3 `npm run build` — przechodzi — f7bcfe6
- [x] 5.4 `npm run test:e2e` — 20 testów przechodzi bez zmian w asercjach — f7bcfe6
- [x] 5.5 Przeszukanie: `SUBMISSION_COLUMNS` nie występuje w `src/` — f7bcfe6
- [x] 5.6 Przeszukanie: `access_token` nie występuje w zapytaniu panelu — f7bcfe6

#### Manual

- [x] 5.7 Panel wyświetla te same dane; żadna kolumna nie zniknęła ani nie doszła — pokryte przez wartownika z fazy 2 oraz sondę typów (`access_token` nie istnieje w typie wiersza) — f7bcfe6
