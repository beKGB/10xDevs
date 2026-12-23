# 3 — Zasięg oddziaływania ścieżki zapisu zgłoszenia

Podagent badawczy 3/3 · `submission-flow-analysis` · tylko odczyt · 2026-12-23
Pytanie: **co musi zmienić się razem, gdy zmienia się ścieżka zapisu zgłoszenia?**

---

## 0. Ustalenie wyjściowe, które zmienia wszystko inne

**[STRUKTURALNE] W repozytorium nie istnieje generowanie typów z bazy.**
`grep -rn "gen types|Database|database.types"` po `src/`, `package.json`,
`supabase/config.toml`, `scripts/` → **0 trafień**. `src/lib/supabase.ts:21`
wywołuje `createServerClient(SUPABASE_URL, SUPABASE_KEY, {...})` **bez parametru
typu `Database`**, więc każda odpowiedź PostgREST i każde `rpc()` jest `any`.

Konsekwencja dla całego dokumentu: **TypeScript nie wymusza niczego na granicy
z bazą**. Kod sam to przyznaje w dwóch miejscach:

- `src/pages/dashboard.astro:34-36` — „ta lista i typ poniżej muszą być trzymane
  w zgodzie RĘCZNIE. Klient Supabase powstaje bez typu `Database`
  (`src/lib/supabase.ts:9`), więc jego odpowiedź jest `any`”.
- `src/pages/zgloszenie/status/[token].astro:36-37` — „Typ zwracany przez `rpc()`
  jest `any` — zawężamy go jawnie, bo kształt definiuje migracja, a nie
  wygenerowane typy bazy”.

Dlatego w tabelach poniżej kolumna **„co wymusza”** prawie zawsze brzmi
*dyscyplina* albo *test*, a prawie nigdy *typ*.

---

## 1. DOWODY — graf statyczny

### 1.1 Gdzie mieszka kształt zgłoszenia

| Warstwa | Plik | Co dokładnie trzyma |
| --- | --- | --- |
| Typ encji | `src/types.ts:11-24` | `Submission` — 10 pól; `SubmissionStatus` (3 warianty); `NewSubmissionDto` (`Pick` z 6 pól); `SubmissionStatusView` (4 pola) |
| DDL | `supabase/migrations/20261217090000_create_submissions.sql:54-66` | `id, created_at, email, full_name, category_id, message, is_urgent, status` + 3 ograniczenia `check` |
| DDL (dopisane kolumny) | `…20261217121000…:16-17` (`access_token`), `…20261217160000…:17-19` (`confirmation_code`, `code_expires_at`), `…20261221130000…:12-13` (`handling_note`) | kolumny dokładane `alter table … add column if not exists` |
| Walidacja wejścia | `src/pages/api/submissions.ts:19-37` | `submissionSchema` (zod, 5 pól) |
| Walidacja potwierdzenia | `src/pages/api/submissions/confirm.ts:13-20` | `token: z.uuid()`, `code: /^\d{6}$/` |
| Walidacja panelu | `src/pages/api/submissions/handle.ts:22-30` | `id: z.uuid()`, `handling_note` max `HANDLING_NOTE_MAX_LENGTH` |
| Lista kolumn do odczytu | `src/pages/dashboard.astro:38` | `SUBMISSION_COLUMNS` — napis z 9 nazwami kolumn |
| Typ pozycji listy | `src/pages/dashboard.astro:40-43` | `SubmissionListItem` = `Pick<Submission, …>` (9 pól) |
| Kształt w testach e2e | `tests/e2e/db-client.ts:97-101, 116, 138, 165-173, 237, 252` | surowy SQL po `confirmation_code`, `code_expires_at`, `created_at`, `status`, `access_token` |

**[STRUKTURALNE] Tabela `public.submissions` ma 12 kolumn. Typ `Submission`
deklaruje 10 z nich** — brakuje `confirmation_code` i `code_expires_at`, a
`handling_note` doszedł później; różnica jest świadoma i opisana w
`src/pages/dashboard.astro:30-33`.

**[STRUKTURALNE] Liczba plików w `src/` + `supabase/migrations/` + `tests/e2e/`
wspominających daną kolumnę** (`grep -rl "\b<kol>\b"`):

| kolumna | pliki |
| --- | --- |
| `status` | 32 |
| `email` | 38 |
| `message` | 24 |
| `access_token` | 14 |
| `full_name` | 12 |
| `category_id` | 12 |
| `created_at` | 10 |
| `is_urgent` | 9 |
| `handling_note` | 8 (+ `HANDLING_NOTE_MAX_LENGTH` → 11 łącznie) |
| `confirmation_code` | 5 |
| `code_expires_at` | 5 |

(Liczby są zgrubne — łapią też komentarze i nazwy zmiennych. Nadają się jako
wartość odniesienia dla `ast-grep`, nie jako dokładny licznik referencji.)

