---
topic: Które długi warto naprawić, w jakim kształcie i w jakiej kolejności
researcher: Claude Opus 5 (1M context)
date: 2026-12-23
head: e6dffe5
input: context/changes/submission-flow-analysis/research.md (M4L3)
priors: context/map/repo-map.md, context/domain/domain-distillation.md
stage: eksploracja — bez decyzji, bez refaktoru
evidence: context/changes/refactor-opportunities/.work/
last_updated: 2026-12-23
tags: [verified]
verification: ast-grep + rg, 12 twierdzeń strukturalnych, 3 skorygowane (C-1, C-1b, C-9)
verification_commit: a94096c, c96297f
---

# Refactor opportunities: ścieżka zapisu zgłoszenia

**Etap eksploracji.** Żadnych zmian w kodzie. Ranking na końcu jest **propozycją dla
osobnej sesji planowania**, nie decyzją.

Wsad — `context/changes/submission-flow-analysis/research.md` — traktuję jako zebrane
dowody i buduję na nich. Gdzie badanie go koryguje, zapisuję korektę ze śladem.

## Klasyfikacja problemów z raportu wejściowego

KANDYDAT = problem, którego naprawa **zmieniłaby strukturę kodu**. Reszta zachowana jako
wejście do oceny wykonalności i kosztu.

| # | Problem | Klasyfikacja |
|---|---|---|
| D-1 | Polityki RLS zapisane negatywnie — fail-open wobec nowych stanów | **KANDYDAT** |
| D-2 | Brak generowania typów z bazy | **KANDYDAT** |
| D-3 | Sześć z ośmiu reguł zod bez odpowiednika w SQL | **KANDYDAT** |
| D-8 | `ZAKAZANE_KLUCZE` jako ręczna lista | **KANDYDAT** |
| B-1 | `SUBMISSION_COLUMNS` kontra `SubmissionListItem` | **KANDYDAT** |
| B-2 | `satisfies` stosowany wybiórczo | **KANDYDAT** |
| D-4 | Komentarze obiecujące pokrycie, którego nie ma | wejście — mówi, czym nie wolno się sugerować |
| D-5 | `reset_link_invalid` bez testu, `submission_save_failed` bez producenta | wejście — koszt |
| D-6 | Reguły wyłącznie bazodanowe bez pokrycia | **wejście kluczowe** — jakich osłon zabraknie |
| D-7 | `prerender = false` w 5 z 8 tras | wejście — koszt |
| C-1 | Pozorne pokrycie `toContain("/zgloszenie/wyslane")` | wejście — osłony |
| C-2 | `test-plan.md:125` mówi o 8 testach, jest 20 | wejście — nieaktualny dokument |
| B-3 | `wyslane.astro` wiązany kontraktem przekierowania | nie problem — obserwacja o metodzie |

---

## Kandydaci

### D-1 · Polityki RLS zapisane negatywnie

**Obecny kształt.** `status <> 'pending_confirmation'` stoi **trzy razy (raport: dwa)**:
dwa w politykach RLS
(`supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:35,42`) i trzeci
jako straż wewnątrz funkcji `confirm_submission`
(`20261217160000_confirmation_code.sql:35`) — ten ostatni jest poza zakresem refaktoru,
bo odrzuca ponowne potwierdzenie, a nie steruje widocznością (`evidence`).
Pozostałe **cztery (raport: trzy)** odwołania do stanu w SQL są **pozytywne**
(`…20261217090000…:63,83`, `20261221170000:39`, `20261223090000:50`) — czyli negatyw
pozostaje w tym repozytorium wyjątkiem, nie konwencją, i korekta liczb tego nie zmienia
(`inference`).

Miejsce na naprawę **istnieje**: wzorzec predykatu `public.is_parish_admin()`
(`…20261217090000…:37-43`) pokazuje, jak w tym projekcie opakowuje się warunek dostępu.

