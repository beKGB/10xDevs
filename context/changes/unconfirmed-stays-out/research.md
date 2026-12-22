---
date: 2026-12-22T13:01:27+01:00
researcher: Krystian Jaworski
git_commit: 43d35cc5683c3f8289940e3d521317b4c3ac620d
branch: main
repository: 10xDevs
topic: "Niepotwierdzone zgłoszenie poza tabelą submissions — ugruntowanie F-03"
tags: [research, codebase, rls, migrations, confirmation, rate-limit, e2e]
status: complete
last_updated: 2026-12-22
last_updated_by: Krystian Jaworski
---

# Research: Niepotwierdzone zgłoszenie w ogóle nie wchodzi do tabeli zgłoszeń

**Date**: 2026-12-22T13:01:27+01:00
**Researcher**: Krystian Jaworski
**Git Commit**: 43d35cc5683c3f8289940e3d521317b4c3ac620d
**Branch**: main
**Repository**: 10xDevs

## Research Question

Czego dotknie przebudowa, w której treść zgłoszenia nie trafia do `public.submissions`,
dopóki parafianin nie potwierdzi jej kodem z e-maila? Interesują mnie konkretne kotwice:
ścieżka zapisu, ścieżka potwierdzania, strona statusu, trigger limitu dobowego, każde
miejsce zakładające istnienie statusu `pending_confirmation`, precedensy migracyjne,
liczba wierszy do przeniesienia i los 18 testów e2e.

## Summary

Wiersz `pending_confirmation` nie jest dziś „zgłoszeniem czekającym w kolejce". Jest
**nośnikiem czterech osobnych mechanizmów**, z których każdy trzeba gdzieś przenieść:

1. **Magazyn kodu i jego wygaśnięcia** — `confirmation_code`, `code_expires_at`.
2. **Adres powrotny parafianina** — `access_token` z unikalnym indeksem; na nim stoją
   strona statusu i strona potwierdzania.
3. **Licznik limitu dobowego** — trigger `submissions_daily_limit` liczy **wszystkie**
   wiersze w tabeli, bez filtra po statusie. Dziś niepotwierdzona próba zużywa jeden
   z trzech dziennych slotów.
4. **Semantyka powtórzeń** — `confirm_submission` rozróżnia `already_confirmed` od
   `not_found` wyłącznie po tym, że wiersz nadal istnieje.

Punkty 1 i 2 są mechaniczne — przenoszą się razem z wierszem. Punkt 3 jest **blokujący**:
bez zmiany triggera przebudowa znosi limit dla kogoś, kto nigdy nie potwierdza. Punkt 4
decyduje, czy po potwierdzeniu wiersz w tabeli przejściowej jest kasowany, czy znaczony.

Dobra wiadomość: **ścieżka zapisu nie wymaga nowych uprawnień**. Aplikacja nie ma
klienta uprzywilejowanego — każdy zapis idzie ciasteczkiem wywołującego jako `anon` albo
`authenticated` (`src/pages/api/submissions.ts:80`). Repozytorium ma już trzy precedensy
na dokładnie ten problem: funkcja `security definer` jako jedyne drzwi.

Zła wiadomość: **`tests/e2e/db-client.ts` jest wąskim gardłem**. Cztery zapytania są
zakodowane na `public.submissions where access_token = $1` (`:94`, `:112`, `:125`, `:140`).
Trzy z sześciu plików specyfikacji przestaną przechodzić na samym setupie, a dwa kolejne
pozostaną zielone, przestając testować to, co deklarują ich nagłówki — to groźniejsze
niż czerwony test.

## Detailed Findings

### Ścieżka zapisu — co powstaje w aplikacji, a co w bazie

`src/pages/api/submissions.ts` (147 linii), w kolejności wykonania:
formData → `submissionSchema.safeParse` (`:68-74`) → mapowanie błędu na kod URL (`:76-78`,
`:43-58`) → `createClient` (`:80-83`) → `email.toLowerCase()` (`:85`) → **filtr wulgaryzmów
przed jakimkolwiek kontaktem z bazą** (`:89-100`) → `crypto.randomUUID()` (`:106`) →
`generateCode()` (`:107`) → insert (`:109-118`) → tłumaczenie błędu (`:120-126`) →
wysyłka e-maila (`:133-141`) → redirect `/zgloszenie/wyslane?token=…` (`:145-146`).