### 1.2 Szwy interfejsu — cztery granice bez kompilatora

**Szew A: TypeScript ↔ PostgREST.**
**[STRUKTURALNE] Dokładnie 3 wywołania `.from("submissions")` w `src/`:**
`src/pages/api/submissions.ts:115` (insert), `src/pages/api/submissions/handle.ts:98`
(update), `src/pages/dashboard.astro:53` (select).
Insert w `submissions.ts:115-124` podaje **8 kluczy** literałem obiektowym —
literówka w nazwie kolumny przechodzi kompilację i wraca jako błąd PostgREST
w czasie wykonania.

**Szew B: TypeScript ↔ RPC.**
**[STRUKTURALNE] Dokładnie 3 wywołania `.rpc(` w `src/`:**
`confirm.ts:51` (`confirm_submission`), `dashboard.astro:65` (`is_parish_admin`),
`status/[token].astro:39` (`submission_status`).
Dwa z nich mają ręczną asercję typu (`as { data: … }`). Kontrakt wartości
zwracanych przez `confirm_submission` jest **powielony ręcznie** w
`confirm.ts:30`:
`const RPC_ERROR_CODES: FormErrorCode[] = ["not_found", "already_confirmed", "expired", "invalid_code"]`
— i to jedyne miejsce w repo, które **loguje** rozjazd kontraktu SQL↔TS
(`logFailure("confirm", "rpc_unknown_code", …)`, `confirm.ts:76`). Wzorzec godny
skopiowania, nie powtórzony nigdzie indziej.

**Szew C: formularz ↔ endpoint (`FormData`).**
Nazwy pól HTML są kontraktem wiązanym napisami:
`src/pages/zgloszenie.astro` deklaruje `name="email|full_name|category_id|message|is_urgent"`
(linie 39, 58, 74, 103, 117); `submissions.ts:69-75` czyta dokładnie te pięć
przez `form.get(…)`. Panel dokłada `id`, `filters`, `handling_note`, `action`
(`dashboard.astro` ↔ `handle.ts:63-83`).
Dodatkowo `handle.ts:87` rozpoznaje akcję po `form.get("action") === "handle"` —
wartość przycisku `<button name="action" value="handle">` w `dashboard.astro:386`.

**Szew D: endpoint ↔ UI (kody w query stringu).**
**[STRUKTURALNE] `FORM_ERROR_MESSAGES` w `src/lib/form-errors.ts` ma 26 kluczy.**
Przekierowania niosą kod, a nie tekst; strona tłumaczy przez `formErrorMessage()`
(`zgloszenie.astro:6`, `potwierdz/[token].astro:6`, `dashboard.astro:110`).
Drugi, **niezależny** słownik tego samego rodzaju: `emailFailureMessage` /
`EmailFailureReason` w `src/lib/email.ts`, konsumowany przez
`zgloszenie/wyslane.astro:10` i `zgloszenie/odrzucone.astro:8` przez parametr
`?mail=`.

### 1.3 Warstwy pochodne

**[STRUKTURALNE] Status jest mapowany na etykietę dla człowieka w dokładnie
dwóch miejscach, oba to literały obiektowe z kluczem `pending_confirmation:`**
(`grep -rn "pending_confirmation:" src/` → 2 trafienia):

1. `src/pages/dashboard.astro:112-116` — `statusLabels: Record<Submission["status"], string>`
   → `"Oczekuje na potwierdzenie" | "Nowe" | "Obsłużone"`
2. `src/pages/zgloszenie/status/[token].astro:70-89` — `statusCopy: Record<SubmissionStatusView["status"], {label, description, emoji}>`
   → `"Czeka na potwierdzenie" | "U księdza" | "Obsłużone"`

Oba są `Record<…>`, **więc kompilator wymusi uzupełnienie obu przy dopisaniu
czwartego wariantu do `SubmissionStatus`.** To jedyna twarda bramka w całej
warstwie pochodnej. Zwróć uwagę, że **etykiety dla tego samego stanu są różne**
(„Oczekuje na potwierdzenie” vs „Czeka na potwierdzenie”, „Nowe” vs „U księdza”) —
to celowe (dwie publiczności), ale oznacza, że nie da się ich scalić bez decyzji
produktowej.

**Trzecie, częściowe źródło:** `src/lib/submission-filters.ts:48-57` —
`FilterableSubmissionStatus = Exclude<SubmissionStatus, "pending_confirmation">`
plus `STATUS_VALUES … satisfies Record<FilterableSubmissionStatus, true>`.
`satisfies` wymusza decyzję „czy filtrowalny” przy każdym nowym statusie
(komentarz w linii 45-46 mówi o tym wprost). Panel buduje listę wyboru z
`FILTERABLE_STATUSES` (`dashboard.astro:121`), a plakietkę z `statusLabels` —
**dwa różne źródła w jednym pliku, świadomie** (`dashboard.astro:118-120`).