**Intencjonalność: podzielona.** Wybór warstwy — „polityka, nie szablon zapytania" — jest
**świadomy i udokumentowany czterokrotnie** (migracja `:8-11`, `plan-brief.md`,
`plan.md:49`, commit `7a8b1e1`). O **polarności predykatu: zero wzmianek** w jakimkolwiek
dokumencie (`unknown`). Plan nazwał ryzyko inaczej — „łatwo napisać odwrotnie", czyli
inwersję `=`/`<>` — a nie fail-open wobec przyszłych stanów. Negatyw był **minimalną
deltą**: pierwotne polityki (`…20261217090000…:90-97`) nie miały warunku na status wcale.

*Czyli refaktor nie cofa niczyjej decyzji — cofa brak decyzji.*

**Wykonalność.** Odwracalność **wysoka**: zamiana predykatu nie dotyka danych, a cel
wycofania jest podany w nagłówku F-02. Ale cofa to **nowa migracja**, nie `git revert`.
Prerekwizyt: **osłona, której w repozytorium nie ma** — nic nie pilnuje, że baza
produkcyjna nadąża za `supabase/migrations/`.

---

### D-2 · Brak generowania typów z bazy

**Obecny kształt.** `Database` występuje w kodzie **raz, i to jako komentarz**
(`src/pages/dashboard.astro:36`) — w dodatku z nieaktualnym odnośnikiem do
`supabase.ts:9`, gdy `createServerClient` stoi w `:19` (`evidence`). CLI
`supabase@^2.23.4` jest w `devDependencies`, skryptu `gen types` nie ma.

Wszystko potrzebne do naprawy **już istnieje** poza samym plikiem typów i bramką.

**Intencjonalność: przypadkowa złożoność.** `src/lib/supabase.ts` ma w historii **dwa
commity**; przyszedł ze startera (`f2b720a`). Zero decyzji w `tech-stack.md` i `CLAUDE.md`;
`health-check.md:89` odnotowuje, że ocena stosu nigdy nie została uruchomiona. Recenzja
implementacji z 2026-12-17 (`impl-review.md:65`) ustaliła brak typów precyzyjnie,
a `:67` naprawiła **komentarz, nie granicę**.

**Brak Dockera tej hipotezy nie broni** — `supabase gen types --project-id` go nie wymaga.

**Wykonalność.** W pełni odwracalne. Prerekwizyt: bramka „wygenerowane == zacommitowane",
wzorowana na **istniejącym w tym repozytorium** `git diff --exit-code -- dist/` z joba
`reviewer`. Do rozstrzygnięcia na etapie planowania: typy wygenerowane z `parish-test`
certyfikowałyby schemat **testowy**, nie produkcyjny.

---

### D-3 · Reguły zod bez odpowiednika w SQL

**Obecny kształt.** Inwentarz ośmiu reguł z obiema stronami granicy potwierdza „6 z 8",
z doprecyzowaniem: dwie „pokryte" są pokryte **tylko co do obecności** (`not null`
+ `check` na niepustość), nie co do kształtu (`evidence`).

Najmocniejszy dowód, że rozjazd nie jest teoretyczny: `src/pages/dashboard.astro:318`
ma fallback na surowy `category_id` — **kod już dziś zakłada wartość spoza słownika**.

**Intencjonalność: rozpada się na trzy zjawiska, nie jedno.**

| Reguła | Werdykt | Dowód |
|---|---|---|
| limit długości treści | **świadome ograniczenie** | `20261221130000:11-13` uzasadnia wprost; precedens w `priest-adds-handling-note/plan.md:62` |
| `category_id` bez klucza obcego | **unknown** | świadomość istnieje, uzasadnienia nie ma |
| filtr wulgaryzmów, TTL 30 min | **przypadkowe** | uzasadniona jest wartość, nie lokalizacja |

**Zatrzymanie pojęciowe.** `category_id` nie jest problemem struktury kodu. „Słownik
rodzajów spraw" to osobna poddomena Supporting (`domain-distillation.md`), a to, czy
mieszka w kodzie czy w bazie, rozstrzyga **kto go zmienia** — ksiądz czy programista.
To decyzja produktowa i **przedmiot innej analizy**. Pozostałe pięć reguł to czysta
struktura.

