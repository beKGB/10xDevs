# 1 — Ścieżka zgłoszenia: od formularza do statusu

Badanie czytające, `submission-flow-analysis`, 2026-12-23. Wszystkie kotwice `path:line`
zweryfikowane w tej sesji (`cat -n`, `grep -n`). Słownictwo za `context/domain/glossary.md`.

Zakres: możliwości `zgloszenie-wyslanie`, `zgloszenie-potwierdzenie`, `kanal-email`,
`prywatnosc-i-rls`, `obserwowalnosc` z `context/map/repo-map.md`.

---

## 1. Sekwencja — dowody

### 1.1 Wejście: formularz

| krok | dowód |
|---|---|
| Strona formularza, serwerowy HTML | `src/pages/zgloszenie.astro:28` — `<form method="POST" action="/api/submissions">` |
| Komunikat błędu z poprzedniej próby odczytywany z `?error=` | `src/pages/zgloszenie.astro:6`, render `:22-26` |
| Pole **adres e-mail**, wymagane | `src/pages/zgloszenie.astro:36-44`; informacja o limicie dobowym `:45-48` |
| Pole **imię i nazwisko**, nieobowiązkowe | `src/pages/zgloszenie.astro:55-62` |
| Pole **rodzaj sprawy**, `select` z `CATEGORY_GROUPS` | `src/pages/zgloszenie.astro:72-91`, źródło `src/lib/categories.ts:21+` |
| Pole **treść zgłoszenia**, `minlength=10`, `maxlength=5000` | `src/pages/zgloszenie.astro:101-110` |
| Znacznik **„pilne"**, checkbox `is_urgent` | `src/pages/zgloszenie.astro:113-126` |
| Middleware biegnie na każdym żądaniu, `/zgloszenie` **nie jest** chronione | `src/middleware.ts:5` (`PROTECTED_ROUTES = ["/dashboard"]`), `:80-84` |

**[STRUKTURALNE]** W całym obiegu zgłoszenia nie ma ani jednej wyspy React: jedyne dyrektywy
`client:*` w `src/pages/` i `src/layouts/` to `auth/signin.astro:16` i `auth/signup.astro:16`.
W `src/pages/zgloszenie.astro` ani w `src/pages/zgloszenie/**` nie ma też żadnego `<script>`.
Cała ścieżka parafianina działa na zwykłym POST-cie formularza i przekierowaniach 302.

### 1.2 Endpoint zapisu — dokładna kolejność operacji

`src/pages/api/submissions.ts`, `export const POST` od `:67`.

| # | operacja | linia | niepowodzenie |
|---|---|---|---|
| 1 | `await context.request.formData()` | `:68` | brak `try` — wyjątek = 500 z runtime'u (biała plama 4.1) |
| 2 | `submissionSchema.safeParse(...)` (zod) | `:70-76`, schemat `:18-33` | `:78-80` → 302 `/zgloszenie?error=<kod>`; mapowanie pola na kod w `submissionErrorCode` `:45-60` |
| 3 | `createClient(headers, cookies)` | `:82` | `:83-89` → **503** `serviceUnavailable()`; log `[config] client_unavailable` powstaje w `src/lib/supabase.ts:14-17` |
| 4 | normalizacja adresu: `toLowerCase()` | `:91` | — |
| 5 | **filtr wulgaryzmów** `containsProfanity(message)` | `:95`, implementacja `src/lib/profanity.ts:49-54` | trafienie → `rejectionEmail()` `:99`, `send()` `:100`, 302 `/zgloszenie/odrzucone[?mail=<reason>]` `:104-105`. **Wiersz nie powstaje w ogóle.** |
| 6 | `access_token = crypto.randomUUID()` | `:112` | — |
| 7 | `confirmationCode = generateCode()` (6 cyfr z `crypto.getRandomValues`) | `:113`, generator `:63-65` | — |
| 8 | `supabase.from("submissions").insert({...})` | `:115-124` | `:126-149`: zawsze `logFailure("submission","insert_failed", …)` `:130-134`; następnie rozgałęzienie: `code === "P0001"` + `message.includes("daily_submission_limit_reached")` → 302 `?error=submission_daily_limit` `:141-145`; **każdy inny błąd → 503** `:148` |
| 9 | `confirmationEmail({...})` + `send()` | `:155-163`, treść `src/lib/email.ts:171-205` | nieudana wysyłka **nie wycofuje zapisu** (komentarz `:152-154`); kod przyczyny jedzie w `&mail=` `:167` |
| 10 | 302 `/zgloszenie/wyslane?token=<access_token>[&mail=<reason>]` | `:168` | — |