**Ukryty węzeł pochodny: redakcja logów.**
`src/lib/logging.ts:42-65` — `ZAKAZANE_KLUCZE` zawiera `"message"`, `"email"`,
`"full_name"`, `"handling_note"`, `"token"`, `"code"` — czyli **nazwy kolumn**.
`src/lib/logging.test.ts:78` powiela tę listę. Nowa kolumna niosąca treść lub
dane osobowe musi trafić tutaj, **ale nic tego nie wymusza** — lista jest
zwykłą tablicą napisów, bez związku typu z `Submission`.

**Treści e-maili:** `src/lib/email.ts` (`confirmationEmail`, `rejectionEmail`)
przyjmuje `code`, `categoryLabel`, `message`, `confirmUrl`, `statusUrl`
(`submissions.ts:157-163`). Kategoria trafia tam jako **etykieta**, nie id —
przez `findCategoryLabel()` z fallbackiem na surowe id.

### 1.4 Gdzie reguła żyje po stronie bazy, a gdzie po stronie TS

Zgodne z `context/domain/domain-distillation.md` (sekcja „Model vs code drift”).

| Reguła | TS | SQL | Ryzyko cichego rozjazdu |
| --- | --- | --- | --- |
| e-mail niepusty | `z.string().trim().pipe(z.email())` | `submissions_email_not_blank` (`…090000…:64`) | niskie — baza łapie tylko pustkę, formatu nie sprawdza |
| e-mail małymi literami | `submissions.ts:91` `email.toLowerCase()` | **brak** | **wysokie** — wyzwalacz limitu porównuje `email = new.email` dosłownie (`…122000…:23`); zapis z pominięciem endpointu omija limit. Udokumentowane jako **D-06** |
| `full_name` ≤ 120 znaków | zod `max(120)` | **brak** | średnie — **brak też `maxlength` w HTML** (`zgloszenie.astro:58-63`): jedyny z trzech pól tekstowych bez lustra |
| `message` 10–5000 | zod `min(10).max(5000)` | tylko `message_not_blank` | niskie-średnie; lustro HTML jest (`minlength="10" maxlength="5000"`, `zgloszenie.astro:106-107`) — ale to **dwa literały obok siebie**, nie wspólna stała |
| `handling_note` ≤ 500 | zod z `HANDLING_NOTE_MAX_LENGTH` | **brak** | niskie — jedna stała zasila zod, `maxlength` **i** tekst błędu (`handling-note.ts:25`, `handle.ts:26`, `dashboard.astro:351`, `form-errors.ts:66`) |
| `category_id` z listy | `z.enum(CATEGORY_IDS)` | `text not null`, **bez FK i bez `check`** | **wysokie** — każdy zapis poza endpointem przyjmie dowolny napis; UI pokaże wtedy surowe id (`dashboard.astro:331`, fallback `?? submission.category_id`) |
| status ∈ 3 wartości | typ `SubmissionStatus` | `submissions_status_check` (`…090000…:62-63`) | — endpoint zapisu **nie podaje `status`** (korzysta z `default`), więc TS i SQL nie stykają się tu w ogóle |
| limit 3 / 24 h | **brak** | wyzwalacz `enforce_daily_submission_limit` (`…122000…`) | TS rozpoznaje go po `code === "P0001"` + podciągu `daily_submission_limit_reached` (`submissions.ts:137-138`) — **kontrakt na treści komunikatu wyjątku** |
| TTL kodu 30 min | `CODE_TTL_MINUTES = 30` (`submissions.ts:14`) — **liczy datę w TS** | `confirm_submission` tylko porównuje `code_expires_at < now()` | średnie — SQL nigdzie nie zna liczby 30, migracja wspomina ją wyłącznie w komentarzu (`…160000…:8`) |
| kod = 6 cyfr | `generateCode()` + `regex(/^\d{6}$/)` | **brak** | niskie |
| wulgaryzmy | `src/lib/profanity.ts` | **brak** | — świadome, wpis nie powstaje w ogóle |
| niepotwierdzone niewidoczne dla księdza | **brak** (wypadło do `FilterableSubmissionStatus`) | polityki RLS (`…20261222110000…`) | — egzekwuje baza, a `handle.ts:98` czyta `.select("id")` właśnie po to, żeby zobaczyć ciche odfiltrowanie przez PostgREST |
| retencja 12 h | **brak** | `purge_unconfirmed_submissions` + `pg_cron` | obietnica terminu powielona w **dwóch tekstach UI**: `status/[token].astro:77-78` i `form-errors.ts:50-52` |

---

## 2. DOWODY — współzmiana z historii gita

Repozytorium: **161 commitów**. Metoda: `git log --format='%H' -- <ścieżka>`,
potem `git show --name-only --format='' <sha>`, zliczenie. `--follow` nie zmienia
wyniku — żaden z plików ścieżki zapisu nie był przenoszony.

### 2.1 `src/pages/api/submissions.ts` — 7 commitów w historii

