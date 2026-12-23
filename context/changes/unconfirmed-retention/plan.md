# Retencja niepotwierdzonych zgłoszeń — plan implementacji

## Overview

Zgłoszenie, którego parafianin nigdy nie potwierdził kodem, ma zniknąć z `public.submissions`
po 12 godzinach — razem z treścią, nazwiskiem i adresem. Kasowanie wykonuje zadanie `pg_cron`
uruchamiane co godzinę, wołające jedną nazwaną funkcję w bazie.

Dziś takie wiersze żyją bezterminowo. Od wdrożenia F-02 są niewidoczne dla księdza
(`supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:33-35`), więc nikt ich
nigdy nie przejrzy ani nie zamknie — a jednocześnie trzymają pełną treść prywatnej sprawy,
objętą najmocniejszą barierą z PRD: „Treść prywatnego zgłoszenia parafianina nie jest widoczna
dla nikogo poza księdzem, **na żadnym etapie procesu**" (`context/foundation/prd.md:92`).

To jest pozycja #1 rankingu w `context/domain/domain-distillation.md` (reguła R-32, status
`ignored`).

## Current State Analysis

**Wiersz powstaje przed potwierdzeniem i nic go później nie usuwa.**
`src/pages/api/submissions.ts:115-124` wstawia komplet danych natychmiast przy `POST`;
polityki INSERT wymuszają stan początkowy `pending_confirmation`
(`20261217090000_create_submissions.sql:82-83`, `20261221170000:38-39`).

**Po 30 minutach wiersz jest martwy, ale nadal obecny.** `CODE_TTL_MINUTES = 30`
(`src/pages/api/submissions.ts:14`), a `confirm_submission` odrzuca przeterminowany kod
(`20261217160000_confirmation_code.sql:39-41`). Wiersz starszy niż pół godziny nigdy już nie
stanie się zgłoszeniem.

**Nie ma żadnego mechanizmu czasowego w całym repozytorium.** Przeszukane `wrangler.jsonc`,
migracje, `.github/workflows/`, `src/**`, `scripts/*.mjs` — zero trafień na `cron`, `queue`,
`scheduled`, `pg_cron`, `setInterval`. To pierwszy taki mechanizm w projekcie.

**Nikt nie ma prawa kasować przez API.** Brak polityki DELETE dla jakiejkolwiek roli — decyzja
zapisana w komentarzu `20261217090000_create_submissions.sql:99`, potwierdzona w
`20261222110000:30`. Sześć migracji kasowało wiersze, zawsze rolą uprzywilejowaną i zawsze
jednorazowo; nie ma precedensu dla retencji powtarzalnej.

**Testy e2e łączą się do bazy bezpośrednio, nie przez `service_role`.** `tests/e2e/db-client.ts:1-20`
wyjaśnia dlaczego: `service_role` dostaje `42501 permission denied` na `submissions`, bo granty
idą tylko do `anon` i `authenticated`. Połączenie przez `pg` + `DB_URL` omija RLS i jest
chronione bezpiecznikiem celu `assertAllowedDbUrl` (`tests/e2e/db-client.ts:29-50`).

### Key Discoveries

- **Zadanie `pg_cron` zaplanowane z migracji biegnie jako `postgres`** — właściciel tabeli
  z atrybutem `BYPASSRLS`. Brak polityki DELETE go nie blokuje, a `security definer` jest
  zbędne. Warunek: tabela nie ma `force row level security` — grep po migracjach potwierdza,
  że nie ma.
- **Lokalny stos Supabase CLI preloaduje `pg_cron`**, więc `supabase db reset` i job `smoke`
  w CI nie wywrócą się na `create extension`. Schemat musi być `extensions`; wariant
  `with schema pg_catalog` daje `ERROR: schema "cron" does not exist`.
- **Supabase nie ma schedulera niezależnego od `pg_cron`** — panelowy „Cron" i scheduled Edge
  Functions to UI i obudowa nad tym samym rozszerzeniem.