Kolejność jest wiążąca w dwóch miejscach:
filtr treści **przed** insertem (`:95` < `:115`), więc odrzucone zgłoszenie nie dotyka bazy;
insert **przed** wysyłką (`:115` < `:163`), więc token i kod istnieją w wierszu, zanim
cokolwiek pójdzie w świat.

**[STRUKTURALNE]** `src/pages/api/submissions.ts` nie zawiera ani jednego `try`/`catch`
(grep po pliku: jedyne trafienie `:87` to słowo „przyczyne" w komentarzu). Bezpieczeństwo
całej ścieżki opiera się na tym, że `send()` nie rzuca — `src/lib/email.ts:109-115` (fetch)
i `:73-79` (`odczytajCialo`) obejmują obie drogi wyjścia.

**[STRUKTURALNE]** Jedyne wywołanie `.insert(` w `src/` to `src/pages/api/submissions.ts:115`.
Pozostałe operacje piszące po tabeli to `UPDATE` w panelu księdza
(`src/pages/api/submissions/handle.ts:98`) oraz `UPDATE` wewnątrz funkcji SQL
`confirm_submission`.

**[STRUKTURALNE]** Jedyne dwa wywołania `send()` w `src/` to
`src/pages/api/submissions.ts:100` (odrzucenie) i `:163` (kod weryfikacyjny).

**[STRUKTURALNE]** Wszystkie pliki w `src/pages/api/**` eksportujące `prerender = false`
to pięć sztuk: `submissions.ts:11`, `submissions/confirm.ts:8`, `submissions/handle.ts:10`,
`auth/forgot-password.ts:6`, `auth/reset-password.ts:6`. `auth/signin.ts`, `auth/signup.ts`
i `auth/signout.ts` tej linii **nie mają** — patrz biała plama 4.4.

**[STRUKTURALNE]** Walidacja wejścia obu endpointów tej ścieżki idzie przez zod
`safeParse` (`submissions.ts:70`, `submissions/confirm.ts:34`). Wyjątkiem jest strona
statusu, która waliduje token własnym wyrażeniem regularnym, nie zodem —
`src/pages/zgloszenie/status/[token].astro:22-23`.

**[STRUKTURALNE]** Wszystkie trzy wywołania `supabase.rpc(` w `src/`:
`submissions/confirm.ts:51` (`confirm_submission`), `zgloszenie/status/[token].astro:39`
(`submission_status`), `dashboard.astro:65` (`is_parish_admin`).

### 1.3 Warstwa danych — co ustawia aplikacja, co baza

Tabela `public.submissions`, `supabase/migrations/20261217090000_create_submissions.sql:50-66`.

| kolumna | kto ustawia | dowód |
|---|---|---|
| `id` | baza, `default gen_random_uuid()` | `20261217090000:51` |
| `created_at` | baza, `not null default now()` | `20261217090000:52` |
| `email` | aplikacja, po `toLowerCase()` | `submissions.ts:91`, `:116`; `check length(btrim(email)) > 0` `20261217090000:64` |
| `full_name` | aplikacja; pusty napis zamieniany na `null` | `submissions.ts:117` |
| `category_id` | aplikacja, wartość z `CATEGORY_IDS` | `submissions.ts:118`; typ `text`, **bez** ograniczenia w bazie `20261217090000:57` |
| `message` | aplikacja | `submissions.ts:119`; `check length(btrim(message)) > 0` `20261217090000:65` |
| `is_urgent` | aplikacja (`value === "on"`) | `submissions.ts:32`, `:120`; `default false` `20261217090000:59` |
| `status` | **baza**, `default 'pending_confirmation'` — aplikacja nie podaje | `20261217090000:61`; `check` na trzy wartości `:62-63` |
| `access_token` | **aplikacja** (mimo `default gen_random_uuid()` w bazie) | `submissions.ts:112`, `:121`; kolumna + `unique index` `20261217121000:6-10` |
| `confirmation_code` | aplikacja | `submissions.ts:113`, `:122`; kolumna nullable `20261217160000:10-12` |
| `code_expires_at` | aplikacja, `now + 30 min` | `submissions.ts:14`, `:123` |
| `handling_note` | wyłącznie panel księdza | `20261221130000_handling_note.sql:19-20` |

Dlaczego token powstaje w aplikacji, a nie w bazie: rola `anon` nie ma `SELECT`,
więc wartości wygenerowanej przez Postgresa nie dałoby się odczytać —
`submissions.ts:110-111`.

Bramki, przez które insert musi przejść:
- **polityka `with check (status = 'pending_confirmation')`** — osobno dla `anon`
  (`20261217090000:81-83`) i dla `authenticated` (`20261221170000:37-39`). Druga powstała,
  bo zalogowana przeglądarka wysyła żądanie jako `authenticated` i odbijała się od RLS
  (`20261221170000:1-17`);
- **`GRANT INSERT`** — `20261217101500:15` (anon), `20261221170000:44` (authenticated);
- **wyzwalacz `submissions_daily_limit`**, `before insert`, `20261217122000:35-39`;
  funkcja `enforce_daily_submission_limit()` liczy wiersze o tym samym `email`
  z okna `now() - interval '1 day'` i przy `>= 3` rzuca `P0001` `20261217122000:21-29`.
  Okno jest **przesuwne**, nie kalendarzowe (`:24`).

Czego nie ma świadomie: **brak polityki SELECT dla `anon`** (`20261217090000:85-86`) oraz
**brak polityki DELETE dla jakiejkolwiek roli** (`20261217090000:99`).

### 1.4 Potwierdzanie

| krok | dowód |
|---|---|
| Strona z polem na kod, token w polu ukrytym | `src/pages/zgloszenie/potwierdz/[token].astro:24-25`, pole `code` `:30-41` |
| Komunikat błędu z `?error=` | `potwierdz/[token].astro:6`, render `:18-22` |
| Walidacja: `token` jako `uuid`, `code` jako sześć cyfr | `src/pages/api/submissions/confirm.ts:12-18`, `safeParse` `:34` |
| Błąd walidacji → 302 z `confirm_code_invalid` / `confirm_token_invalid` | `confirm.ts:38-42`; adres powrotny `:36` (przy nietekstowym tokenie: `/zgloszenie`) |
| Brak klienta bazy → **503** | `confirm.ts:44-49` |
| `supabase.rpc("confirm_submission", { token, code })` | `confirm.ts:51-54` |
| Błąd RPC → log `[confirm] rpc_failed` + **503** | `confirm.ts:57-60` |
| Pusty wynik (złamany kontrakt SQL) → log `rpc_contract_broken` + **503** | `confirm.ts:62-68` |
| Wynik ≠ `"ok"` → tylko kody z białej listy jadą do adresu | `confirm.ts:29`, `:70-82`; nieznany kod → log `rpc_unknown_code` `:77-80` i ogólny `confirm_failed` `:82` |
| Sukces → log `[confirm] confirmed` + 302 `/zgloszenie/status/<token>?potwierdzone=1` | `confirm.ts:87`, `:89` |

Funkcja SQL `public.confirm_submission(token uuid, code text)`,
`supabase/migrations/20261217160000_confirmation_code.sql:20-57`, `security definer`,
`grant execute` dla `anon` i `authenticated` (`:59-60`). Kody wyniku:

| kod | warunek w SQL | co widzi parafianin |
|---|---|---|
| `not_found` | `:29-33` — brak wiersza o tym tokenie | „Nie znaleziono zgłoszenia dla tego linku." `src/lib/form-errors.ts:65` |
| `already_confirmed` | `:35-37` — `status <> 'pending_confirmation'` (więc także `handled`) | „To zgłoszenie zostało już potwierdzone." `form-errors.ts:66` |
| `expired` | `:39-41` — `code_expires_at` jest `null` albo minęło | „Kod stracił ważność. Wyślij zgłoszenie jeszcze raz…" `form-errors.ts:67` |
| `invalid_code` | `:43-45` — kod się nie zgadza | „Kod się nie zgadza. Sprawdź go w wiadomości e-mail." `form-errors.ts:68` |
| `ok` | `:49-55` — `status := 'submitted'`, `confirmation_code := null`, `code_expires_at := null` | przekierowanie na stronę statusu z `?potwierdzone=1` |

Kolejność warunków w funkcji jest istotna: **wygaśnięcie sprawdzane przed porównaniem
kodu** (`:39` < `:43`), więc po 30 minutach parafianin dostaje „kod stracił ważność",
a nie „kod się nie zgadza", nawet gdy przepisał go poprawnie.

Dopiero od tego momentu zgłoszenie widzi ksiądz: polityka SELECT admina ma warunek
`status <> 'pending_confirmation'` (`20261222110000:33-35`), tak samo `using` polityki
UPDATE (`:40-43`). `confirm_submission` omija to jako `security definer` (`20261222110000:24-25`).

### 1.5 Retencja — gałąź, która kasuje wiersz bez udziału użytkownika

- Funkcja `public.purge_unconfirmed_submissions()` kasuje wiersze
  `status = 'pending_confirmation' and created_at < now() - interval '12 hours'`
  i zwraca ich liczbę — `supabase/migrations/20261223090000_purge_unconfirmed_submissions.sql:41-56`.
- Bez `security definer`: woła ją wyłącznie `postgres`, właściciel tabeli z `BYPASSRLS`,
  któremu brak polityki DELETE niczego nie zabrania (`20261223090000:21-26`).
- `revoke execute` od `public` **oraz** jawnie od `anon, authenticated, service_role`
  (`:62`, `:72`) — powód: Supabase domyślnie nadaje `anon=X` funkcjom w schemacie
  `public`, co sprawdzono na `parish-test` (`:64-71`).
- Harmonogram: `pg_cron`, zadanie `purge-unconfirmed-submissions`, `'0 * * * *'`,
  `20261223091000_schedule_unconfirmed_purge.sql:44`, `:49-52` (zdjęcie przed założeniem),
  `:62-66`. Obietnica mechanizmu to **12–13 godzin**, nie dokładnie 12 (`:6-8`).
- Próg liczony od `created_at`, nie od `code_expires_at`, bo ta druga kolumna jest
  nullable i ustawia ją wyłącznie aplikacja (`20261223090000:28-32`).
- Parafianin jest o tym uprzedzony **zanim** wiersz zniknie: opis statusu
  „Czeka na potwierdzenie" mówi o 12 godzinach —
  `src/pages/zgloszenie/status/[token].astro:78-80`; po fakcie tłumaczy to komunikat 404
  `:119-123`.
- Asercje: `tests/e2e/unconfirmed-retention.spec.ts` — stoją na tokenach z danego
  przebiegu, nigdy na liczbie zwróconej przez funkcję (`:28-37`).

### 1.6 Odczyt zwrotny — strona statusu

`src/pages/zgloszenie/status/[token].astro`.

| krok | dowód |
|---|---|
| Klient bazy; jego brak = awaria, nie błąd parafianina | `:10`, `:25-29` → `awaria = true` |
| Token walidowany regexem **przed** RPC (żeby skany botów nie zaśmiecały kanału błędu) | `:17-23`, `:30-32` → `notFound = true`, bez logu |
| `supabase.rpc("submission_status", { token })` | `:39-42` |
| Błąd RPC → log `[status] rpc_failed` + `awaria` | `:44-48` |
| Zero wierszy → `notFound` | `:49-50` |
| `notFound` → kod odpowiedzi **404** (treść strony ta sama) | `:56-61` |
| `awaria` → kod **503** + `Cache-Control: no-store` | `:63-68` |

Funkcja `public.submission_status(token uuid)`,
`20261217121000_submission_access_token.sql:19-29`, `security definer`,
`grant execute` dla `anon` i `authenticated` (`:31-32`).
Zwraca **wyłącznie** `status, created_at, category_id, is_urgent` (`:20`, `:26-27`).

Parafianin widzi: etykietę i opis stanu (`[token].astro:70-92`), rodzaj sprawy
(`:139-141`), datę wysłania (`:142-145`), oznaczenie „Pilne" gdy ustawione (`:146-151`)
oraz zdanie o tym, że treści tu nie będzie (`:154-157`).

Czego **nie** widzi, celowo: `message`, `email`, `full_name` — funkcja ich nie zwraca
(`20261217121000:14-18`), typ `SubmissionStatusView` też nie (`src/types.ts:36-41`).
Nie widzi też `handling_note`: notatka księdza nigdy nie trafia do parafianina
(glosariusz, „notatka").

Trzy stany na ekranie: `pending_confirmation` → „Czeka na potwierdzenie" (`:71-81`),
`submitted` → „U księdza" (`:82-86`), `handled` → „Obsłużone" (`:87-91`).

### 1.7 Ekran po wysłaniu i ekran odrzucenia

`src/pages/zgloszenie/wyslane.astro`: token z query (`:5`), kod przyczyny awarii poczty
z `?mail=` tłumaczony przez `emailFailureMessage` (`:10`, `src/lib/email.ts:160-168`),
prywatny **link do statusu** składany z originu i tokenu (`:11`, render `:46-59`).
Przy udanej wysyłce dodatkowo przycisk „Wpisz kod z e-maila" (`:35-42`).
Przy nieudanej — ramka ostrzegawcza mówiąca wprost, że sprawa jest zapisana, ale bez
kodu nie trafi do księdza (`:20-26`).

`src/pages/zgloszenie/odrzucone.astro`: zdanie „Wysłaliśmy Ci o tym informację e-mailem"
pojawia się **tylko** gdy wysyłka naprawdę się udała (`:8`, `:18`); zachęta do napisania
sprawy innymi słowami `:20-28`.

---

## 2. Diagram obiegu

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

---

## 3. Interpretacja

**3.1 Zapis i wysyłka są rozdzielone świadomie i konsekwentnie.** Wiersz powstaje przed
wysyłką, a każda awaria kanału kończy się tym samym przekierowaniem co sukces, tylko
z parametrem `mail=` (`submissions.ts:167-168`). Konsekwencja: zgłoszenie nigdy nie ginie
z powodu poczty, ale **bez kodu nie da się go dokończyć** — nie ma endpointu ponawiającego
wysyłkę kodu (jedyne dwa `send()` to `:100` i `:163`). Jedyna droga dla parafianina
to wysłać zgłoszenie od nowa, co zużywa kolejne miejsce w limicie dobowym.

**3.2 Limit dobowy liczy również zgłoszenia niepotwierdzone.** Wyzwalacz nie ma warunku
na `status` (`20261217122000:21-25`), a wiersz powstaje przed potwierdzeniem. Trzy nieudane
podejścia (np. przy wyłączonym kanale e-mail) wyczerpują limit na 24 godziny — mimo że
żadne z tych zgłoszeń nie trafiło do księdza. Retencja częściowo to łagodzi: po 12 godzinach
martwe wiersze znikają i miejsce wraca wcześniej. `src/lib/form-errors.ts:50-54` świadomie
tego nie obiecuje w komunikacie.

**3.3 Bariera prywatności jest egzekwowana w bazie, nie w kodzie** — trzy niezależne
mechanizmy: brak polityki SELECT dla `anon`, wąski kształt `submission_status()`, warunek
`status <> 'pending_confirmation'` w politykach księdza. Ale **treść zgłoszenia opuszcza
system jedną drogą**: `confirmationEmail()` wkleja pełny `message` do wiadomości
(`src/lib/email.ts:193-197`), więc trafia do Brevo i do skrzynki parafianina. Jest to
zgodne z FR-003 i wygląda na decyzję, nie przeoczenie, ale to jedyny punkt, w którym
„nie widzi jej nikt poza księdzem" ma wyjątek.

**3.4 Granica 503/302 jest trzymana spójnie w całym obiegu**: awaria infrastruktury
(brak klienta, padnięty insert, padnięty RPC) → 503 z `serviceUnavailable()`
(`src/lib/http-errors.ts:37`); błąd parafianina, odmowa RLS i limit dobowy → 302 z kodem
w adresie. Strona statusu robi to samo przez `Astro.response.status` (`:60`, `:66`).
Kontrakt opisany wprost w `src/lib/http-errors.ts:10-14`.

**3.5 Posiadanie linku statusu to nie to samo co dostęp do sprawy.** Ten sam `access_token`
adresuje stronę potwierdzania i stronę statusu, ale potwierdzenie wymaga dodatkowo kodu
z e-maila (`confirm_submission` `:43-45`), a status nie ujawnia treści. Przechwycony link
daje wiedzę „ktoś pisał w sprawie z kategorii X dnia Y" i nic więcej.

**3.6 Obserwowalność ma dziurę dokładnie na ścieżce zapisu.** `logSuccess` jest wywoływane
w dwóch miejscach: `confirm.ts:87` i `handle.ts:134`. Na „zgłoszenie zapisane" nie ma
żadnego zdarzenia sukcesu, więc spadek liczby zapisów do zera jest w logu nieodróżnialny
od spokojnego dnia — czyli dokładnie ta ślepota, którą `src/lib/logging.ts:142-148`
nazywa brakiem pulsu, zostawiona na pierwszym kroku obiegu.

**3.7 `submission_save_failed` to martwy kod.** Komunikat stoi w
`src/lib/form-errors.ts:59`, ale żaden plik w `src/pages/` go nie używa (trafienia
tylko w `form-errors.ts` i `form-errors.test.ts`) — gałąź nieudanego insertu kończy się
dziś 503, a nie przekierowaniem. Tak samo `config_missing` nie jest używane na tej ścieżce,
tylko w `src/pages/api/auth/*`.

**3.8 Jedna awaria, dwie różne strony.** Przy nieudanej wysyłce na ścieżce odrzucenia
parametr jest `?mail=` (`submissions.ts:104`), a na ścieżce zapisu `&mail=`
(`:167`) — bo tam w adresie stoi już `token`. Oba czyta ta sama funkcja
`emailFailureMessage`, więc rozjazd jest tylko składniowy.

---

## 4. Białe plamy

1. **Zachowanie przy wyjątku z `formData()`** (`submissions.ts:68`) — nieobjęte żadnym
   `try`. Nie ustaliłem, co pokazuje adapter Cloudflare przy nieprawidłowym body;
   prawdopodobnie `src/pages/500.astro`, ale tego nie sprawdziłem.
2. **Czy `pg_cron` faktycznie założył zadanie na produkcji.** Migracja
   `20261223091000:10-14` sama mówi, że dostępność rozszerzenia na darmowym planie Supabase
   nie została potwierdzona. Nie weryfikowałem stanu `cron.job` — to wymagałoby dostępu
   do bazy, a badanie jest czytające po repozytorium.
3. **Czy `category_id` niezgodny z listą da się wstawić.** W bazie kolumna to zwykły `text`
   bez `check` (`20261217090000:57`); jedyną obroną jest `z.enum(CATEGORY_IDS)`
   (`submissions.ts:26`). Nie sprawdzałem, czy istnieje inna droga zapisu niż ten endpoint.
4. **Brak `prerender = false` w `src/pages/api/auth/{signin,signup,signout}.ts`** — wykryte
   przy weryfikacji twierdzenia strukturalnego. Poza zakresem tej ścieżki, ale sprzeczne
   z konwencją z CLAUDE.md; nie ustaliłem, czy w trybie `output: "server"` ma to jakikolwiek
   skutek.
5. **Co się dzieje z wierszem `pending_confirmation`, który przeżył 30 minut, ale nie 12
   godzin.** Formalnie da się go jeszcze otworzyć na stronie statusu, ale potwierdzić już
   nie (`expired`). Nie znalazłem w repo miejsca, które by taki wiersz oznaczało lub zliczało.
6. **Ścieżka powiadomienia księdza.** Nie znalazłem żadnego powiadomienia o nowym
   potwierdzonym zgłoszeniu — glosariusz mówi, że „pilne" niczego nie wyzwala (FR-010
   wycofane). Nie weryfikowałem jednak, czy ksiądz dowiaduje się o sprawie inaczej niż
   przez samodzielne wejście do panelu.