Współwystępowanie (bez samego pliku, bez `context/`):

| razy | plik |
| --- | --- |
| 4 | `src/pages/zgloszenie/wyslane.astro` |
| 3 | `src/pages/dashboard.astro` |
| 3 | `src/pages/api/submissions/handle.ts` |
| 3 | `src/pages/api/submissions/confirm.ts` |
| 2 | `src/types.ts`, `src/pages/zgloszenie/status/[token].astro`, `…/potwierdz/[token].astro`, `…/odrzucone.astro`, `src/pages/zgloszenie.astro`, `src/lib/email.ts` |
| 1 | 5 migracji, `src/lib/profanity.ts`, `src/middleware.ts`, `vitest.config.ts` |

### 2.2 `src/types.ts` — **tylko 3 commity w całej historii**

`e615b60` (F-01), `ff5d27a` (S-04…S-09), `392c3b5` (handling_note).
Każdy z nich dotykał jednocześnie migracji **i** `dashboard.astro` **i**
`src/pages/api/submissions*`. Czyli: **typ encji rusza się wyłącznie razem
z DDL i z panelem.**

### 2.3 Zsumowana współzmiana całej ścieżki zapisu

(commity dotykające `submissions.ts` ∪ `confirm.ts` ∪ `handle.ts` ∪ `types.ts` ∪ `supabase/migrations/*`, z pominięciem `context/`)

| razy | plik |
| --- | --- |
| 9 | `src/pages/dashboard.astro` |
| 7 | `src/pages/api/submissions/handle.ts` |
| 7 | `src/pages/api/submissions.ts` |
| 4 | `src/pages/zgloszenie/wyslane.astro` |
| 3 | `src/types.ts`, `src/pages/api/submissions/confirm.ts`, **`src/lib/submission-filters.ts`** |
| 2 | `vitest.config.ts`, `eslint.config.js`, **`CLAUDE.md`**, `…/status/[token].astro`, `…/potwierdz/[token].astro`, `…/odrzucone.astro`, `zgloszenie.astro`, `submission-filters.test.ts`, `email.ts` |

**`src/pages/dashboard.astro` jest ośrodkiem grawitacyjnym zmiany — 9 na ~20
commitów ścieżki zapisu.**

### 2.4 Dwa commity wzorcowe

**`392c3b5` — „dodanie jednej kolumny”, przebieg rzeczywisty** (`handling_note`):

```
A  src/lib/handling-note.ts          <- nowy moduł normalizacji
A  src/lib/handling-note.test.ts
M  src/pages/api/submissions/handle.ts
M  src/pages/dashboard.astro
M  src/types.ts
A  supabase/migrations/20261221130000_handling_note.sql
(+ context/changes/…, context/foundation/roadmap.md)
```

**5 plików kodu + 1 migracja, w jednym commicie.** Żaden plik nie został
dopisany później jako poprawka — ten commit jest dowodem, że zasięg „jednej
kolumny” jest znany i mieści się w jednym podejściu.

**`7a8b1e1` + `878175b` + `034decc` + `ae03442` — „zmiana semantyki statusu”,
przebieg rzeczywisty** (F-02: niepotwierdzone znikają księdzu z oczu):

| commit | data | pliki |
| --- | --- | --- |
| `7a8b1e1` (p1) | 12-22 | **tylko** `…20261222110000_hide_unconfirmed_from_admin.sql` |
| `878175b` (p2) | 12-22 | `submission-filters.ts`, `submission-filters.test.ts`, `handle.ts`, `dashboard.astro` |
| `034decc` | 12-23 | `zgloszenie/status/[token].astro` (komunikat 404) |
| `ae03442` | 12-23 | `form-errors.ts`, `zgloszenie.astro` (treść o limicie dobowym) |

To jest **najmocniejszy dowód w całym badaniu**: reguła przestawiona w SQL
wymagała **czterech dalszych commitów w TypeScripcie, rozłożonych na dwa dni**,
i nic poza przeglądem ludzkim ich nie wymusiło. Dwa ostatnie to już poprawki
po recenzji implementacji.

---

## 3. POŁĄCZENIE — rozbieżności graf × historia

### R-1. `src/lib/logging.ts` — zależność w grafie, zero współzmiany

`ZAKAZANE_KLUCZE` zawiera nazwy kolumn (`message`, `email`, `full_name`,
`handling_note`). Graf statyczny wiąże ten plik z każdą kolumną niosącą treść.
Historia: `ZAKAZANE_KLUCZE` powstało w `c961ed2` (2026-12-22, faza 1/5
observability-logging) — czyli **dzień po** dodaniu `handling_note` (`392c3b5`,
12-21). Nazwa kolumny trafiła na listę **wstecz, przy sprzątaniu**, nie przy
dodawaniu kolumny.

