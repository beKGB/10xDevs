---
topic: Ścieżka zapisu zgłoszenia — stan obecny
researcher: Claude Opus 5 (1M context)
date: 2026-12-23
head: a67ca1e
scope: od formularza /zgloszenie do strony statusu, wraz z potwierdzaniem i retencją
method: trzy równoległe podagenty + weryfikacja twierdzeń strukturalnych przez ast-grep
evidence: context/changes/submission-flow-analysis/.work/
---

# Badanie: ścieżka zapisu zgłoszenia

Badanie **opisowe**. Żadnych zmian w kodzie, żadnych rekomendacji projektowych — opis
stanu repozytorium na commicie `a67ca1e`.

Lekcja mówi o „procesie zapisu postów"; ten projekt nie ma postów. Odpowiednikiem jest
ścieżka zapisu **zgłoszenia** parafianina i tak nazywam przedmiot badania, zgodnie
z `context/domain/glossary.md`.

## Streszczenie

Ścieżka jest **krótka, serwerowa i zaskakująco dobrze obudowana po stronie bazy**.
Walidacja wejścia idzie przez zod w obu endpointach, granica między awarią infrastruktury
(503) a błędem użytkownika (302 z kodem w adresie) jest trzymana spójnie, a treść
zgłoszenia nie wycieka ani do logów, ani na stronę statusu.

Dług jest gdzie indziej: **na granicy TypeScript ↔ Postgres nie wymusza nic poza
dyscypliną**. Klient Supabase jest nietypowany, sześć z ośmiu reguł walidacji nie ma
odpowiednika w SQL, a polityki RLS księdza są zapisane **negatywnie**, więc czwarty stan
zgłoszenia trafiłby do jego panelu automatycznie. Do tego trzy komentarze w kodzie
obiecują pokrycie testami, którego nie ma.

---

## 1. Przegląd funkcjonalności

### Obieg

```mermaid
flowchart TD
  A["/zgloszenie — serwerowy formularz<br/>zgloszenie.astro:28"] -->|POST| B["POST /api/submissions:67"]

  B --> V{"zod safeParse<br/>submissions.ts:70"}
  V -->|blad| V1["302 /zgloszenie?error=kod<br/>:78-80"] --> A

  V -->|ok| C{"createClient<br/>:82"}
  C -->|null| C1["503 serviceUnavailable :88<br/>log config/client_unavailable"]

  C -->|ok| P{"containsProfanity<br/>:95"}
  P -->|wulgaryzm| P1["rejectionEmail + send :99-100"] --> P2["302 /zgloszenie/odrzucone :105<br/>WIERSZ NIE POWSTAJE"]

  P -->|czysta tresc| T["access_token + kod 6 cyfr<br/>:112-113"]
  T --> I{"INSERT public.submissions<br/>:115-124"}

  I -->|"trigger P0001 — limit dobowy"| L1["302 ?error=submission_daily_limit :144"] --> A
  I -->|"RLS albo inny blad"| L2["log submission/insert_failed :130<br/>503 :148"]

  I -->|"ok — status=pending_confirmation z DB"| M{"send confirmationEmail<br/>:163"}
  M -->|ok| W["302 /zgloszenie/wyslane?token=... :168"]
  M -->|"not_configured / send_failed / network_error"| W2["302 /zgloszenie/wyslane?token=...&mail=... :167<br/>ZAPIS ZOSTAJE"]

  W --> K["/zgloszenie/potwierdz/token"]
  W --> S["/zgloszenie/status/token — prywatny link"]
  W2 --> S

  K -->|"POST kod"| R["POST /api/submissions/confirm:31"]
  R --> R0{"zod: uuid + 6 cyfr :34"}
  R0 -->|blad| R1["302 ?error=confirm_*_invalid :41"] --> K
  R0 -->|ok| R2{"rpc confirm_submission :51"}
  R2 -->|"blad RPC albo pusty wynik"| R3["503 :60, :68"]
  R2 -->|"not_found / already_confirmed / expired / invalid_code"| R4["302 ?error=kod :82"] --> K
  R2 -->|"ok — status=submitted"| R5["log confirm/confirmed :87<br/>302 /zgloszenie/status/token?potwierdzone=1 :89"] --> S

  S --> S0{"regex uuid :22"}
  S0 -->|"zly format"| S4
  S0 -->|ok| S1{"rpc submission_status :39"}
  S1 -->|blad| S3["503 + log status/rpc_failed :47, :66"]
  S1 -->|"0 wierszy"| S4["404 — Nie znaleziono zgloszenia :60, :118"]
  S1 -->|wiersz| S5["status + rodzaj sprawy + data + pilne<br/>NIGDY tresc, adres, nazwisko :137-157"]

  CRON["pg_cron 0 * * * *<br/>20261223091000:62-66"] --> PU["purge_unconfirmed_submissions<br/>kasuje pending_confirmation starsze niz 12 h<br/>20261223090000:49-51"]
  PU -.->|"wiersz zniknal"| S4
  PU -.->|"wiersz zniknal"| R4

  RLS["RLS: ksiadz widzi tylko status inny niz pending_confirmation<br/>20261222110000:33-35"] -.-> R5
```

