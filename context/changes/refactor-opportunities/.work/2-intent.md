---
topic: Dlaczego kod ma taki kształt — intencja za sześcioma kandydatami
researcher: Claude Opus 5 (1M context) — podagent 2/3
date: 2026-12-23
change: refactor-opportunities (M4L4)
wsad: context/changes/submission-flow-analysis/research.md
tryb: eksploracja, zero zmian w kodzie
---

# Werdykty intencji

Trzy kategorie: **świadome ograniczenie** (ktoś to rozważył i wybrał — jest zapis),
**przypadkowa złożoność** (powstało bez decyzji, nikt tego nie bronił), **unknown**.

Źródła przeszukane: komentarze migracji (`supabase/migrations/*.sql`), `context/foundation/`
(lessons, prd, test-plan, health-check, tech-stack), `context/archive/**` (9 zmian:
change.md, plan.md, plan-brief.md, reviews/), `context/audits/observability/`,
`context/domain/` (distillation + evidence), `context/map/`, `CLAUDE.md`, treści commitów
(`git log -S`, `--follow`, pełne `%b`).

**PR-ów nie ma w ogóle.** `gh pr list --state all --limit 50` → exit 0, zero wierszy;
`origin` = `https://github.com/beKGB/10xDevs.git`. Cała recenzja w tym repo żyje
w `context/archive/**/reviews/*.md` i w treściach commitów, nie na GitHubie.

---

## Tabela zbiorcza

| # | Kandydat | Werdykt | Kotwica |
|---|---|---|---|
| D-1 | RLS zapisane negatywnie | **unknown** (polarność) / świadome (lokalizacja bariery) | `20261222110000:33-35`, `unconfirmed-stays-private/plan.md:77-82` |
| D-2 | brak typów z bazy | **przypadkowa złożoność** | `git log --follow src/lib/supabase.ts` → 2 commity; `priest-sorts-and-filters/reviews/impl-review.md:65` |
| D-3 | zod bez odpowiednika w SQL | **podzielony** — 1 reguła świadoma, 3 przypadkowe, 1 unknown | `20261221130000:11-13` vs `20261217090000:57` |
| D-8 | `ZAKAZANE_KLUCZE` ręcznie | **świadome ograniczenie** z nieuzgodnioną datą ważności | `src/lib/logging.ts:36-39`, `observability-logging/plan.md:107-110` |
| B-1 | `SUBMISSION_COLUMNS` ↔ `SubmissionListItem` | **świadome ograniczenie**, pochodna D-2 | `dashboard.astro:29-37`, `impl-review.md:63-67` (F2) |
| B-2 | `satisfies` wybiórczo | **świadome ograniczenie** co do formy; **nierozpoznany** jego kierunkowy charakter | `form-errors.test.ts:5-9`, `email.test.ts:4-8`, `db-client.ts:157-160` |

---

## D-1 · Polityki RLS zapisane negatywnie

**Werdykt: `unknown` co do polarności predykatu; świadome ograniczenie co do warstwy.**

### Co jest udowodnione jako decyzja

Wybór **gdzie** mieszka bariera jest rozważony i zapisany cztery razy niezależnie:

- `20261222110000_hide_unconfirmed_from_admin.sql:8-11` — „Poprawka mieszka TUTAJ, a nie
  w zapytaniu panelu. Filtr w `dashboard.astro` byłby obejściowalny: wystarczyłaby nowa
  strona albo endpoint z sesją księdza (…). PRD stawia gwarancję na widoczność danych,
  więc egzekwuje ją warstwa, która o widoczności rozstrzyga."
- `unconfirmed-stays-private/plan-brief.md:27` — wiersz tabeli decyzji „Gdzie egzekwować →
  Polityki RLS, nie filtr w szablonie".
- `unconfirmed-stays-private/plan.md:49` — ten sam argument rozwinięty, z `prd.md:92`.
- treść commita `7a8b1e1`, akapit 2 — to samo własnymi słowami.

Rozważona i zapisana jest też **asymetria `using` / `with check`**
(`20261222110000:20-22`): „`with check` polityki UPDATE zostaje bez zmian: kontroluje stan
DOCELOWY wiersza, a nie wyjściowy, więc dodanie tam tego samego warunku zablokowałoby
legalne przejście `submitted -> handled`." To jest rozumowanie o stanach — ale o dwóch
istniejących, nie o przyszłym czwartym.