**Interpretacja:** następne dodanie kolumny z treścią najprawdopodobniej
**nie dotknie** `logging.ts`. Nic o tym nie przypomni: lista to tablica napisów,
bez związku typu z `Submission`, a `logging.test.ts:78` powiela ją ręcznie.
To jest konkretne, dające się zamknąć ryzyko prywatności — bariera z PRD
obejmuje log (`logging.ts:14-19`), ale pilnuje jej wyłącznie dyscyplina.

### R-2. `src/pages/zgloszenie/wyslane.astro` — współzmiana bez zależności od kolumn

4 współwystąpienia z `submissions.ts` (drugi wynik w zestawieniu), a plik
**nie zna żadnej kolumny**: czyta wyłącznie `?token=` i `?mail=`
(`wyslane.astro:5,10`). Zależność jest od **kontraktu przekierowania**, nie od
kształtu danych. To znaczy, że zmiana ścieżki zapisu niemal zawsze zmienia
ekran potwierdzenia — i że graf oparty na importach by tego nie pokazał.

### R-3. `CLAUDE.md` w zestawieniu współzmiany (2 razy)

Plik reguł dla agenta zmienia się razem ze ścieżką zapisu. To sygnał, że część
kontraktu żyje w instrukcjach, nie w kodzie — i jednocześnie wyjaśnia R-4.

### R-4. Twierdzenie z `CLAUDE.md` jest nieprawdziwe

`CLAUDE.md` („Rendering mode”): *„API routes must export `const prerender = false`.”*

**[STRUKTURALNE] Spośród 8 tras API w `src/pages/api/` `prerender = false`
eksportuje 5.** Brakuje w: `src/pages/api/auth/signin.ts`,
`src/pages/api/auth/signup.ts`, `src/pages/api/auth/signout.ts`.
Wszystkie trzy trasy **zgłoszeń** mają deklarację, więc na ścieżce zapisu nic nie
jest złamane; przy `output: "server"` (`astro.config.mjs:11`) brak deklaracji i
tak nie zmienia zachowania. To rozbieżność dokumentu, nie usterka działania —
ale **dokładnie ten typ twierdzenia, który `ast-grep` zweryfikuje jednym
wzorcem.**

### R-5. Słownik błędów rozjechał się z własnym testem

**[STRUKTURALNE] `FORM_ERROR_MESSAGES` ma 26 kluczy; `ZNANE_KODY` w
`src/lib/form-errors.test.ts:10-35` ma 25 pozycji.** Brakuje
**`reset_link_invalid`** — kodu realnie produkowanego przez
`src/middleware.ts:29`.

Przyczyna jest strukturalna: `const ZNANE_KODY: FormErrorCode[] = [...]` to
tablica **typowana, ale nie wyczerpująca** — usunięcie kodu wywróci kompilację,
dodanie nowego przejdzie w ciszy. Ten sam wzorzec w `src/lib/email.test.ts:9`
(`KODY_PRZYCZYN: EmailFailureReason[]`) i w `tests/e2e/db-client.ts:165-167`
(ręcznie wypisana trójka statusów — komentarz przyznaje: „Dozwolone wartości są
wypisane z ręki, bo powtarzają ograniczenie `submissions_status_check`”).

Przeciwwaga istnieje w jednym miejscu i działa:
`satisfies Record<FilterableSubmissionStatus, true>` w `submission-filters.ts:50-53`.
**Wniosek: repo zna lekarstwo (`satisfies`), ale stosuje je w 1 z 4 miejsc.**

### R-6. Martwy kod błędu

**[STRUKTURALNE] `submission_save_failed` jest zadeklarowany w
`form-errors.ts:57` i wymieniony w teście, ale ma 0 producentów w `src/`** —
`submissions.ts:143` zwraca dziś `serviceUnavailable()`. Słownik rośnie,
a nic go nie odchudza.

---

## 4. ODPOWIEDZI NA TRZY PYTANIA

### 4.1 Dodanie jednej kolumny do `public.submissions` — ile plików?

**Minimum obowiązkowe: 5 plików** (potwierdzone commitem `392c3b5`).
**Realistycznie, z pełną higieną: 8–10.**