### Kolejność operacji przy zapisie — *dowód*

`src/pages/api/submissions.ts`: zod `:70` → klient Supabase `:82` → filtr treści `:95`
→ token i kod `:112-113` → `INSERT` `:115` → e-mail `:163` → przekierowanie `:168`.

Trzy rzeczy wynikają z tej kolejności i warto je mieć nazwane:

1. **Odrzucenie za wulgaryzm nie dotyka bazy.** `return` stoi przed `INSERT`
   (`:95-106`), więc taka próba nie zajmuje nawet miejsca w limicie dobowym.
2. **Nieudana wysyłka e-maila nie wycofuje zapisu.** Przyczyna jedzie w parametrze
   `&mail=` (`:167`), wiersz zostaje w stanie `pending_confirmation`.
3. **Stan początkowy ustawia baza, token ustawia aplikacja.** `status` ma `default`
   w kolumnie i `with check` w obu politykach INSERT; `access_token` generuje
   `crypto.randomUUID()` (`:112`), bo rola `anon` nie ma `SELECT` i nie odczytałaby
   wartości nadanej przez Postgresa.

### Gdzie mieszkają reguły — *dowód*

| Reguła | Egzekwowana w | Rygor |
|---|---|---|
| wymagany e-mail, niepusta treść | kolumny `not null` + `check` | twardo, baza |
| stan początkowy `pending_confirmation` | `default` + `with check` obu polityk INSERT | twardo, baza |
| limit 3 zgłoszeń na dobę z adresu | wyzwalacz `enforce_daily_submission_limit` | twardo, baza |
| potwierdzenie kodem, wygaśnięcie, jednorazowość | `confirm_submission` | twardo, baza |
| niewidoczność niepotwierdzonych dla księdza | polityki RLS (F-02) | twardo, baza |
| retencja 12 h | `purge_unconfirmed_submissions` + `pg_cron` | twardo, baza |
| długość treści 10–5000, zamknięta lista kategorii, filtr wulgaryzmów, 30 min ważności kodu | wyłącznie zod / TypeScript | **miękko** |

### Cały obieg jest serwerowy — *dowód*

`grep` po `client:` w `src/pages/zgloszenie.astro` i `src/pages/zgloszenie/**`: **zero
trafień**. Jedyne wyspy React w aplikacji to `auth/signin.astro` i `auth/signup.astro`.

*Interpretacja:* to tłumaczy, dlaczego wyścig z hydratacją (`lessons.md` L-05) dotykał
wyłącznie testów logowania i nigdy ścieżki zgłoszenia.

---

## 2. Dług techniczny

Uszeregowany po tym, co się stanie, gdy zadziała — nie po tym, jak brzydko wygląda.

### D-1 · Polityki RLS księdza są fail-open wobec nowych stanów

`supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:33-35,40-43` zapisuje
widoczność **negatywnie**: `status <> 'pending_confirmation'`.

*Skutek:* czwarty stan dodany kiedykolwiek w przyszłości trafia do panelu księdza
**automatycznie**, bez niczyjej decyzji. Bariera prywatności, która jest w tym projekcie
regułą numer jeden, domyślnie przepuszcza. Dziś nieszkodliwe — stany są trzy.