Podział odpowiedzialności, kluczowy dla przebudowy:

| Wartość | Powstaje |
|---|---|
| `access_token` | **aplikacja** (`:106`) — mimo że kolumna ma `default gen_random_uuid()`. Powód w komentarzu `:104-105`: rola `anon` nie ma SELECT, więc wartości z bazy nie dałoby się odczytać |
| `confirmation_code`, `code_expires_at` | **aplikacja** (`:107`, `:117`), TTL 30 min (`:12`) |
| `email` (lowercase), `full_name` pusty→`null`, `is_urgent` | **aplikacja** (`:85`, `:111`, `:30`) |
| `id`, `created_at` | **baza** (domyślne) |
| **`status`** | **baza** — `default 'pending_confirmation'`. **Aplikacja nigdy nie wysyła `status`** |

Ostatni wiersz jest cichym sprzężeniem: obie polityki INSERT mają
`with check (status = 'pending_confirmation')`, sprawdzane po zastosowaniu wartości
domyślnej. Dopisanie `status` do payloadu albo zmiana domyślnej kolumny psuje RLS
bez żadnego błędu w kodzie.

Dwa fakty, które przebudowa dziedziczy jako wymagania:

- **Nieudana wysyłka e-maila NIE wycofuje zapisu** (`:130-132`). Wiersz zostaje, parafianin
  dostaje link do statusu. Tabela przejściowa musi zachować to zachowanie.
- **Wulgaryzmy nie tworzą wiersza w ogóle** (`:87-88`) — czyli istnieje już precedens na
  próbę, która nie zużywa limitu.

### Ścieżka potwierdzania — jedyne strzeżone przejście statusu w systemie

`src/pages/zgloszenie/potwierdz/[token].astro` to **czysty render, bez kontaktu z bazą**.
Nie sprawdza, czy token istnieje — nieprawidłowy token renderuje ten sam formularz.
Pola: ukryty `token` (`:25`) i `code` z `pattern="[0-9]{6}"` (`:30-41`).

`src/pages/api/submissions/confirm.ts` waliduje `token: z.uuid()`, `code: /^\d{6}$/`
(`:10-16`), woła `supabase.rpc("confirm_submission", …)` (`:47-50`) i mapuje wynik przez
**allow-listę fail-closed** (`:21-27`) — nieznany kod → `confirm_failed`.

`confirm_submission` (`20261217160000_confirmation_code.sql:20-57`), `security definer`,
`set search_path = public`, kolejność decyzji:

1. brak wiersza o tym `access_token` → `not_found`
2. `status <> 'pending_confirmation'` → `already_confirmed`
3. `code_expires_at is null` **lub** w przeszłości → `expired` *(null jest fail-closed)*
4. `confirmation_code is distinct from code` → `invalid_code`
5. w przeciwnym razie: `status='submitted'`, `confirmation_code=null`, `code_expires_at=null`, zwraca `ok`

**To jedyne miejsce w systemie, gdzie przejście statusu jest strzeżone warunkiem w SQL.**
`handle.ts` robi `update` bez predykatu na stan wyjściowy i jest powstrzymywane wyłącznie
przez RLS (`20261222110000:40-43`) — co odkryliśmy przy F-02 i co dziś wykrywa
`.select("id")` na `handle.ts:96`.

Krok 2 jest wart uwagi przy przebudowie: `already_confirmed` to test **statusu**, nie
historii. Jeśli po potwierdzeniu wiersz z tabeli przejściowej zniknie, powtórzone
potwierdzenie zwróci `not_found` zamiast `already_confirmed` — i parafianin zobaczy
„Nie znaleziono zgłoszenia" zamiast „już potwierdzone". To regresja widoczna dla
użytkownika, nie detal implementacyjny.

