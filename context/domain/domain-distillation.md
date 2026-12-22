---
artifact: domain-distillation
created: 2026-12-22
repo_root: C:\NODE\szkolenie_10xdevs\10xDevs
code_scope: . (całe repozytorium)
head: 59a4b3f
dirty: context/domain/ (nieśledzone wyniki tego uruchomienia)
documents: 2 requirements, 30 narrative (12 read), 5 reference, 9 engineering
previous: none
evidence: context/domain/evidence/
glossary: context/domain/glossary.md
---

# Destylacja domeny: Strona Parafii

## Summary

Domeną tego produktu jest **jedno zdarzenie: parafianin przekazuje księdzu prywatną sprawę,
nie stając przed nim osobiście**. Wszystko inne — panel, filtry, notatka, kanał e-mail,
logowanie — obsługuje to jedno zdarzenie albo chroni jego treść. Rdzeniem (Core) są dwie
poddomeny: **Zgłoszenie i jego potwierdzenie** oraz **Bariera prywatności treści**; ta druga
jest Core, bo bez niej produkt nie ma prawa istnieć, a nie dlatego, że jest trudna.
Z dwudziestu terminów Core i Supporting **cztery nie mają w kodzie żadnej nazwy**:
„parafianin", „parafia", „źródło" i „powiadomienie o sprawie pilnej" — przy czym tylko
pierwsze dwa są naprawdę nieobecne, trzecie jest zrealizowane bez nazwy, a czwarte zostało
świadomie wycofane. Najmocniejsza rozbieżność: PRD mówi, że **„zgłoszenie nie trafia do
systemu bez poprawnie wpisanego kodu weryfikacyjnego"** (`prd.md:48`), a kod wstawia wiersz
z pełną treścią natychmiast przy `POST /api/submissions` — co było świadomą decyzją
(F-03 `dropped`, `roadmap.md:175-176`), ale zdanie w kanonie zostało nietknięte.
Pozycją **#1** nie jest jednak ta rozbieżność, tylko **brak jakiejkolwiek reguły domknięcia
w czasie dla zgłoszeń niepotwierdzonych** (R-32): od wdrożenia F-02 te wiersze są
niewidoczne dla jedynego człowieka, który zagląda do panelu, nikt ich nie kasuje, trzymają
pełną treść prywatnej sprawy i zajmują limit dobowy parafianina.

Rozbieżności według strony naprawy: **2 × code, 2 × docs, 4 × decision**. Otwartych
pytań: **8**, z tego 6 należy do właściciela produktu, 2 do operatora infrastruktury.

## Ubiquitous language