| # | plik | po co | co to wymusza |
| --- | --- | --- | --- |
| 1 | `supabase/migrations/<ts>_<opis>.sql` | `alter table … add column` | — (bez tego nic nie zadziała) |
| 2 | `src/types.ts` | pole w `Submission`, ewentualnie w `NewSubmissionDto` | **typ** — `Pick<>` wywróci kompilację przy literówce w nazwie pola |
| 3 | `src/pages/api/submissions.ts` (`:115-124`) **lub** `handle.ts` (`:89-91`) | zapis wartości | **dyscyplina** — obiekt insertu nie jest typowany |
| 4 | `src/pages/dashboard.astro:38` `SUBMISSION_COLUMNS` | dopisanie nazwy do napisu | **dyscyplina** — napis, `any` po drugiej stronie |
| 5 | `src/pages/dashboard.astro:40-43` `SubmissionListItem` | dopisanie do `Pick<>` | **typ**, ale tylko wobec `Submission` — **nie** wobec napisu z p. 4 |
| 6 | `src/lib/logging.ts:42-65` `ZAKAZANE_KLUCZE` + `logging.test.ts:78` | redakcja, jeśli kolumna niesie treść lub dane osobowe | **nic** — patrz R-1 |
| 7 | `src/pages/zgloszenie.astro` albo `dashboard.astro` (formularz) | pole wejściowe + lustro limitu (`maxlength`) | **dyscyplina** |
| 8 | schemat zod w odpowiednim endpoincie | walidacja | **dyscyplina** (baza nie ma odpowiednika — patrz 1.4) |
| 9 | `src/lib/<nowy-modul>.ts` + `.test.ts` | normalizacja `FormData`, jeśli pole tekstowe | wzorzec repo (L-02), nie przymus |
| 10 | `src/pages/zgloszenie/status/[token].astro` + `…20261217121000…` (`submission_status`) | **tylko** gdy kolumna ma być widoczna parafianinowi — RPC zwraca sztywne 4 kolumny | — |

**Dwa pola jednej kolumny, które rozjeżdżają się najłatwiej:**
`SUBMISSION_COLUMNS` (napis) ↔ `SubmissionListItem` (typ) w tym samym pliku,
8 wierszy od siebie. Kolumna dopisana do typu, a nie do napisu, da `undefined`
w czasie wykonania bez żadnego ostrzeżenia.

### 4.2 Dodanie czwartego stanu do `submissions.status` — co pęknie?

**[STRUKTURALNE] Literały statusu występują w 10 miejscach w 6 plikach
migracji.** Lista pełna:

| miejsce | plik:linia | charakter |
| --- | --- | --- |
| `default 'pending_confirmation'` | `…090000…:61` | wymaga nowej migracji |
| `check (status in (…))` | `…090000…:62-63` | **`alter table … drop constraint` + `add constraint`** — nie da się edytować starego pliku |
| `anon_insert_submissions … with check (status = 'pending_confirmation')` | `…090000…:83` | decyzja: czy anon może wstawić nowy stan |
| `authenticated_insert_submissions … with check (…)` | `…170000…:39` | jak wyżej, **drugi, bliźniaczy** |
| `confirm_submission`: `if row_record.status <> 'pending_confirmation'` | `…160000…:35` | nowy stan ⇒ `already_confirmed` |
| `confirm_submission`: `set status = 'submitted'` | `…160000…:50` | przejście docelowe |
| `admin_select_submissions … and status <> 'pending_confirmation'` | `…110000…:35` | **czy ksiądz widzi nowy stan** |
| `admin_update_submissions … and status <> 'pending_confirmation'` | `…110000…:41-42` | **czy ksiądz może go zmienić** |
| `purge_unconfirmed_submissions`: `where status = 'pending_confirmation'` | `…090000…(12-23):50` | czy retencja obejmuje nowy stan |
| `submission_status()` zwraca `status text` | `…121000…:20` | bez zmian, ale propaguje wartość na stronę publiczną |

Po stronie TypeScriptu:

| miejsce | co się stanie |
| --- | --- |
| `src/types.ts:9` `SubmissionStatus` | ręczne dopisanie wariantu |
| `src/pages/dashboard.astro:112-116` `statusLabels` | **kompilacja padnie** (`Record<Submission["status"], string>`) ✔ |
| `src/pages/zgloszenie/status/[token].astro:70-89` `statusCopy` | **kompilacja padnie** (`Record<SubmissionStatusView["status"], …>`) ✔ |
| `src/lib/submission-filters.ts:50-53` `STATUS_VALUES … satisfies` | **kompilacja padnie**, jeśli nowy stan nie jest w `Exclude<…>` ✔ |
| `src/lib/submission-filters.ts:48` `FilterableSubmissionStatus` | decyzja: filtrowalny czy nie |
| `src/pages/dashboard.astro:378` `submission.status !== "handled"` | **cicho** — warunek renderowania przycisku „Oznacz jako obsłużone”; nowy stan domyślnie go pokaże |
| `src/pages/api/submissions/handle.ts:90` `status: "handled" as const` | **cicho** — jedyne przejście w TS |
| `tests/e2e/db-client.ts:165-167` unia wypisana ręcznie | **cicho** — tablica nie `satisfies` |
| `src/lib/submission-filters.test.ts:41-48` | test „ignoruje `pending_confirmation`” może przestać opisywać prawdę |

**Podsumowanie:** **3 bramki kompilacji wyłapią nowy status**
(`statusLabels`, `statusCopy`, `STATUS_VALUES`), ale **4 miejsca przepuszczą go
w ciszy** (`dashboard.astro:378`, `handle.ts:90`, `db-client.ts:165`,
`submission-filters.test.ts`). Po stronie SQL **nie wyłapie go nic** —
ograniczenie `check` odrzuci wartość dopiero w czasie wykonania, kodem `23514`,
a polityki RLS będą działały „poprawnie” wedle starej reguły.