- **Żaden test e2e nie manipuluje `created_at`.** Jedyna manipulacja czasu to `setCodeExpiry`
  (`tests/e2e/db-client.ts:110-120`) — i to jest wzorzec do naśladowania.
- **Trzy testy e2e zakładają, że wiersz `pending_confirmation` przetrwa**
  (`confirmation.spec.ts:63,77,101`, `unconfirmed-stays-private.spec.ts:42`), ale wszystkie
  działają na wierszach utworzonych sekundy wcześniej — próg 12 godzin ich nie dotyka.
- **Po skasowaniu wiersza strona statusu zwraca 404** (`src/pages/zgloszenie/status/[token].astro:56-61`)
  z komunikatem obwiniającym parafianina (`:114`). Żaden test nie asercjuje tego tekstu.
- **`assertNoSchemaDrift` jest bramką startową e2e** (`tests/e2e/global-setup.ts:14-22`,
  `guards.ts:115-143`): migracja niezaaplikowana na zdalnej bazie testowej wywraca wszystkie
  testy, zanim ruszą.

## Desired End State

Niepotwierdzone zgłoszenie starsze niż 12 godzin nie istnieje w bazie. Weryfikacja:

```sql
select count(*) from public.submissions
where status = 'pending_confirmation'
  and created_at < now() - interval '13 hours';
```

zwraca `0` na produkcji w dowolnym momencie po wdrożeniu (13 godzin, nie 12 — zadanie biegnie
co godzinę, więc wiersz żyje od 12 do 13 godzin).

Parafianin, który wróci starym linkiem do skasowanego zgłoszenia, czyta komunikat mówiący
prawdę: link może być zły **albo** zgłoszenie zostało usunięte, bo nie zostało potwierdzone
w ciągu 12 godzin.

## What We're NOT Doing

- **Nie ruszamy wyzwalacza limitu dobowego.** `enforce_daily_submission_limit` zostaje bez
  zmian. Niepotwierdzona próba nadal zajmuje jedną z trzech prób na dobę.
- **Nie zerujemy pól.** Kasujemy cały wiersz — decyzja użytkownika, nie kompromis.
- **Nie dodajemy polityki DELETE** dla `anon`, `authenticated` ani `service_role`. Nie
  nadajemy też żadnego grantu na nową funkcję. Jedynym wywołującym jest `postgres`.
- **Nie zmieniamy `main` w `wrangler.jsonc`** i nie tworzymy własnego entrypointu Workera.
  Ścieżka Cloudflare jest wykonalna i udokumentowana, ale niepotrzebna — patrz
  *Implementation Approach*.
- **Nie kasujemy zgłoszeń potwierdzonych ani obsłużonych.** Retencja dla stanów `submitted`
  i `handled` to osobna decyzja produktowa, której nikt nie podjął (`roadmap.md:161`,
  `unconfirmed-stays-private/plan-brief.md:24`).
- **Nie dodajemy alertu na awarię zadania.** Nieudany przebieg `pg_cron` ląduje w
  `cron.job_run_details` i nikt tego nie obserwuje. Nazwane jako znane ograniczenie, nie
  rozwiązane — zobacz *Open Risks*.

## Implementation Approach

**Reguła ląduje w bazie, bo tam w tym projekcie mieszkają wszystkie pozostałe.** Prywatność
pilnuje RLS, limit dobowy pilnuje wyzwalacz, potwierdzanie kodem pilnuje `confirm_submission`.
Retencja jest regułą tej samej klasy i nie ma powodu, żeby jako jedyna żyła gdzie indziej.