### Strona statusu — zepsuje się jako pierwsza

`src/pages/zgloszenie/status/[token].astro` czyta wyłącznie przez
`supabase.rpc("submission_status", { token })` (`:20`); nie ma tam `.from("submissions")`.
Funkcja (`20261217121000:19-29`) zwraca cztery kolumny — `status, created_at, category_id,
is_urgent` — i **celowo nie zwraca `message`, `email` ani `full_name`** (komentarz `:14-16`).

`statusCopy` (`:34-50`) jest mapą **totalną** po `SubmissionStatusView["status"]`, z osobnym
wariantem dla `pending_confirmation`: ✉️ „Czeka na potwierdzenie" + „Zgłoszenie zostało
zapisane, ale nie trafiło jeszcze do księdza".

Konsekwencja przebudowy jest natychmiastowa: `submission_status` nie znajdzie wiersza,
`rows.length === 0` → `notFound` → strona pokaże 🔍 „Nie znaleziono zgłoszenia. Ten link
jest nieprawidłowy albo zgłoszenie już nie istnieje" (`:58-68`). **Link ze strony
„Zgłoszenie zapisane" i link z e-maila potwierdzającego prowadziłyby pod martwy adres**
aż do chwili potwierdzenia. Ta sama gałąź obsługuje dziś token nieprawidłowy, brak wiersza
i błąd RPC — są nierozróżnialne, więc nie da się tego obejść bez zmiany funkcji.

### Trigger limitu dobowego — pytanie blokujące, z liczbami

`supabase/migrations/20261217122000_daily_submission_limit.sql:12-39`:

```sql
select count(*) into recent_count
from public.submissions
where email = new.email
  and created_at >= now() - interval '1 day';

if recent_count >= 3 then
  raise exception 'daily_submission_limit_reached' using errcode = 'P0001';
```

`before insert … for each row`, bez klauzuli `when`. `security definer` i brak
`force row level security` w całym repozytorium (zakres: 20 plików `.sql`) sprawiają, że
`count(*)` widzi wiersze, których RLS by nie pokazał — i tylko dlatego rola `anon`,
pozbawiona SELECT, w ogóle da się ograniczyć.

**Co liczy dziś:**

| Kategoria | Liczy się? | Dlaczego |
|---|---|---|
| `submitted`, `handled` | tak | brak predykatu po statusie |
| `pending_confirmation` | **tak** | ten sam brak predykatu — porzucona próba zużywa slot |
| wygasły kod | tak | nic nie kasuje wygasłych wierszy; żadna migracja ani zadanie cykliczne |
| wulgaryzmy | **nie** | odrzucone przed kontaktem z bazą (`submissions.ts:89-100`) |
| wiersze z migracji zasiewających | tak, i same przeszły przez trigger | brak guardu na rolę; `20261221103000:8-9` mówi o tym wprost |

Dwa dodatkowe fakty, obie pułapki:

- **„Znormalizowany e-mail" z komentarza nagłówkowego nie istnieje w bazie.** Trigger robi
  `email = new.email`, bajt w bajt, z uwzględnieniem wielkości liter. Normalizacja żyje
  w aplikacji (`submissions.ts:85`). Zapis z pominięciem tego endpointu to dla triggera
  inne „źródło".
- **Okno jest ruchome, nie kalendarzowe** — `created_at >= now() - interval '1 day'`.
  Komunikat dla parafianina mówi „już dziś" i „jutro" (`src/lib/form-errors.ts:42-43`),
  co jest przybliżeniem.

**Liczby z bazy `parish-test` (odczyt przez `pg`, policzone, treści nie czytano):**

```
status                 n     najstarsze            najnowsze
handled               19     2026-12-17            2026-12-22
pending_confirmation  87     2026-12-16            2026-12-22
submitted             33     2026-12-14            2026-12-22
```

Z tych 87: **75 ma kod wygasły, 12 nie ma `code_expires_at` w ogóle** (czyli `expired`
fail-closed — nie da się ich potwierdzić nigdy). 86 powstało dziś, 1 w ostatnim tygodniu.