**Wykonalność — dwa różne profile ryzyka, które nie powinny iść jedną migracją.**
Ograniczenie `check` jest odwracalne. **Klucz obcy z backfillem — nie jest**: Supabase
na planie darmowym nie ma przywracania do punktu w czasie. Prerekwizyt dla części
nieodwracalnej: inwentarz wierszy łamiących przyszłe ograniczenie, **przed** napisaniem
migracji.

---

### D-8 · `ZAKAZANE_KLUCZE` jako ręczna lista

**Obecny kształt.** **Tylko 4 z 23 pozycji listy to nazwy kolumn**; reszta to warianty
polskie i generyki (`evidence`). Lista **nie jest projekcją schematu** i nie da się jej
wyprowadzić w całości.

**Intencjonalność: świadome ograniczenie.** `src/lib/logging.ts:36-39`, kontrakt planu
`observability-logging/plan.md:107-110` i `lessons.md` L-04 zgodnie opisują, dlaczego
reguła prywatności mieszka w module logującym, a nie w dyscyplinie wywołujących.

**Korekta raportu wejściowego.** M4L3 twierdzi, że `logging.ts` „nigdy nie zmienił się
razem z dodaniem kolumny — `handling_note` trafił na listę dzień później, wstecz".
**Nieprawda.** `logging.ts` ma dwa commity, oba z 2026-12-22, a kolumna powstała
2026-12-21 (`392c3b5`, dziewięć plików). Moduł jest **młodszy od kolumny o jeden dzień
(raport: cztery)** — nie było żadnej współzmiany do przegapienia, bo nie było czego
zmieniać. `handling_note` stoi na liście od pierwszej linii pliku (`c961ed2`).

---

### B-1 · `SUBMISSION_COLUMNS` kontra `SubmissionListItem`

**Obecny kształt.** `SUBMISSION_COLUMNS` występuje **dwa razy, oba w
`src/pages/dashboard.astro`** (`:38`, `:53`); obie listy są dziś zgodne (`evidence`).
**Jedyny kandydat bez miejsca, w którym naprawa mogłaby zamieszkać** — `src/lib/services/`
przewidziany w `CLAUDE.md`, katalogu nie ma.

**Intencjonalność: świadome, pochodna D-2.** Ostrzeżenie „RĘCZNIE" pochodzi z recenzji
(`c5f5a14`), która wykryła, że poprzedni komentarz w tym miejscu kłamał.

**Korekta przesłanki — i to jest tu najciekawsze.** Komentarz `dashboard.astro:34-36`
twierdzi „TypeScript niczego tu nie sprawdzi". **Nieprawda.** Trzy sondy `tsc` dowiodły,
że supabase-js parsuje łańcuch `select()` na poziomie typów **nawet bez parametru
`Database`**: rozjazd nazw kolumn w obie strony daje `TS2322`, więc łapie go `astro check`
na każdym PR (`evidence`). ESLint nie łapie nic (exit 0).

*To jest czwarte wystąpienie wzorca D-4 — pierwsze, które pokrycie **zaniża**. Wzorzec nie
brzmi więc „komentarze obiecują za dużo", tylko **„komentarze o pokryciu są w tym
repozytorium niewiarygodne w obie strony"**.*

---

### B-2 · `satisfies` stosowany wybiórczo

**Korekta klasyfikacji wejściowej.** Brief mówił „1 z 4 miejsc". Zmierzone: **5 map
`Record<unia,…>`, z tego 2 z `satisfies`** (`evidence`). Ale liczba jest tu nieistotna
wobec ustalenia jakościowego: **adnotacja `Record<U,T>` wymusza wyczerpanie dokładnie tak
samo jak `satisfies`**, więc pozostałe miejsca nie są dziurą.

Dodatkowo `FormErrorCode = keyof typeof FORM_ERROR_MESSAGES` jest **cykliczne** — `satisfies`
nic by tam nie dowiodło. Realna luka to **jedno miejsce**, nie pięć.

**Wykonalność.** Prerekwizytem jest **decyzja, nie osłona.**