Rozważona i odrzucona alternatywa: **Cloudflare Cron Trigger**. Jest wykonalna — adapter
`@astrojs/cloudflare` eksportuje `handle` publicznie (`node_modules/@astrojs/cloudflare/dist/utils/handler.d.ts:7`),
a własny entrypoint z `fetch` i `scheduled` obok siebie jest udokumentowany; `main` z konfiguracji
użytkownika ma pierwszeństwo nad entrypointem adaptera (`dist/wrangler.js:55`), więc build
i preview by nie padły. Kosztowałaby jednak trzy rzeczy, których baza nie wymaga: zmianę
entrypointu żywej produkcji, nowy sekret z kluczem `service_role` na Workerze, i **i tak
funkcję po stronie bazy** — bo `service_role` nie ma uprawnień do `submissions`. Trzy nowe
powierzchnie ryzyka po to, żeby wywołać `delete`, który Postgres potrafi wywołać sam.

Odrzucona też **leniwa wersja** (czyszczenie w istniejącym wyzwalaczu `before insert`): zero
nowej infrastruktury, ale przy braku ruchu nic się nie dzieje. Obietnica „znika po 12 godzinach"
przestałaby być prawdziwa dokładnie wtedy, gdy ma największe znaczenie — na cichej stronie,
gdzie stary wiersz leży tygodniami.

**Kolejność faz jest celowa.** Komunikat dla parafianina poprawiamy **przed** włączeniem
harmonogramu. Dopóki nic nie kasujemy, to zwykła poprawka tekstu; po włączeniu zadania byłoby
to łatanie produkcji, która już kłamie użytkownikom.

**Funkcja i harmonogram to dwie osobne migracje.** `create extension pg_cron` to jedyny krok
z niepotwierdzonym ryzykiem (dostępność na darmowym planie). Przy jego awarii funkcja z fazy 1
jest już w bazie i da się ją wywołać inną drogą, zamiast wracać do punktu wyjścia.

## Critical Implementation Details

**Uprawnienia: nie dokładaj `security definer`.** Pozostałe funkcje w tym repo mają ten
atrybut, bo woła je `anon`, który nie ma praw do tabeli. Tę funkcję woła wyłącznie `postgres` —
właściciel tabeli z `BYPASSRLS`. `security definer` niczego by tu nie dodało, a zasugerowałoby
następnemu czytelnikowi, że istnieje wywołujący o niższych uprawnieniach.

**Idempotencja harmonogramu.** `supabase db push` może zostać uruchomiony ponownie na bazie,
która już ma zadanie. `cron.schedule` z istniejącą nazwą zadania aktualizuje wpis zamiast
tworzyć drugi, ale implementer ma to **sprawdzić na lokalnym stosie**, a nie przyjąć na wiarę —
dwa zadania kasujące te same wiersze co godzinę byłyby niewidoczne w działaniu i widoczne
dopiero w `cron.job`.

**Próg liczymy od `created_at`, nie od `code_expires_at`.** Ta druga kolumna jest nullable,
bez `default` i bez `check` (`20261217160000_confirmation_code.sql:10-12`) — wartość ustawia
wyłącznie aplikacja, więc wiersz wstawiony z pominięciem endpointu mógłby mieć tam `null`
albo datę w odległej przyszłości i nigdy nie zostać skasowany.

## Faza 1: Funkcja kasująca

### Overview

Nazwana funkcja w bazie, która kasuje przeterminowane niepotwierdzone zgłoszenia i zwraca
liczbę usuniętych wierszy. Bez harmonogramu — w tej fazie woła ją wyłącznie test i człowiek.

### Changes Required

#### 1. Migracja z funkcją

**File**: `supabase/migrations/20261223090000_purge_unconfirmed_submissions.sql`

**Intent**: Wprowadza regułę retencji jako jedno nazwane miejsce w bazie. Funkcja, a nie
`delete` wklejony w harmonogram, bo tylko funkcję da się wywołać z testu i z ręki — a reguła
kasująca dane parafian musi być sprawdzalna bez czekania 12 godzin.

