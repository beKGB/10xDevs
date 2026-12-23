---
agent: podagent 1 z 3 — kształt obecny
change: refactor-opportunities
date: 2026-12-23
head: e6dffe5
branch: refactor-opportunities
scope: D-1, D-2, D-3, D-8, B-1, B-2 — wyłącznie opis stanu, bez projektowania
method: odczyt plików + grep; numery wierszy zweryfikowane w tej sesji na e6dffe5
inputs: context/changes/submission-flow-analysis/research.md (a67ca1e), context/map/repo-map.md, context/domain/domain-distillation.md
---

# Kształt sześciu kandydatów

Tryb eksploracji. Żadnej zmiany w kodzie. Ustalenia z `submission-flow-analysis/research.md`
traktuję jako zebrane dowody — poniżej je **lokalizuję i mierzę**, nie wyprowadzam na nowo.

**Uwaga o commicie.** Badanie wejściowe powstało na `a67ca1e`; ta sesja czyta `e6dffe5`.
Wszystkie numery wierszy poniżej są odczytane dziś. Tam, gdzie różnią się od cytatu
z research.md, zapisuję to wprost.

**Konwencja znaczników:** `evidence` — odczytane z pliku, z kotwicą `path:line`.
`inference` — wniosek z zestawienia dwóch lub więcej dowodów. `unknown` — nie ustaliłem.
`[STRUKTURALNE]` — twierdzenie o liczności, wyłączności („tylko tutaj"), pokryciu.

---

## D-1 · Polityki RLS księdza zapisane negatywnie

### Gdzie dokładnie żyje

| element | kotwica | co tam stoi |
|---|---|---|
| polityka SELECT (negatywna) | `supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:33-35` | `using (public.is_parish_admin() and status <> 'pending_confirmation')` | 
| polityka UPDATE (negatywna) | `…20261222110000…:40-43` | `using (… and status <> 'pending_confirmation')`, `with check (public.is_parish_admin())` |
| poprzednie definicje (bez warunku stanu) | `supabase/migrations/20261217090000_create_submissions.sql:90-92`, `:95-97` | `using (public.is_parish_admin())` |
| predykat uprawnienia | `…20261217090000…:37-43` (`create or replace function public.is_parish_admin()`), `revoke`/`grant` `:47-48` | jedyna nazwana abstrakcja w politykach |
| źródło prawdy o zbiorze stanów | `…20261217090000…:61` (`default 'pending_confirmation'`), `:62-63` (`constraint submissions_status_check check (status in (…))`) | trzy literały w jednym `check` |
| uzasadnienie i instrukcja wycofania | `…20261222110000…:1-27` | komentarz 27 wierszy, w tym `:27` „Wycofanie: odtworzyć definicje z 20261217090000:90-97" |

`evidence` — treść obu polityk odczytana dosłownie.
`evidence` — `[STRUKTURALNE]` ciąg `status <> 'pending_confirmation'` występuje
**dokładnie dwa razy w całym `supabase/migrations/`**, oba w `20261222110000` (`:35`, `:42`).
Mierzone `grep -rn "status <>" supabase/migrations/`.
`evidence` — `[STRUKTURALNE]` w całym katalogu migracji istnieje **5 polityk** na
`public.submissions` (`anon_insert` `…090000:81`, `authenticated_insert`
`20261221170000:37`, `admin_select` i `admin_update` w wersji z `20261222110000`,
plus `admin_select_own_row` na `public.parish_admins` `…090000:31`). Żadnej polityki
`DELETE` nie ma.
`evidence` — pozostałe trzy odwołania do stanu są zapisane **pozytywnie**:
`…090000:83` i `20261221170000:39` (`with check (status = 'pending_confirmation')`)
oraz `20261223090000_purge_unconfirmed_submissions.sql:50`
(`where status = 'pending_confirmation'`).

`inference` — asymetria jest realna: reguły, które **wpuszczają wiersz do stanu** albo
go **kasują**, są pisane pozytywnie; jedyne dwie reguły, które **wypuszczają dane do
człowieka**, są pisane negatywnie. To odwrotność tego, czego wymaga bariera z PRD.

### Jakie abstrakcje już są

- **Jest miejsce, w którym naprawa mogłaby zamieszkać.** `public.is_parish_admin()`
  (`…090000:37-43`) to działający wzorzec: predykat SQL `security definer`, wołany
  z `using`/`with check` obu polityk, z własnym `revoke`/`grant`. Kolejny predykat
  („które stany widzi ksiądz") wszedłby w ten sam kształt, w to samo miejsce w zdaniu
  polityki, bez nowego mechanizmu. `evidence` + `inference`.
- **Nie ma** w SQL żadnej listy stanów innej niż `check` w `…090000:62-63`. Zbiór stanów
  nie jest nazwany (brak `enum`, brak tabeli słownikowej, brak funkcji zwracającej zbiór).
  `evidence` — `grep` po `create type`/`enum` w migracjach: zero trafień.
- Po stronie TypeScriptu odpowiednik **istnieje i jest nazwany**:
  `src/lib/submission-filters.ts:48` `FilterableSubmissionStatus = Exclude<SubmissionStatus,
  "pending_confirmation">` — też zapisany przez odjęcie, ale przynajmniej ma nazwę i
  komentarz `:37-46` tłumaczący wybór. `evidence`.

### Jak mieszają się odpowiedzialności

- Jedna polityka UPDATE niesie **dwie decyzje naraz**: kto może zmieniać (uprawnienie)
  i co jest widoczne jako cel zmiany (stan). Komentarz `…20261222110000…:14-18` mówi to
  wprost i traktuje jako zaletę („Jedna zmiana załatwia dwa defekty"). `evidence`.
- Od tego kształtu zależy **kod aplikacji, który o nim nie wie, ale go kompensuje**:
  `src/pages/api/submissions/handle.ts:98` dokleja `.select("id")`, a `:102`
  wylicza `changedNothing`, bo PostgREST przy odmowie RLS zwraca sukces i zero wierszy.
  Komentarz `:93-97` nazywa to wprost. `evidence`.
- Zależy też **lista wyboru w panelu**: `submission-filters.ts:48,50-53` wyklucza
  `pending_confirmation` z filtrów, bo polityka i tak go nie zwróci (`:37-43`). `evidence`.
- Zależy **testowy opis bariery**: `tests/e2e/unconfirmed-stays-private.spec.ts`
  (wskazany w repo-map jako „najlepszy opis działania RLS"). `evidence` (plik istnieje;
  jego treści nie audytowałem w tej sesji — to zrobił research.md D-4).
- `inference` — przy dodaniu czwartego stanu trzeba dziś pamiętać o **trzech** miejscach
  naraz: `check` w `…090000:63`, dwie polityki w `…20261222110000…`, oraz
  `SubmissionStatus` w `src/types.ts:9`. Żadne z nich nie pilnuje pozostałych.

### Adekwatny docelowy kształt

Widoczność dla księdza wyrażona **pozytywnie — jako nazwany zbiór stanów dopuszczonych**,
a nie jako odjęcie jednego stanu.

### Zastrzeżenie pojęciowe

`inference` — ta naprawa **graniczy** z przeprojektowaniem pojęć, ale go nie wymaga.
Pytanie „czy ma w ogóle powstać czwarty stan" jest produktowe (destylacja: T-19
„Odrzucone jako obraźliwe" to koniec drogi **bez wartości w `status`**, `domain-distillation.md`
tabela T-19, z jawnym „nie dopisuj jej bez decyzji produktowej"). Ale sam zapis bariery
pozytywnie zamiast negatywnie jest zmianą **struktury**, niezależną od tamtej decyzji.
Nie zatrzymuję się tutaj.

---

## D-2 · Brak generowania typów z bazy

### Gdzie dokładnie żyje

| element | kotwica | stan |
|---|---|---|
| konstrukcja klienta | `src/lib/supabase.ts:19` | `createServerClient(SUPABASE_URL, SUPABASE_KEY, {…})` — **bez parametru generycznego** |
| sygnatura fabryki | `src/lib/supabase.ts:6` | `createClient(requestHeaders, cookies)` — zwraca `SupabaseClient` bez `Database` albo `null` |
| ręczne lustro schematu | `src/types.ts:9` (`SubmissionStatus`), `:12-24` (`Submission`), `:27-30` (`NewSubmissionDto`), `:36-41` (`SubmissionStatusView`) | pisane ręcznie, komentarze odsyłają do PRD, nie do migracji |
| jedyne miejsce, które to przyznaje | `src/pages/dashboard.astro:34-37` | „klient Supabase powstaje bez typu `Database` (`src/lib/supabase.ts:9`)" |
| CLI, które umie wygenerować typy | `package.json:65` | `"supabase": "^2.23.4"` w `devDependencies` |
| skrypty npm | `package.json:5-17` | 11 skryptów; **żadnego** `gen types` |

`evidence` — `[STRUKTURALNE]` ciąg `Database` występuje w `src/`, `tests/`, `scripts/`,
`supabase/` **dokładnie raz**: `src/pages/dashboard.astro:36`, i jest to komentarz, nie kod.
Mierzone `grep -rn "Database" src/ tests/ scripts/ supabase/`.
`evidence` — `[STRUKTURALNE]` w `package.json` nie ma skryptu zawierającego `gen types`
ani pliku `database.types.ts` w repozytorium (`grep -rl "gen types\|database.types"` trafia
wyłącznie w prozę `context/`).
`evidence` — komentarz `dashboard.astro:36` wskazuje `supabase.ts:9`, a `createServerClient`
stoi dziś w `supabase.ts:19`; wiersz 9 to środek bloku komentarza. **Odnośnik jest nieaktualny.**

### Jakie abstrakcje już są

- **Jest jedno miejsce powstawania klienta** — `src/lib/supabase.ts:6-31`, jedyna fabryka
  w repozytorium. Parametr `Database` miałby gdzie zamieszkać: jeden plik, jedno wywołanie.
  `evidence` — wszystkie konsumenty wołają `createClient` z `@/lib/supabase`
  (`submissions.ts:3`, `confirm.ts:3`, `handle.ts:3`, `dashboard.astro:5`, `middleware.ts`,
  `auth/*`). `[STRUKTURALNE]` liczby wywołań nie mierzyłem dokładnie — `unknown`.
- **Jest już narzędzie** (`supabase` CLI w devDependencies) i **jest już miejsce na skrypt**
  (`package.json:5-17`). Nie trzeba tworzyć ani jednego, ani drugiego. `evidence`.
- **Jest plik, do którego typ by trafił albo który by zastąpił** — `src/types.ts`.
  `inference` — dziś pełni rolę generowanego pliku, tylko pisany ręcznie; repo-map
  („Niewiadome" #1) nazywa go „ręcznym lustrem schematu bazy, utrzymywanym rzadziej niż
  schemat, który odbija" i podaje: dotknięty 3 razy przy ponad 15 migracjach.
- **Brakuje wyłącznie bramki** — nic nie sprawdza, czy `types.ts` nadąża. `evidence` —
  `tests/e2e/guards.ts` → `assertNoSchemaDrift()` pilnuje migracje↔instancja, nie
  schemat↔typy (repo-map, „Realne powiązania"); pliku nie czytałem w tej sesji, więc
  dokładny zakres asercji `unknown`.

### Jak mieszają się odpowiedzialności

- Wynik `from()`/`rpc()` jest `any`, więc **przypisanie typu udaje kontrolę**:
  `dashboard.astro:93` `submissions = rows.data` z komentarzem `:91-92`, który sam
  mówi, że to niczego nie weryfikuje. `evidence`.
- `confirm.ts:51-54` radzi sobie **ręcznym rzutowaniem**
  `(await supabase.rpc(…)) as { data: string | null; error: unknown }` — kompensacja
  w punkcie wywołania zamiast typu z bazy. `evidence`.
- Obiekt insertu `submissions.ts:115-124` jest **literałem bez związku z `NewSubmissionDto`**
  (`types.ts:27-30`): niesie dodatkowo `confirmation_code` i `code_expires_at`, których
  DTO nie deklaruje. Nic ich nie uzgadnia. `evidence`.
- `inference` — od `any` zależą wszystkie trzy pozostałe długi z tej listy: B-1 istnieje,
  bo nie ma czego sprawdzać; D-3 nie zostanie złapany po stronie TS; D-8 nie ma skąd
  wziąć listy kolumn.

### Adekwatny docelowy kształt

Typy encji **wyprowadzone ze schematu bazy** zamiast pisane równolegle do niego.

---

## D-3 · Sześć z ośmiu reguł walidacji bez odpowiednika w SQL

### Gdzie dokładnie żyje

Inwentarz ośmiu reguł wejścia, z obiema stronami granicy:

| # | reguła | TypeScript (kotwica) | SQL (kotwica) | pokrycie |
|---|---|---|---|---|
| 1 | e-mail wymagany i poprawny | `src/pages/api/submissions.ts:19-22` (`z.string().trim().pipe(z.email())`) | `…090000:54` `email text not null`, `:64` `check (length(btrim(email)) > 0)` | **obecność tak, format nie** |
| 2 | treść niepusta | `submissions.ts:27-31` | `…090000:58` `message text not null`, `:65` `check (length(btrim(message)) > 0)` | **obecność tak, długość nie** |
| 3 | `full_name` ≤ 120 | `submissions.ts:25` (`.max(120)`) | `…090000:55` `full_name text` — bez `check` | **brak** |
| 4 | `category_id` z zamkniętej listy | `submissions.ts:26` (`z.enum(CATEGORY_IDS as [string, ...string[]])`) | `…090000:57` `category_id text not null` — bez `check`, bez FK, bez tabeli słownikowej | **brak** |
| 5 | treść ≥ 10 znaków | `submissions.ts:30` (`.min(10)`) | — | **brak** |
| 6 | treść ≤ 5000 znaków | `submissions.ts:31` (`.max(5000)`) | — | **brak** |
| 7 | filtr wulgaryzmów | `src/lib/profanity.ts:49` (`containsProfanity`), wołane w `submissions.ts:95` | — | **brak** |
| 8 | kod ważny 30 minut | `submissions.ts:14` (`const CODE_TTL_MINUTES = 30`), użyte `:123` | `…20261217160000…:12` `code_expires_at timestamptz` — nullable, bez `default`, bez `check`; `:39-41` sprawdza tylko „null albo przeszłość → `expired`" | **brak wartości; jest fail-closed przy odczycie** |

`evidence` — wszystkie osiem odczytane z plików.
`inference` — rachunek „6 z 8" z research.md się potwierdza, z doprecyzowaniem: dwie
„pokryte" reguły są pokryte **tylko co do obecności**, nie co do kształtu. Granica jest
więc jeszcze cieńsza, niż mówi liczba.
`evidence` — `[STRUKTURALNE]` `containsProfanity` ma **dokładnie jedno miejsce wywołania
w `src/`**: `submissions.ts:95` (poza tym tylko definicja `profanity.ts:49` i testy).
Potwierdzone niezależnie w `domain-distillation.md` R-23.
`evidence` — `[STRUKTURALNE]` `CATEGORY_IDS` jest deklarowane jako `string[]`
(`src/lib/categories.ts:91`), **nie jako unia literałów** — wyprowadzane
`CATEGORY_GROUPS.flatMap(…)` z `:21`. Dlatego `z.enum` wymaga rzutowania
`as [string, ...string[]]` (`submissions.ts:26`), a `Submission.category_id`
w `types.ts:17` to goły `string`.

### Jakie abstrakcje już są

- **Jest jedno źródło prawdy o kategoriach po stronie TS** — `src/lib/categories.ts:21`
  (`CATEGORY_GROUPS`) z płaską projekcją `:91` i wyszukiwaniem etykiety `:93`.
  Komentarz `:2-6` nazywa je „jedynym źródłem prawdy dla formularza zgłoszenia i panelu".
  **Po stronie bazy odpowiednika nie ma żadnego** — ani tabeli, ani `enum`, ani `check`.
  `evidence`.
- **Jest wzorzec „stała w TS ↔ ograniczenie" który działa** — `HANDLING_NOTE_MAX_LENGTH`
  (`src/lib/handling-note.ts`) jest wołana z trzech stron: schemat zod `handle.ts:26-28`,
  komunikat `form-errors.ts:76` i atrybut `maxlength` w panelu. Pokazuje, że projekt
  **umie** nie powtarzać literału — tylko robi to po stronie TS, nie przez granicę.
  `evidence`.
- **Jest wzorzec ograniczenia nazwanego w SQL** — trzy `constraint` z nazwą w
  `…090000:62-65`. Miejsce na szóstkę brakujących reguł **istnieje w tym samym pliku
  wzorca**; trzeba by je tylko dopisać nową migracją. `evidence` + `inference`.
- **Nie ma miejsca, w którym reguła byłaby zapisana raz dla obu stron.** `evidence` —
  każda z ośmiu reguł ma dziś albo kotwicę w TS, albo w SQL, nigdy wspólną.

### Jak mieszają się odpowiedzialności

- Jedyny endpoint zapisu niesie naraz: walidację (`:70`), normalizację adresu (`:91`),
  filtr treści (`:95`), generowanie tokenu i kodu (`:112-113`), zapis (`:115`), wysyłkę
  (`:163`) i przekierowanie (`:168`). `evidence` (numery z research.md, zweryfikowane
  dla `:70,:82,:95,:112-113,:115` w tej sesji).
  repo-map nazywa to wprost: „brak warstwy serwisów, więc punkt wejścia zawiera logikę
  zamiast delegować"; `CLAUDE.md` przewiduje `src/lib/services/`, katalog nie istnieje.
- **Obejście jest udowodnione, nie teoretyczne**:
  `supabase/migrations/20261221160000_cleanup_diagnostic_row.sql:2-4` opisuje wiersz,
  który powstał „przez bezposredni POST do PostgREST rola anon". `evidence` (cytat
  przeniesiony z research.md; plik istnieje — treści nie odczytywałem dziś, `unknown`
  co do dokładnych numerów wierszy).
- Od `category_id` jako gołego `text` zależy filtrowanie w panelu
  (`submission-filters.ts:82-84` sprawdza `CATEGORY_IDS.includes`) i renderowanie etykiety
  (`dashboard.astro:318` `findCategoryLabel(…) ?? submission.category_id` — fallback na
  surowy identyfikator, czyli kod **już dziś zakłada**, że w bazie może siedzieć wartość
  spoza słownika). `evidence`. To mocny dowód, nie domysł.

### Adekwatny docelowy kształt

Reguły wejścia **wyrażone raz** i egzekwowane po obu stronach granicy, zamiast
deklarowane w TypeScripcie i nieobecne w SQL.

### Zastrzeżenie pojęciowe — **tu się zatrzymuję przy jednym elemencie**

`inference` — reguła #4 (`category_id`) **nie jest** problemem struktury kodu.
„Słownik rodzajów spraw" jest w destylacji osobną poddomeną **Supporting**
(`domain-distillation.md`, tabela Subdomains), z uzasadnieniem, że to realna wiedza
parafialna, której „nie da się kupić ani wygenerować". Decyzja, czy ten słownik mieszka
w kodzie (dziś: `categories.ts`), czy w bazie (tabela + FK), rozstrzyga **kto i jak go
zmienia** — a to pytanie produktowe, nie refaktoryzacyjne. Pozostałe pięć reguł (#3, #5,
#6, #7, #8) to czysta struktura. Rozdzielenie tych dwóch rzeczy rekomenduję podagentowi 3
jako warunek sensownego planu; sam decyzji nie podejmuję.

---

## D-8 · `ZAKAZANE_KLUCZE` jako ręczna lista nazw kolumn

### Gdzie dokładnie żyje

| element | kotwica | co |
|---|---|---|
| lista zakazana | `src/lib/logging.ts:41-65` | **23 pozycje** — nazwy kolumn wymieszane z nazwami polskimi i generycznymi |
| lista wyjątków | `src/lib/logging.ts:84-92` | **7 pozycji** (`access_token`, `submission_id`, `user_id`, `error_code`, `error_name`, `error_message`, `status_code`) |
| reguła dopasowania | `src/lib/logging.ts:94-98` | `lower === forbidden \|\| lower.includes(forbidden)` — **dopasowanie po podciągu**, po zdjęciu wyjątków |
| zastosowanie | `src/lib/logging.ts:107-112` (`sanitizeContext`), `:114-117` (`compose`) | zakazany klucz → `<pominieto>`, nie usunięcie |
| typ kontekstu | `src/lib/logging.ts:31` | `Record<string, string\|number\|boolean\|null\|undefined>` — **klucz to dowolny `string`** |
| druga bariera | `src/lib/logging.ts:164-182` (`errorFields`) | przepisuje `code`/`status`/`name`/`message`, pomija `details` i `hint` (uzasadnienie `:79-82`) |

`evidence` — wszystko odczytane dosłownie.

**Zestawienie listy ze schematem.** Kolumny `public.submissions` (`…090000:50-66`
+ `…20261217121000…:7` + `…20261217160000…:11-12` + `…20261221130000…:20`), 12 sztuk:

| kolumna | blokowana? | przez co |
|---|---|---|
| `email` | tak | `"email"` |
| `full_name` | tak | `"full_name"` i `"name"` |
| `message` | tak | `"message"` |
| `handling_note` | tak | `"handling_note"` i `"note"` |
| `confirmation_code` | tak | podciąg `"code"` |
| `code_expires_at` | tak | podciąg `"code"` |
| `access_token` | **nie — jawny wyjątek** | `logging.ts:85`, uzasadnienie `:37-39` i `:70-73` |
| `id`, `created_at`, `category_id`, `is_urgent`, `status` | nie | nie niosą danych osobowych |

`evidence` — `[STRUKTURALNE]` lista ma 23 pozycje, wyjątki 7. Policzone z `logging.ts:42-64`
i `:85-91`.
`inference` — tylko **4 z 23 pozycji** listy zakazanej (`message`, `email`, `full_name`,
`handling_note`) są dosłownymi nazwami kolumn. Pozostałe 19 to warianty polskie
(`tresc`, `treść`, `adres`, `nazwisko`, `notatka`, `haslo`, `hasło`, `kod`) i generyki
(`body`, `text`, `name`, `note`, `password`, `token`, `code`, `secret`, `key`,
`authorization`, `cookie`). **Lista nie jest projekcją schematu — jest siatką bezpieczeństwa
szerszą niż schemat.** To zmienia charakter długu: nie da się jej w całości wyprowadzić
z bazy, bo część pozycji celowo nie ma w bazie odpowiednika.

### Dowód z historii

`evidence` — `[STRUKTURALNE]` `src/lib/logging.ts` ma w całej historii repozytorium
**dokładnie dwa commity**: `c961ed2` (2026-12-22, „wspolny modul logujacy, faza 1/5")
i `1363689` (2026-12-22, faza 3/5). Mierzone `git log --oneline --follow -- src/lib/logging.ts`.
`evidence` — kolumna `handling_note` powstała w `392c3b5` (**2026-12-21**), razem z
`src/types.ts`, `handle.ts`, `dashboard.astro`, `handling-note.ts` i migracją — **bez
`logging.ts`** (`git show --stat 392c3b5`: 9 plików, `logging.ts` nieobecny).
`evidence` — `handling_note` jest na liście zakazanej już w pierwszym commicie
`logging.ts` (`git show c961ed2:src/lib/logging.ts` → wiersze 52-53).
`inference` — wpis powstał **dzień później i wstecz**, przy budowie modułu, a nie przy
dodaniu kolumny. Twierdzenie D-8 z research.md potwierdzone w pełni. Nie da się jednak
powiedzieć, że moduł „nie nadążył" — on wtedy jeszcze nie istniał; `unknown`, jak
zachowałby się przy następnej kolumnie, bo od jego powstania żadna nie przybyła.

### Jakie abstrakcje już są

- **Jest jedno miejsce, w którym bariera mieszka** — `logging.ts` jest hubem (repo-map:
  `Ca 14, Ce 0, I=0,00`, importowany przez 7 możliwości), ma wyjątek `no-console`
  w `eslint.config.js` wyłącznie dla siebie (`domain-distillation.md` R-14) i sam to
  deklaruje: `logging.ts:14-19` „Reguła prywatności żyje tutaj, nie w dyscyplinie
  wywołujących". **Naprawa ma gdzie zamieszkać — miejsca nie trzeba tworzyć.** `evidence`.
- **Nie ma** po stronie TS żadnej listy nazw kolumn, z której dałoby się wyprowadzić
  część kolumnową: `Submission` w `types.ts:12-24` jest ręczny (D-2), a jedyny inny
  spis kolumn to napis `SUBMISSION_COLUMNS` (B-1). `evidence` + `inference`.
- `inference` — dopiero D-2 (typy z bazy) tworzy materiał, z którego można
  cokolwiek wyprowadzić. Bez tego D-8 nie ma źródła.

### Jak mieszają się odpowiedzialności

- Jedna lista obsługuje naraz **trzy różne rodzaje tajemnicy**: dane parafianina
  (`message`, `email`, `full_name`, `handling_note`), sekrety uwierzytelniania
  (`password`, `secret`, `key`, `authorization`, `cookie`) i jednorazowe wartości
  (`token`, `code`). Reguła odjęcia (`DOZWOLONE_MIMO_WSZYSTKO`) musi potem przepuścić
  z powrotem `access_token` i `error_message`. `evidence` + `inference`.
- Dopasowanie po podciągu (`logging.ts:97`) sprzęga listę z **nazewnictwem przyszłych
  pól**, nie tylko kolumn: dowolne pole kontekstu zawierające `name`, `note`, `code`,
  `text`, `body` albo `key` zostanie zredagowane po cichu i trzeba będzie je ręcznie
  dopisać do wyjątków. `inference` — dokładnie ten mechanizm wymusił wyjątek
  `error_message`, opisany w komentarzu `:75-77` jako wykryty dopiero przy weryfikacji
  fazy 3.
- `LogContext` (`:31`) ma klucz typu `string`, więc **nic nie wiąże klucza z kolumną**.
  `evidence`.

### Adekwatny docelowy kształt

Część kolumnowa listy **wyprowadzona ze schematu** (po D-2), część niekolumnowa
pozostaje jawną siatką bezpieczeństwa — z jedną granicą między tymi dwiema rolami.

---

## B-1 · `SUBMISSION_COLUMNS` (napis) kontra `SubmissionListItem` (typ)

### Gdzie dokładnie żyje

| element | kotwica |
|---|---|
| komentarz ostrzegawczy | `src/pages/dashboard.astro:30-37` — `:35-37` mówi wprost: „ta lista i typ poniżej muszą być trzymane w zgodzie RĘCZNIE" |
| napis z 9 nazwami kolumn | `src/pages/dashboard.astro:38` |
| typ z 9 nazwami pól | `src/pages/dashboard.astro:40-43` (`Pick<Submission, …>`) |
| deklaracja zmiennej | `src/pages/dashboard.astro:48` (`let submissions: SubmissionListItem[] = []`) |
| jedyne użycie napisu | `src/pages/dashboard.astro:53` (`.select(SUBMISSION_COLUMNS)`) |
| przypisanie bez kontroli | `src/pages/dashboard.astro:93` + komentarz `:91-92` |
| pierwowzór pola | `src/types.ts:12-24` (`Submission`, 10 pól) |

`evidence` — `[STRUKTURALNE]` `SUBMISSION_COLUMNS` występuje w kodzie **dokładnie dwa
razy**, oba w `src/pages/dashboard.astro` (`:38` definicja, `:53` użycie). Poza tym
wyłącznie w prozie `context/`. Mierzone `grep -rn "SUBMISSION_COLUMNS" --include=*.ts
--include=*.astro`.
`evidence` — obie listy są dziś zgodne: `id, created_at, email, full_name, category_id,
message, is_urgent, status, handling_note` w obu, 9 pozycji.
`evidence` — `Submission` ma 10 pól; w obu listach brakuje `access_token`, celowo
(komentarz `:31-33`). Tabela ma ponadto `confirmation_code` i `code_expires_at`, których
`Submission` w ogóle nie deklaruje (komentarz `:30-31`).
`evidence` — panel konsumuje realnie 9 pól: `category_id` `:318`, `created_at` `:321`,
`full_name`/`email` `:322`, `is_urgent` `:326`, `status` `:330,:378`, `message` `:335`,
`handling_note` `:340,:344,:366`, `id` `:352,:356,:360`.
`inference` — rozjazd typ↔napis **nie jest dziś obecny**; obecne jest to, że nic go nie
powstrzyma. Dowód, że to realne ryzyko, a nie hipoteza: przy dodaniu `handling_note`
obie listy musiały zostać zmienione ręcznie i plan to odnotował —
`context/archive/2026-12-21-priest-adds-handling-note/plan.md:128`.

### Jakie abstrakcje już są

- **Nie ma miejsca, w którym ta naprawa mogłaby zamieszkać.** Oba elementy są lokalne
  dla `dashboard.astro`; nie istnieje moduł „zapytanie o listę zgłoszeń". `evidence` —
  `src/lib/services/` nie istnieje, choć `CLAUDE.md` go przewiduje (repo-map, Strefa 3).
- **Jest typ, z którego napis dałoby się wyprowadzić** — `SubmissionListItem`
  (`dashboard.astro:40-43`). Kierunek wyprowadzenia jest jednoznaczny: typ → napis,
  nie odwrotnie. `inference`.
- **Jest precedens w repozytorium na wyprowadzanie listy z obiektu**:
  `submission-filters.ts:50-56` — `STATUS_VALUES` z `satisfies`, a `FILTERABLE_STATUSES`
  to `Object.keys(…)`. Ten sam zabieg jeden do jednego pasuje tutaj. `evidence`.
- **Jest historia decyzji** — `context/archive/2026-12-17-priest-sorts-and-filters/reviews/
  impl-review.md:65-67` (ustalenie F2): recenzja wykryła, że komentarz obiecywał
  wnioskowanie typu, którego nie ma; fix polegał na dopisaniu `SubmissionListItem`
  i **przepisaniu komentarza, żeby nie kłamał** — nie na usunięciu rozjazdu. `evidence`.
  Dzisiejszy kształt jest więc **świadomym kompromisem po przeglądzie**, nie przeoczeniem.

### Jak mieszają się odpowiedzialności

- `dashboard.astro` niesie naraz: budowę zapytania (`:53-62`), sprawdzenie uprawnień
  (`:65,:74-78`), obsługę dwóch rodzajów awarii (`:74-89`), ustawienie kodu 503
  (`:99-105`), słownik etykiet (`:112-116`) i cały widok. `evidence`. repo-map:
  najczęściej zmieniany plik produkcyjny (14 dotknięć, 8 partnerów współzmiany).
- Napis jest **wyborem zapytania, nie ograniczeniem**: `grant select, update on table
  public.submissions to authenticated` (`20261217101500:16`) jest tabelowy, bez grantu
  kolumnowego. Każde przyszłe zapytanie rolą księdza może dobrać `access_token`.
  `evidence`. To znaczy, że od `SUBMISSION_COLUMNS` zależy **bariera prywatności**,
  a nie tylko wygoda typowania — domain-distillation nazywa to w luce przy R-04.
- Zależność od D-2 jest tu dosłowna: komentarz `:35-37` podaje brak `Database` jako
  **przyczynę** istnienia obu list w tym kształcie. `evidence`.

### Adekwatny docelowy kształt

Lista kolumn **wyprowadzona z typu** zamiast trzymana równolegle do niego.

---

## B-2 · `satisfies Record<…>` w części miejsc wymagających wyczerpania

### Cztery (a dokładnie pięć) miejsc — zmierzone

`evidence` — `[STRUKTURALNE]` w `src/`, `tests/`, `scripts/` istnieje **pięć** map
`Record<unia, …>` nad unią zdefiniowaną gdzie indziej, z czego **dwie** używają
`satisfies`, a **trzy** adnotacji typu:

| # | miejsce | unia (źródło) | mechanizm | uwaga |
|---|---|---|---|---|
| 1 | `src/lib/submission-filters.ts:50-53` `STATUS_VALUES` | `FilterableSubmissionStatus` (`:48` ← `types.ts:9`) | **`satisfies Record<…, true>`** | komentarz `:45-46` tłumaczy wybór |
| 2 | `src/lib/submission-filters.ts:58-62` `SORT_VALUES` | `SubmissionSort` (`:18`, ten sam plik) | **`satisfies Record<…, true>`** | — |
| 3 | `src/lib/email.ts:143` `EMAIL_FAILURE_MESSAGES` | `EmailFailureReason` (`:30` ← `EmailResult` `:20-24`) | adnotacja `Record<…, string>` | — |
| 4 | `src/pages/dashboard.astro:112` `statusLabels` | `Submission["status"]` (`types.ts:9`) | adnotacja `Record<…, string>` | 3 klucze |
| 5 | `src/pages/zgloszenie/status/[token].astro:70` `statusCopy` | `SubmissionStatusView["status"]` (`types.ts:9`) | adnotacja `Record<…, {label;description;emoji}>` | 3 klucze |

Mierzone `grep -rn "satisfies" src/ tests/ scripts/` (3 trafienia: `:45` komentarz,
`:53`, `:62`) oraz `grep -rn "Record<" src/` (7 trafień; dwa odrzucone:
`logging.ts:31` i `:169` nie są mapami nad unią).

**Korekta wobec briefu.** Brief mówi „`satisfies` w 1 z 4 miejsc". Zmierzone jest
**2 z 5**. Jeśli liczyć pliki, a nie wyrażenia, wychodzi **1 z 4** (`submission-filters.ts`,
`email.ts`, `dashboard.astro`, `status/[token].astro`) — i to jest, jak sądzę, źródło
liczby w briefie. `inference`. Obie liczby zapisuję, bo rozstrzygnięcie zmienia rozmiar
ewentualnej zmiany.

### Ustalenie, które zmienia sens tego kandydata

`evidence` (semantyka TypeScriptu) + `inference` — **adnotacja `const x: Record<U, T> = {…}`
wymusza wyczerpanie tak samo jak `satisfies`**: brakujący klucz unii to błąd kompilacji
w obu formach, a nadmiarowy klucz w literale obiektu też (excess property check).
Różnica dotyczy **zachowania typów wartości**: adnotacja poszerza je do `T`, `satisfies`
zostawia literały. W żadnym z pięciu miejsc ta różnica nie jest dziś wykorzystana —
`FILTERABLE_STATUSES` (`submission-filters.ts:56`) i tak rzutuje wynik `Object.keys(…)`
na `FilterableSubmissionStatus[]`, bo `Object.keys` zwraca `string[]` niezależnie od
formy zapisu.

**Wniosek: miejsca #3, #4 i #5 nie są dziurą w wyczerpaniu.** Dodanie czwartego stanu
do `types.ts:9` **zepsuje kompilację** we wszystkich pięciu. `inference` — nie
uruchamiałem `tsc` z celowo dodanym stanem, więc potwierdzenie empiryczne: `unknown`.
Research.md sam zalicza tę klasę twierdzeń do białych plam („Twierdzenia podagenta
o zasięgu typu «kompilacja padnie» są czytane z typów, bez uruchomienia `tsc`").

### Gdzie wyczerpania naprawdę brakuje

`inference` — realne miejsca bez **żadnego** mechanizmu wyczerpania to te, w których
zbiór jest zapisany jako napis, tablica albo literał SQL:

| miejsce | kotwica | czego pilnuje |
|---|---|---|
| napis z kolumnami | `src/pages/dashboard.astro:38` | nic — to `string` (B-1) |
| obiekt insertu | `src/pages/api/submissions.ts:115-124` | nic — literał przeciw `any` (D-2) |
| lista kodów RPC | `src/pages/api/submissions/confirm.ts:29` `RPC_ERROR_CODES: FormErrorCode[]` | **tylko że kody są znane stronie**, nie że pokrywają komplet zwracany przez `confirm_submission` (`…20261217160000…:32,36,40,44,55` — pięć wartości: `not_found`, `already_confirmed`, `expired`, `invalid_code`, `ok`) |
| `check` stanów w SQL | `…090000:62-63` | nic po stronie TS |
| `CATEGORY_IDS` | `src/lib/categories.ts:91` (`string[]`) | nic — unia literałów nie powstaje (D-3 #4) |
| `ZAKAZANE_KLUCZE` | `src/lib/logging.ts:41-65` | nic — klucz `LogContext` to `string` (D-8) |

`evidence` — `confirm.ts:70-83` ma **jawną obsługę nieznanego kodu**: `rpc_unknown_code`
do logu (`:77-80`) i fallback `confirm_failed` (`:82`), z komentarzem `:73-76` nazywającym
to „jedynym miejscem, w którym rozjazd kontraktu SQL–TS jest jeszcze widoczny".
`inference` — to jest **najdojrzalsze miejsce w repozytorium pod względem granicy
TS↔SQL**: zamiast udawać wyczerpanie, jawnie zgłasza jego brak w runtime.

### Jakie abstrakcje już są

- **Jest działający wzorzec** `satisfies Record<unia, true>` + `Object.keys` →
  `submission-filters.ts:50-56`. Jest skopiowalny i ma komentarz tłumaczący, po co jest
  (`:37-46`). `evidence`.
- **Jest wzorzec „mapa jako źródło prawdy unii"** — `FORM_ERROR_MESSAGES` w
  `src/lib/form-errors.ts:29-98` z `as const` i `FormErrorCode = keyof typeof …` (`:102`).
  Tu wyczerpanie jest **niepotrzebne z definicji**, bo mapa *jest* unią. `evidence`.
  To kształt, do którego dwa inne miejsca można by sprowadzić.
- **Nie ma** mechanizmu po stronie SQL→TS: żaden z pięciu literałów SQL nie ma
  odpowiednika typu. `evidence` (to jest D-2 widziane z innej strony).

### Jak mieszają się odpowiedzialności

- `inference` — B-2 w zapisie z briefu („satisfies w 1 z 4") i B-2 w rzeczywistości
  („wyczerpanie działa w 5 z 5 map nad unią TS; brakuje go we wszystkich 6 miejscach
  styku z bazą i z napisami") to **dwa różne długi**. Pierwszy jest kosmetyczny.
  Drugi jest tym samym długiem, co D-2, D-3, D-8 i B-1.

### Adekwatny docelowy kształt

Jedna forma zapisu map nad unią — i to jest zmiana kosmetyczna; **realne wyczerpanie
dotyczy granicy z bazą**, a ta nie ma dziś żadnego mechanizmu.

---

## Podsumowanie kształtu — co ma gdzie zamieszkać

`inference` — rozróżnienie, o które prosi podagent 3:

| kandydat | miejsce na naprawę | czy istnieje |
|---|---|---|
| D-1 | predykat SQL w `using`/`with check`, wzorzec `is_parish_admin()` (`…090000:37-43`) | **istnieje** — trzeba dopisać drugi predykat, nie nowy mechanizm |
| D-2 | jedna fabryka klienta `src/lib/supabase.ts:6-31` + skrypt w `package.json:5-17` + CLI `supabase@^2.23.4` | **istnieje w komplecie** — brakuje wyłącznie wygenerowanego pliku i bramki |
| D-3 | `constraint … check` w migracji (wzorzec `…090000:62-65`) | **istnieje po stronie SQL**; wspólnego miejsca dla obu stron **nie ma** |
| D-8 | `src/lib/logging.ts` jako jedyny właściciel bariery w logach | **istnieje** — ale źródło listy kolumn powstaje dopiero z D-2 |
| B-1 | — | **nie istnieje**; `src/lib/services/` przewidziany w `CLAUDE.md`, katalogu nie ma |
| B-2 | `submission-filters.ts:50-56` jako wzorzec, `form-errors.ts:29-102` jako wzorzec mocniejszy | **istnieje**; dla granicy z bazą — nie istnieje |

`inference` — **cztery z sześciu kandydatów (D-2, D-3, D-8, B-1) mają wspólną przyczynę**:
granica TypeScript↔Postgres nie jest nigdzie zmaterializowana. D-2 jest jedynym z nich,
który ją materializuje; pozostałe trzy są jej objawami w różnych miejscach. D-1 jest
niezależny (żyje w całości w SQL). B-2 w zapisie z briefu jest kosmetyką, a w zapisie
rzeczywistym — tą samą przyczyną co pozostałe cztery.

## Czego nie ustaliłem (`unknown`)

- Czy `tsc` faktycznie pada przy dodaniu czwartego stanu do `types.ts:9` — nie uruchomiłem
  kompilatora z celowo zepsutym kodem.
- Dokładna liczba miejsc wywołania `createClient` z `@/lib/supabase` — nie mierzyłem.
- Zakres asercji `assertNoSchemaDrift()` w `tests/e2e/guards.ts` — pliku nie czytałem
  w tej sesji; opieram się na repo-map.
- Numery wierszy w `20261221160000_cleanup_diagnostic_row.sql` — cytat przeniesiony
  z research.md, nie weryfikowany dziś.
- Czy między `a67ca1e` (commit badania) a `e6dffe5` (dziś) zmienił się którykolwiek
  z omawianych plików — nie porównywałem drzew; wszystkie kotwice powyżej są jednak
  odczytane z bieżącego stanu.