---

## Refactor opportunities (ranked)

### #1 · D-2 — zmaterializować granicę TypeScript ↔ Postgres

**Obecny → docelowy kształt.** Klient Supabase bez parametru typu, każde `from()`
i `rpc()` zwraca `any` → klient sparametryzowany typami wygenerowanymi ze schematu,
z bramką pilnującą, że wygenerowane równa się zacommitowanemu.

**Czemu zasługuje na to miejsce.** D-2 jest **jedynym kandydatem, który materializuje
granicę będącą wspólną przyczyną czterech pozycji listy** (D-2, D-3, D-8, B-1). Koszt
długu rośnie z każdą kolumną i każdym stanem; koszt zmiany jest jednorazowy, a wszystko
potrzebne poza plikiem typów już w repozytorium jest. Werdykt intencjonalności —
**przypadkowa złożoność** — znaczy, że nie cofamy niczyjej decyzji.

**Zasięg.** Nowy plik typów, zmiana w `src/lib/supabase.ts`, skrypt w `package.json`,
krok w CI. Pośrednio: każde `from()` i `rpc()` może przestać się kompilować — i to jest
pożądany skutek, nie koszt.

**Ścieżka inkrementalna.** (1) skrypt generujący i zacommitowany plik typów, klient
niezmieniony — zero wpływu na działanie; (2) bramka „wygenerowane == zacommitowane"
wzorowana na `git diff --exit-code -- dist/` z joba `reviewer`; (3) parametryzacja
klienta i naprawa tego, co przestanie się kompilować.

**Pierwszy krok-prerekwizyt.** Rozstrzygnąć **źródło prawdy**: typy z `parish-test`
certyfikują schemat testowy, nie produkcyjny. Dopóki nic nie pilnuje, że produkcja nadąża
za migracjami, ta różnica ma znaczenie.

---

### #2 · D-1 — odwrócić polarność predykatu w politykach księdza

**Obecny → docelowy kształt.** `status <> 'pending_confirmation'` → predykat wymieniający
stany **dopuszczone**. Nowy stan przestaje być widoczny domyślnie.

**Czemu zasługuje na to miejsce.** Najwyższy stosunek wartości do kosztu z całej listy:
dwie linijki w jednej migracji, a zamyka fail-open w barierze, którą PRD nazywa
najmocniejszą. Polarność jest `unknown` co do intencji — **nie cofamy decyzji, tylko
uzupełniamy brakującą**.

Niżej niż D-2 **wyłącznie z powodu osłon**: D-6 ustalił, że reguł wyłącznie bazodanowych
nie pilnuje żaden test, a `assertNoSchemaDrift` **nie biegnie w CI** — wychodzi dla hosta
lokalnego. Po wypchnięciu na produkcję nie ma żadnego automatycznego sygnału poprawności;
zielone CI dowodzi tylko, że migracja wykonała się na pustej bazie.

**Zasięg.** Jedna migracja, dwie polityki. Pośrednio: panel księdza i `handle.ts` — ale
dla trzech obecnych stanów zachowanie jest identyczne.

**Ścieżka inkrementalna.** (1) test e2e dowodzący dzisiejszego zachowania dla trzech
stanów; (2) migracja odwracająca predykat; (3) ten sam test — zielony, bo zachowanie się
nie zmienia. Zmienia się to, co stanie się przy czwartym stanie.

**Pierwszy krok-prerekwizyt.** Test z punktu (1). Bez niego odwrócenie predykatu to zmiana
bariery prywatności bez żadnej straży.

---

### #3 · D-3 — część `check`, bez `category_id` i bez kluczy obcych

**Obecny → docelowy kształt.** Limity długości treści i notatki żyjące wyłącznie w zod →
ograniczenia `check` po stronie bazy, obok reguł, które już tam są.

**Czemu na trzecim miejscu.** Wartość jest realna — `20261221160000:2-4` dokumentuje
wiersz, który powstał bezpośrednim POST-em do PostgREST z pominięciem zod — ale werdykt
intencjonalności dla limitu długości brzmi **świadome ograniczenie** (`20261221130000:11-13`).
Refaktor cofa tu czyjąś decyzję i wymaga jej ponownego rozważenia, a nie tylko wykonania.