To daje wagę pytaniu blokującemu: **63% wierszy liczonych dziś przez trigger to wiersze
niepotwierdzone**. Jeśli przeniesiemy je poza `submissions` i nie ruszymy triggera, ktoś,
kto nigdy nie potwierdza, nie napotka żadnego limitu — bo nic, co wysyła, nie wyląduje
w liczonej tabeli. Limit dobowy przestanie istnieć dokładnie dla tej ścieżki, przed którą
miał chronić.

Łańcuch błędu, gdyby plan go dotykał: `raise exception` → PostgREST → **dopasowanie po
podciągu komunikatu, nie po kodzie błędu** (`submissions.ts:122`) → `backToForm` →
`form-errors.ts:42-43` → `role="alert"` na `/zgloszenie`. P0001 to generyczny kod
`raise_exception`, nieodróżnialny od innych — dlatego dopasowanie idzie po tekście.

### Wszystko, co zakłada `pending_confirmation` w tabeli submissions

Zakres: pełne drzewo repozytorium przez ripgrep po literale, następnie `src/**`
(`.ts`/`.tsx`/`.astro`) i `supabase/migrations/**` (20 plików).

**SQL — 7 plików:**

| Kotwica | Rola |
|---|---|
| `20261217090000:61` | `status text not null default 'pending_confirmation'` — domyślna, na której milcząco stoi insert |
| `20261217090000:62-63` | `check (status in ('pending_confirmation','submitted','handled'))` |
| `20261217090000:83` | `anon_insert_submissions … with check (status = 'pending_confirmation')` |
| `20261221170000:39` | `authenticated_insert_submissions … with check (status = 'pending_confirmation')` |
| `20261222110000:35` | `admin_select_submissions … using (is_parish_admin() and status <> 'pending_confirmation')` |
| `20261222110000:42` | `admin_update_submissions … ten sam warunek` |
| `20261217160000:35` | `confirm_submission` — jedyna funkcja SQL porównująca się z tym statusem |
| `20261221103000:54` | wiersz zasiewający z tym statusem |

**TypeScript / UI — 5 plików:**

| Kotwica | Rola |
|---|---|
| `src/types.ts:9` | `SubmissionStatus = "pending_confirmation" \| "submitted" \| "handled"` |
| `src/lib/submission-filters.ts:48` | `FilterableSubmissionStatus = Exclude<SubmissionStatus,"pending_confirmation">` |
| `src/lib/submission-filters.ts:50-53` | `STATUS_VALUES … satisfies Record<FilterableSubmissionStatus,true>` — `satisfies` wywali kompilację, jeśli unia się zmieni |
| `src/pages/dashboard.astro:90` | etykieta w `statusLabels: Record<Submission["status"], string>` — mapa musi zostać totalna |
| `src/pages/dashboard.astro:296` | `{statusLabels[submission.status]}` — renderowana plakietka |
| `src/pages/zgloszenie/status/[token].astro:35-39` | `statusCopy`, również totalna, dereferencja 3× w `:73-75` |
| `src/lib/submission-filters.test.ts:41,47` | test jednostkowy: ręcznie wpisany `?status=pending_confirmation` jest ignorowany |

**Dwa założenia bez literału do wyszukania** — i to one są groźne:

- `submissions.ts:109-118` — insert pomija `status` i polega na zgodności domyślnej kolumny
  z `with check` obu polityk.
- `handle.ts:96,100-106` — poprawność `handle_status_failed` stoi na tym, że RLS po cichu
  odfiltrowuje wiersze niepotwierdzone. W kodzie aplikacji **nie ma żadnego predykatu na
  status**. Jeśli wiersze niepotwierdzone znikną z tabeli, ten mechanizm staje się martwy,
  a `20261222110000` — migracja sprzed jednego dnia — traci przedmiot.

**Cała powierzchnia zapisu do `submissions` w aplikacji to trzy wywołania:**
`submissions.ts:109` (insert), `dashboard.astro:50` (select) i `handle.ts:96`
(update + `.select("id")`). Plus trzy RPC: `submission_status`, `confirm_submission`,
`is_parish_admin`.