Największe ryzyko nie jest kompilacyjne, tylko **uprawnieniowe**: obie polityki
w `…20261222110000…` są zapisane **negatywnie** (`status <> 'pending_confirmation'`),
więc **nowy stan trafi do widoczności księdza automatycznie**, nawet jeśli nie
powinien. To fail-open. Dla kontrastu obie polityki INSERT są pozytywne
(`status = 'pending_confirmation'`) i fail-close.

### 4.3 Zmiana reguły walidacji w zod — czy baza ma odpowiednik?

**Dla 6 z 8 reguł walidacji na ścieżce zapisu baza nie ma odpowiednika.**
Zestawienie w 1.4. Trzy przypadki warte wypisania:

1. **`category_id`** — zod trzyma `z.enum(CATEGORY_IDS)`, baza ma goły
   `text not null`, bez FK i bez `check`. Poluzowanie albo zaostrzenie listy
   kategorii w `src/lib/categories.ts` **nie ma żadnego odbicia w bazie**, a
   istniejące wiersze z wycofanym id będą się renderować jako surowy napis
   (`dashboard.astro:331` ma fallback `?? submission.category_id`).
   `src/lib/categories.test.ts` sprawdza 4 grupy i brak duplikatów — **nie
   sprawdza zgodności z czymkolwiek w bazie** (bo nie ma z czym).
2. **`message` 10–5000** — zod i HTML mają te same liczby **jako dwa osobne
   literały** (`submissions.ts:32,35` vs `zgloszenie.astro:106-107`), a trzeci
   raz jako tekst w `form-errors.ts:52-53`. Baza sprawdza tylko „niepuste”.
   Repo ma na to wzorzec — `HANDLING_NOTE_MAX_LENGTH` jest jedną stałą dla zod,
   `maxlength` i komunikatu — ale nie zastosowało go do `message`.
3. **Limit dobowy** działa **odwrotnie**: reguła jest wyłącznie w bazie, a TS
   zna ją tylko przez `error.code === "P0001"` **i podciąg**
   `"daily_submission_limit_reached"` w komunikacie wyjątku (`submissions.ts:138`).
   Zmiana nazwy wyjątku w SQL przeniesie wszystkie trafienia limitu do gałęzi
   503 — komentarz w kodzie opisuje dokładnie ten scenariusz jako powód, dla
   którego dodano tam logowanie.

**Odpowiedź wprost: tak, rozjedzie się po cichu** — poza `handling_note`,
gdzie jedna stała domyka trzy miejsca, i poza statusem, gdzie ograniczenie
`check` zadziała (ale dopiero w czasie wykonania).

---

## 5. TABELA ZASIĘGU

| Zmiana | Pliki, które muszą pójść razem | Co to wymusza |
| --- | --- | --- |
| **Nowa kolumna (bez UI)** | migracja; `src/types.ts`; `submissions.ts` lub `handle.ts`; `dashboard.astro` (`SUBMISSION_COLUMNS` + `SubmissionListItem`) | **typ** w `Pick<>`; **dyscyplina** dla napisu z nazwami kolumn i dla obiektu insertu |
| **Nowa kolumna z treścią / PII** | j.w. + `src/lib/logging.ts` (`ZAKAZANE_KLUCZE`) + `logging.test.ts` | **nic** — czysta dyscyplina, historycznie uzupełniane wstecz (R-1) |
| **Nowa kolumna widoczna parafianinowi** | j.w. + migracja `create or replace function public.submission_status` + `SubmissionStatusView` w `types.ts` + `status/[token].astro` | **typ** na `SubmissionStatusView`; **dyscyplina** na zgodność z `returns table (…)` |
| **Nowe pole formularza** | `zgloszenie.astro` (`name=`, `maxlength`); schemat zod; `submissionErrorCode()` (`submissions.ts:46-60`); `form-errors.ts` (nowy kod); `form-errors.test.ts` (`ZNANE_KODY`) | **dyscyplina** — `ZNANE_KODY` nie jest wyczerpujące (R-5) |
| **Czwarty status** | nowa migracja (drop+add `check`); 4 polityki RLS; `confirm_submission`; `purge_unconfirmed_submissions`; `types.ts`; `dashboard.astro` (×2: `statusLabels`, warunek `!== "handled"`); `status/[token].astro`; `submission-filters.ts`; `handle.ts`; `db-client.ts` | **typ** w 3 miejscach (`Record`×2, `satisfies`×1); **ograniczenie** `check` dopiero w czasie wykonania; **dyscyplina** w 4 miejscach; polityki RLS **fail-open** |
| **Zmiana reguły zod** | schemat zod; lustro w HTML; komunikat w `form-errors.ts`; (opcjonalnie) ograniczenie `check` w nowej migracji | **nic** dla 6 z 8 reguł — patrz 4.3. Wyjątek: `HANDLING_NOTE_MAX_LENGTH` (jedna stała → 3 miejsca) |
| **Zmiana kontraktu przekierowania** (`?error=`, `?mail=`, `?token=`) | endpoint; `form-errors.ts` **lub** `email.ts`; strona docelowa; test słownika | **typ** `FormErrorCode` chroni **producenta** (literówka w endpoincie = błąd kompilacji); **nie chroni** konsumenta ani kompletności testu |
| **Zmiana reguły SQL (RLS, wyzwalacz, funkcja)** | migracja — **i nic więcej nie pęknie** | **nic.** Dowód: `7a8b1e1` → cztery dalsze commity TS przez dwa dni (2.4) |