**Contract**: `public.purge_unconfirmed_submissions() returns integer` — liczba usuniętych
wierszy. Kasuje dokładnie te wiersze, dla których `status = 'pending_confirmation'`
**oraz** `created_at < now() - interval '12 hours'`. Nagłówek komentarza w konwencji repo
(wzorzec: `20261217121000_submission_access_token.sql:12-18`) wyjaśnia, dlaczego 12 godzin
i dlaczego bez `security definer`. Po definicji: `revoke execute on function
public.purge_unconfirmed_submissions() from public;` i **żadnego `grant`**.

Zwracana liczba jest jedyną rzeczą, jaką ta funkcja o skasowanych wierszach komunikuje —
bariera prywatności z PRD obejmuje też logi.

**Ten kontrakt okazał się niewystarczający i implementacja idzie dalej niż plan.** Samo
`revoke ... from public` nie zdejmuje uprawnienia roli, która dostała je jawnie — a domyślne
uprawnienia Supabase dla funkcji w schemacie `public` taki grant dla `anon` zostawiają.
Sprawdzone na ACL `public.is_parish_admin()` w `parish-test`: funkcja ma tam `anon=X`, mimo
że jej migracja odbiera uprawnienie roli PUBLIC i nadaje je wyłącznie roli `authenticated`.
Migracja dokłada więc `revoke execute ... from anon, authenticated, service_role`.
**Każda następna funkcja w tym repozytorium, której zasięg ma wynikać z migracji, a nie
z ustawienia projektu, potrzebuje tego samego jawnego odebrania.**

#### 2. Pomocnik testowy cofający czas

**File**: `tests/e2e/db-client.ts`

**Intent**: Pozwala testowi postarzyć wiersz, zamiast czekać 12 godzin. Dokładny odpowiednik
istniejącego `setCodeExpiry`, który tą samą drogą manipuluje `code_expires_at`.

**Contract**: `setSubmissionCreatedAt(env, accessToken, createdAt: Date): Promise<void>` oraz
`purgeUnconfirmedSubmissions(env): Promise<number>` (wywołuje funkcję i zwraca jej wynik).
Oba przez `withDb`, oba rzucają, gdy liczba dotkniętych wierszy jest inna niż oczekiwana —
wzorzec z `db-client.ts:117-120`.

**Zakres dodany w trakcie implementacji**, dopisany tutaj, żeby plan nie rozmijał się z kodem:
`setSubmissionStatus(env, accessToken, status)` — warunek wstępny wiersza D (patrz niżej) —
oraz `deleteSubmissions(env, accessTokens[])` — sprzątanie w `afterEach`. Ten drugi powstał
po ustaleniu, że testy e2e tego projektu **nie sprzątają po sobie zgłoszeń**: komentarz
w `unconfirmed-stays-private.spec.ts:127-131` tłumaczy to brakiem polityki DELETE, co jest
prawdą dla ścieżki aplikacyjnej, ale nie dla połączenia testowego — `withDb` łączy się jako
`postgres`, właściciel tabeli z `BYPASSRLS`. Pozostałe pliki e2e nadal zostawiają po sobie
wiersze; ich poprawa to osobna zmiana.

#### 3. Test e2e retencji

**File**: `tests/e2e/unconfirmed-retention.spec.ts`

**Intent**: Dowodzi, że funkcja kasuje dokładnie to, co ma, i nic poza tym. Cztery przypadki
w jednym teście, bo wszystkie dzielą ten sam zasiew i różnią się tylko oczekiwaniem.

**Contract**: Zasiew przez formularz (wzorzec z `submission-anonymous.spec.ts`), potem
postarzenie wybranych wierszy, wywołanie funkcji, asercje:

| wiersz | wiek | status | po wywołaniu |
|---|---|---|---|
| A | 13 h | `pending_confirmation` | **skasowany** |
| B | 1 h | `pending_confirmation` | zostaje |
| C | 13 h | `submitted` | zostaje |
| D | 13 h | `handled` | zostaje |