### Precedensy migracyjne

**Tworzenie tabeli z RLS i grantami — jest, wraz z nauczką.** `20261217090000` robi
tabelę → `enable row level security` → funkcja pomocnicza → polityki, w jednym pliku.
**Granty zapomniano**, co wymusiło osobną migrację `20261217101500:1-9`: *„RLS rozstrzyga,
KTÓRE wiersze rola widzi. GRANT rozstrzyga, czy rola w ogóle może dotknąć tabeli. Bez tego
drugiego PostgREST zwraca 42501"*. Nauczka została przyswojona — `20261221170000` wysyła
politykę i grant w jednym pliku. **Wzorzec dla nowej tabeli: tabela + RLS + polityki +
granty w jednej migracji.** Plus konwencja z `20261217090000:78`: polityki granularne,
osobno per operacja i per rola.

**Przenoszenie danych między tabelami — brak precedensu w `public`.** Jedyny
precedens kopiowania to `auth.users` → `public.parish_admins` (`20261217113000:19-28`):
blok `do $$`, guard odmawiający zgadywania (`count(*) = 1`), `on conflict do nothing`,
`raise notice` z diagnostyką. Kształt wart skopiowania, ale **żadna migracja nigdy nie
przeniosła wierszy między dwiema tabelami w `public` ani nie skasowała źródła po
skopiowaniu.**

**Usunięcie kolumny albo zawężenie `check` — brak precedensu.** Zakres: grep po
`drop column`, `alter column`, `drop constraint`, `add constraint` w 20 migracjach — zero
trafień. Każdy `alter table` w repo jest addytywny. `20261221130000:11-13` zapisuje nawet
preferencję przeciw `check` na kolumnie dodawanej po fakcie.

