---
date: 2026-12-21T11:59:59Z
researcher: Krystian Jaworski
git_commit: 3da30fe7c55480101fb8efaab9c4e40930df8564
branch: main
repository: 10xDevs
topic: "S-02 — ksiądz dopisuje notatkę przy zamykaniu sprawy (FR-012, FR-009)"
tags: [research, codebase, submissions, rls, privacy-barrier, dashboard, handle-endpoint]
status: complete
last_updated: 2026-12-21
last_updated_by: Krystian Jaworski
---

# Research: S-02 — ksiądz dopisuje notatkę przy zamykaniu sprawy

**Date**: 2026-12-21T11:59:59Z
**Researcher**: Krystian Jaworski
**Git Commit**: 3da30fe7c55480101fb8efaab9c4e40930df8564
**Branch**: main
**Repository**: 10xDevs

## Research Question

Co trzeba zmienić, żeby ksiądz mógł dopisać krótką notatkę przy oznaczaniu zgłoszenia jako obsłużonego, i jakie decyzje już zapadły, które wiążą ręce przy tym wycinku?

## Summary

Zmiana jest mała i mieści się w istniejącej architekturze. Nie wymaga nowej polityki RLS, nowego `grant`, nowej funkcji `SECURITY DEFINER` ani biblioteki zewnętrznej. Punkty dotknięcia to jedna migracja `add column`, rozszerzenie schematu zod w jednym endpoincie, `<textarea>` w istniejącym formularzu i trzy ręczne synchronizacje listy kolumn.

Trzy ustalenia, które najmocniej kształtują plan:

1. **Notatka nie wycieknie parafianinowi przypadkiem.** `public.submission_status(token)` ma jawną listę czterech kolumn w `select` i zamknięty kontrakt `returns table (...)` (`supabase/migrations/20261217121000_submission_access_token.sql:19-29`). Nowa kolumna tabeli nie wejdzie do żadnego z nich. Ujawnienie notatki wymagałoby `drop function` + `create`, bo PostgreSQL nie pozwala zmienić typu zwracanego przez `create or replace` — czyli kroku widocznego w migracji, nie przeoczenia.

2. **Istniejące uprawnienia wystarczają w całości.** `grant select, update on table public.submissions to authenticated` (`supabase/migrations/20261217101500_grant_table_privileges.sql:16`) jest tabelowy, nie kolumnowy, a polityka `admin_update_submissions` (`supabase/migrations/20261217090000_create_submissions.sql:95-97`) ogranicza wiersze, nie kolumny. Nowa kolumna jest objęta automatycznie.

3. **Jedna decyzja jest otwarta i należy do użytkownika**: czy notatka ma być widoczna parafianinowi pod linkiem statusu (`context/foundation/roadmap.md:116-117`). Wariant „nie" to zero zmian po stronie bariery prywatności. Wariant „tak" wymaga podmiany funkcji `submission_status` oraz przepisania trzech **opublikowanych** obietnic prywatności (patrz Detailed Findings §3).

Brak pytania wymagającego badania zewnętrznego. Ten wycinek nie wprowadza zależności npm ani wyboru biblioteki — to `<textarea>`, kolumna `text` i rozszerzony schemat zod. Wyszukiwarki AI i dokumentacja bibliotek nie mają tu czego rozstrzygnąć; wszystkie dowody pochodzą z repozytorium.

## Detailed Findings

### 1. Ścieżka zamykania sprawy — stan dzisiejszy

Formularz w wierszu listy renderuje się warunkowo, wyłącznie dla zgłoszeń jeszcze nieobsłużonych (`src/pages/dashboard.astro:288`), i wysyła dokładnie dwa pola: `id` (`:290`) i `filters` (`:292`). To zwykły POST bez JavaScriptu.

Endpoint `src/pages/api/submissions/handle.ts`:

- schemat zod to **jedno pole** — `z.object({ id: z.uuid(...) })` (`:12-14`);
- parsowany jest wyłącznie `id` (`:44`);
- zapis to hardkodowany, jednopolowy payload `update({ status: "handled" })` (`:55`);
- trzy wyjścia, wszystkie przez `dashboardUrl(filterQuery, error?)` (`:25-31`).

Architektura jest gotowa na dołożenie pola: formularz już jest POST-em z wieloma polami, a ścieżka błędu (`?error=` → `dashboard.astro:105-109`) już istnieje i nie trzeba budować nowego kanału.

**Znana pułapka:** przekierowanie gubi wpisany tekst — stan nie jest przechowywany między żądaniami (`handle.ts:47`). Przy odrzuceniu notatki (za długa, pusta przy wymaganej) ksiądz straci to, co napisał, jeśli plan tego nie zaadresuje.

**Zaobserwowany fakt uboczny, poza zakresem S-02:** jeśli zalogowany użytkownik nie jest w `parish_admins`, RLS odfiltruje wiersz, `update` dotknie zera wierszy i **nie zwróci błędu**. `handle.ts:57-61` sprawdza wyłącznie `error`, więc taki użytkownik dostaje przekierowanie bez komunikatu, jakby operacja się udała. Komentarz `handle.ts:8-11` świadomie oddaje autoryzację RLS-owi, ale nie weryfikuje liczby zmienionych wierszy.

### 2. Warstwa danych — co istnieje

Przeczytane wszystkie 16 migracji w `supabase/migrations/`. Tabela `public.submissions` ma **11 kolumn** (8 z `create table`, `access_token` z `20261217121000:6-7`, `confirmation_code` i `code_expires_at` z `20261217160000:10-12`).

Stan istotny dla tego wycinka:

- **Trzy ograniczenia `check`**, wszystkie z `create table` (`20261217090000_create_submissions.sql:62-65`). Żadne nie dotyczy długości tekstu — limit 5000 znaków dla `message` żyje wyłącznie w zod (`src/pages/api/submissions.ts:28`).
- **Trzy indeksy** (`…090000:69-74`, `20261217121000:9-10`). Żaden nie dotyczy kolumn, po których panel filtruje.
- **Trzy polityki RLS** na `submissions`: `anon_insert_submissions` (INSERT, `anon`), `admin_select_submissions` (SELECT, `authenticated`), `admin_update_submissions` (UPDATE, `authenticated`) — `…090000:81-97`. **Zero polityk DELETE** dla którejkolwiek roli (`…090000:99`).
- **Jeden wyzwalacz**: `submissions_daily_limit`, `before insert` (`20261217122000:35-39`). **Brak wyzwalacza `BEFORE UPDATE`** — zmiana wiersza nie przechodzi przez żaden hook. Brak kolumny `updated_at`.

### 3. Granica prywatności — gdzie dokładnie przebiega

Funkcja bariery (`supabase/migrations/20261217121000_submission_access_token.sql:19-29`) zwraca dokładnie cztery kolumny: `status`, `created_at`, `category_id`, `is_urgent`. Celowo nie zwraca `message`, `email`, `full_name` (komentarz `:12-18`).

PRD chroni **treść zgłoszenia parafianina**, nie notatkę księdza:

- `context/foundation/prd.md:36` — „Treść prywatnej wiadomości parafianina nie jest widoczna dla nikogo poza księdzem."
- `context/foundation/prd.md:92` — to samo, z dopiskiem „na żadnym etapie procesu".
- `context/foundation/prd.md:73` — rozstrzygnięcie sokratejskie przy FR-006: „link może pokazywać tylko status, nie treść zgłoszenia".

O notatce płynącej w drugą stronę — od księdza do parafianina — PRD milczy. To potwierdza, że niewiadoma z roadmapy jest faktycznie nowa, a nie przeoczona.

**Trzy opublikowane obietnice**, które wariant „notatka widoczna" musiałby przepisać. To są teksty widoczne dla parafian, nie dokumenty wewnętrzne:

- `src/pages/zgloszenie/status/[token].astro:96-97` — „Ze względu na prywatność ta strona nigdy nie pokazuje treści Twojej wiadomości — widzi ją wyłącznie ksiądz."
- `src/pages/prywatnosc.astro:17-18` — „Prywatny link do sprawdzania statusu pokazuje **wyłącznie etap sprawy, jej rodzaj i datę**; nigdy treści." To wyliczenie zamknięte; notatka byłaby czwartą pozycją.
- `src/components/PrivacyNotice.astro:18` — „Treść Twojego zgłoszenia widzi wyłącznie ksiądz."

### 4. Walidacja tekstu — co projekt już robi

Schemat zgłoszenia (`src/pages/api/submissions.ts:15-30`) stosuje `.trim()` i limit długości do każdego pola tekstowego: 120 dla `full_name` (`:22`), 5000 dla `message` (`:25-28`). Konwencja `.nullish()` zamiast `.optional()` ma własne uzasadnienie w komentarzu (`:20-21`) i w lekcji L-02.

**Filtr wulgaryzmów stosowany jest w jednym jedynym miejscu** — `src/pages/api/submissions.ts:65`, wyłącznie do `message` parafianina. Grep po całym `src/` nie znajduje innego wywołania `containsProfanity` poza importem (`:5`) i testami.

Kod daje wyraźną wskazówkę, że notatka księdza **nie** powinna przejść tego filtru, choć nie rozstrzyga tego wprost:

- uzasadnienie filtru jest jawnie oparte na odbiorcy, nie na typie pola — `submissions.ts:63-64`: „treść obraźliwa nie dostaje kodu weryfikacyjnego (…) ksiądz nie ma powodu tego oglądać". Notatka ma tego samego autora i czytelnika, więc uzasadnienie się nie przenosi;
- PRD lokalizuje regułę do „treści wiadomości wpisanej przez parafianina" (`prd.md:96-98`);
- `ROOTS` zawiera `debil`, `idiot`, `kretyn` (`src/lib/profanity.ts:28-30`), więc notatka cytująca słowa parafianina („sąsiad nazwał go kretynem") zostałaby zablokowana — a komentarz `profanity.ts:9-11` ostrzega, że fałszywe odrzucenie sprawy duszpasterskiej jest gorsze niż przepuszczenie wulgaryzmu;
- precedens: `full_name`, jedyne inne pole tekstowe, dostaje wyłącznie `.trim()` + `.max(N)` (`submissions.ts:22`).

### 5. Wzorzec dodawania kolumny — dwa precedensy

`grep "alter table"` daje dokładnie dwa trafienia: `20261217121000:6` i `20261217160000:10`.

| Element | Werdykt | Źródło |
|---|---|---|
| Nagłówek `-- S-NN (FR-NNN): <po co>` | zawsze | `20261217121000:1`, `20261217160000:1` |
| Uzasadnienie decyzji w komentarzu | zawsze | `20261217121000:3-5`, `20261217160000:7-9` |
| `add column if not exists` | zawsze | oba |
| `default` | tylko przy `not null` | `access_token` ma, `confirmation_code` nie ma |
| Indeks | tylko przy unikalności | tylko `access_token` (`20261217121000:9-10`) |
| Zmiana polityk / grantów | **nigdy** | żaden precedens nie ruszył polityk `submissions` |
| Nowa funkcja `SECURITY DEFINER` | tylko gdy `anon` musi dotknąć kolumny | trzy precedensy |

Żadna migracja nie dodaje `comment on column`, nie zakłada `check` na kolumnie dodawanej po fakcie ani nie ma rollbacku.

### 6. Trzy miejsca ręcznej synchronizacji

Klient Supabase powstaje bez typu `Database` (`src/lib/supabase.ts:9`), więc jego odpowiedź jest `any` i TypeScript nie wychwyci rozjazdu. Nowa kolumna wymaga ręcznej aktualizacji w trzech miejscach:

1. `SUBMISSION_COLUMNS` — `src/pages/dashboard.astro:32`
2. `SubmissionListItem` — `src/pages/dashboard.astro:34-37`
3. `Submission` — `src/types.ts:12-22`

Plus czwarte miejsce dla samego wyświetlenia: w `<li>` renderowany jest dziś wyłącznie `submission.message` (`dashboard.astro:286`).

Ostrzeżenie jest już zapisane w kodzie (`dashboard.astro:29-31`) i w raporcie przeglądu (`context/changes/priest-sorts-and-filters/reviews/impl-review.md:65`).

## Code References

- `src/pages/dashboard.astro:288-300` — formularz „Oznacz jako obsłużone"; miejsce na `<textarea>`
- `src/pages/dashboard.astro:32`, `:34-37` — lista kolumn i typ, synchronizowane ręcznie
- `src/pages/dashboard.astro:286` — renderowanie treści zgłoszenia; miejsce na wyświetlenie notatki
- `src/pages/api/submissions/handle.ts:12-14` — schemat zod do rozszerzenia
- `src/pages/api/submissions/handle.ts:44`, `:55` — parsowanie i zapis
- `src/pages/api/submissions/handle.ts:57-61` — brak sprawdzenia liczby zmienionych wierszy
- `src/types.ts:12-22` — typ `Submission`
- `src/types.ts:30-39` — `SubmissionStatusView`, lustrzany wobec bariery prywatności
- `supabase/migrations/20261217090000_create_submissions.sql:81-97` — trzy polityki RLS
- `supabase/migrations/20261217101500_grant_table_privileges.sql:16` — `grant` tabelowy, nie kolumnowy
- `supabase/migrations/20261217121000_submission_access_token.sql:19-29` — funkcja bariery prywatności
- `supabase/migrations/20261217121000_submission_access_token.sql:6-7` — wzorzec `add column` z `default`
- `supabase/migrations/20261217160000_confirmation_code.sql:10-12` — wzorzec `add column` bez `default`
- `src/pages/api/submissions.ts:15-30` — schemat zod zgłoszenia; limity 120 i 5000
- `src/pages/api/submissions.ts:65` — jedyne wywołanie `containsProfanity` w produkcyjnym kodzie
- `src/lib/profanity.ts:9-11` — uzasadnienie zachowawczości filtru

## Architecture Insights

- **RLS rozstrzyga wiersze, GRANT rozstrzyga dostęp do tabeli.** Reguła spisana po incydencie `42501` (`20261217101500:3-9`): Supabase nadaje uprawnienia automatycznie tabelom tworzonym przez rolę `postgres`, a migracja z `supabase db push` działa inną rolą.
- **RLS nie zna pojęcia kolumny.** Konsekwencja praktyczna: konto z `parish_admins` może dziś przez PostgREST nadpisać dowolną kolumnę, w tym `message` i `access_token`. Powstrzymuje to wyłącznie fakt, że `handle.ts:55` wysyła sztywny payload — ograniczenie żyje w kodzie aplikacji, nie w bazie.
- **Uprawnienia płyną z listy `parish_admins`, nie z roli `authenticated`.** Uzasadnienie: publiczna rejestracja jest osiągalna, więc polityka oparta na samym `authenticated` pozwoliłaby dowolnej osobie odczytać wszystkie zgłoszenia (`20261217090000_create_submissions.sql:12-16`).
- **Każda funkcja `SECURITY DEFINER` dostaje `set search_path = public` plus parę `revoke execute ... from public` i jawny `grant execute`.** Trzy precedensy, bez wyjątku.
- **Migracji zastosowanej na produkcji się nie poprawia — dopisuje się następną.** Potwierdzone trzykrotnie, m.in. `20261221110000_mark_test_submissions.sql:11-13`.

## Historical Context (from prior changes)

`context/archive/` zawiera wyłącznie `README.md` — wycinki M-1 nigdy nie były archiwizowane. Jedynym źródłem uzasadnień dla S-04/S-05/S-06 z M-1 są komunikaty commitów i komentarze nagłówkowe migracji.

- `context/foundation/roadmap.md:116-117` — jawna, nierozstrzygnięta niewiadoma S-02: widoczność notatki pod linkiem statusu. Owner: user. Block: no.
- `context/foundation/roadmap.md:118` — granica zakresu: „notatka to pole tekstowe przy zamykaniu, nie historia zmian ani wątek korespondencji".
- `context/changes/priest-sorts-and-filters/plan.md:149` oraz `:256` (kryterium 1.12) — twarde zobowiązanie: akcja zamykania sprawy musi wracać na tę samą zawężoną listę. Formularz notatki **musi przenieść pole `filters` dalej**.
- `context/changes/priest-sorts-and-filters/reviews/impl-review.md:65` — rozjazd `SUBMISSION_COLUMNS` z typem nie zostanie wychwycony przez TypeScript.
- `context/changes/priest-sorts-and-filters/reviews/impl-review.md:120` — przy tej skali nie należy dodawać indeksów na kolumny panelu.
- `context/foundation/lessons.md:45-55` (**L-02**) — stosuje się bezpośrednio: notatka to nowe, opcjonalne pole w `FormData`. `.nullish()`, nie `.optional()`. Pusty `<textarea>` daje `""`, nie `null`.
- `context/foundation/lessons.md:59-67` (**L-03**) — stosuje się warunkowo: jeśli weryfikacja ręczna wymaga nowych danych testowych, prefiks `[DANE TESTOWE]` i migracja sprzątająca w tym samym commicie.
- `context/foundation/lessons.md:7-41` (**L-01**) — stosuje się wyłącznie jako bramka weryfikacji (`@emnapi` w lockfile). S-02 nie dokłada zależności npm.

## Related Research

Brak wcześniejszych dokumentów `research.md` w repozytorium — `context/changes/priest-sorts-and-filters/` zawiera `plan.md`, `plan-brief.md` i dwa raporty przeglądu, bez badania. To pierwszy artefakt badawczy w tym projekcie.

## Open Questions

Wszystkie wymagają decyzji użytkownika; żadna nie blokuje rozpoczęcia planowania poza pierwszą.

1. **Czy notatka jest widoczna dla parafianina pod linkiem statusu?** Jedyna niewiadoma zapisana w roadmapie (`roadmap.md:117`). „Nie" to zero zmian po stronie bariery. „Tak" oznacza `drop function` + `create` dla `submission_status`, rozszerzenie `SubmissionStatusView` i przepisanie trzech opublikowanych obietnic prywatności (§3).
2. **Czy notatka jest wymagana, czy opcjonalna?** FR-012 mówi „może dodać" (`prd.md:86`), co sugeruje opcjonalną, ale nigdzie tego nie dopisano. Rozstrzyga też, czy pusty `<textarea>` zapisuje `null` czy `""`.
3. **Co znaczy „krótka"** (`prd.md:86`, `roadmap.md:110`) — limit znaków i gdzie egzekwowany: `check` w bazie, zod, czy `maxlength` w HTML. Precedensy w kodzie to 120 i 5000; żadna migracja nie zakłada `check` na kolumnie dodawanej po fakcie.
4. **Czy notatkę da się dopisać lub poprawić po zamknięciu sprawy?** Formularz znika przy `status === "handled"` (`dashboard.astro:288`), więc bez zmiany warunku notatka jest jednorazowa. Edycja po fakcie ociera się o granicę „nie historia zmian" (`roadmap.md:118`).
5. **Czy filtr wulgaryzmów ma objąć notatkę?** Dowody z kodu przechylają na „nie" (§4), ale żaden dokument nie mówi tego wprost.
6. **Czy S-02 zasiewa nowe dane testowe**, czy weryfikacja jedzie na wierszach `[DANE TESTOWE]`, które nadal leżą w produkcyjnej bazie — i czy przy okazji wykonać wreszcie `delete` z komentarza `20261221110000:18-19`.