Wiersz C przechodzi prawdziwą ścieżkę potwierdzenia kodem. **Wiersz D dostaje status
`handled` zapisem wprost w bazie** (`setSubmissionStatus`) — poprawka wniesiona w trakcie
implementacji i zapisana tutaj, żeby plan opisywał to, co jest.

Powód: sposób dojścia do statusu `handled` **nie jest przedmiotem tego testu**. Retencja ma
dowieść, że funkcja kasująca pomija wiersze `handled` — nie że panel księdza umie zamknąć
sprawę. Przeprowadzanie pełnej ścieżki UI dla samego warunku wstępnego sprzęgłoby test
retencji z dashboardem, więc zmiana w panelu wywracałaby test, którego panel nie dotyczy.
Prawdziwą ścieżkę zamykania pokrywają `handling-note.spec.ts` i
`unconfirmed-stays-private.spec.ts`.

Bezpośrednim wyzwalaczem tej zmiany było co innego: pełna ścieżka UI dokładała trzeci
formularz logowania do zestawu i wystawiała go na wyścig z hydratacją w `fillHydrated`,
który wywrócił wtedy trzy testy naraz. Ten powód odpadł po naprawie helpera (`03ad1ec`),
argument o zakresie testu — został.

Asercje czytają status przez `readSubmissionStatus`; dla wiersza A oczekiwany jest brak
wiersza, nie konkretny status. **Na wartość zwróconą przez funkcję nie ma żadnej asercji** —
licznik jest niedeterministyczny z dwóch powodów: obejmuje cudze wiersze z poprzednich
przebiegów, a od wdrożenia harmonogramu zadanie biegnie także na bazie testowej i może
uprzedzić wywołanie z testu.

Drugi test w tym samym pliku sprawdza uprawnienia — że funkcja nie jest wywoływalna przez
nikogo poza właścicielem:
`select has_function_privilege('<rola>', 'public.purge_unconfirmed_submissions()', 'execute')`
zwraca `false` dla `anon`, `authenticated` i `service_role`. Bez tej asercji przypadkowy
`grant` w przyszłej migracji otworzyłby publiczną ścieżkę kasowania i nikt by nie zauważył.

### Success Criteria

#### Automated Verification

- Migracja zaaplikowana na `parish-test` przez `npx supabase db push --project-ref <ref>`
  bez błędu — **musi poprzedzać e2e**, inaczej `assertNoSchemaDrift` wywróci je przed startem
- `npm run test:e2e` przechodzi w całości — 18 istniejących testów **bez zmiany asercji**
  plus nowy
- Test zweryfikowany celowym zepsuciem: usunięcie warunku `status = 'pending_confirmation'`
  z funkcji daje czerwony test (przypadki C i D), przywrócenie — zielony
- `npm run lint` i `npx astro check` czyste

Brak wierszy ręcznych w tej fazie: wszystkie kontrole uprawnień (`has_function_privilege`
dla `anon`, `authenticated` i `service_role`) są asercjami w teście e2e, a nie zapytaniem
wklepywanym z ręki. Wdrożenie na produkcję należy do fazy 3.

---

## Faza 2: Komunikat przestaje obwiniać parafianina

### Overview

Strona statusu dla nieistniejącego zgłoszenia mówi prawdę o obu możliwych przyczynach.
Poprawka idzie przed włączeniem kasowania, nie po.

### Changes Required

#### 1. Treść 404 na stronie statusu

**File**: `src/pages/zgloszenie/status/[token].astro`

**Intent**: Dziś komunikat w wierszu 114 sugeruje parafianinowi, że źle skopiował link —
po wdrożeniu retencji byłoby to nieprawdą w większości przypadków. Serwer nie odróżni złego
tokena od skasowanego wiersza (w obu przypadkach RPC nie zwraca nic), więc komunikat ma
wymienić obie możliwości, zamiast zgadywać jedną.