**Co jawnie wyłączone z zakresu:** `category_id` (decyzja produktowa, osobna analiza)
i każdy klucz obcy z backfillem (**nieodwracalny** bez przywracania do punktu w czasie).
Te dwa profile ryzyka nie mogą iść jedną migracją.

**Pierwszy krok-prerekwizyt.** Inwentarz wierszy produkcyjnych łamiących przyszłe
ograniczenie — **przed** napisaniem migracji, nie po.

---

## Rozważone i odrzucone

**D-8 — `ZAKAZANE_KLUCZE`.** Odrzucony: tylko 4 z 23 pozycji to nazwy kolumn, reszta to
polskie warianty i generyki. Lista **nie jest projekcją schematu**, więc „wyprowadzić ze
schematu" nie jest dla niej adekwatnym docelowym kształtem. Werdykt intencjonalności —
świadome ograniczenie, udokumentowane trzykrotnie. Refaktor cofałby decyzję i niczego nie
upraszczał.

**B-1 — `SUBMISSION_COLUMNS`.** Odrzucony jako osobny kandydat z dwóch niezależnych
powodów: **zamyka się sam po D-2**, a jego przesłanka okazała się nieprawdziwa —
`astro check` łapie rozjazd nazw kolumn już dziś. Jedyny kandydat bez miejsca, w którym
naprawa mogłaby zamieszkać.

**B-2 — `satisfies`.** Odrzucony: realna luka to jedno miejsce, nie pięć; adnotacja
`Record<U,T>` wymusza wyczerpanie tak samo, a w `form-errors.ts` typ jest cykliczny, więc
`satisfies` nic by nie dowiodło. Prerekwizytem jest decyzja, nie osłona — to nie jest
refaktor strukturalny.

---

## Korekty wobec raportu wejściowego i briefu

| Twierdzenie | Źródło | Korekta |
|---|---|---|
| „`logging.ts` nigdy nie zmienił się razem z dodaniem kolumny; `handling_note` dopisany wstecz" | M4L3, D-8 | **Obalone.** Moduł jest młodszy od kolumny o 1 dzień; nie było czego współzmieniać |
| „`satisfies` w 1 z 4 miejsc wymagających wyczerpania" | brief klasyfikacyjny | **Doprecyzowane:** 5 map, 2 z `satisfies`; `Record<U,T>` wymusza wyczerpanie tak samo — luka to 1 miejsce |
| „TypeScript niczego tu nie sprawdzi" | `dashboard.astro:34-36` | **Obalone** trzema sondami `tsc`; `astro check` łapie rozjazd kolumn |
| „`assertNoSchemaDrift` chroni bazę testową" | M4L3, §3 | **Doprecyzowane:** nie biegnie w CI wcale — wychodzi dla hosta lokalnego |

## Białe plamy

- Czy typy z `parish-test` różnią się dziś od produkcyjnych — nie sprawdzone.
- Czy brak `prerender = false` w trzech trasach cokolwiek psuje przy `output: "server"`.
- Ile wierszy produkcyjnych łamałoby przyszłe ograniczenia z D-3 — inwentarz nie zrobiony.
- Intencja polarności predykatu w D-1 pozostaje `unknown`; autor nie zostawił śladu.
- W repozytorium **nie ma ani jednego pull requesta** (`gh pr list --state all` → 0), więc
  „brak zapisu decyzji" znaczy wszędzie „brak w repozytorium", nie „brak w dyskusji".

## Weryfikacja twierdzeń (ast-grep)

Przebieg kontrolny po złożeniu raportu. Sprawdzane są **wyłącznie twierdzenia
strukturalne** — liczby wystąpień i numery linii. Sekcja „Refactor opportunities
(ranked)" i werdykty intencjonalności nie są przedmiotem tej weryfikacji i nie zostały
zmienione: żadna z korekt nie przesunęła ani jednej pozycji rankingu.