### D-2 · Na granicy z bazą nie wymusza nic poza dyscypliną

**[zweryfikowane]** W repozytorium nie ma generowania typów z bazy — `createServerClient`
w `src/lib/supabase.ts:21` jest bez parametru `Database`, więc każde `from()` i `rpc()`
zwraca `any`. Kod sam to przyznaje w `src/pages/dashboard.astro:34-36`.

*Skutek:* literówka w nazwie kolumny, zmiana typu, usunięta kolumna — nic z tego nie
zatrzyma kompilacji. Jedyną bramką jest test e2e, jeśli akurat dotyka tej ścieżki.

### D-3 · Sześć z ośmiu reguł walidacji nie ma odpowiednika w SQL

`category_id` to goły `text` — bez klucza obcego, bez `check`, bez słownika w bazie.
Długość treści 10–5000 żyje jako trzy osobne literały w TypeScripcie. Filtr wulgaryzmów
stoi w dokładnie jednym miejscu wywołania.

*Dowód, że obejście jest realne, a nie teoretyczne:*
`supabase/migrations/20261221160000_cleanup_diagnostic_row.sql:2-4` opisuje wiersz, który
powstał „przez bezposredni POST do PostgREST rola anon".

### D-4 · Trzy komentarze obiecują pokrycie testami, którego nie ma

- `src/lib/http-errors.ts:13-14` — „Na tym kształcie stoi **sześć testów e2e** i ich
  zadaniem jest się NIE zmienić". **[zweryfikowane]** Literał `503` nie występuje
  w `tests/` ani razu; jedyne trafienia są w `src/lib/logging.test.ts:142-143`, gdzie
  503 jest polem obiektu błędu, nie kodem odpowiedzi. Strona 302 tej granicy jest
  pokryta, strona 503 nie ma ani jednego testu.
- `tests/e2e/unconfirmed-stays-private.spec.ts:127-131` — twierdzi, że zgłoszenia nie da
  się usunąć, bo nie ma polityki DELETE. Prawda dla ścieżki aplikacyjnej, **nieprawda dla
  połączenia testowego**: `withDb` łączy się jako `postgres`, właściciel tabeli
  z `BYPASSRLS`.
- `tests/e2e/helpers.ts` (przed poprawką `03ad1ec`) — twierdził, że pętla kończy się
  wyłącznie po hydratacji. Naprawione dzisiaj, zapisane jako `lessons.md` L-05.

*Interpretacja:* to nie są trzy niezależne pomyłki, tylko powtarzający się wzorzec —
komentarz opisuje **zamiar** autora, a potem przeżywa zmianę, która ten zamiar unieważnia.
Komentarz twierdzący coś o pokryciu jest w tym repozytorium sygnałem do sprawdzenia,
nie do zaufania.

### D-5 · Dwa kody błędów w stanie lustrzanym

**[zweryfikowane]** `src/lib/form-errors.ts` ma **26** kluczy, a `ZNANE_KODY`
w `src/lib/form-errors.test.ts:10` — **25**.

- `reset_link_invalid` — **ma producenta** (`src/middleware.ts:29`), **nie ma testu**.
  Parafianin może ten komunikat zobaczyć; nic nie pilnuje jego treści.
- `submission_save_failed` — **jest w teście** (`:19`), **nie ma producenta** w `src/pages`
  ani w `src/middleware.ts`. Test asercjonuje komunikat dla kodu, którego system nigdy
  nie wystawi.

### D-6 · Reguły wyłącznie bazodanowe są niepokryte

Wyzwalacz limitu dobowego, harmonogram `pg_cron` i gałęzie fail-closed w `confirm.ts:62-83`
nie mają ani jednego testu. Ciągi `daily_limit`, `P0001`, `cron.schedule` i `jobname` nie
występują w `tests/`.

*Skutek przy cichej awarii:* limit przestaje działać i nikt się nie dowie; zadanie
retencji przestaje biegać i dane nigdy nie znikają — a stan „nie kasuje" wygląda
identycznie jak stan sprzed wdrożenia retencji.

### D-7 · `prerender = false` brakuje w trzech trasach API