**Contract**: Zmiana wyłącznie tekstu w gałęzi `notFound`. Nowa treść wymienia: zły adres
**oraz** usunięcie niepotwierdzonego zgłoszenia po 12 godzinach, i mówi, co parafianin może
zrobić (wysłać ponownie). Kod odpowiedzi zostaje 404, struktura gałęzi bez zmian. Komentarz
w wierszu 27 opisuje tę samą pułapkę przy sąsiedniej gałęzi — nowy tekst ma być z nim spójny.

### Success Criteria

#### Automated Verification

- `npm run test:e2e` przechodzi w całości, bez zmiany asercji w istniejących testach
  (żaden test nie asercjuje dziś tego tekstu — sprawdzone)
- `npm run lint` i `npx astro check` czyste

#### Manual Verification

- `/zgloszenie/status/<poprawny-uuid-nieistniejącego-zgłoszenia>` pokazuje nowy komunikat
  i nadal odpowiada kodem 404
- Komunikat czyta się sensownie także dla parafianina, który faktycznie pomylił adres —
  nie sugeruje mu, że coś skasowaliśmy, gdy niczego nie było

---

## Faza 3: Harmonogram

### Overview

Rozszerzenie `pg_cron` i zadanie uruchamiające funkcję z fazy 1 co godzinę. Jedyny krok
z niepotwierdzonym ryzykiem.

### Changes Required

#### 1. Migracja z rozszerzeniem i zadaniem

**File**: `supabase/migrations/20261223091000_schedule_unconfirmed_purge.sql`

**Intent**: Włącza regułę retencji w czasie. Osobna migracja, bo `create extension` to jedyna
instrukcja w tej zmianie, która może nie przejść na produkcyjnym planie Supabase — przy
awarii funkcja z fazy 1 zostaje w bazie i nie trzeba niczego cofać.

**Contract**: `create extension if not exists pg_cron with schema extensions;` — schemat
`extensions`, nie `pg_catalog`. Zadanie o nazwie `purge-unconfirmed-submissions`,
harmonogram `0 * * * *` (czas UTC), polecenie `select public.purge_unconfirmed_submissions()`.

Migracja musi przejść dwukrotne uruchomienie bez tworzenia drugiego zadania. Jeśli sprawdzenie
na lokalnym stosie pokaże, że `cron.schedule` nie aktualizuje wpisu po nazwie, poprzedź je
zdjęciem istniejącego:

```sql
select cron.unschedule('purge-unconfirmed-submissions')
where exists (select 1 from cron.job where jobname = 'purge-unconfirmed-submissions');
```

**Para sprzątająca NIE jest commitowana jako migracja.** Reguła L-03 dotyczy jednorazowego
zasiewu danych; tutaj migracja wycofująca wykonałaby się w tym samym `db push` i skasowała
harmonogram, który właśnie założyliśmy. Polecenie wycofujące (`select cron.unschedule(...)`)
jest zapisane w `change.md` tej zmiany jako procedura operacyjna.

### Success Criteria

#### Automated Verification

- Migracja harmonogramu zaaplikowana na `parish-test` przez `db push --project-ref` bez błędu
- `select count(*) from cron.job where jobname = 'purge-unconfirmed-submissions'` zwraca `1`
  na `parish-test`, i nadal `1` po ponownym zastosowaniu migracji
- `npm run test:e2e` przechodzi w całości, bez zmiany asercji
- `npm run lint`, `npx astro check` i `npm run build` czyste

Dwa dalsze kryteria automatyczne, po zielonych powyższych: obie migracje zaaplikowane
na **produkcję** i `select jobname, schedule, active from cron.job` potwierdzające tam jedno
aktywne zadanie. Użytkownik upoważnił do tego agenta osobno 2026-12-23 (zapis w `change.md`);
pierwotnie były to kroki ręczne. Przed migracją harmonogramu agent raportuje licznik wierszy,
które znikną przy pierwszym przebiegu.

