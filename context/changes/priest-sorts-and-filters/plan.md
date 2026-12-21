# Sortowanie i filtrowanie listy zgłoszeń — plan implementacji

## Overview

Ksiądz dostaje w panelu możliwość zawężenia listy zgłoszeń po etapie sprawy, pilności i rodzaju sprawy oraz zmiany kolejności. Wszystko przez parametry w adresie i zwykły formularz `GET`. Realizuje FR-011 i domyka zastrzeżenie zapisane w PRD przy FR-008 („bez sortowania/filtrowania lista stanie się nieczytelna przy większej liczbie zgłoszeń").

## Current State Analysis

`src/pages/dashboard.astro` pobiera **wszystkie** zgłoszenia jednym zapytaniem i renderuje je od najnowszych:

```
supabase.from("submissions").select("*").order("created_at", { ascending: false })
```

Nie ma żadnego zawężania ani wyboru kolejności. Lista rośnie wraz z liczbą zgłoszeń i jedynym narzędziem księdza jest przewijanie.

Ograniczenia zastane, w których trzeba się zmieścić:

- **Panel renderuje się w całości po stronie serwera**, a formularze to zwykłe `POST`/`GET`. React islands są w projekcie dostępne (używają ich strony logowania) — po prostu ta zmiana ich nie potrzebuje. To wybór zakresu, nie ograniczenie techniczne.
- **Dostęp pilnuje RLS, nie kod strony.** Polityka `admin_select_submissions` wymaga `is_parish_admin()`. Filtrowanie jest warstwą prezentacji i nie dotyka granicy bezpieczeństwa — żadnej polityki nie wolno przy tej okazji rozluźniać.
- **Dane do filtrowania już istnieją.** Kolumny `status` (z ograniczeniem `check` na trzy wartości), `is_urgent` oraz `category_id` są w tabeli od migracji `20261217090000_create_submissions.sql`. Nie trzeba zmieniać schematu.
- **Indeks `submissions_created_at_idx`** pokrywa sortowanie po dacie w obie strony.

### Key Discoveries:

- `src/pages/dashboard.astro:21` — jedyne miejsce, w którym powstaje zapytanie o listę; cała zmiana ogniskuje się tutaj.
- `src/pages/dashboard.astro:19-22` — zapytanie leci równolegle z `supabase.rpc("is_parish_admin")` przez `Promise.all`. Ten układ trzeba zachować; filtrowanie nie może go rozpleść na dwa sekwencyjne odpytania.
- `src/pages/dashboard.astro:38-42` — `statusLabels` to już istniejące mapowanie trzech statusów na polskie etykiety. Formularz filtrów ma z niego korzystać, a nie tworzyć drugiej listy nazw.
- `src/pages/api/submissions/handle.ts:24,29,35,38` — **wszystkie cztery** wyjścia endpointu „oznacz jako obsłużone" przekierowują na gołe `/dashboard`, bez query stringa. Formularz tej akcji siedzi w każdym wierszu listy (`dashboard.astro:122`), więc po wprowadzeniu filtrów każde oznaczenie sprawy wyrzucałoby księdza na pełną listę — czyli dokładnie w scenariuszu, dla którego ten wycinek powstaje. Endpoint musi przenosić filtry. (Ustalenie F1 przeglądu planu.)
- `src/pages/api/submissions.ts:29` — `is_urgent` powstaje z checkboxa przez `z.unknown().transform((v) => v === "on")`. Dla checkboxa poprawne, dla filtru **nie**: skleja „nieobecne" i „false" w jedno. Filtr pilności potrzebuje własnego mapowania trzech stanów. (Ustalenie F3.)
- `src/lib/categories.ts` — `CATEGORY_GROUPS` i `CATEGORY_IDS` są jedynym źródłem prawdy o kategoriach; formularz zgłoszenia (`src/pages/zgloszenie.astro`) buduje z nich `<optgroup>`. Filtr kategorii ma użyć tego samego źródła.
- `context/foundation/lessons.md` **L-02** — `URLSearchParams.get()` zwraca `string | null`, nigdy `undefined`. Dokładnie ta pułapka wysypała walidację formularza zgłoszeń (`.optional()` zamiast `.nullish()`). Parsowanie parametrów filtrów musi traktować `null` jako „nie ustawiono".
- `context/foundation/roadmap.md` S-01 — Risk ostrzega przed zbudowaniem rozbudowanego panelu filtrów, z którego przy jednej parafii nikt nie skorzysta.

## Desired End State

Ksiądz otwiera `/dashboard` i widzi to samo co dziś: wszystkie zgłoszenia, od najnowszych. Nad listą pojawia się pasek z trzema polami wyboru (etap sprawy, pilność, rodzaj sprawy) i jednym polem kolejności. Po zatwierdzeniu lista się zawęża, a wybór jest widoczny w adresie — można go zapisać w zakładkach i wrócić do niego po przeładowaniu.

Gdy filtry nie dopasują niczego, ksiądz widzi komunikat mówiący wprost, że to wynik filtrowania, wraz z linkiem czyszczącym — a nie ekran sugerujący, że nikt nic nie napisał.

Stan filtrów niosą cztery parametry adresu — `status`, `urgent`, `category`, `sort` — i to one są kontraktem widocznym dla użytkownika, skoro adres ma się dać zapisać w zakładkach.

Weryfikacja: wejście na `/dashboard?status=submitted&urgent=1` zwraca wyłącznie nieobsłużone sprawy pilne; oznaczenie jednej z nich jako obsłużonej wraca na tę samą zawężoną listę, a nie na pełną; wyczyszczenie filtrów przywraca pełną listę.

## What We're NOT Doing

- **Nie dodajemy wyszukiwania pełnotekstowego** po treści zgłoszenia. FR-011 mówi o sortowaniu i filtrowaniu; szukanie po treści to osobna funkcja, której PRD nie zamawia.
- **Nie dodajemy stronicowania.** Przy skali z PRD („kilkadziesiąt osób miesięcznie") lista długo zmieści się na jednym ekranie. Stronicowanie bez potrzeby to złożoność na zapas.
- **Nie zapisujemy preferencji filtrów** w profilu księdza ani w ciasteczku. Adres URL jest wystarczającym nośnikiem stanu i nie wymaga nowej kolumny ani zgody na ciasteczka.
- **Nie ruszamy polityk RLS ani uprawnień tabelowych.** Zakres jest wyłącznie prezentacyjny.
- **Nie zmieniamy schematu bazy.** Wszystkie trzy wymiary filtrowania są już kolumnami.
- **Nie dokładamy React island** dla filtrowania na żywo bez przeładowania strony.

## Implementation Approach

Parametry filtrów żyją w adresie URL i są jedynym nośnikiem stanu. Formularz `GET` nad listą ustawia je, przeglądarka przeładowuje stronę, serwer buduje zapytanie.

Logika parsowania trafia do osobnego modułu `src/lib/submission-filters.ts`, oddzielnie od widoku. Powód jest praktyczny: parsowanie parametrów z URL to miejsce, w którym projekt już raz się potknął (lekcja L-02), a jako czysta funkcja da się je pokryć testami jednostkowymi bez uruchamiania przeglądarki. Widok dostaje gotowy, zwalidowany obiekt.

Filtrowanie wykonuje baza, nie pamięć aplikacji — `.eq()` na zapytaniu Supabase. Przy dzisiejszej skali różnica jest nieodczuwalna, ale filtrowanie w pamięci wymagałoby i tak pobrania wszystkiego, więc nie upraszcza kodu, a zamyka drogę do rozsądnego zachowania przy wzroście listy.

Nieznana lub nieprawidłowa wartość parametru jest **ignorowana**, nie powoduje błędu. Ksiądz z ręcznie zepsutym adresem ma zobaczyć listę, a nie komunikat o błędzie walidacji.

## Faza 1: Filtrowanie, sortowanie i stany pustej listy

### Overview

Cała zmiana w jednej fazie: moduł parsowania z testami, podpięcie do zapytania, formularz w panelu i komunikaty pustej listy.

### Changes Required:

#### 1. Moduł parsowania filtrów

**File**: `src/lib/submission-filters.ts` (nowy)

**Intent**: Zamienić surowe `URLSearchParams` na zwalidowany opis filtrów, który widok i zapytanie mogą przyjąć bez dalszych sprawdzeń. Wydzielony z widoku, żeby dało się go przetestować jednostkowo — parsowanie parametrów z URL to miejsce, w którym projekt już raz się potknął (L-02).

**Contract**: Eksportuje typ opisujący stan filtrów (etap sprawy, pilność, rodzaj sprawy, kolejność) oraz funkcję przyjmującą `URLSearchParams` i zwracającą ten typ. Wartość nieznana lub `null` daje „brak filtru", nigdy wyjątku.

Nazwy i dopuszczalne wartości parametrów — kontrakt zamknięty, bo adres ma się dać zapisać w zakładkach:

| Parametr | Wartości | Brak parametru |
| --- | --- | --- |
| `status` | `pending_confirmation` \| `submitted` \| `handled` — z `SubmissionStatus` w `src/types.ts`, moduł nie powiela tej listy | brak filtru |
| `urgent` | `1` (tylko pilne) \| `0` (tylko niepilne) | brak filtru |
| `category` | dowolny identyfikator z `CATEGORY_IDS` w `src/lib/categories.ts`, moduł nie powiela tej listy | brak filtru |
| `sort` | `newest` (domyślny) \| `oldest` \| `urgent` (pilne najpierw) | `newest` |

Pilność jest **trójstanowa**: brak parametru to co innego niż `urgent=0`. Nie wolno tu reużyć koercji `v === "on"` z `src/pages/api/submissions.ts:29` — ona skleja „nieobecne" z „false".

Eksportuje też predykat mówiący, czy jakikolwiek **filtr** jest aktywny. `sort` **nie liczy się** jako filtr: zmiana kolejności niczego nie ukrywa, więc pusta lista przy samym `sort=oldest` to nadal „nie ma jeszcze żadnych zgłoszeń", a nie „nic nie pasuje do filtrów". Widok potrzebuje tego rozróżnienia dla komunikatów pustej listy.

Eksportuje wreszcie funkcję zwracającą kanoniczny query string dla danego stanu filtrów — korzysta z niej formularz oznaczania sprawy jako obsłużonej (zmiana #5).

#### 2. Testy jednostkowe modułu

**File**: `src/lib/submission-filters.test.ts` (nowy)

**Intent**: Przypiąć zachowanie przy brakujących i nieprawidłowych parametrach, bo to one decydują o tym, czy panel da się zepsuć ręcznie wpisanym adresem.

**Contract**: `describe` + `it`, tytuły po polsku, każda asercja z komunikatem mówiącym, co się zepsuło i dlaczego to ma znaczenie — zgodnie z konwencją z `src/lib/profanity.test.ts` i `src/lib/categories.test.ts` (nie z `utils.test.ts`, który jest starszy i komunikatów nie ma). Pokrywa:

- brak parametrów daje stan domyślny (`sort: newest`, zero filtrów);
- nieznany `status`, nieznana `category` i nieznany `sort` są ignorowane, a nie wywracają parsowania;
- prawidłowe wartości przechodzą;
- `urgent=0` to filtr aktywny, a nie to samo co brak parametru — pułapka z `src/pages/api/submissions.ts:29`;
- sam `sort=oldest` **nie** uaktywnia predykatu filtrów, a `status=submitted` uaktywnia;
- kanoniczny query string odtwarza zadany stan filtrów (round-trip).

#### 3. Zapytanie o listę w panelu

**File**: `src/pages/dashboard.astro`

**Intent**: Zbudować zapytanie na podstawie zwalidowanych filtrów zamiast pobierać wszystko w stałej kolejności.

**Contract**: Zachować równoległe wykonanie z `is_parish_admin()` przez `Promise.all` (`dashboard.astro:19-22`) — zapytanie o listę zmienia kształt, ale nie przestaje lecieć równolegle. Filtry nakładane przez `.eq()` wyłącznie dla wymiarów aktywnych. Kolejność: `created_at` malejąco lub rosnąco; wariant „pilne najpierw" sortuje najpierw po `is_urgent` malejąco, potem po `created_at` malejąco. Żadnej zmiany w obsłudze `loadError` ani w rozróżnieniu `isAdmin`.

Przy okazji przepisywania tego wyrażenia zamienić `select("*")` na **jawną listę kolumn** odpowiadającą typowi `Submission` z `src/types.ts`. Dziś `*` ciągnie też `confirmation_code` i `code_expires_at` (migracja `20261217160000_confirmation_code.sql`), których `Submission` nie deklaruje, a rzutowanie `rows.data as Submission[]` (`dashboard.astro:28`) to ukrywa. Do przeglądarki nic z tego nie trafia — panel nie ma islandu, więc dane nie są serializowane — ale skoro linia i tak jest przepisywana, jawne kolumny kosztują jedną linię. (Ustalenie F5.)

#### 4. Pasek filtrów i stany pustej listy

**File**: `src/pages/dashboard.astro`

**Intent**: Dać księdzu widoczny sposób ustawienia filtrów i uczciwie nazwać sytuację, w której filtry nie dopasowały niczego.

**Contract**: Formularz `method="GET"` bez `action` (wysyła na tę samą trasę), widoczny tylko gdy `isAdmin`, jako **rodzeństwo** istniejących formularzy POST (wylogowanie `dashboard.astro:53`, oznaczanie sprawy `dashboard.astro:122`) — formularzy HTML nie wolno zagnieżdżać.

Cztery pola `<select>`:

- **etap sprawy** — „Dowolny" + trzy pozycje z istniejącego `statusLabels`;
- **pilność** — trzy pozycje: „Dowolna" (brak parametru), „Tylko pilne" (`urgent=1`), „Tylko niepilne" (`urgent=0`);
- **rodzaj sprawy** — „Dowolny" + `<optgroup>` z `CATEGORY_GROUPS`, tak jak w `src/pages/zgloszenie.astro:79-88`;
- **kolejność** — najnowsze / najstarsze / pilne najpierw.

Do tego **przycisk `type="submit"`**. Formularz jest zatwierdzany jawnie, a nie wysyłany przy każdej zmianie pola: ksiądz zwykle ustawia dwa lub trzy filtry naraz, więc autowysyłka oznaczałaby dwa lub trzy przeładowania i tyleż zapytań do bazy zamiast jednego. Przycisk jest decyzją o liczbie żądań, nie obejściem braku JavaScriptu. (Ustalenie F4 — pierwotnie uzasadnione brakiem JS, uzasadnienie poprawione 2026-12-21.)

Każde pole ma zaznaczoną wartość odtworzoną z aktualnych filtrów — po przeładowaniu ksiądz widzi, co ustawił. Link czyszczący prowadzi na `/dashboard` bez parametrów i pojawia się tylko przy aktywnych filtrach. Dwa rozłączne komunikaty pustej listy zamiast dzisiejszego jednego (`dashboard.astro:85`): „nie ma jeszcze żadnych zgłoszeń" (brak aktywnych filtrów) oraz „żadne zgłoszenie nie pasuje do filtrów" z linkiem czyszczącym (filtry aktywne).

W formularzu oznaczania sprawy (`dashboard.astro:122`) dochodzi ukryte pole z kanonicznym query stringiem aktualnych filtrów — druga połowa zmiany #5.

#### 5. Przeniesienie filtrów przez akcję „oznacz jako obsłużone"

**File**: `src/pages/api/submissions/handle.ts`

**Intent**: Nie wyrzucać księdza na pełną listę po obsłużeniu jednej sprawy. Bez tego główna ścieżka wycinka — zawęź do nieobsłużonych pilnych, przerób je po kolei — wymusza ustawianie filtrów od nowa przy każdej sprawie.

**Contract**: Endpoint odczytuje z `formData` ukryte pole z query stringiem filtrów (nazwa pola stała, wartość może być pusta) i dokleja je do **wszystkich czterech** przekierowań: `handle.ts:24`, `:29`, `:35`, `:38`. Ścieżki błędu składają adres z `?error=…` razem z filtrami — dashboard czyta `error` osobno (`dashboard.astro:34`), więc oba parametry współistnieją bez konfliktu.

Wartość ukrytego pola jest **odbudowywana po stronie serwera** z zwalidowanego stanu filtrów (funkcja z modułu `submission-filters`), a nie przepisywana surowo z `Astro.url.search`. Dzięki temu do przekierowania nie da się wstrzyknąć niczego, czego moduł wcześniej nie zaakceptował. Walidacja `id` przez zod zostaje bez zmian; uprawnienie nadal egzekwuje RLS, a nie kod.

### Success Criteria:

#### Automated Verification:

- Testy jednostkowe przechodzą: `npm test`
- Lint przechodzi: `npm run lint`
- Kontrola typów przechodzi: `npx astro check` (0 błędów)
- Build produkcyjny przechodzi: `npm run build`
- Audyt bezpieczeństwa przechodzi próg CI: `npm audit --audit-level=high`
- Wpisy `@emnapi/core` i `@emnapi/runtime` nadal obecne w `package-lock.json` (lekcja L-01)

#### Manual Verification:

- `/dashboard` bez parametrów pokazuje wszystkie zgłoszenia od najnowszych — identycznie jak przed zmianą
- Zawężenie po etapie sprawy, pilności i rodzaju sprawy zwraca poprawny podzbiór, a wybór jest widoczny w adresie
- Przeładowanie strony z ustawionymi filtrami zachowuje zaznaczenia w polach formularza
- Kolejność „pilne najpierw" wynosi sprawy pilne na górę, nie ukrywając pozostałych
- Filtry niedopasowujące niczego dają komunikat o pustym wyniku filtrowania, a nie o braku zgłoszeń; link czyszczący przywraca pełną listę
- Oznaczenie sprawy jako obsłużonej przy aktywnych filtrach wraca na tę samą zawężoną listę, a nie na pełną
- Ręcznie zepsuty adres (`?status=nieistnieje&urgent=moze&category=bzdura&sort=byle-co`) pokazuje listę zamiast błędu

**Implementation Note**: Po przejściu weryfikacji automatycznej zatrzymaj się i poczekaj na ręczne potwierdzenie przed zamknięciem fazy.

---

## Testing Strategy

### Unit Tests:

- Parsowanie przy braku parametrów → stan domyślny (`sort: newest`, zero filtrów)
- Nieznana wartość `status`, `category`, `urgent` lub `sort` → filtr pominięty, brak wyjątku
- Prawidłowe wartości → odwzorowane w stanie filtrów
- `urgent=0` → filtr aktywny, rozróżnialny od braku parametru
- Predykat aktywnych filtrów → `sort` się nie liczy, `status`/`urgent`/`category` tak
- Kanoniczny query string → round-trip przez parser odtwarza ten sam stan

### Integration Tests:

Brak. Projekt nie ma testów endpointów ani ścieżek panelu (`roadmap.md` §Baseline, „Testy: partial"), a ta zmiana nie jest właściwym momentem na założenie takiej warstwy — to osobna pozycja w `## Parked`.

### Manual Testing Steps:

1. Zalogować się jako ksiądz i otworzyć `/dashboard` — lista pełna, od najnowszych.
2. Ustawić etap sprawy na „Nowe" i zatwierdzić — lista zawężona, parametr w adresie.
3. Dołożyć pilność i rodzaj sprawy — zawężenie kumulatywne.
4. Przeładować stronę — zaznaczenia w polach zachowane.
5. Przełączyć kolejność na „pilne najpierw" — sprawy pilne na górze, reszta nadal widoczna.
6. Ustawić kombinację bez dopasowań — komunikat o pustym wyniku filtrowania i link czyszczący.
7. Przy aktywnych filtrach kliknąć „Oznacz jako obsłużone" — powrót na tę samą zawężoną listę, filtry w adresie nietknięte.
8. Kliknąć link czyszczący — pełna lista, czysty adres.
9. Wpisać ręcznie `?status=nieistnieje&urgent=moze&category=bzdura&sort=byle-co` — lista zamiast błędu.

## Performance Considerations

Filtrowanie wykonuje baza przez `.eq()`. Indeks `submissions_created_at_idx` pokrywa sortowanie po dacie w obie strony (btree skanuje się w obu kierunkach). Żadna z trzech kolumn filtrowania nie ma indeksu — tabela ma tylko `submissions_created_at_idx`, `submissions_email_created_at_idx` i unikalny `submissions_access_token_idx` — więc zawężanie to skan sekwencyjny. Przy skali z PRD („kilkadziesiąt osób miesięcznie") jest to bez znaczenia i celowo nie dokładamy indeksów. Wariant „pilne najpierw" sortuje po dwóch kolumnach bez indeksu złożonego; gdyby lista urosła do tysięcy wierszy, indeks `(is_urgent desc, created_at desc)` jest oczywistym następnym krokiem, ale dokładanie go teraz byłoby optymalizacją bez problemu.

## Migration Notes

Brak. Zmiana nie dotyka schematu bazy ani istniejących danych. Adres `/dashboard` bez parametrów zachowuje się dokładnie jak przed zmianą, więc nie ma czego migrować ani wycofywać poza samym kodem.

## References

- Element roadmapy: `context/foundation/roadmap.md` — S-01 `priest-sorts-and-filters`
- Wymagania: `context/foundation/prd.md` — FR-011, FR-008
- Lekcje: `context/foundation/lessons.md` — L-02 (`URLSearchParams.get()` zwraca `null`), L-01 (wpisy lockfile)
- Wzorzec listy kategorii w formularzu: `src/pages/zgloszenie.astro:79-88`
- Konwencja asercji z komunikatem: `src/lib/profanity.test.ts`, `src/lib/categories.test.ts`
- Schemat tabeli i indeksy: `supabase/migrations/20261217090000_create_submissions.sql`
- Przekierowania do uzupełnienia o filtry: `src/pages/api/submissions/handle.ts`
- Przegląd planu: `context/changes/priest-sorts-and-filters/reviews/plan-review.md` (F1–F5, wszystkie przyjęte)

## Aneks: zmiany poza kontraktem fazy

Trzy pliki weszły poza sekcją „Changes Required", podczas weryfikacji ręcznej (commit `a5f5d49`). Każdy uzgodniony, żaden nie przekracza granic z `## What We're NOT Doing`. Spisane tutaj, żeby plan pozostał pełnym opisem zmiany — ustalenie F5 przeglądu implementacji.

| Plik | Co i dlaczego |
| --- | --- |
| `src/styles/global.css` | `color-scheme: dark` na `:root` plus ciemne tło `body`. Rozwinięta lista `<select>` rysowała się jako biała płachta: popup `<select>` rysuje system operacyjny, a dokument nigdzie nie deklarował, że jest ciemny. Bezpośrednio powiązane z czterema nowymi polami wyboru tej zmiany, ale skutek jest globalny — dotyczy wszystkich pięciu stron z kontrolkami. |
| `eslint.config.js` | `ignores: [".claude/**"]`. Bramka lintu była czerwona od dwóch wendorowanych skryptów 10x CLI leżących poza `tsconfig.json`. Blokada przyszła z commitu `5b2c872`, nie z tej zmiany, ale uniemożliwiała zamknięcie fazy na zielono. |
| `supabase/migrations/20261221103000` + `20261221110000` | Dziewięć zgłoszeń testowych do kryteriów 1.8 i 1.10 (daty dobrane tak, by „najnowsze" i „pilne najpierw" dawały różny wynik — inaczej test niczego nie dowodzi), a następnie oznaczenie ich prefiksem `[DANE TESTOWE]` w treści. Prefiks to ustalenie F1 przeglądu: bez niego wiersze były w panelu nieodróżnialne od prawdziwych pilnych spraw. |

Przy okazji zdjęto założenie, że interfejs ma działać bez JavaScriptu — nie było wymaganiem PRD, tylko konwencją wyprowadzoną z zastanego kodu. Zachowanie panelu bez zmian; szczegóły w `CLAUDE.md` i w commicie `a5f5d49`.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Filtrowanie, sortowanie i stany pustej listy

#### Automated

- [x] 1.1 Testy jednostkowe przechodzą: `npm test` — cadb21e
- [x] 1.2 Lint przechodzi: `npm run lint` — cadb21e
- [x] 1.3 Kontrola typów przechodzi: `npx astro check` (0 błędów) — cadb21e
- [x] 1.4 Build produkcyjny przechodzi: `npm run build` — cadb21e
- [x] 1.5 Audyt bezpieczeństwa przechodzi próg CI: `npm audit --audit-level=high` — cadb21e
- [x] 1.6 Wpisy `@emnapi/core` i `@emnapi/runtime` nadal obecne w `package-lock.json` (lekcja L-01) — cadb21e

#### Manual

- [x] 1.7 `/dashboard` bez parametrów pokazuje wszystkie zgłoszenia od najnowszych — identycznie jak przed zmianą — a5f5d49
- [x] 1.8 Zawężenie po etapie sprawy, pilności i rodzaju sprawy zwraca poprawny podzbiór, a wybór jest widoczny w adresie — a5f5d49
- [x] 1.9 Przeładowanie strony z ustawionymi filtrami zachowuje zaznaczenia w polach formularza — a5f5d49
- [x] 1.10 Kolejność „pilne najpierw" wynosi sprawy pilne na górę, nie ukrywając pozostałych — a5f5d49
- [x] 1.11 Filtry niedopasowujące niczego dają komunikat o pustym wyniku filtrowania, a nie o braku zgłoszeń; link czyszczący przywraca pełną listę — a5f5d49
- [x] 1.12 Oznaczenie sprawy jako obsłużonej przy aktywnych filtrach wraca na tę samą zawężoną listę, a nie na pełną — a5f5d49
- [x] 1.13 Ręcznie zepsuty adres (`?status=nieistnieje&urgent=moze&category=bzdura&sort=byle-co`) pokazuje listę zamiast błędu — a5f5d49