**[zweryfikowane]** `export const prerender = false` jest w **5 z 8** tras:
`submissions.ts:11`, `submissions/confirm.ts:8`, `submissions/handle.ts:10`,
`auth/reset-password.ts:6`, `auth/forgot-password.ts:6`. Nie ma go w `auth/signin.ts`,
`auth/signup.ts`, `auth/signout.ts`. `CLAUDE.md` twierdzi, że mają go wszystkie.

*Biała plama:* nie sprawdziłem, czy w trybie `output: "server"` brak tej dyrektywy
cokolwiek psuje — endpointy działają na produkcji.

### D-8 · `ZAKAZANE_KLUCZE` nie nadąża za schematem

*Dowód z historii:* `src/lib/logging.ts` zależy od każdej kolumny niosącej dane osobowe,
ale **nigdy nie zmienił się w tym samym commicie co dodanie kolumny** — `handling_note`
trafił na listę zakazanych kluczy dzień później, wstecz.

*Skutek:* następna kolumna z danymi parafianina nie trafi tam automatycznie i nic o tym
nie przypomni.

---

## 3. Pokrycie testami — skrót

62 kroki ścieżki: **21 pokrytych, 10 dotkniętych, 31 bez pokrycia** (pełna tabela
w `.work/2-coverage.md`).

**Pokryte dobrze:** obie role zapisu, cztery z pięciu gałęzi `confirm_submission`,
polityki RLS z F-02, cała funkcja retencji wraz z asercją na `has_function_privilege`
dla trzech ról.

**Pozorne pokrycie — warte osobnej uwagi:** `toContain("/zgloszenie/wyslane")` przechodzi
także przy `&mail=send_failed`, więc gałąź sukcesu wysyłki nie jest asercjonowana przez
żaden test. Nagłówek „Zgłoszenie zapisane" leży poza warunkiem `mailFailure`, więc jego
obecność niczego o wysyłce nie dowodzi.

**Świadome decyzje, nie luki:** `context/foundation/test-plan.md` §7 wyłącza wygląd, treści
statyczne i dostępność; Brevo jest w testach wyłączone; etap 3 rolloutu (limit i filtr
treści) ma status `not started`.

**Niespójność:** `test-plan.md:125` mówi o ośmiu testach e2e w bramce CI, a w repozytorium
jest dwadzieścia.

---

## 4. Zasięg oddziaływania — skrót

Pełna analiza w `.work/3-blast-radius.md`.

| Zmiana | Ile plików musi pójść razem | Co to wymusza |
|---|---|---|
| jedna nowa kolumna | **5 minimum, realnie 8–10** | nic — dowód: commit `392c3b5` z `handling_note` |
| czwarty stan `status` | **10 literałów w 6 migracjach** + 3 bramki kompilacji + **4 miejsca ciche** | częściowo typy; polityki RLS są fail-open (D-1) |
| zmiana reguły zod | 1 plik — i **rozjazd z bazą po cichu** | nic (D-3) |

*Rozbieżność graf ↔ historia, warta odnotowania:* `src/pages/zgloszenie/wyslane.astro` jest
drugim najczęściej współzmienianym plikiem ścieżki (4×), choć nie zna żadnej kolumny.
Wiąże go **kontrakt przekierowania** (`?token=`, `?mail=`), niewidoczny w grafie importów.
Statyczna analiza zależności go nie wskaże.

*Dowód kosztu zmiany reguły bazodanowej:* migracja F-02 (`7a8b1e1`) pociągnęła **cztery
dalsze commity w TypeScripcie przez dwa dni**. Nic tego nie wymusiło poza recenzją.

---

## 5. Weryfikacja twierdzeń strukturalnych

Podagenty oznaczyły 32 twierdzenia jako `[STRUKTURALNE]`. Zmierzone przez
`npx --yes --package @ast-grep/cli@0.51.4 ast-grep`, każde zero skontrolowane `grep`em.