| # | Twierdzenie | Werdykt | Dowód | Metoda |
|---|---|---|---|---|
| C-1 | Predykat negatywny występuje 2× | **skorygowane → 3×** | `20261222110000:35,42` (polityki) + `20261217160000:35` (straż w funkcji) | `rg -n "status <> 'pending_confirmation'" supabase/migrations/` |
| C-1b | Pozostałe odwołania do stanu są pozytywne, 3× | **skorygowane → 4×** | `20261217090000:63,83`, `20261221170000:39`, `20261223090000:50` | `rg -n "status\s*(<>\|=\|in\|!=)" supabase/migrations/` |
| C-2 | `Database` występuje w `src/` raz, jako komentarz | **potwierdzone** | jedyne trafienie: `dashboard.astro:36` | `rg -n "Database" src/` |
| C-2b | Odnośnik w tym komentarzu jest nieaktualny | **potwierdzone** | komentarz mówi `supabase.ts:9`, `createServerClient` stoi w `:19` | `rg -n "createServerClient" src/lib/supabase.ts` |
| C-3 | `ZAKAZANE_KLUCZE` ma 23 pozycje, 4 to nazwy kolumn | **potwierdzone** | 23 pozycje; kolumny: `message`, `email`, `full_name`, `handling_note` | `awk` po bloku + `grep -c` |
| C-4 | 5 map `Record<unia,…>`, z tego 2 z `satisfies` | **potwierdzone** | `dashboard.astro:112`, `email.ts:143`, `[token].astro:70`, `submission-filters.ts:53,62` (te dwa z `satisfies`) | `ast-grep --lang ts --pattern 'const $N: Record<$K, $V> = $$$'` + `rg -n "Record<" src/` |
| C-4b | `FormErrorCode` jest cykliczne wobec swojej mapy | **potwierdzone** | `form-errors.ts:101` — `keyof typeof FORM_ERROR_MESSAGES` (`:29`) | `rg -n "FormErrorCode\|FORM_ERROR_MESSAGES" src/lib/form-errors.ts` |
| C-5 | `SUBMISSION_COLUMNS` występuje 2×, oba w `dashboard.astro` | **potwierdzone** | `:38` (definicja), `:53` (użycie) | `rg -n "SUBMISSION_COLUMNS" src/` |
| C-6 | `dashboard.astro:318` ma fallback na surowy `category_id` | **potwierdzone** | `{findCategoryLabel(submission.category_id) ?? submission.category_id}` | `sed -n '314,322p'` |
| C-7 | `assertNoSchemaDrift` nie biegnie w CI | **potwierdzone** | zero trafień w `.github/workflows/` | `rg -rn "assertNoSchemaDrift\|schema-drift\|db push\|migration" .github/workflows/` |
| C-8 | W repozytorium nie ma ani jednego PR | **potwierdzone** | pusta lista | `gh pr list --state all --limit 5` |
| C-9 | `logging.ts` jest młodszy od kolumny o 4 dni | **skorygowane → 1 dzień** | `392c3b5` (2026-12-21) → `c961ed2` (2026-12-22) | `git log --date=short -- src/lib/logging.ts` + `-S'handling_note'`; zgłoszone przez recenzenta AI na PR #1, `.work/2-intent.md:276` przeczyło własnym SHA-om |

**Uwaga metodyczna.** `ast-grep --lang ts` nie czyta `.astro` — wzorzec strukturalny
złapał tylko `email.ts:143`. Trzy z pięciu map `Record<unia,…>` żyją w plikach `.astro`
i wyszły dopiero z `rg`. To ta sama pułapka, którą `lessons.md` L-01 opisuje dla innego
narzędzia: zielony wynik wyszukiwania ograniczonego językiem **nie jest** dowodem
nieobecności w tym repozytorium.

## Dowody źródłowe

- `.work/1-shape.md` — obecny kształt kandydatów
- `.work/2-intent.md` — historia i intencjonalność
- `.work/3-feasibility.md` — wykonalność migracji, zmierzone CI i osłony