#### Manual Verification

Zostają dwa, i obie z przyczyny technicznej, nie uprawnieniowej — wymagają upływu pełnej
godziny, a tyle przebieg nie trwa:

- Po pełnej godzinie `select status, return_message, start_time from cron.job_run_details
  where jobname = 'purge-unconfirmed-submissions' order by start_time desc limit 3` pokazuje
  przebieg ze statusem `succeeded`
- Zapytanie kontrolne z sekcji *Desired End State* zwraca `0` na produkcji

---

## Testing Strategy

### Testy e2e

Jeden nowy plik, `tests/e2e/unconfirmed-retention.spec.ts`, cztery przypadki w tabeli z fazy 1.
Granica wieku sprawdzana z obu stron (13 h i 1 h), a dwa stany poza zakresem reguły
(`submitted`, `handled`) dowodzą, że warunek statusu działa — bez nich test przeszedłby
także dla funkcji kasującej wszystko, co stare.

Czas jest cofany zapisem do `created_at` przez `withDb`, wzorem `setCodeExpiry`
(`tests/e2e/db-client.ts:110-120`). Test **nie czeka** i nie polega na harmonogramie —
woła funkcję wprost.

### Czego test nie obejmie

Tego, że `pg_cron` faktycznie odpala zadanie: lokalna baza w CI żyje minuty i jest kasowana
przez `supabase stop --no-backup` (`ci.yml:109-110`), więc pełna godzina nigdy nie upłynie.
Działanie harmonogramu jest kontrolą ręczną w fazie 3 i wyłącznie nią.

### Kontrole ręczne

Wywołanie funkcji i kontrola uprawnień są asercjami w teście e2e, nie krokami z ręki.
Człowiekowi zostają trzy rzeczy, których agent nie zrobi:

1. Otworzyć stronę statusu dla nieistniejącego tokena i przeczytać komunikat — ocena
   zrozumiałości tekstu nie jest asercją.
2. Zaaplikować obie migracje na **produkcję** (hasło produkcyjne; agent ma zgodę wyłącznie
   na `parish-test`).
3. Po godzinie od wdrożenia sprawdzić `cron.job_run_details` i zapytanie kontrolne.

### Środowisko

**Na tej maszynie nie ma Dockera** (`docker: command not found`), więc `supabase start`
i `supabase db reset` są niedostępne — a wraz z nimi lokalny stos. Wszystkie bramki
bazodanowe biegną przeciw zdalnemu projektowi `parish-test`, do którego poświadczenia leżą
w `.env.test`. To zmienia charakter weryfikacji: testy dotykają prawdziwego Postgresa
z prawdziwym RLS, ale **nie są odtwarzalne na czystej bazie** — stan po poprzednich
przebiegach zostaje.

## Migration Notes

Migracje stosuje się w kolejności numerów: najpierw funkcja, potem harmonogram. Na każdą bazę
osobno — **najpierw `parish-test`, potem produkcja**. Baza testowa ma to samo hasło co
produkcyjna; `--project-ref` jest obowiązkowy, `supabase link` zabroniony (CLI celuje
w produkcję).

Istniejące wiersze `pending_confirmation` starsze niż 12 godzin zostaną skasowane przy
**pierwszym** przebiegu zadania — nie przy `db push`. Liczbę takich wierszy warto odczytać
przed wdrożeniem (`select count(*) ...` z sekcji *Desired End State*), żeby wiedzieć, czego
się spodziewać; odczyt licznika nie narusza bariery prywatności.

Wycofanie: `select cron.unschedule('purge-unconfirmed-submissions');` zatrzymuje kasowanie
natychmiast i nie wymaga wdrożenia kodu. Skasowanych wierszy nie da się odzyskać — Supabase
na planie darmowym nie ma przywracania do punktu w czasie.

## Open Risks & Assumptions