| Twierdzenie | Narzędzie | Wynik | Werdykt |
|---|---|---|---|
| jedyne `.insert(` w `src/` | ast-grep `$A.insert($$$)` | 1 — `submissions.ts:115` | **potwierdzone** |
| dokładnie dwa `send()` | ast-grep `send($$$)` | 2 — `submissions.ts:100,163` | **potwierdzone** |
| dokładnie trzy `.rpc(` | ast-grep: 1, grep: 3 | `confirm.ts:51`, `dashboard.astro`, `status/[token].astro` | **doprecyzowane** — ast-grep z `--lang ts` nie czyta `.astro` |
| dokładnie trzy `.from("submissions")` | ast-grep: 2, grep: 3 | `submissions.ts:115`, `handle.ts:98`, `dashboard.astro:53` | **doprecyzowane** — j.w. |
| `prerender = false` w 5 z 8 tras | ast-grep | 5 | **potwierdzone** (D-7) |
| brak `try`/`catch` w `submissions.ts` | ast-grep: 0 → grep: 0 | zero realne | **potwierdzone** |
| zero wysp React w obiegu zgłoszenia | grep `client:` | 0; wyspy tylko w `auth/signin`, `auth/signup` | **potwierdzone** |
| `FORM_ERROR_MESSAGES` ma 26 kluczy | ast-grep: 0 → grep: **26** | — | **potwierdzone grepem** |
| `ZNANE_KODY` w teście ma 25 | grep | 25, brak `reset_link_invalid` | **potwierdzone** (D-5) |
| `submission_save_failed` bez producenta | grep | tylko definicja i test | **potwierdzone** (D-5) |
| brak generowania typów z bazy | grep `Database` | 0 w `supabase.ts` i `types.ts` | **potwierdzone** (D-2) |
| literał `503` w `tests/` | grep | 0 — tylko `logging.test.ts` jako pole obiektu | **potwierdzone** (D-4) |

### Ustalenie o samym narzędziu

**Dwa z tych zer pochodziły ze złego wzorca, nie z braku wystąpień.** `ast-grep` na
`$KEY: $VAL` oraz na `$K: $V --selector pair` zwrócił dla `form-errors.ts` zero, podczas
gdy `grep` znalazł 26 kluczy — taki fragment parsuje się jako etykieta, nie jako para
w obiekcie. Osobno: `--lang ts` **w ogóle nie czyta plików `.astro`**, więc każde liczenie
wywołań w tym repozytorium wyjdzie zaniżone, jeśli pominąć kontrolę.

To jest dokładnie powód, dla którego lekcja każe potwierdzać każde zero zwykłym `grep`em.
Bez tej kontroli raport niósłby dwa fałszywe „zero wystąpień" podane z pewnością narzędzia
składniowego.

### Obalone

**`tests/e2e/unconfirmed-retention.spec.ts:143` jest niedeterministyczny** — nieprawda.
Wiersz 143 asercjonuje **brak** wiersza A; jeśli zadanie `pg_cron` uprzedzi i skasuje go
wcześniej, asercja nadal przechodzi. Niedeterministyczna była asercja na liczniku, usunięta
w `e5e4257`. Podagent opisał stan sprzed tej poprawki.

---

## 6. Białe plamy

Czego **nie** ustaliłem i nie zgaduję:

- Czy brak `prerender = false` w trzech trasach auth cokolwiek psuje w trybie `output: "server"`.
- Jaki jest realny stan `cron.job` na produkcji poza jednym odczytem z 2026-12-23.
- Co dzieje się z wierszem między wygaśnięciem kodu (30 min) a kasowaniem (12 h) — formalnie
  nic, ale nikt tego nie sprawdził.
- Czy ksiądz dostaje jakiekolwiek powiadomienie o nowym zgłoszeniu (FR-010 wycofane,
  ale strona główna obiecywała je jeszcze wczoraj).
- Czy wyjątek z `request.formData()` przy zniekształconym żądaniu jest gdziekolwiek łapany.
- Twierdzenia podagenta o zasięgu typu „kompilacja padnie" są czytane z typów, bez
  uruchomienia `tsc` z celowo zepsutym kodem.

## Dowody źródłowe

- `.work/1-trace.md` — śledzenie end-to-end, 349 wierszy
- `.work/2-coverage.md` — pokrycie testami, 62 kroki, 353 wiersze
- `.work/3-blast-radius.md` — zasięg oddziaływania, graf i historia, 471 wierszy