### Czego nie ma nigdzie

**Ani jednego zdania o polaryzacji predykatu.** Przeszukane pod kątem wariantu
pozytywnego (`status in ('submitted','handled')`, `status = 'submitted'`) w `*.sql`
i w `*.md` całego `context/` — zero trafień poza opisami `confirm_submission`,
gdzie `status = 'submitted'` jest przypisaniem, nie predykatem polityki.

Ryzyko nazwane w planie dla Fazy 1 brzmi inaczej niż fail-open:
`unconfirmed-stays-private/plan-brief.md:48` — „Warunek **łatwo napisać odwrotnie** —
stąd fragment SQL w planie". Autor zabezpieczał się przed **inwersją warunku** (wpisaniem
`=` zamiast `<>`), a nie przed zachowaniem wobec stanów, których jeszcze nie ma. Dlatego
plan podaje gotowy fragment SQL (`plan.md:82`).

### Co jest kontekstem, a nie decyzją

- Domena statusu jest zamknięta ograniczeniem `submissions_status_check`
  (`20261217090000:62-63`), a `unconfirmed-stays-private/plan.md:19` to odnotowuje. Czwarty
  stan wymaga więc własnej migracji — ale żaden dokument nie łączy tego faktu z polityką.
- Pierwotne polityki (`20261217090000:90-97`) **nie miały żadnego warunku na status**.
  F-02 dokładała człon do istniejącej polityki — negatyw jest minimalną deltą wobec
  tego, co stało, a nie przepisaniem polityki od zera.
- `unconfirmed-stays-out/research.md:437` (F-03, zmiana **wycofana**) jako jedyne miejsce
  wraca do tego warunku: „Po F-03 jego warunek `status <> 'pending_confirmation'` staje się
  zawsze prawdziwy. Zostawienie go jest obroną w głębi; wycofanie jest uczciwsze wobec
  czytelnika." Nadal nie o polarności.

### Dlaczego `unknown`, a nie „przypadkowa złożoność"

Bo autor **rozważał kształt tego konkretnego warunku** — tylko pod innym kątem. Nie da
się z dokumentów orzec, czy wariant pozytywny został odrzucony, czy nie przyszedł do
głowy. Nie zgaduję.

---

## D-2 · Brak generowania typów z bazy

**Werdykt: przypadkowa złożoność.** Nie ma śladu decyzji w żadnym dokumencie — a jest
ślad, że gap został **zauważony i udokumentowany zamiast zamknięty**.

### Dowód pochodzenia