**Podmiana żywego obiektu — jest, i to świeża.** `20261222110000:29-43` robi drop + create
na dwóch żywych politykach i **zapisuje instrukcję wycofania** (`:27`: *„odtworzyć
definicje z 20261217090000_create_submissions.sql:90-97"*). To najlepszy model dla F-03.
Trigger ma tylko precedens defensywny — `drop trigger if exists` w tym samym pliku, który
go tworzy (`20261217122000:35`).

**Bulk delete — sześć precedensów**, wszystkie predykatowe, każdy z uzasadnieniem, że
predykat nie może trafić w prawdziwego parafianina (np. `20261221160000:9-11`). Żaden
nie używa bloku transakcyjnego ani asercji na liczbę wierszy.

### Wiersze zasiewające — niezałatana dziura, którą F-03 odziedziczy

Dwie migracje wstawiają do `submissions`:

- `20261217190000_demo_submission_for_s06.sql` — 1 wiersz, `submitted`,
  `demo@parafia.example`, komentarz *„Do usunięcia po sprawdzeniu panelu"*. **Żadna
  migracja sprzątająca go nie obejmuje** — sześć predykatów delete go nie łapie
  (`%.test`, `%@example.com` mijają się z `@parafia.example`). Nie ma też prefiksu
  `[DANE TESTOWE]`.
- `20261221103000_test_submissions_for_s01.sql` — 9 wierszy `@test.parafia.example`,
  `created_at` cofnięte od −1 h do −8 dni. **6 `submitted`, 2 `handled`, 1
  `pending_confirmation`** (wiersz 8, `grzegorz.s@`, `:53-55`). Sprzątanie istnieje
  **wyłącznie jako komentarz**, powtórzony dwukrotnie. Z tego powstała nauczka **L-03**
  (`context/foundation/lessons.md:59-67`): *„Polecenie `delete` w komentarzu nie jest
  mechanizmem"*.

Wiersz 8 jest szczególnie niewygodny: od `20261222110000` jest niewidoczny dla księdza
**i** nietykalny przez `admin_update_submissions`, a `confirm_submission` zwróci dla niego
`expired`, bo `code_expires_at` jest NULL. Sięgnąć po niego można wyłącznie migracją.
Wszystkie dziesięć wierszy nie ma `confirmation_code`, więc migracja typu „przenieś tylko
to, co niepotwierdzone" ma do dyspozycji wyłącznie `status`.

### Granty — stan faktyczny

| Rola | `public.submissions` | `public.parish_admins` |
|---|---|---|
| `anon` | **tylko INSERT** (`20261217101500:15`) | brak |
| `authenticated` | SELECT, UPDATE (`:16`) + INSERT (`20261221170000:44`) | SELECT (`:19`) |
| `service_role` | **brak jakiegokolwiek grantu w repo** | brak |
| `postgres` | brak jawnego; prawa właściciela, bo tą rolą działa `supabase db push` | tak samo |

Zakres dla obu negatywów: grep po `service_role`, `to postgres`, `supabase_admin`,
`alter default privileges` w `supabase/` i `src/` — zero trafień. Brak DELETE dla
kogokolwiek i brak polityki DELETE (`20261217090000:99`, potwierdzone `20261221170000:30`).

**Praktyczna konsekwencja: w aplikacji nie ma klienta uprzywilejowanego.** Tabela
przejściowa musi dostać albo własną politykę INSERT + grant dla `anon` i `authenticated`
(wzorem `20261217090000:81-83` + `20261217101500:15`), albo funkcję `security definer`
jako jedyne drzwi — wzorzec, którego repo używa już trzy razy dokładnie z tego powodu.

### Testy e2e — wąskie gardło i dwa testy, które zzielenieją kłamliwie

`tests/e2e/db-client.ts` to **pojedynczy punkt awarii**: cztery zapytania zakodowane na
`public.submissions where access_token = $1` — `:94` (`readConfirmationCode`),
`:112` (`setCodeExpiry`), `:125` (`readSubmissionId`), `:140` (`readSubmissionStatus`).

| Specyfikacja | Po przebudowie | Dlaczego |
|---|---|---|
| `submission-request.spec.ts` (2 testy) | **przechodzi bez zmian** | asercje dotyczą wyłącznie zod i kształtu przekierowania; warstwa składowania jest dla niego niewidoczna |
| `submission-anonymous.spec.ts` | zielony, **ale pusty** | nagłówek `:12-14` deklaruje ochronę `anon_insert_submissions` i **domyślnej wartości `status`**; po przebudowie nie ma już insertu do `submissions`, którego miałby bronić |
| `submission-authenticated.spec.ts` | zielony, **ale pusty** | to samo; regresja produkcyjna z 2026-12-21 (asymetria RLS `anon` vs `authenticated`) przestałaby być przedmiotem testu. **Jeśli tabela przejściowa dostanie własne RLS, ten test musi zostać przepięty, inaczej ten sam błąd wróci niezauważony** |
| `confirmation.spec.ts` (3 testy) | **pada** | zależy od `readConfirmationCode` i `setCodeExpiry`; dodatkowo od tego, że `/zgloszenie/status/<token>` renderuje „czeka na potwierdzenie" **przed** potwierdzeniem — czyli że `submission_status` znajduje wiersz, którego jeszcze nie ma |
| `unconfirmed-stays-private.spec.ts` | **pada najmocniej, a jego przedmiot częściowo znika** | `readSubmissionId` i `readSubmissionStatus` pytają `submissions`. Cztery pierwsze asercje istnieją, by dowieść, że RLS ukrywa wiersz, który **jest** w tabeli; bez wiersza przechodziłyby pusto. Sens zachowuje tylko ostatnia noga: „po potwierdzeniu znacznik się pojawia" |
| `handling-note.spec.ts` (8 testów) | **pada na setupie** | `confirmedSubmission` używa `readConfirmationCode`, bo od F-02 ksiądz nie widzi wierszy niepotwierdzonych. Własny przedmiot testu (notatki na wierszach potwierdzonych) jest nietknięty |

Antywzorzec do nazwania w planie: **test, który zzielenieje, przestając cokolwiek
chronić, jest gorszy niż test czerwony.** Dwie specyfikacje submission wpadają dokładnie
w tę kategorię i plan musi je świadomie przepiąć albo świadomie przepisać ich nagłówki.

## Code References

- `src/pages/api/submissions.ts:66-146` — pełna ścieżka zapisu
- `src/pages/api/submissions.ts:89-100` — wulgaryzmy: próba bez wiersza w bazie
- `src/pages/api/submissions.ts:104-107` — dlaczego token powstaje w aplikacji
- `src/pages/api/submissions.ts:109-118` — insert bez `status`
- `src/pages/api/submissions.ts:130-132` — nieudana wysyłka nie wycofuje zapisu
- `src/pages/api/submissions/confirm.ts:21-27` — allow-lista fail-closed
- `src/pages/api/submissions/confirm.ts:34-61` — wszystkie przekierowania endpointu
- `src/pages/api/submissions/handle.ts:96-106` — wykrywanie cichej odmowy RLS
- `src/pages/zgloszenie/potwierdz/[token].astro:24-41` — formularz bez kontaktu z bazą
- `src/pages/zgloszenie/status/[token].astro:14-32` — odczyt przez RPC
- `src/pages/zgloszenie/status/[token].astro:34-50` — `statusCopy`, mapa totalna
- `src/pages/zgloszenie/status/[token].astro:58-68` — gałąź „nie znaleziono"
- `src/pages/dashboard.astro:50-59` — jedyny SELECT panelu
- `src/pages/dashboard.astro:89-98` — `statusLabels` vs `statusOptions`
- `src/lib/submission-filters.ts:40-53` — wykluczenie statusu z filtrów
- `src/types.ts:5-9` — unia statusów
- `supabase/migrations/20261217090000_create_submissions.sql:51-99` — tabela, check, indeksy, polityki
- `supabase/migrations/20261217101500_grant_table_privileges.sql:7-19` — granty i ich historia
- `supabase/migrations/20261217121000_submission_access_token.sql:6-32` — token i `submission_status`
- `supabase/migrations/20261217122000_daily_submission_limit.sql:12-39` — trigger limitu
- `supabase/migrations/20261217160000_confirmation_code.sql:20-60` — `confirm_submission`
- `supabase/migrations/20261217113000_promote_single_user.sql:19-28` — wzorzec migracji z guardem
- `supabase/migrations/20261221103000_test_submissions_for_s01.sql:22-59` — wiersze zasiewające
- `supabase/migrations/20261221170000_authenticated_insert_submissions.sql:30-44` — polityka + grant razem
- `supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:14-43` — drop + create z instrukcją wycofania
- `tests/e2e/db-client.ts:94,112,125,140` — cztery zapytania do przepięcia

## Architecture Insights

- **Wiersz `pending_confirmation` pełni cztery role naraz.** Przebudowa nie jest
  przeniesieniem wiersza, tylko rozmontowaniem czterech mechanizmów i złożeniem ich
  z powrotem po drugiej stronie granicy.
- **Brak klienta uprzywilejowanego jest cechą, nie brakiem.** Każda reguła wymagająca
  odczytu cudzych wierszy musi być funkcją `security definer` — repo robi tak trzy razy
  i czwarty raz będzie spójny.
- **Trigger limitu jest jedynym mechanizmem, który celowo widzi wiersze ponad RLS.**
  Przebudowa, która zostawi go bez zmian, nie zepsuje żadnego testu — i właśnie dlatego
  jest niebezpieczna.
- **`20261222110000` ma jeden dzień i F-03 częściowo je unieważnia.** W zamian rozwiązuje
  problem świadomie tam odłożony: wygasłe zgłoszenia przestają leżeć bezterminowo z pełną
  treścią. Przy 87 wierszach na `parish-test`, z czego 75 z wygasłym kodem, to nie jest
  problem teoretyczny.
- **Strona statusu jest twarzą tej zmiany dla parafianina.** Dziś mówi „zapisane, potwierdź
  kodem". Po naiwnej przebudowie powie „nie znaleziono" — i to jest regresja UX, nie
  szczegół implementacyjny.

## Historical Context (from prior changes)

- `context/archive/2026-12-22-unconfirmed-stays-private/` (F-02, wczoraj) — ukryło wiersze
  niepotwierdzone przed księdzem polityką RLS i dodało `unconfirmed-stays-private.spec.ts`.
  F-03 sprawia, że nie ma czego ukrywać.
- `context/foundation/lessons.md` L-02 — `.nullish()` vs `.optional()`: puste pole
  w przeglądarce wysyła pusty ciąg, nie brak pola. Chronione przez
  `submission-request.spec.ts`, jedyną specyfikację odporną na tę przebudowę.
- `context/foundation/lessons.md` L-03 — migracja zasiewająca idzie w parze z migracją
  sprzątającą, w tym samym commicie. Reguła powstała z 9 wierszy, które wciąż tam są.
- `context/changes/urgent-notification-throttled/research.md` (S-03, odłożone) — opisuje
  te same konwencje migracyjne i tę samą powierzchnię testową. **S-03 zależy od F-03:**
  decyzja użytkownika brzmi „nie wolno wysyłać powiadomień, dopóki kod nie zostanie
  potwierdzony", a po F-03 moment wejścia wiersza do `submissions` **jest** momentem
  potwierdzenia — co upraszcza S-03, zamiast je komplikować.

## Open Questions

1. **BLOKUJĄCE — czym jest „próba" dla limitu dobowego po rozdzieleniu tabel?**
   Fakty: dziś liczą się wszystkie wiersze bez względu na status; 63% liczonych wierszy
   na `parish-test` to niepotwierdzone; wulgaryzmy już dziś nie liczą się wcale. Trzy
   możliwe odczytania, każde spójne z dzisiejszym kodem i każde dające inny limit:
   trigger liczy obie tabele / limit przenosi się na tabelę przejściową / limit zostaje
   tylko na potwierdzonych. To decyzja produktowa, nie techniczna — na etapie planowania.

2. **BLOKUJĄCE — co z 87 wierszami `pending_confirmation` na `parish-test` i ich
   odpowiednikami na produkcji?** 75 ma kod wygasły, 12 nie ma `code_expires_at` w ogóle
   (nie da się ich potwierdzić nigdy). Przenieść do tabeli przejściowej, skasować, czy
   zostawić? Brak precedensu migracyjnego na przeniesienie między tabelami w `public`.

3. **Liczby produkcyjne pozostają nieznane.** Policzyłem `parish-test`, bo mam do niej
   poświadczenia w `.env.test`. Do produkcji nie sięgałem — nie było na to zgody, a hasło
   do `parish-test` jest tym samym hasłem, więc sięgnięcie byłoby obejściem bariery,
   nie jej brakiem. Zapytanie do uruchomienia samodzielnie, czyta wyłącznie liczby:

   ```sql
   select status, count(*) from public.submissions group by status;
   select count(*) from public.submissions
    where status = 'pending_confirmation' and code_expires_at < now();
   ```

4. **Czy powtórzone potwierdzenie ma nadal zwracać `already_confirmed`?** Jeśli wiersz
   przejściowy znika po potwierdzeniu, parafianin zobaczy „nie znaleziono" zamiast „już
   potwierdzone". Zachowanie `already_confirmed` wymaga znacznika zamiast kasowania.

5. **Czy `submission_status` ma widzieć tabelę przejściową?** Bez tego link z e-maila
   prowadzi pod martwy adres aż do potwierdzenia. Z tym — funkcja `security definer`
   czyta dwie tabele, co trzeba policzyć pod kątem wycieku (zwraca cztery kolumny, bez
   treści, więc powierzchnia jest ta sama).

6. **Czy `20261222110000` zostaje, czy jest wycofywane?** Po F-03 jego warunek
   `status <> 'pending_confirmation'` staje się zawsze prawdziwy. Zostawienie go jest
   obroną w głębi; wycofanie jest uczciwsze wobec czytelnika. Migracja ma zapisaną
   instrukcję wycofania (`:27`), więc obie drogi są otwarte.