| id | termin | rodzaj | definicja (cytat ze źródła) | źródło | w kodzie (`path:line`) lub **brak w kodzie** | inne nazwy w kodzie |
|---|---|---|---|---|---|---|
| T-01 | **Zgłoszenie** | encja | brak definicji wprost; konstytuowane przez FR-002: „email wymagany, imię i nazwisko opcjonalne, rodzaj sprawy z listy, treść wiadomości, opcjonalne oznaczenie «pilne»" | `prd.md:58` | `supabase/migrations/20261217090000_create_submissions.sql:51` (`public.submissions`); `src/types.ts:12` (`interface Submission`) | `submission`, `message` (kolumna treści), „sprawa", „wiadomość" w UI |
| T-02 | **Parafianin** | rola | „członek jednej, konkretnej parafii, który chce przekazać księdzu prywatną sprawę bez konieczności czekania w kolejce" | `prd.md:22` | **brak w kodzie** — przeszukano `src/`, `supabase/migrations/`, `src/types.ts`: ani typu, ani tabeli, ani identyfikatora; istnieje wyłącznie jako rola bazy `anon` i jako słowo w prozie i na ekranie | `anon` (rola), „Twoje zgłoszenie" (druga osoba) |
| T-03 | **Ksiądz** | rola | „osobne logowanie do panelu, w którym widzi wszystkie zgłoszenia od parafian i może oznaczać je jako obsłużone" | `prd.md:108` | `…20261217090000…:23` (`public.parish_admins`), `:38` (`is_parish_admin()`) | `parish_admin`, `isAdmin` (`src/pages/dashboard.astro:49`), „administrator" |
| T-04 | **Parafia** | encja (jednoegzemplarzowa) | „system obsługuje jedną, konkretną parafię i jednego księdza, nie platformę wieloparafialną" | `prd.md:114` | **brak w kodzie** — nie ma kolumny `parish_id` nigdzie; przeszukano wszystkie 20 migracji i `src/types.ts`. Słowo żyje tylko jako przedrostek nazw i tytuł strony | `parish_admins`, `--color-parafia-*`, nadawca e-maila `"Parafia"` |
| T-05 | **Rodzaj sprawy** | wartość (słownik zamknięty) | „Parafianin musi wybrać rodzaj sprawy z listy kategorii"; 4 grupy / 16 podkategorii | `prd.md:50`, `:61-65` | `src/lib/categories.ts:21` (`CATEGORY_GROUPS`), `:91` (`CATEGORY_IDS`); kolumna `category_id` `…20261217090000…:58` | „kategoria", „Rodzaj sprawy" (UI), parametr `category` |
| T-06 | **Kod weryfikacyjny** | wartość | „Parafianin może wpisać kod weryfikacyjny na stronie, aby potwierdzić i faktycznie wysłać zgłoszenie" | `prd.md:68` | `supabase/migrations/20261217160000_confirmation_code.sql:11` (`confirmation_code`), `:12` (`code_expires_at`) | „kod z e-maila", `generateCode()`, `CODE_TTL_MINUTES` |
| T-07 | **Link do statusu** | wartość | „unikalny link dostępowy / token, dzięki któremu może wrócić i sprawdzić status swojego zgłoszenia — bez zakładania konta ani hasła" | `prd.md:107` | `supabase/migrations/20261217121000_submission_access_token.sql:7` (`access_token`), `:19` (`submission_status()`) | „Twój prywatny link", `token` w trasie |
| T-08 | **Status zgłoszenia** | stan | brak definicji wprost; PRD mówi tylko „link do sprawdzania jego statusu" | `prd.md:28` | `…20261217090000…:62` (kolumna `status` + `submissions_status_check`); `src/types.ts:9` (`SubmissionStatus`) | „Etap sprawy" (`src/pages/dashboard.astro:184`) |
| T-09 | **„Pilne"** | znacznik | „opcjonalne oznaczenie «pilne»" | `prd.md:58` | `…20261217090000…:60` (`is_urgent`) | „Pilność", „Tylko pilne", „Pilne najpierw", parametr `urgent` |
| T-10 | **Obsłużone** | stan | „Ksiądz może oznaczyć zgłoszenie jako obsłużone" | `prd.md:81` | `…20261217090000…:63` (`'handled'`); przejście `src/pages/api/submissions/handle.ts:90` | „Oznacz jako obsłużone", `action=handle`, `closing` |
| T-11 | **Notatka** | wartość | „Ksiądz może dodać krótką notatkę do zgłoszenia przy oznaczaniu go jako obsłużone" | `prd.md:86` | `supabase/migrations/20261221130000_handling_note.sql:20` (`handling_note`) | „Notatka księdza", „Co zrobiłeś ze sprawą?", `normalizeHandlingNote` |
| T-12 | **Panel** | widok | „Ksiądz może przeglądać listę wszystkich zgłoszeń w panelu" | `prd.md:79` | `src/pages/dashboard.astro`; trasa chroniona `src/middleware.ts:5` | „Panel księdza", `/dashboard` |
| T-13 | **Limit dobowy** | polityka | „System ogranicza liczbę zgłoszeń z tego samego źródła do maksymalnie 3 dziennie" | `prd.md:70` | `supabase/migrations/20261217122000_daily_submission_limit.sql:12` (`enforce_daily_submission_limit()`), wyzwalacz `:37` | `daily_submission_limit_reached`, `toLimitDobowy`, `submission_daily_limit` |
| T-14 | **Źródło** | miara | „dokładny mechanizm identyfikacji źródła to decyzja techniczna na później" | `prd.md:71` | **brak w kodzie jako pojęcie** — zrealizowane bez nazwy: `…20261217122000…:23` porównuje `new.email`. Przeszukano `src/` i migracje: żadnego identyfikatora `source` / `zrodlo` | `email` (ta sama kolumna co tożsamość nadawcy) |
| T-15 | **Wulgaryzmy** | polityka | „System sprawdza treść zgłoszenia pod kątem wulgaryzmów i treści obraźliwych przed dopuszczeniem go do wysyłki" | `prd.md:97` | `src/lib/profanity.ts:49` (`containsProfanity`), wywołanie `src/pages/api/submissions.ts:95` | „treść obraźliwa", `rejectionEmail()`, `/zgloszenie/odrzucone` |
| T-16 | **Powiadomienie o sprawie pilnej** | zdarzenie — **WYCOFANE** | „System wysyła księdzu powiadomienie e-mail, gdy zgłoszenie jest oznaczone jako «pilne»" | `prd.md:83` (FR-010); wycofanie `roadmap.md:53`, `:133-135` | **brak w kodzie** — przeszukano `src/`, `supabase/`, `scripts/` wzorcami `is_urgent|urgent` i `powiadomi`: wszystkie użycia `is_urgent` to zapis, plakietka, filtr i sortowanie | — |
| T-17 | **Oczekuje na potwierdzenie** | stan | wyprowadzone z `prd.md:66` („System wysyła (…) kod weryfikacyjny po kliknięciu «wyślij»") | `prd.md:66` | `…20261217090000…:61` (`default 'pending_confirmation'`) | „Czeka na potwierdzenie" (u parafianina) vs „Oczekuje na potwierdzenie" (w panelu) |
| T-18 | **Potwierdzone** | stan | „zgłoszenie trafia do panelu księdza" | `prd.md:45` | `supabase/migrations/20261217160000_confirmation_code.sql:50` (`status = 'submitted'`) | **trzy etykiety tego samego stanu:** `submitted` / „Nowe" / „U księdza" |
| T-19 | **Odrzucone jako obraźliwe** | koniec drogi | „zgłoszenie zostaje odrzucone jako obraźliwe (…) dostaje e-mail informujący, że zgłoszenie jest obraźliwe i nie zostanie wysłane" | `prd.md:101`, `:103` | `src/pages/api/submissions.ts:95-106` (`return` przed `insert`), `src/pages/zgloszenie/odrzucone.astro`, `src/lib/email.ts:212` (`rejectionEmail()`) | „Zgłoszenie nie zostało wysłane"; **nie ma dla tego wartości w `status`**, bo wiersz nie powstaje — nie dopisuj jej bez decyzji produktowej |
| T-20 | **Bariera prywatności treści** | polityka | „Treść prywatnego zgłoszenia parafianina nie jest widoczna dla nikogo poza księdzem, **na żadnym etapie procesu**" | `prd.md:92` | brak polityki SELECT dla `anon` (`…20261217090000…:85-86`), sygnatura `submission_status` (`…20261217121000…:20`), `src/lib/logging.ts:41` (`ZAKAZANE_KLUCZE`) | „Kto widzi treść Twojego zgłoszenia" (`src/pages/prywatnosc.astro:14`) |

**Liczby.** W dowodach: 20 terminów w `1-docs-language.md` + 13 konceptów w `2-code-language.md`.
W tabeli: **20** (Core i Supporting w komplecie). Terminy Generic i peryferyjne policzone, nie
wymienione: **6** — logowanie i sesja księdza, reset hasła, kanał e-mail transakcyjny,
ciasteczka i zgoda, obserwowalność i log, konfiguracja środowiska. Terminy tezowe
(„godziny przyjęć parafian", „kancelaria", „skrzynka spraw") wymienione w dowodach, nie liczone.

**Brak w kodzie według rodzaju:** encje 2 (T-02, T-04), miary 1 (T-14), zdarzenia 1 (T-16).
Stany: 0 brakujących, ale **1 stan bez reprezentacji** (T-19 — koniec drogi bez wartości w `status`).

### Koncepty istniejące tylko w kodzie

- **Stan filtrów panelu** jako byt bez magazynu — żyje w adresie URL i w ukrytym polu
  `name="filters"` (`src/lib/submission-filters.ts:5-6`, `src/pages/dashboard.astro:354`).
  *searched in docs* — FR-011 mówi o filtrowaniu, ale nie o przenoszeniu stanu.
- **Dane testowe jako rozpoznawalna klasa wierszy** — bez kolumny, przez konwencję adresu
  `%@test.parafia.example` i prefiks `'[DANE TESTOWE] '`
  (`supabase/migrations/20261221110000_mark_test_submissions.sql:22-23`).
  *searched in docs* — opisane w `lessons.md:65` (L-03).
- **Obszar logu (`LogArea`)** — `src/lib/logging.ts:23`: `"submission"`, `"confirm"`,
  `"status"`, `"dashboard"`, `"auth"`, `"email"`, `"config"`, `"handle"`. *searched in docs* —
  zgodne z podziałem w `context/changes/observability-logging/plan.md`.
- **Przyczyna awarii kanału (`EmailFailureReason`)** — `src/lib/email.ts:22-24`:
  `"not_configured"`, `"send_failed"`, `"network_error"`. *searched in docs* — nazwane
  w `email-failure-visibility/plan-brief.md`.
- **Parametr `potwierdzone=1`** — ustawiany przez `src/pages/api/submissions/confirm.ts:89`,
  nieczytany przez żadną stronę; istnieje wyłącznie jako kontrakt trzech testów e2e.
  *not in the docs sample*.
- **`configStatuses`** — `src/lib/config-status.ts:15-27`, baner braku konfiguracji.
  *not in the docs sample*.

## Multiple meanings and context boundaries

| id | słowo | znaczenie A (kontekst, źródło) | znaczenie B (kontekst, źródło) | proponowane nazwy |
|---|---|---|---|---|
| B-01 | `status` | **Zgłoszenie** — stan cyklu życia sprawy (`…20261217090000…:62`, parametr filtru `src/lib/submission-filters.ts:30`) | **Platforma** — kod odpowiedzi HTTP (`src/pages/dashboard.astro:103`, `src/lib/logging.ts:91` `status_code`). Trzecie, poza kodem: status artefaktu planistycznego `done \| dropped` (`roadmap.md:46-54`) | `submission_status` / `http_status`; w UI jedna nazwa zamiast „Etap sprawy" i „Status" |
| B-02 | `code` / „kod" | **Potwierdzenie** — sześciocyfrowy kod z e-maila (`src/pages/api/submissions/confirm.ts:17`) | **Prezentacja błędów** — kod komunikatu w adresie (`FormErrorCode`, `src/lib/form-errors.ts:86`) oraz **Dostęp księdza** — jednorazowy kod OAuth Supabase (`src/middleware.ts:16`). Wszystkie trzy jadą query stringiem | `confirmation_code` / `form_error_code` / `auth_code` |
| B-03 | `email` | **Zgłoszenie** — adres parafianina: tożsamość nadawcy (`…20261217090000…:55`) i klucz limitu dobowego (`…20261217122000…:23`) | **Dostęp księdza** — login do panelu (`src/pages/api/auth/signin.ts:7`); dodatkowo **Kanał** — nazwa obszaru logu i statusu konfiguracji (`src/lib/logging.ts:23`) | `parishioner_email` / `admin_login` / `email_channel` |
| B-04 | „zgłoszenie" | **Zgłoszenie** — encja systemu (`prd.md:58`) | **Świat parafii** — akt w rzeczywistości: „Zgłoszenie chrztu dziecka", „zgłoszenie zgonu" (`prd.md:63`); **Obserwowalność** — raport od użytkownika o usterce (`lessons.md:89`) | zostawić „zgłoszenie" dla encji; w kategoriach mówić „chrzest dziecka", w obserwowalności „raport od użytkownika" |
| B-05 | `handle` | **Obsługa sprawy** — czasownik, trasa `/api/submissions/handle` | **Zgłoszenie** — przymiotnik stanu `'handled'` (`…20261217090000…:63`) | `close_submission` dla czynności, `handled` zostaje stanem |
| B-06 | „źródło" | **Dokument** — celowo nierozstrzygnięte (`prd.md:71`) | **Kod** — znormalizowany adres e-mail (`…20261217122000…:23`); w wycofanej regule pilności „źródłem" byłby parafianin, a odbiorcą ksiądz (`urgent-notification-throttled/change.md:22`) | nazwać wprost `rate_limit_key` i zapisać wybór w PRD |

Granice kontekstów, które z tego wynikają: **Zgłoszenie** (sprawa parafianina), **Dostęp
księdza** (konto, sesja, reset hasła), **Platforma i obserwowalność** (HTTP, logi, konfiguracja),
**Świat parafii** (słownik rodzajów spraw). B-01, B-02 i B-03 przechodzą dokładnie przez te granice.

## Subdomains

| poddomena | klasa | koncepty | dlaczego |
|---|---|---|---|
| **Zgłoszenie i jego potwierdzenie** | **Core** | T-01, T-06, T-07, T-08, T-17, T-18, T-19 | „Pełny przepływ działa: parafianin wysyła zgłoszenie (…), potwierdza je kodem wysłanym e-mailem, zgłoszenie trafia do systemu" (`prd.md:28`) — to całe główne kryterium sukcesu |
| **Bariera prywatności treści** | **Core** | T-20, T-11 (widoczność notatki) | „Treść prywatnej wiadomości parafianina nie jest widoczna dla nikogo poza księdzem" (`prd.md:36`) — bariera ochronna; dwa z siedmiu wycinków M-2 dotyczyły wyłącznie jej |
| **Skrzynka księdza** | Supporting | T-03, T-10, T-11, T-12 | „Ksiądz loguje się do panelu, widzi zgłoszenie (…) i może oznaczyć je jako obsłużone" (`prd.md:28`) — potrzebne i specyficzne dla tego produktu, ale odbiorca jest jednoosobowy i awaria nie blokuje wysyłania |
| **Słownik rodzajów spraw** | Supporting | T-05 | `prd.md:61-65` — cztery grupy i szesnaście podkategorii to realna wiedza parafialna („konfesjonał", „protokół przedślubny", „zapowiedzi", „świadkowie bierzmowania", `src/lib/categories.ts:26-85`); nie da się tego kupić ani wygenerować |
| **Ochrona przed nadużyciem** | Supporting | T-13, T-14, T-15, T-09 | `prd.md:70`, `:97` — reguły specyficzne dla tego produktu („Fałszywe odrzucenie prawdziwej sprawy duszpasterskiej (…) jest znacznie gorsze niż przepuszczenie jednego wulgaryzmu", `src/lib/profanity.ts:9-11`) |
| **Dostęp księdza** | Generic | logowanie, rejestracja, wylogowanie, reset hasła, sesja | Rozwiązane tak samo wszędzie; dostarcza je Supabase GoTrue. Jedyny element niegeneryczny — uprawnienie z listy `parish_admins`, a nie z roli `authenticated` — należy do bariery prywatności |
| **Kanał e-mail transakcyjny** | Generic | dostarczenie kodu, e-mail o odrzuceniu | Dostawca (Brevo) przez HTTP API; PRD nie stawia żadnego wymagania na sam kanał poza tym, że ma dowieźć kod |
| **Platforma i obserwowalność** | Generic | log, kody 503, strona błędu, konfiguracja | Nie ma użytkownika w domenie; `lessons.md:91-96` opisuje to jako regułę inżynierską, nie produktową |

## Invariants and policies

Identyfikatory `R-01`…`R-23` są przeniesione **jeden do jednego** z tabeli reguł w
`context/domain/evidence/1-docs-language.md`, żeby dało się czytać oba pliki obok siebie.
`R-24` i dalsze to reguły, których żaden dokument nie zapisał.

### Kandydat: Zgłoszenie (agregat)

| id | inwariant (cytat) | źródło | status | pilnowane w | luka |
|---|---|---|---|---|---|
| R-01 | „Zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu weryfikacyjnego z e-maila." | `prd.md:48` | **contradicted** | `src/pages/api/submissions.ts:115-124` wstawia wiersz z pełną treścią **przed** potwierdzeniem; od tego momentu chroni go wyłącznie polityka RLS (`…20261222110000…:33-35`) | decyzja świadoma (F-03 `dropped`), ale zdanie w kanonie nietknięte → D-01 |
| R-02 | „Pole email jest wymagane; imię i nazwisko są opcjonalne." | `prd.md:49` | **enforced** | hard (data): `…20261217090000…:54,55,64`; hard (app): `src/pages/api/submissions.ts:19-25` | — |
| R-03 | „Parafianin musi wybrać rodzaj sprawy z listy kategorii." | `prd.md:50` | **declared** | soft (app): `src/pages/api/submissions.ts:26` (`z.enum(CATEGORY_IDS)`) | `category_id` to zwykły `text not null` (`…20261217090000…:57`) — bez `check`, bez klucza obcego, bez słownika w bazie |
| R-06 | „Kod weryfikacyjny (…) traci ważność po ograniczonym czasie i nie może zostać użyty bezterminowo." | `prd.md:91` | **declared** | hard (data) przy sprawdzaniu: `…20261217160000…:39-41` (`null` → `'expired'`, fail closed) | wartość 30 minut stoi wyłącznie w TS (`src/pages/api/submissions.ts:14`); `code_expires_at` jest nullable, bez `default` i bez `check` (`…20261217160000…:10-12`) |
| R-16 | „Zgłoszenie bez potwierdzenia nie jest dla księdza osiągalne żadną ścieżką w aplikacji" + „Próba zamknięcia niepotwierdzonej sprawy nie zmienia statusu i nie udaje powodzenia." | `unconfirmed-stays-private/plan-brief.md:59,61` | **enforced** | hard (data): `…20261222110000…:33-35` (SELECT) i `:40-43` (UPDATE); hard (app): wykrycie `changedNothing` i log `update_changed_nothing` (`src/pages/api/submissions/handle.ts:102,116-130`) | — |
| R-25 | *(code-only)* nowe zgłoszenie zawsze startuje jako `pending_confirmation` | — | **undocumented** | hard (data): `default` kolumny `…20261217090000…:61` + `with check (status = 'pending_confirmation')` w obu politykach INSERT (`:82-83`, `20261221170000:38-39`) | dwie migracje same ją łamią rolą uprzywilejowaną → R-19 |
| R-26 | *(code-only)* kod potwierdzający jest jednorazowy | — | **declared** | hard (data): `…20261217160000…:50-52` zeruje `confirmation_code` i `code_expires_at` | `select … into` w `:29` nie bierze blokady `for update` — dwa równoległe potwierdzenia tego samego tokena mogą oba przejść bramkę `:35-37`; jednorazowość opiera się na szybkości, nie na blokadzie |
| R-32 | *(brak reguły w jakimkolwiek dokumencie)* niepotwierdzone zgłoszenie ma kiedyś przestać istnieć | — | **ignored** | nic — przeszukano `wrangler.jsonc` (`cron`, `trigger`, `queue`, `scheduled`), `supabase/migrations/*.sql` (`pg_cron`, `cron.schedule`), `.github/workflows/*.yml` (`schedule`), `src/**`, `scripts/*.mjs` (`setInterval`): **zero trafień** | wiersze żyją bezterminowo z pełną treścią, są niewidoczne dla księdza od F-02 (`…20261222110000…:35`) i zajmują limit dobowy (`…20261217122000…:21-24`, liczy bez filtru po statusie) |

### Kandydat: Źródło zgłoszeń (agregat ukryty — brak typu)

| id | inwariant (cytat) | źródło | status | pilnowane w | luka |
|---|---|---|---|---|---|
| R-05 | „System ogranicza liczbę zgłoszeń z tego samego źródła do maksymalnie 3 dziennie." | `prd.md:70` | **enforced** | hard (data): wyzwalacz `submissions_daily_limit` `before insert` (`…20261217122000…:12-39`), `raise exception … errcode 'P0001'` | trzy: (a) `where email = new.email` bez `lower()` (`:23`) — tylko dyscyplina `src/pages/api/submissions.ts:91` sprowadza adresy do jednej postaci; (b) `count` bez blokady → przy czterech równoczesnych żądaniach limit może zostać przekroczony; (c) „źródło" nigdy nie zdefiniowane biznesowo → Q-02 |
| R-30 | *(brak reguły w dokumentach)* liczba prób wpisania kodu jest ograniczona | luka odnotowana w `test-plan.md:189` | **undocumented** | nic — `confirm_submission` (`…20261217160000…:43-45`) odrzuca zły kod, ale nie liczy prób; brak kolumny licznika i brak blokady | wymaga znajomości `access_token` (UUID), więc przestrzeń ataku jest wąska, ale sześciocyfrowy kod bez licznika to milion prób bez żadnego kosztu |

### Kandydat: Bariera prywatności (polityka produktowa)

| id | inwariant (cytat) | źródło | status | pilnowane w | luka |
|---|---|---|---|---|---|
| R-04 | „Treść prywatnego zgłoszenia parafianina nie jest widoczna dla nikogo poza księdzem, **na żadnym etapie procesu**." | `prd.md:92` | **enforced** | hard (data): brak polityki SELECT dla `anon` + `grant insert` bez `select` (`…20261217090000…:85-86`, `20261217101500:15`); `admin_select_submissions` wymaga `is_parish_admin()` (`…20261222110000…:33-35`) | zakres kolumn pobieranych w panelu to wybór zapytania (`src/pages/dashboard.astro:38`), nie grant kolumnowy — w repo nie ma żadnego grantu na kolumny; każde przyszłe zapytanie rolą administratora może dobrać `access_token` |
| R-08 | „link może pokazywać tylko status, nie treść zgłoszenia" | `prd.md:73` | **enforced** | hard (data): sygnatura `submission_status` zwraca wyłącznie `status, created_at, category_id, is_urgent` (`…20261217121000…:20,26-28`) — `message`, `email` i `full_name` nie są w wyniku | — |
| R-14 | „Do logu nigdy nie trafia treść zgłoszenia, notatka księdza ani adres e-mail parafianina." | `observability-logging/change.md:26` | **enforced** | hard (app), jedno miejsce: `src/lib/logging.ts:41-65` (`ZAKAZANE_KLUCZE`), `:107` (`sanitizeContext`), `:164-176` (`errorFields` nie przepisuje `details`/`hint`); typ `LogContext` (`:31`) nie przyjmuje obiektów | pilnuje tego wyłącznie warstwa aplikacji — log platformy przyjąłby wszystko, gdyby ktoś wywołał `console.*` poza modułem; `eslint.config.js` ma wyjątek `no-console` tylko dla tego pliku |
| R-15 | Notatka jest „widoczna wyłącznie w panelu"; „Widoczność notatki — Wyłącznie ksiądz" | `priest-adds-handling-note/plan-brief.md:8,22` | **enforced** | hard (data): `handling_note` nie występuje w sygnaturze `submission_status` — jedyne wystąpienie kolumny we wszystkich migracjach to `20261221130000:20` | — |
| R-17 | „`forgot-password` musi nadal zawsze odpowiadać `?sent=1`, żeby nie ujawniać, kto ma konto." | `observability-logging/change.md:28` | **enforced** | hard (app): `src/pages/api/auth/forgot-password.ts:46-50` — jedno przekierowanie niezależne od wyniku; awaria idzie do logu (`:43`) | — |
| R-09 | „Strona przestrzega obowiązujących wymogów dot. plików cookie (…) brak zbędnego śledzenia." | `prd.md:93` | **declared** | spełnione **przez nieobecność**: przeszukano `src/` i `astro.config.mjs` wzorcami `gtag`, `analytics`, `plausible`, `posthog`, `matomo`, `fbq` — zero trafień; `PrivacyNotice.astro:2-7` wyjaśnia, dlaczego to informacja, a nie baner zgody | nic nie pilnuje, że jutro nie dojdzie skrypt śledzący; brak reguły lint ani testu |
| R-11 | „Model ról: płaski, dwuosobowy podział (…) bez dodatkowych ról pośrednich na tym etapie." | `prd.md:110` | **enforced** | hard (data): uprawnienie wyłącznie z listy `parish_admins` (`…20261217090000…:23-26,38`), brak kolumny roli gdziekolwiek | w aplikacji nie ma żadnej ścieżki dopisującej kogokolwiek do `parish_admins` (`grep parish_admins src/`: zero trafień poza wywołaniami `is_parish_admin`) — dodanie drugiego księdza wymaga migracji |
| R-12 | „system obsługuje jedną, konkretną parafię i jednego księdza, nie platformę wieloparafialną" | `prd.md:114` | **enforced** | przez nieobecność modelu: brak `parish_id` w którejkolwiek z 20 migracji | — |

### Kandydat: Obsługa sprawy

| id | inwariant (cytat) | źródło | status | pilnowane w | luka |
|---|---|---|---|---|---|
| R-21 | „Widok domyślny — Wszystkie zgłoszenia, od najnowszych (…) Filtr, którego ksiądz nie ustawił, a który chowa część spraw, jest pułapką." | `priest-sorts-and-filters/plan-brief.md:22` | **declared** | hard (app): `src/pages/dashboard.astro:53-62` nie zawęża po statusie bez parametru | **świadomy wyjątek sprzeczny z literą reguły:** od F-02 polityka RLS chowa wszystkie `pending_confirmation` (`…20261222110000…:35`), a `FilterableSubmissionStatus` wyklucza ten stan z listy wyboru (`src/lib/submission-filters.ts:48`) — czyli jest filtr, którego ksiądz nie ustawił i nie może wyłączyć |
| R-22 | Notatka: „Opcjonalna, pusta → `null`"; „Limit długości — 500 znaków" | `priest-adds-handling-note/plan-brief.md:23-24` | **declared** | hard (app) dla `null`: `src/lib/handling-note.ts:32-37` (jedyne miejsce rozstrzygające `null` vs pusty napis); soft dla 500: `src/pages/api/submissions/handle.ts:22-30` | `20261221130000:19-20` dodaje kolumnę bez `check`; uzasadnienie wprost w `:11-13`. `UPDATE` rolą administratora z dłuższą notatką przejdzie |
| R-23 | Filtr wulgaryzmów nie obejmuje notatki księdza: „przy notatce autorem i czytelnikiem jest ta sama osoba" | `priest-adds-handling-note/plan-brief.md:27` | **enforced** | sprawdzone: `containsProfanity` wywoływane wyłącznie w `src/pages/api/submissions.ts:95` (`grep -rn containsProfanity src/` — poza tym tylko `profanity.ts` i jego testy) | — |
| R-27 | *(code-only)* zapis samej notatki nie zamyka sprawy | — | **undocumented** | hard (app): `src/pages/api/submissions/handle.ts:84,89-91` — `changes` bez `status`, gdy `action` nie jest `handle`; komentarz `:82-83` („domyślna ścieżka ma być nieniszcząca") | baza nie zna tego rozróżnienia; ręczny POST z `action=handle` przejdzie, ale zapis jest idempotentny (`:86-88`) |
| R-24 | *(code-only)* nikt nie usuwa zgłoszeń przez API | deklaracja w komentarzu `…20261217090000…:99` | **undocumented** | hard (data): brak polityki `DELETE` dla jakiejkolwiek roli we wszystkich 20 migracjach | sześć migracji kasuje wiersze rolą uprzywilejowaną, poza RLS (`20261217120000`, `…140000`, `…150000`, `…170000`, `…180000`, `20261221160000`) — kasowanie istnieje, tylko poza aplikacją |

### Kandydat: Dopuszczenie treści

| id | inwariant (cytat) | źródło | status | pilnowane w | luka |
|---|---|---|---|---|---|
| R-07 | „System sprawdza treść zgłoszenia pod kątem wulgaryzmów (…) **przed dopuszczeniem go do wysyłki**." | `prd.md:97` | **declared** | soft (app), jedna ścieżka: `src/pages/api/submissions.ts:95-106` — `return` przed `insert` | zero po stronie bazy. Ścieżka obejścia jest udowodniona w samym repo: `20261221160000_cleanup_diagnostic_row.sql:2-4` opisuje wiersz powstały „przez bezposredni POST do PostgREST rola anon" |
| R-20 | „Walidując wejście z formularza używaj `.nullish()`, nie `.optional()`." | `lessons.md:55` (L-02) | **enforced** | `src/pages/api/submissions.ts:25` — `full_name` używa `.nullish()` | — |
| R-19 | „Dane testowe (…) muszą nieść jawny znacznik w polu, które interfejs faktycznie renderuje (…) Migracja zasiewająca zawsze idzie w parze z migracją sprzątającą." | `lessons.md:65` (L-03) | **contradicted** | znacznik: tak — `20261221110000:21-24` dokleja `'[DANE TESTOWE] '`. Migracja sprzątająca: **nie** — `delete` stoi wyłącznie jako komentarz w `20261221110000:19` i `20261221103000:22-23` | dziewięć wierszy z realistycznymi nazwiskami i treścią kryzysową; stan produkcyjny `unknown` → D-02, Q-05 |

### Pozostałe reguły udokumentowane, bez własnego kandydata

| id | reguła | status | pilnowane w |
|---|---|---|---|
| R-10 | „Strona działa poprawnie na telefonie" (`prd.md:37`) | **declared** | brak jakiejkolwiek bramki — `playwright.config.ts:45-53` ma jeden projekt, `devices["Desktop Chrome"]`; żadnego widoku mobilnego w testach |
| R-13 | „Ksiądz może odzyskać dostęp (…) link do nadania nowego hasła" (`prd.md:87`) | **enforced** | `src/pages/api/auth/forgot-password.ts`, `reset-password.ts`, wymiana kodu w `src/middleware.ts:17-30` |
| R-18 | „Nigdy nie renderuj awarii infrastruktury jako winy użytkownika (…) nadaj kod 5xx" (`lessons.md:91-96`) | **enforced** | `src/lib/http-errors.ts:37` (`serviceUnavailable()`), dziewięć wywołań w endpointach i na stronach; granica opisana w `http-errors.ts:10-14` |
| R-28 | *(code-only)* źle sformatowany token nie dociera do bazy | **undocumented** | `src/pages/zgloszenie/status/[token].astro:22-23` (regex UUID przed RPC), `src/pages/api/submissions/confirm.ts:13` |
| R-29 | *(code-only)* w adresie przekierowania stoi kod błędu, nigdy tekst od backendu | **undocumented** | `src/lib/form-errors.ts:96-102` — `formErrorMessage` zwraca `null` dla kodu spoza słownika (fail closed) |
| R-31 | *(code-only, luka)* hasło księdza ma minimalną długość | **undocumented** | `src/pages/api/auth/reset-password.ts:11` wymaga 8 znaków, ale `src/pages/api/auth/signup.ts:7-8` **nie waliduje hasła w ogóle** (czyta pola przez `as string`, bez zod), a `SignUpForm.tsx:90` obiecuje „Min. 6 characters" → D-07 |

## Model vs code drift

| id | dokumenty mówią (najnowsze) | kod robi | dowód | konsekwencja | naprawa |
|---|---|---|---|---|---|
| D-01 | „Zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu weryfikacyjnego z e-maila." (`prd.md:48`) | wiersz z pełną treścią, adresem i nazwiskiem powstaje natychmiast przy `POST`, w stanie `pending_confirmation` | `src/pages/api/submissions.ts:115-124`; stan wymuszony przez `…20261217090000…:82-83` | treść przed potwierdzeniem jest w bazie; chroni ją polityka RLS, nie konstrukcja. Każdy, kto wpisze cudzy adres, zapisze cudze nazwisko w bazie — tylko nikt tego nie zobaczy | **docs** — decyzja późniejsza i jawna: F-03 `dropped` 2026-12-22, „każdy wariant tej przebudowy wymaga albo drugiej tabeli, albo licznika prób w bazie — czyli dokładnie tego zapisu, którego wycinek miał uniknąć" (`roadmap.md:175-176`) |
| D-02 | „Migracja zasiewająca zawsze idzie w parze z migracją sprzątającą. Polecenie `delete` w komentarzu nie jest mechanizmem." (`lessons.md:65`) | migracja zasiewająca jest, sprzątającej nie ma; `delete` leży w komentarzu | `20261221103000_test_submissions_for_s01.sql:25-59` (9 wierszy) vs `20261221110000_mark_test_submissions.sql:19` (komentarz) | dziewięć fałszywych spraw z realistyczną treścią kryzysową może nadal stać w panelu produkcyjnym, odróżnialnych wyłącznie prefiksem w treści | **code** |
| D-03 | brak — żaden dokument nie podtrzymuje tej obietnicy po wycofaniu FR-010 | strona główna obiecuje parafianinowi: „Jeśli sprawa jest pilna, zaznaczysz to w formularzu — ksiądz dostanie wtedy dodatkowe powiadomienie." | `src/components/Welcome.astro:199`; przeszukano `src/`, `supabase/`, `scripts/` (`is_urgent|urgent`, `powiadomi`) — **żadnej ścieżki wysyłki zależnej od pilności** | produkt składa obietnicę, której nie dotrzymuje i — po wycofaniu S-03 — nigdy nie dotrzyma. Parafianin w kryzysie zaznacza „pilne" wierząc, że coś się stanie | **code** |
| D-04 | FR-010 i połowa `## Business Logic`: powiadomienie e-mail o sprawie pilnej, najwyżej raz dziennie (`prd.md:83,101-103`) | nie istnieje | jak wyżej — brak trafień | PRD jako kanon niesie wymaganie, którego odbiorca odrzucił; każdy następny agent czytający PRD zobaczy niezrealizowaną funkcję i będzie chciał ją dopisać | **docs** — „decyzja użytkownika — ksiądz nie chce powiadomień e-mail o sprawach pilnych, bo nie chce śmietnika w skrzynce" (`roadmap.md:134`) |
| D-05 | „maksymalnie 3 **dziennie**" (`prd.md:70`); komunikat dla parafianina: „Kolejne będzie można wysłać **jutro**." | okno jest **przesuwne, 24-godzinne**, nie kalendarzowe | `…20261217122000…:23` (`created_at >= now() - interval '1 day'`) vs `src/lib/form-errors.ts:43` | parafianin, który wyczerpał limit o 23:50, nie odzyska go o północy — tekst mówi mu co innego niż zachowanie | **decision** → Q-01 |
| D-06 | „dokładny mechanizm identyfikacji źródła to decyzja techniczna na później" (`prd.md:71`) | źródłem jest dosłowny `new.email`, bez `lower()` | `…20261217122000…:23`; normalizacja istnieje tylko w `src/pages/api/submissions.ts:91` | `JAN@X.PL` i `jan@x.pl` to dwa różne źródła dla każdego zapisu z pominięciem endpointu; wybór mechanizmu nigdy nie trafił do dokumentu wymagań | **decision** → Q-02 (czym jest źródło), a po odpowiedzi **code** (`lower()` po stronie wyzwalacza) |
| D-07 | brak reguły hasła w dokumentach; `SignUpForm.tsx:90` obiecuje „Min. 6 characters" | rejestracja nie waliduje hasła w ogóle; reset wymaga 8 znaków | `src/pages/api/auth/signup.ts:7-8` vs `src/pages/api/auth/reset-password.ts:11` | dwie ścieżki do tego samego konta mają trzy różne reguły hasła; realna granica to `minimum_password_length` GoTrue, czyli konfiguracja poza repozytorium | **decision** → Q-07 |
| D-08 | PRD mówi o „treści prywatnej **wiadomości**" (`prd.md:36`) i „treści prywatnego **zgłoszenia**" (`prd.md:92`) o tym samym bycie | kod i interfejs mówią konsekwentnie „zgłoszenie"; kolumna nazywa się `message` | `…20261217090000…:58`; UI: `src/pages/zgloszenie.astro:95` | niespójność w kanonie przenosi się na każdy nowy tekst pisany z PRD; została już raz ręcznie usunięta z interfejsu | **decision** → Q-06. Interfejs ujednolicono na „zgłoszenie" w pracy nad S-04, ale **żaden dokument tej decyzji nie zapisał** (przeszukano `context/archive/2026-12-22-polished-mobile-experience/` i `roadmap.md` wzorcem `wiadomo` — zero trafień o terminologii), więc nie wolno tego oznaczyć jako `docs` |

## Stale documents

| stwierdzenie nieaktualne | zastąpione przez |
|---|---|
| `prd.md:101` — powiadomienie „co najwyżej raz dziennie **z danego źródła**" (limit na parafianina) | `prd.md:103` — ksiądz „dostaje **najwyżej jedno** powiadomienie (…) dziennie" (limit globalny). **Dwa sprzeczne zdania w tej samej wersji dokumentu**; cała reguła wycofana 2026-12-22 (`roadmap.md:133-135`), więc sprzeczność jest bezprzedmiotowa — ale nadal stoi w kanonie |
| `prd.md:83` — FR-010 jako wymaganie `nice-to-have` | `roadmap.md:53` — status `dropped`, uzasadnienie `:134` |
| `prd.md:48` — „Zgłoszenie nie trafia do systemu bez (…) kodu" | `roadmap.md:175-176` — F-03 `dropped`; `unconfirmed-stays-out/change.md:51-53` — „treść przed potwierdzeniem jest w bazie, ale poza zasięgiem kogokolwiek poza samym parafianinem" |
| `prd.md:118` — „Brak otwartych pytań." | `roadmap.md:161` (retencja niepotwierdzonych), `roadmap.md:106` (po czym realnie filtruje ksiądz), `test-plan.md:189` (brak ograniczenia prób kodu) — trzy otwarte pytania zapisane w innych dokumentach |
| `shape-notes.md:80` — odzyskiwanie dostępu „zostaje jako temat do rozważenia później" | `prd.md:87` — FR-013 dodane |
| roadmapa przed 2026-12-22 — kryterium mobilne „bez zoomowania i poziomego przewijania" | `roadmap.md:140` — kryterium usunięte: „Tego zdania nie ma w PRD ani w materiałach kursu — dopisał je agent" |
| `tech-stack.md` — `deployment_target: cloudflare-pages` | `wrangler.jsonc` + `.github/workflows/ci.yml` — to Worker, nie Pages (`command: deploy`) |

## Ranking

| # | kandydat | rodzaj | poddomena | status | powiązane id | powód | done when |
|---|---|---|---|---|---|---|---|
| 1 | Brak domknięcia w czasie dla zgłoszeń niepotwierdzonych | polityka | Zgłoszenie / Bariera prywatności (Core) | **ignored** | R-32, R-04, R-05, Q-04 | *promień rażenia:* dotyczy każdego niepotwierdzonego zgłoszenia, rośnie monotonicznie i trzyma pełną treść prywatnej sprawy, której nikt już nie zobaczy | `select count(*) from public.submissions where status = 'pending_confirmation' and created_at < now() - <okres retencji>` zwraca zero, a parafianin, któremu wygasł kod, może wysłać sprawę ponownie tego samego dnia |
| 2 | Zgłoszenie trafia do bazy przed potwierdzeniem | polityka | Zgłoszenie (Core) | **contradicted** | R-01, D-01, Q-06 | — | `prd.md` nie zawiera już zdania, które kod łamie z wyboru, albo zawiera je z jawnym odnośnikiem do decyzji o wycofaniu F-03 |
| 3 | Dane testowe bez migracji sprzątającej | polityka | Skrzynka księdza (Supporting) | **contradicted** | R-19, D-02, Q-05 | — | `select count(*) from public.submissions where email like '%@test.parafia.example'` na produkcji zwraca zero, a w `supabase/migrations/` istnieje plik, który to robi |
| 4 | Brak ograniczenia prób wpisania kodu | ekspozycja | Zgłoszenie (Core) | **undocumented** | R-30, R-26, Q-08 | — | po ustalonej liczbie nieudanych prób dla tego samego `access_token` kolejna próba jest odrzucana bez sprawdzania kodu |
| 5 | Filtr wulgaryzmów stoi wyłącznie w aplikacji | polityka | Ochrona przed nadużyciem (Supporting) | **declared** | R-07 | — | wstawienie wiersza bezpośrednio przez PostgREST rolą `anon` z treścią zawierającą rdzeń z `src/lib/profanity.ts:15-34` kończy się odmową, nie zapisem |
| 6 | Rodzaj sprawy bez odpowiednika w bazie | inwariant | Słownik rodzajów spraw (Supporting) | **declared** | R-03 | — | `insert into public.submissions (… category_id …) values (… 'nie-istnieje' …)` kończy się błędem ograniczenia, a nie zapisem |
| 7 | Ważność kodu: 30 minut żyje tylko w TypeScripcie | inwariant | Zgłoszenie (Core) | **declared** | R-06, Q-03 | — | wiersz wstawiony bez `code_expires_at` albo z datą odleglejszą niż ustalony okres nie daje się potwierdzić |
| 8 | Źródło zgłoszeń jako byt | agregat ukryty | Ochrona przed nadużyciem (Supporting) | **enforced z luką** | R-05, T-14, D-05, D-06, Q-01, Q-02 | — | `JAN@X.PL` i `jan@x.pl` liczą się do tego samego limitu niezależnie od ścieżki zapisu, a cztery równoczesne żądania z jednego adresu dają najwyżej trzy wiersze |
| 9 | Obietnica dodatkowego powiadomienia na stronie głównej | ekspozycja | Zgłoszenie (Core) | **undocumented** | D-03, T-16 | — | `grep -rn "dodatkowe powiadomienie" src/` nie zwraca nic albo zwraca zdanie opisujące mechanizm, który istnieje |
| 10 | Zgłoszenie jako agregat | agregat | Zgłoszenie (Core) | **enforced** | T-01, R-02, R-16, R-24, R-25 | — | każdą regułę cyklu życia zgłoszenia da się złamać wyłącznie rolą uprzywilejowaną — żadna nie zależy od tego, którym endpointem przyszło żądanie |

**#1: brak domknięcia w czasie dla zgłoszeń niepotwierdzonych.**

Porządek statusów stawiałby na pierwszym miejscu R-01 (`contradicted`), ale R-01 jest złamane
**świadomie** i jego strona naprawy to dokumentacja — naprawa nie zmienia ani jednego wiersza
w bazie. R-32 jest odwrotnością: nikt go nigdy nie postanowił, a skutek rośnie codziennie.
Trzy rzeczy spotykają się tu naraz: wiersz trzyma pełną treść prywatnej sprawy objętą
najmocniejszą barierą PRD (`prd.md:92` — „na żadnym etapie procesu"); od wdrożenia F-02
(`…20261222110000…:35`) jest niewidoczny dla jedynego człowieka, który zagląda do panelu,
więc nikt go nie przejrzy ani nie zamknie; a jednocześnie liczy się do limitu dobowego
(`…20261217122000…:21-24` — zliczanie bez filtru po statusie), więc parafianin, do którego
e-mail z kodem nie doszedł, traci jedną z trzech prób tego dnia i nie dowie się dlaczego.

## Questions

| id | pytanie | kto może odpowiedzieć | odblokowuje |
|---|---|---|---|
| Q-01 | Czy „maksymalnie 3 dziennie" ma znaczyć okno kalendarzowe (reset o północy, zgodnie z komunikatem „wyślij jutro") czy przesuwne 24 godziny, jak działa dziś? | właściciel produktu | D-05, R-05, #8 |
| Q-02 | Czym jest „to samo źródło" z FR-005 — adresem e-mail, czy czymś innym? Decyzja miała zapaść „później" i nigdy nie trafiła do PRD | właściciel produktu | D-06, R-05, T-14, #8 |
| Q-03 | Jaki jest wymagany czas ważności kodu weryfikacyjnego? PRD mówi „ograniczony", kod mówi 30 minut, baza nie mówi nic | właściciel produktu | R-06, #7 |
| Q-04 | Po jakim czasie niepotwierdzone zgłoszenie ma przestać istnieć i czy jego treść ma być kasowana, czy tylko ukrywana? To pytanie o dane osobowe, nie o sprzątanie | właściciel produktu | R-32, #1 |
| Q-05 | Czy dziewięć wierszy `[DANE TESTOWE]` z `20261221103000` nadal stoi w produkcyjnej bazie? | operator (dostęp do Supabase) | R-19, D-02, #3 |
| Q-06 | Czy PRD ma zostać zaktualizowany po wycofaniu FR-010 i F-03, czy zostaje jako zapis pierwotnej intencji — z adnotacją, co zostało odrzucone? | właściciel produktu | D-01, D-04, D-08, Stale documents, #2 |
| Q-07 | Jakie wartości ma produkcyjna konfiguracja GoTrue: `enable_signup`, `minimum_password_length`? `supabase/config.toml` opisuje wyłącznie środowisko lokalne | operator (panel Supabase) | D-07, R-31 |
| Q-08 | Ile prób wpisania kodu wolno podjąć dla jednego zgłoszenia, zanim zostanie ono zablokowane? | właściciel produktu | R-30, #4 |

## Unknowns and limitations

- **Stan produkcyjnej bazy nie był odpytywany.** Wszystkie ustalenia o danych pochodzą
  z treści migracji. W szczególności `unknown`: ile jest wierszy `pending_confirmation`,
  czy dziewięć wierszy testowych nadal stoi, ile kont ma `parish_admins`.
- **Konfiguracja poza repozytorium.** Produkcyjne ustawienia GoTrue (rejestracja, minimalna
  długość hasła, czas życia OTP) i panel Cloudflare — niewidoczne stąd. `supabase/config.toml`
  opisuje `supabase start`, nie produkcję. Częściowo pokryte przez Q-07.
- **Próba dokumentów narracyjnych: 12 z 30.** Wybrane jako najnowsze i nazywające rzeczowniki
  biznesowe; pięć pełnych `plan.md` i pięć plików `reviews/*` przejrzano wyłącznie po tytule.
  Reguła nieobecna w tej próbie nie jest regułą nieistniejącą.
- **Agent językowy kodu nie czytał `src/lib/*.test.ts`** (8 plików) ani ciał testów e2e.
  Mogą zawierać nazwy przypadków domenowych nieobecne w kodzie produkcyjnym.
- **Brak identyfikatorów w PRD** dla `## Business Logic`, `## Non-Functional Requirements`
  i `## Success Criteria` (odnotowane w `roadmap.md:193`). Reguły R-04, R-05, R-06, R-07,
  R-09, R-10 cytowane są przez numer linii, bo nie mają własnego numeru — a numer linii
  przestanie być stabilny przy pierwszej edycji PRD.
- **Statusy, których nie dało się rozstrzygnąć bez uruchomienia bazy:** R-19 (czy wiersze
  testowe istnieją), R-31 (jaka reguła hasła obowiązuje realnie).
- **PRD ma `status: draft`, `version: 1`, `created: 2026-09-21`** i nie był zmieniany po
  decyzjach z 2026-12-22. Cała sekcja *Stale documents* jest konsekwencją tego jednego faktu,
  nie siedmiu niezależnych zaniedbań.