`git log --follow --diff-filter=A -- src/lib/supabase.ts` → **`f2b720a` „bootstrapper"**,
2026-09-21. Plik ma w całej historii **dwa commity**: ten i `c961ed2` (dodanie logu).
Scaffold to `git clone https://github.com/przeprogramowani/10x-astro-starter`
(`context/changes/bootstrap-verification/verification.md`, sekcja „Scaffold log").
Klient bez parametru `Database` przyszedł ze startera i nigdy nie był dotykany.

### Dowód, że nikt tej decyzji nie podjął

- **`context/foundation/tech-stack.md`** — zero wzmianek o typach bazy; uzasadnienie
  stacku mówi o czterech bramkach agent-friendly, nie o granicy SQL↔TS.
- **`context/foundation/health-check.md:89`** — „No stack-assessment.md found. Run
  /10x-stack-assess for quality-gate analysis." Analiza bramek jakościowych **nigdy nie
  została uruchomiona**.
- **`CLAUDE.md`** — opisuje `src/lib/supabase.ts` (sekcja „Auth flow"), ani słowa
  o typowaniu odpowiedzi.
- `grep -rn "supabase gen types|database.types|Database>"` po całym repo: trafienia
  **wyłącznie w dokumentach analitycznych** (repo-map, domain-distillation,
  submission-flow-analysis), czyli w raportach opisujących brak — nigdy w decyzji.

### Dowód, że był moment, w którym decyzja mogła zapaść — i nie zapadła

`context/archive/2026-12-17-priest-sorts-and-filters/reviews/impl-review.md:65` (ustalenie
F2, 2026-12-17) ustala brak typów wprost i precyzyjnie:

> „`src/lib/supabase.ts:9` woła `createServerClient` bez parametru generycznego, a w `src/`
> nie istnieje żaden typ `Database` (sprawdzone: zero trafień). Klient jest `any`-typowany
> (…). Deklarowana bariera nie istnieje (…). To gorzej niż poprzednie jawne
> `as Submission[]`, bo komentarz przekonuje następnego czytającego, że kontrola jest."

A `:67` zapisuje wybraną reakcję: **„Decision: FIXED — (…) komentarz przepisany tak, by
mówił wprost, że klient jest `any` i zgodność listy z typem trzeba trzymać ręcznie."**
Naprawiono **komentarz**, nie granicę. Nie podano powodu, dla którego nie generujemy typów
— pytanie w ogóle nie zostało postawione.

### Dowód, że hipoteza „to przez brak Dockera" nie broni się

Docker jest rzeczywiście zablokowany polityką środowiska — to udokumentowane i twarde:
`testing-critical-path-coverage/plan.md:13` („`docker: command not found`, podman też
nie"), `:59`, `unconfirmed-retention/plan.md:401`. **Ale** `supabase gen types` nie
wymaga Dockera przy wariancie `--project-ref`, a projekt zdalny istnieje — i repo samo to
odnotowuje: `context/map/evidence/3-structure.md:377` — „`supabase@^2.23.4` **jest już
w `devDependencies`**, więc nie wymaga instalacji, tylko skryptu i kroku w CI (…) wymaga
uruchomionej bazy albo `--project-ref`". Potwierdzone w `package.json:65`.

### Jak repo samo to klasyfikuje

`context/map/repo-map.md:252-255` umieszcza to w sekcji **„Niewiadome warte osobnego
zbadania"**, punkt 1: „Luka schemat ↔ typy. (…) `supabase@^2.23.4` jest już
w `devDependencies` — brakuje **wyłącznie skryptu** `supabase gen types`." Repozytorium
traktuje to jako lukę do zbadania, nie jako wybór do uszanowania.

---

## D-3 · Reguły zod bez odpowiednika w SQL

**Werdykt: podzielony.** To nie jest jedno zjawisko — rozkład reguł ma trzy różne
pochodzenia i mylenie ich byłoby dokładnie tym błędem, przed którym ostrzega lekcja.

### (a) Limit długości tekstu — **świadome ograniczenie**, z zapisaną regułą projektu

`20261221130000_handling_note.sql:11-13` jest cytatem wprost:

> „Limit długości żyje w kodzie (zod + `maxlength`), nie w ograniczeniu `check`: żadna
> migracja w tym repo nie zakłada `check` na kolumnie dodawanej po fakcie, a zmiana limitu
> wymagałaby wtedy kolejnej migracji zamiast jednej stałej."

To nie jest komentarz postawiony po fakcie. Pytanie było **zadane jawnie w badaniu**
poprzedzającym zmianę: `priest-adds-handling-note/research.md:179` — „Co znaczy »krótka«
(…) — limit znaków i **gdzie egzekwowany: `check` w bazie, zod, czy `maxlength` w HTML**.
Precedensy w kodzie to 120 i 5000; żadna migracja nie zakłada `check` na kolumnie
dodawanej po fakcie."

I odpowiedziane w planie jako **reguła**, nie jako jednorazowy wybór:
`priest-adds-handling-note/plan.md:62` — „Limit 500 znaków jest egzekwowany tak, jak repo
robi to w **obu istniejących przypadkach**: limit w zod ma lustrzany atrybut HTML. (…)
Dwa na dwa — notatka idzie tym samym śladem."

Czyli: rozkład „długość tekstu w zod + HTML, nie w `check`" **jest zapisaną zasadą tego
projektu**, wyprowadzoną z precedensów i uzasadnioną kosztem migracji. Limit 10–5000 dla
`message` należy do tej samej klasy.

### (b) `category_id` bez klucza obcego i bez `check` — **unknown**

Jest **świadomość**, nie ma **uzasadnienia**:

- `20261217090000_create_submissions.sql:56-57` — komentarz „FR-002: rodzaj sprawy
  wybierany z listy; wartości w `src/lib/categories.ts`". Autor wiedział, że słownik
  stoi po stronie TS, i to zapisał.
- `src/lib/categories.ts:5-6` — „`id` trafia do kolumny `submissions.category_id` i jest
  stabilnym kontraktem — zmiana identyfikatora unieważnia istniejące zgłoszenia."
  Ostrzeżenie o skutku, bez decyzji o mechanizmie.
- `context/domain/domain-distillation.md:133` (R-03) klasyfikuje to jako **drift**, nie
  jako wybór: „`category_id` to zwykły `text not null` — bez `check`, bez klucza obcego,
  bez słownika w bazie."

Czego konkretnie szukałem i nie znalazłem: w `20261217090000` i w całym `context/archive/`
— zdania uzasadniającego brak `check`/FK dla `category_id` (grep po `category_id`,
`klucz obcy`, `foreign key`, `słownik w bazie`). Nie ma.

### (c) Filtr wulgaryzmów i 30-minutowa ważność kodu — **przypadkowa złożoność**

- **Wulgaryzmy**: `prd.md:97` wymaga sprawdzenia „przed dopuszczeniem do wysyłki".
  `domain-distillation.md:174` (R-07): „soft (app), jedna ścieżka (…) **zero po stronie
  bazy**", z udowodnionym obejściem (`20261221160000_cleanup_diagnostic_row.sql:2-4`).
  Żaden dokument nie podejmuje tematu egzekwowania w bazie — ani żeby je odrzucić.
- **30 minut**: `20261217160000_confirmation_code.sql:7-9` uzasadnia **wartość**
  („na tyle długo, żeby zdążyć wyjąć maila ze spamu, na tyle krótko, żeby przechwycona
  skrzynka nie dawała bezterminowego dostępu") — ale nie jej **lokalizację**. Że
  `code_expires_at` jest „nullable, bez `default` i bez `check`" zostało zauważone dopiero
  **sześć dni później**, w `20261223090000_purge_unconfirmed_submissions.sql:28-31`, i to
  jako **przeszkoda do obejścia**, nie jako wybór do obrony: próg retencji liczy się od
  `created_at`, „bo `created_at` ma `not null default now()` i nie da się go ominąć".

### Czego nie ma w ogóle

Żadnej **ogólnej** zasady „walidujemy w zod, egzekwujemy w bazie" ani jej odwrotności.
`CLAUDE.md:70` mówi tylko „validate input with zod", a sekcja o migracjach — „Always
enable RLS on new tables". Zasada z (a) jest zasadą o **limitach długości**, nie
o rozkładzie reguł w ogóle. Rozciąganie jej na pozostałe przypadki byłoby domysłem.

---

## D-8 · `ZAKAZANE_KLUCZE` jako ręczna lista

**Werdykt: świadome ograniczenie — prywatność ponad wygodę — z jawnie zapisanym
założeniem, które nie ma daty ważności ani strażnika.**

### Mechanizm jest wybrany i uzasadniony w komentarzu

`src/lib/logging.ts:36-39`:

> „Lista celuje w **nazwy**, nie w wartości — wartości nie da się sprawdzić, a **nazwy pól
> w tym projekcie są stałe**. `access_token` i `submission_id` NIE są tu wymienione:
> identyfikują wiersz, nie człowieka, i bez nich log nie odpowiada na pierwsze pytanie
> operacyjne — którego zgłoszenia dotyczy awaria."

To jest wprost odpowiedź na pytanie „prywatność czy wygoda", rozstrzygnięta w obie strony:
lista blokuje treść i dane osobowe, a `DOZWOLONE_MIMO_WSZYSTKO` (`:84-92`) celowo
przepuszcza siedem kluczy diagnostycznych, każdy z własnym uzasadnieniem (`:79-82`:
„Postgres wstawia wartości wiersza do pola `detail` (…), nie do `message`" — dlatego
`error_message` wolno, a `details` i `hint` nie).

### Decyzja jest starsza niż kod

`context/changes/observability-logging/plan.md:107-110` — kontrakt Fazy 1, **przed**
implementacją:

> „Moduł nie przyjmuje i nie formatuje: treści zgłoszenia, notatki księdza, adresu e-mail
> parafianina, hasła, tokenu sesji. **Reguła należy do modułu, nie do dyscypliny
> wywołujących** — to jest powód, dla którego ten moduł istnieje, i musi stać w jego
> komentarzu nagłówkowym."

Ta sama reguła awansowała do `lessons.md` L-04, pułapka 1: „Dwanaście miejsc nie zapamięta,
czego nie wolno logować; jedno zapamięta." Pułapka 3 tamże zapisuje nawet koszt uboczny
tego podejścia, wykryty przy wdrożeniu: „Filtr po nazwie klucza ma fałszywe trafienia.
`error_message` wpadało w zakaz dla `message`". Audyt (`context/audits/observability/
2026-12-22_…:282`) potwierdza kierunek: „Maskowanie komunikatów wobec użytkownika jest
świadomą decyzją bezpieczeństwa i zostaje."

### Dowód, że lista zawiera coś, czego ze schematu wyprowadzić się nie da

Z 23 pozycji **dziewięć to polskie synonimy bez odpowiednika w kolumnach**: `tresc`,
`treść`, `adres`, `nazwisko`, `notatka`, `haslo`, `hasło`, `kod`. Generator ze schematu nie
wyprodukowałby ani jednej z nich. Lista jest więc szersza niż schemat **z założenia**.

### Sprostowanie dowodu z `research.md`

Badanie wsadowe (D-8) pisze: „`src/lib/logging.ts` (…) **nigdy nie zmienił się w tym samym
commicie co dodanie kolumny** — `handling_note` trafił na listę zakazanych kluczy dzień
później, wstecz."

**Mechanizm jest inny.** `git log -S"handling_note" -- src/lib/logging.ts` → jedyne
trafienie **`c961ed2`**, czyli commit **tworzący plik**. `git log -S"handling_note" --
supabase/migrations/ src/types.ts` → `392c3b5`. Moduł logujący jest młodszy od kolumny
o **jeden dzień** [ERRATA 2026-12-23: było „o cztery dni” — liczba przeczyła SHA-om cytowanym zdanie wyżej: `392c3b5` to 2026-12-21, `c961ed2` to 2026-12-22. Błąd wszedł do `research.md` i został tam poprawiony jako C-9; zgłosił go recenzent AI na PR #1. Mechanizm i wniosek poniżej pozostają w mocy]; `handling_note` był na liście od pierwszej linii pliku. To nie jest dowód
rozjazdu, który już nastąpił — to dowód, że **nie było jeszcze okazji**, żeby nastąpił.

### Co z tego zostaje

Decyzja o mechanizmie: **świadoma, zapisana trzy razy**. Założenie, na którym stoi
(„nazwy pól w tym projekcie są stałe"): **zapisane jawnie**. Czego nie ma nigdzie —
w `observability-logging/plan.md`, w audycie, w L-04 — to **jakiegokolwiek zdania o tym,
co utrzymuje to założenie prawdziwym**: brak kroku w CI, brak testu, brak wzmianki
w `CLAUDE.md` przy sekcji o migracjach. To nie unieważnia decyzji; to znaczy, że jej
warunek brzegowy nie ma strażnika, a nikt tego nie rozważał.

---

## B-1 · `SUBMISSION_COLUMNS` kontra `SubmissionListItem`

**Werdykt: świadome ograniczenie — i to w najmocniejszej postaci, jaka jest w tym repo:
wykryte w recenzji, nazwane co do skutku, przyjęte z ostrzeżeniem w kodzie.**

Jest **pochodną D-2**, nie samodzielną wadą.

### Komentarz w kodzie podaje dwa powody istnienia listy

`src/pages/dashboard.astro:29-37`:

> „Jawna lista kolumn zamiast `*`, z dwóch powodów. Tabela ma kolumny, których `Submission`
> nie deklaruje (`confirmation_code`, `code_expires_at`). A `access_token` jest kluczem do
> publicznej strony statusu zgłoszenia — panel go nie renderuje, więc nie ma powodu go tu
> w ogóle pobierać.
>
> UWAGA: ta lista i typ poniżej muszą być trzymane w zgodzie RĘCZNIE. Klient Supabase
> powstaje bez typu `Database` (`src/lib/supabase.ts:9`), więc jego odpowiedź jest `any`
> i TypeScript niczego tu nie sprawdzi za nas."

### Ten komentarz jest wynikiem recenzji, nie samoobroną autora

`git log -S"muszą być trzymane w zgodzie RĘCZNIE" -- src/pages/dashboard.astro`
→ **`c5f5a14` „fix(priest-sorts-and-filters): ustalenia przegladu implementacji"**.

`priest-sorts-and-filters/reviews/impl-review.md:63` (ustalenie F2) opisuje nawet ironię
pierwotnego kształtu: „jawna lista kolumn powstała po to, by NIE ciągnąć rzeczy spoza typu
`Submission` (…), po czym ciągnie jedyną faktycznie sekretną kolumnę — wyłącznie po to,
żeby dopasować się do typu. **Jedna wyspa React dodana kiedyś do tej listy i tokeny
wszystkich zgłoszeń lądują w HTML.**"

`:65` ustala, że poprzedni komentarz **kłamał** („jawna lista kolumn sprawia, że supabase-js
wnioskuje dokładnie kształt `Submission`") i że to „gorzej niż poprzednie jawne
`as Submission[]`, bo komentarz przekonuje następnego czytającego, że kontrola jest."
`:67` — decyzja: usunąć `access_token`, otypować przez `Pick<>`, komentarz przepisać na
prawdę. Treść commita `c5f5a14` powtarza to samo (akapit F2).

### Wniosek dla refaktoru

Duplikacja `SUBMISSION_COLUMNS` ↔ `SubmissionListItem` jest **ceną zapłaconą świadomie
za dwie rzeczy, które mają własne uzasadnienie** (nie ciągnąć `access_token`, nie ciągnąć
kolumn spoza typu). Usunięcie samej duplikacji bez zamknięcia D-2 cofa czyjeś rozumowanie.
Zamknięcie D-2 usuwa duplikację jako efekt uboczny.

---

## B-2 · `satisfies` stosowany wybiórczo

**Werdykt: świadome ograniczenie co do formy ręcznego wypisania; `unknown`/nierozpoznany
co do jednokierunkowości tej bramki.**

### Twierdzenie wymaga doprecyzowania

Oryginalna obserwacja (`.work/3-blast-radius.md:308`) brzmi: „repo zna lekarstwo
(`satisfies`), ale stosuje je w 1 z 4 miejsc". Sprawdziłem wszystkie cztery miejsca
w `src/` (`grep -rn "Record<" src/`) i rozkład jest inny, niż sugeruje liczba:

| Miejsce | Forma | Czy pilnuje kompletności? |
|---|---|---|
| `src/lib/submission-filters.ts:53,62` | `satisfies Record<Union, true>` | tak |
| `src/pages/dashboard.astro:112` | `const x: Record<Submission["status"], string>` | **tak** — adnotacja `Record` nad skończoną unią wymusza komplet |
| `src/pages/zgloszenie/status/[token].astro:70` | adnotacja `Record<…>` | **tak** |
| `src/lib/email.ts:143` | adnotacja `Record<EmailFailureReason, string>` | **tak** |

Różnica między `satisfies` a adnotacją jest tu **funkcjonalna, nie stylistyczna**:
`satisfies` zachowuje literalne typy kluczy, a `submission-filters.ts:56` tego potrzebuje
(`Object.keys(STATUS_VALUES) as FilterableSubmissionStatus[]`). Pozostałe trzy mapy tylko
się odczytuje po kluczu. Intencja jest zapisana: `submission-filters.ts:45-47` — „`satisfies`
nadal pilnuje spójności: dopisanie statusu do `src/types.ts` bez decyzji, czy jest
filtrowalny, zepsuje kompilację tutaj", i wcześniej w planie F-02
(`unconfirmed-stays-private/plan.md:61`): „`satisfies` wskaże miejsca do poprawienia (…)
kompilator prowadzi po Fazie 2 zamiast ręcznego szukania."

**W `src/` nie ma więc luki wyczerpania.** Realna luka jest gdzie indziej.

### Prawdziwy kandydat: trzy ręcznie wypisane tablice poza `src/`

`.work/3-blast-radius.md:469` (S-10) lokalizuje to poprawnie: `form-errors.test.ts:10`,
`email.test.ts:9`, `db-client.ts:165-167`. I wszystkie trzy mają **jawne uzasadnienie
tej samej treści**:

- `src/lib/form-errors.test.ts:5-9` — „Lista jest wypisana ręcznie, a nie czytana ze
  słownika — **słownik celowo nie jest eksportowany**. Dzięki temu test sprawdza kontrakt
  widoczny z zewnątrz, a literówka w kodzie wywróci kompilację na typie `FormErrorCode`."
- `src/lib/email.test.ts:4-8` — zdanie niemal identyczne, dla `EmailFailureReason`.
- `tests/e2e/db-client.ts:157-160` — „Dozwolone wartości są wypisane z ręki, bo powtarzają
  ograniczenie `submissions_status_check` (…) — literówka ma się wywalić w typach, nie
  dopiero na `23514` z bazy."

To jest decyzja świadoma i powtórzona trzy razy: **nie eksportujemy słownika, żeby test
badał kontrakt zewnętrzny.** Potwierdzone w kodzie — `FORM_ERROR_MESSAGES`
(`form-errors.ts:29`) nie jest eksportowane, eksportowany jest wyłącznie typ pochodny
`FormErrorCode` (`:101`).

### Czego nikt nie zauważył

Bramka działa **w jedną stronę**. Adnotacja `FormErrorCode[]` wywróci kompilację przy
**złym** kluczu, ale przepuści **brakujący** — a to jest dokładnie defekt D-5
(`reset_link_invalid` ma producenta w `src/middleware.ts:29`, nie ma testu; 26 kluczy
w module wobec 25 w teście). Przeszukałem `observability-logging/plan.md`, oba pliki
w `priest-sorts-and-filters/reviews/` i wszystkie trzy komentarze — **nikt tego
ograniczenia nie nazywa**. Komentarze mówią „literówka wywróci kompilację", co jest
prawdą, i nie mówią nic o pominięciu, co jest luką.

Czyli: forma jest decyzją do uszanowania, jej **jednokierunkowość** jest przeoczeniem.
Refaktor, który eksportuje słownik, cofa czyjeś rozumowanie; refaktor, który dokłada
asercję na komplet (np. `satisfies Record<FormErrorCode, true>` po stronie testu), nie
rusza decyzji i zamyka D-5.

---

## Podsumowanie dla planowania

| Kandydat | Co wolno ruszać bez cofania czyjegoś rozumowania |
|---|---|
| **D-2** | wszystko — jedyny czysty przypadek sprzątania; `supabase` już w `devDependencies` |
| **B-1** | znika sam po D-2; osobno ruszany cofa dwie uzasadnione decyzje |
| **B-2** | dołożyć asercję kompletu **po stronie testu**; nie eksportować słownika |
| **D-8** | mechanizm zostawić; wolno dołożyć strażnika założenia („nazwy pól są stałe") |
| **D-3** | limit długości tekstu — **nie ruszać** (zasada zapisana); wulgaryzmy i TTL — otwarte; `category_id` — najpierw zapytać właściciela |
| **D-1** | **zapytać autora o intencję przed zmianą polarności** — dokumenty nie rozstrzygają |

## Białe plamy tego badania

- Nie ustaliłem, czy wariant pozytywny polityki RLS został odrzucony, czy nie rozważony.
  Przeszukane: cztery dokumenty zmiany F-02, treść commita `7a8b1e1`, migracja, badanie
  F-03, `domain-distillation.md`, `repo-map.md`. Brak jakiejkolwiek wzmianki o polarności.
- Nie ustaliłem powodu braku `check`/FK na `category_id`. Przeszukane: `20261217090000`,
  `categories.ts`, cały `context/archive/`, `prd.md`, `domain-distillation.md`.
- **Nie ma PR-ów ani żadnej dyskusji poza repozytorium** — `gh pr list --state all` zwraca
  pustkę. Repo-map sam nazywa to ograniczeniem (`repo-map.md:245-246`: „Nie widzi niczego,
  co działo się poza repozytorium (…). Przy pracy jednoosobowej bez PR-ów to główne
  ograniczenie"). Każde „nie ma zapisu" w tym raporcie znaczy więc „nie ma zapisu
  w repozytorium", a nie „nikt o tym nie pomyślał".
- Nie weryfikowałem twierdzeń przez uruchomienie `tsc` ani migracji — tryb eksploracji,
  zero zmian.