---

## 6. BIAŁE PLAMY

1. **Nie uruchamiałem testów ani kompilatora.** Twierdzenia o „kompilacja
   padnie” są czytane z typów (`Record<…>`, `satisfies`, `Pick<>`), nie
   zweryfikowane uruchomieniem `npm run lint` / `tsc`.
2. **Nie sprawdziłem stanu produkcyjnej bazy.** Czy migracje są zaaplikowane,
   czy `pg_cron` faktycznie działa, czy stoją tam wiersze `[DANE TESTOWE]`
   (Q-05 z destylacji domeny) — poza zasięgiem odczytu repo.
3. **Nie zbadałem `supabase/config.toml` ani konfiguracji GoTrue** — część reguł
   (`enable_signup`, `minimum_password_length`) żyje poza repozytorium (Q-07).
4. **Liczby „plików na kolumnę” w 1.1 są zgrubne** — `grep -rl "\b<kol>\b"`
   łapie komentarze, nazwy zmiennych i teksty w `context/`. Do weryfikacji
   `ast-grep` nadają się twierdzenia oznaczone `[STRUKTURALNE]`, nie ta tabela.
5. **Pominąłem ścieżkę auth** poza tym, co stykało się ze zgłoszeniami
   (`middleware.ts`, `prerender`). Współzmiana `submissions.ts` ↔ `api/auth/*`
   (2 razy) pochodzi z commitów przekrojowych (`6e61319` — kody błędów,
   `1363689` — logowanie), a nie z zależności ścieżki zapisu.
6. **Nie oceniałem, czy zasięg jest „za duży”.** Dokument mierzy, co rusza się
   razem; decyzja, czy to boli, należy do głównego agenta.

---

## 7. TWIERDZENIA DO WERYFIKACJI PRZEZ `ast-grep`

| # | Twierdzenie | Liczba | Jak sprawdzić |
| --- | --- | --- | --- |
| S-1 | Brak generowania typów z bazy; `createServerClient` bez parametru `Database` | 0 trafień / 1 wywołanie | wzorzec `createServerClient($$$)` w `src/lib/supabase.ts` |
| S-2 | Wywołania `.from("submissions")` w `src/` | **3** | `$A.from("submissions")` |
| S-3 | Wywołania `.rpc(` w `src/` | **3** | `$A.rpc($$$)` |
| S-4 | Słowniki mapujące status na tekst (literał obiektowy z kluczem `pending_confirmation`) | **2** | `{ pending_confirmation: $$$ }` |
| S-5 | Tabela `public.submissions` ma 12 kolumn; `Submission` deklaruje 10 | 12 / 10 | zliczenie pól interfejsu + `add column` w migracjach |
| S-6 | Literały statusu w `supabase/migrations/*.sql` | **10 w 6 plikach** | grep po `'pending_confirmation'|'submitted'|'handled'` |
| S-7 | Trasy API eksportujące `prerender = false` | **5 z 8** | `export const prerender = false` |
| S-8 | Klucze `FORM_ERROR_MESSAGES` vs pozycje `ZNANE_KODY` | **26 vs 25** (brak `reset_link_invalid`) | zliczenie właściwości literału obiektowego i elementów tablicy |
| S-9 | Kody błędów bez producenta w `src/` | **≥1** (`submission_save_failed`) | różnica zbiorów klucz ↔ `?error=$KOD` |
| S-10 | Użycia `satisfies Record<…>` jako bramki wyczerpania | **1** (`submission-filters.ts:53`) wobec **3** ręcznych tablic (`form-errors.test.ts:10`, `email.test.ts:9`, `db-client.ts:165`) | `$A satisfies Record<$$$>` |
| S-11 | Pola formularza zgłoszenia (`name=`) vs odczyty `form.get()` w `submissions.ts` | **5 vs 5** | atrybut `name` w `zgloszenie.astro` ↔ `form.get($S)` |
| S-12 | Pola tekstowe z lustrem limitu w HTML | **2 z 3** (`message`, `handling_note`; brak dla `full_name`) | `maxlength` ↔ `.max($N)` w zod |