- **Dostępność `pg_cron` na darmowym planie Supabase nie została potwierdzona.** Cennik nie
  wymienia rozszerzenia w żadną stronę. Decyzja użytkownika: próbować, plan awaryjny dopiero
  gdy padnie. Awaria będzie głośna — `supabase db push` na `parish-test` zwróci błąd, zanim
  cokolwiek dotknie produkcji.
- **Awaria zadania jest niewidoczna.** Nieudany przebieg trafia do `cron.job_run_details`
  i nikt tego nie obserwuje. Po cichu przestające działać kasowanie wygląda dokładnie tak
  samo jak stan sprzed tej zmiany. Świadomie nierozwiązane: alert wymagałby kanału, którego
  w tym projekcie nie ma.
- **Niepotwierdzona próba blokuje miejsce w limicie przez 12 godzin, nie 24.** Okno limitu
  jest przesuwne i dwudziestoczterogodzinne, a wiersz znika po dwunastu — więc z jednego
  adresu wyjdzie do 6 niepotwierdzonych zgłoszeń na dobę zamiast 3. Uznane za akceptowalne:
  takie zgłoszenie i tak nie dociera do księdza.
- **Czas zadania jest w UTC.** Przy 12-godzinnym progu i godzinowej częstotliwości strefa nie
  ma znaczenia, ale ma, gdyby ktoś później zmienił harmonogram na dobowy.

## References

- Destylacja domeny (pozycja #1, reguła R-32): `context/domain/domain-distillation.md`
- Bariera prywatności: `context/foundation/prd.md:92`
- Wzorzec funkcji w bazie: `supabase/migrations/20261217121000_submission_access_token.sql:12-32`
- Wzorzec manipulacji czasem w teście: `tests/e2e/db-client.ts:110-120`
- Uzasadnienie, dlaczego testy nie używają `service_role`: `tests/e2e/db-client.ts:1-20`
- Lekcja o myleniu polityki z błędem użytkownika: `context/foundation/lessons.md` L-04

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Funkcja kasująca

#### Automated

- [x] 1.1 Migracja zaaplikowana na `parish-test` przez `db push --project-ref` bez błędu — 89aa30f
- [x] 1.2 `npm run test:e2e` przechodzi w całości bez zmiany istniejących asercji — 89aa30f
- [x] 1.3 Test zweryfikowany celowym zepsuciem warunku statusu — 89aa30f
- [x] 1.4 `npm run lint` i `npx astro check` czyste — 89aa30f

### Phase 2: Komunikat przestaje obwiniać parafianina

#### Automated

- [x] 2.1 `npm run test:e2e` przechodzi w całości bez zmiany asercji — 034decc
- [x] 2.2 `npm run lint` i `npx astro check` czyste — 034decc

#### Manual

- [x] 2.3 Strona statusu dla nieistniejącego tokena pokazuje nowy komunikat i kod 404 — agent, curl na produkcji
- [x] 2.4 Komunikat czyta się sensownie także przy zwykłej pomyłce w adresie — użytkownik, 2026-12-23

### Phase 3: Harmonogram

#### Automated

- [x] 3.1 Migracja harmonogramu zaaplikowana na `parish-test` bez błędu — 99c154c
- [x] 3.2 Ponowne zastosowanie migracji nie tworzy drugiego zadania w `cron.job` — 99c154c
- [x] 3.3 `npm run test:e2e` przechodzi w całości bez zmiany asercji — 99c154c
- [x] 3.4 `npm run lint`, `npx astro check` i `npm run build` czyste — 99c154c
- [x] 3.5 Obie migracje zaaplikowane na produkcję
- [x] 3.6 Zadanie aktywne na produkcji

#### Manual

- [x] 3.7 `cron.job_run_details` na produkcji pokazuje przebieg ze statusem `succeeded` — agent, przebieg 09:00:00Z
- [x] 3.8 Zapytanie kontrolne zwraca `0` na produkcji — agent, niepotwierdzone = 0
