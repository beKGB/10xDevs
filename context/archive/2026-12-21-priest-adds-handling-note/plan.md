# Notatka księdza przy zamykaniu sprawy — plan implementacji

## Overview

Ksiądz dopisuje krótką notatkę w momencie oznaczania zgłoszenia jako obsłużonego i może ją później poprawić. Notatka jest widoczna wyłącznie w panelu. Realizuje FR-012 i domyka zastrzeżenie zapisane w PRD przy FR-009 („samo oznaczenie bez notatki nie zostawia śladu, co ksiądz zrobił ze sprawą").

## Current State Analysis

Zamykanie sprawy to dziś jeden przycisk bez żadnego pola tekstowego. Formularz w wierszu listy (`src/pages/dashboard.astro:288-300`) wysyła dwa ukryte pola — `id` i `filters` — a endpoint zapisuje sztywny, jednopolowy payload:

```
supabase.from("submissions").update({ status: "handled" }).eq("id", parsed.data.id)
```

Ograniczenia zastane, w których trzeba się zmieścić:

- **Uprawnienia wystarczają bez zmian.** `grant select, update on table public.submissions to authenticated` (`supabase/migrations/20261217101500_grant_table_privileges.sql:16`) jest tabelowy, nie kolumnowy, a polityka `admin_update_submissions` (`supabase/migrations/20261217090000_create_submissions.sql:95-97`) ogranicza wiersze, nie kolumny. Nowa kolumna jest objęta automatycznie — żadnej migracji uprawnień, żadnej zmiany polityk.
- **Bariera prywatności nie jest w tej zmianie dotykana.** Decyzja użytkownika z 2026-12-21: notatka widoczna wyłącznie dla księdza.
- **TypeScript nie pilnuje kolumn.** Klient Supabase powstaje bez typu `Database` (`src/lib/supabase.ts:9`), więc odpowiedź jest `any`. Rozjazd listy kolumn z typem nie zepsuje kompilacji — da `undefined` w runtime.
- **Projekt nie ma testów endpointów.** Jedyna dostępna bramka automatyczna dla logiki tej zmiany to test czystej funkcji w `src/lib/`.

### Key Discoveries:

- `src/pages/api/submissions/handle.ts:12-14` — schemat zod to dziś **jedno pole** (`id: z.uuid(...)`). Brak jakiegokolwiek pola tekstowego do skopiowania jako wzorzec; wzorzec walidacji tekstu jest w `src/pages/api/submissions.ts:15-30`.
- `src/pages/api/submissions/handle.ts:47` — **przekierowanie gubi wpisany tekst.** Stan nie jest przechowywany między żądaniami, więc odrzucenie zbyt długiej notatki skasowałoby to, co ksiądz napisał. Plan musi temu zapobiec.
- `src/pages/dashboard.astro:288` — formularz renderuje się wyłącznie gdy `status !== "handled"`. Decyzja o edytowalności notatki wymaga zmiany tego warunku.
- `src/pages/dashboard.astro:291-292` — ukryte pole `filters`; kryterium 1.12 z S-01 (`context/changes/priest-sorts-and-filters/plan.md:256`) wymaga, by akcja zamykania wracała na tę samą zawężoną listę. **Rozbudowany formularz musi to pole zachować.**
- `supabase/migrations/20261217160000_confirmation_code.sql:10-12` — wzorzec `add column` dla kolumny nullable: bez `default`, bez indeksu, bez dotykania polityk.
- `src/pages/api/submissions.ts:65` — jedyne w produkcyjnym kodzie wywołanie `containsProfanity`, wyłącznie dla `message` parafianina.
- `context/foundation/lessons.md` **L-02** — `FormData.get()` zwraca `string | null`, nigdy `undefined`, a pusty `<textarea>` daje `""`, nie `null`. Walidacja musi rozróżniać trzy przypadki: pole nieobecne, pole puste, pole wypełnione.

## Desired End State

Przy nieobsłużonym zgłoszeniu ksiądz widzi pole tekstowe i **dwa** przyciski: „Zapisz notatkę" zapisuje treść i zostawia sprawę otwartą, „Oznacz jako obsłużone" zapisuje i zamyka. Może też zostawić pole puste — zamknięcie sprawy działa w obu przypadkach.

Rozprzęgnięcie zapisu od zamknięcia jest korektą wprowadzoną po pierwszym teście ręcznym. FR-012 mówi o notatce „przy oznaczaniu jako obsłużone" i tak był czytany pierwotnie, ale ksiądz w trakcie sprawy ma co zapisać („zadzwoniłem, czekam na oddzwonienie"), a jedyny przycisk zmuszał go do zamknięcia sprawy, której nie załatwił — albo do nienotowania niczego. To nadal jedno pole tekstowe o jednej bieżącej wartości, więc granica „nie historia zmian, nie wątek korespondencji" z `roadmap.md:118` zostaje nienaruszona.

Przy zgłoszeniu obsłużonym notatka jest wyświetlona, a pod nią to samo pole z wpisaną dotychczasową treścią i przyciskiem „Zapisz notatkę". Ksiądz może ją poprawić lub dopisać, jeśli zamknął sprawę w pośpiechu.

Notatka nigdzie nie opuszcza panelu: `public.submission_status(token)` zostaje nietknięta, a strona statusu parafianina wygląda dokładnie jak dziś.

Wyczyszczenie pola i zapis **usuwa notatkę** — to świadoma część „edytowalnej": inaczej źle napisanej notatki nie dałoby się wycofać. Przycisk mówi wtedy „Zapisz notatkę", więc zapisanie pustego pola jest czytelne jako skasowanie, nie jako brak akcji.

Weryfikacja: zamknięcie sprawy z notatką przy aktywnych filtrach wraca na tę samą zawężoną listę, a notatka jest widoczna przy zgłoszeniu; pole nie przyjmuje więcej niż 500 znaków.

## What We're NOT Doing

- **Nie pokazujemy notatki parafianinowi.** Decyzja użytkownika. `submission_status`, `SubmissionStatusView` oraz trzy opublikowane obietnice prywatności (`zgloszenie/status/[token].astro:96-97`, `prywatnosc.astro:17-18`, `PrivacyNotice.astro:18`) zostają bez zmian.
- **Nie budujemy historii zmian notatki.** Roadmapa zakreśla tę granicę wprost (`context/foundation/roadmap.md:118`). Notatka ma jedną, bieżącą wartość.
- **Nie dodajemy kolumny `updated_at` ani `handled_by`.** PRD opisuje model ról jako płaski, dwuosobowy (`prd.md:105-110`) — przy jednym księdzu autor notatki jest znany z góry. Świadomy koszt wyboru „notatka edytowalna": z wiersza nie da się odczytać, czy notatka pochodzi z momentu zamknięcia, czy z późniejszej poprawki.
- **Nie stosujemy filtru wulgaryzmów do notatki.** Uzasadnienie filtru jest oparte na odbiorcy, nie na typie pola: `submissions.ts:63-64` mówi „ksiądz nie ma powodu tego oglądać" — przy notatce autorem i czytelnikiem jest ta sama osoba. PRD lokalizuje regułę do „treści wiadomości wpisanej przez parafianina" (`prd.md:96-98`). Dodatkowo `ROOTS` zawiera `debil`, `idiot`, `kretyn` (`src/lib/profanity.ts:28-30`), więc notatka cytująca słowa parafianina zostałaby zablokowana — a `profanity.ts:9-11` ostrzega, że fałszywe odrzucenie sprawy duszpasterskiej jest gorsze niż przepuszczenie wulgaryzmu.
- **Nie zakładamy ograniczenia `check` na kolumnie.** Żadna migracja w repo nie zakłada `check` na kolumnie dodawanej po fakcie, a limit przy zmianie wymagałby kolejnej migracji. Świadomy koszt: zapis z pominięciem endpointu nie jest limitowany.
- **Nie zasiewamy nowych danych testowych.** W bazie leży dziewięć wierszy `[DANE TESTOWE]` (`supabase/migrations/20261221103000`, oznaczone przez `20261221110000`), w tym nieobsłużone i obsłużone. Lekcja L-03 nie wchodzi w grę, bo nic nie zasiewamy.
- **Nie dodajemy filtrowania ani sortowania po notatce.** Kontrakt czterech parametrów adresu z S-01 (`context/changes/priest-sorts-and-filters/plan.md:80-87`) zostaje zamknięty.

## Implementation Approach

Notatka to zwykła kolumna `text` bez `default` i bez `not null` — brak wartości znaczy „ksiądz nie zostawił notatki", i to jest stan domyślny każdego istniejącego wiersza.

Logika normalizacji trafia do osobnego modułu `src/lib/handling-note.ts`. Powód jest praktyczny: granica `FormData` to miejsce, w którym projekt już raz się potknął (L-02), a pusty `<textarea>` daje `""`, nie `null` — bez świadomej normalizacji w bazie wylądowałyby puste stringi nieodróżnialne od braku notatki. Projekt nie ma testów endpointów, więc czysta funkcja w `src/lib/` jest jedyną dostępną bramką automatyczną dla tej logiki. Ten sam zabieg zastosowano w S-01 dla parsowania filtrów.

Limit 500 znaków jest egzekwowany tak, jak repo robi to w obu istniejących przypadkach: **limit w zod ma lustrzany atrybut HTML**. `src/pages/zgloszenie.astro:105` ma `maxlength="5000"` przy `z.max(5000)` w `submissions.ts:28`, a pole kodu (`zgloszenie/potwierdz/[token].astro:36`) ma `maxlength="6"` przy regexie na sześć cyfr. Dwa na dwa — notatka idzie tym samym śladem.

Praktyczna konsekwencja, którą trzeba nazwać wprost: `maxlength` sprawia, że **z formularza nie da się przekroczyć limitu**, więc walidacja serwerowa jest tu barierą dla klientów spoza przeglądarki, a nie ścieżką, którą ksiądz kiedykolwiek zobaczy. Dlatego **nie budujemy mechanizmu odsyłania wpisanej notatki z powrotem do formularza**: byłby to pierwszy taki przypadek w repo (po błędzie walidacji `zgloszenie.astro` nie odtwarza żadnego pola — parafianin przepisuje wiadomość od nowa) i obsługiwałby przypadek, do którego interfejs nie dopuszcza. Limit serwerowy jest weryfikowany testem jednostkowym, nie krokiem ręcznym w przeglądarce. (Ustalenie F1 przeglądu planu.)

## Faza 1: Kolumna notatki, zapis przy zamykaniu i podgląd w panelu

### Overview

Cała zmiana w jednej fazie: migracja, moduł normalizacji z testami, rozszerzenie endpointu i formularz w panelu.

### Changes Required:

#### 1. Kolumna `handling_note`

**File**: `supabase/migrations/20261221130000_handling_note.sql` (nowy)

**Intent**: Dać notatce miejsce w bazie, nie ruszając niczego innego.

**Contract**: `alter table public.submissions add column if not exists handling_note text;` — nullable, bez `default`, bez indeksu, bez ograniczenia `check`, bez zmian polityk i grantów. Nagłówek komentarza w formacie `-- S-02 (FR-012, FR-009): <po co>` zgodnie z oboma precedensami, plus zdanie o tym, dlaczego kolumna jest nullable (brak wartości = brak notatki) i dlaczego limit długości żyje w kodzie, a nie w `check`.

#### 2. Moduł normalizacji notatki

**File**: `src/lib/handling-note.ts` (nowy)

**Intent**: Zamienić surową wartość z `FormData` na to, co ma trafić do bazy, i rozstrzygnąć jednoznacznie trzy przypadki, które `FormData` skleja: pole nieobecne, pole puste, pole wypełnione białymi znakami.

**Contract**: Moduł odpowiada **wyłącznie za normalizację**, nie za limit długości — ten należy do zod (zmiana #5), zgodnie z tym, jak repo waliduje każde inne pole tekstowe. Dzięki temu jedno pole ma jednego walidatora. (Ustalenie F3 przeglądu planu.)

Eksportuje stałą z limitem długości (500) — używaną przez schemat zod i atrybut `maxlength` w widoku, żeby obie warstwy brały liczbę z jednego miejsca — oraz funkcję przyjmującą surową wartość `FormData` (typ dopuszcza `string`, `File` i `null`) i zwracającą `string | null`. Normalizacja przycina białe znaki; wartość pusta po przycięciu daje `null`, nie `""`; wartość niebędąca stringiem daje `null`. Funkcja jest totalna — nigdy nie rzuca i nie ma kanału błędu, tak samo jak `parseSubmissionFilters` w `src/lib/submission-filters.ts:79`.

#### 3. Testy jednostkowe modułu

**File**: `src/lib/handling-note.test.ts` (nowy)

**Contract**: `describe` + `it`, tytuły po polsku, każda asercja z komunikatem mówiącym, co się zepsuło i dlaczego to ma znaczenie — konwencja z `src/lib/profanity.test.ts` i `src/lib/categories.test.ts`. Import relatywny `./handling-note`, tak jak w pozostałych plikach testowych. Pokrywa: brak pola (`null`) daje brak notatki; pusty string daje `null`, nie `""`; same białe znaki dają `null`; tekst jest przycinany; wartość niebędąca stringiem daje `null`; tekst mieszczący się w limicie przechodzi nietknięty.

Test przypina też **jedno twierdzenie o limicie**: tekst dokładnie na granicy 500 znaków po przycięciu przechodzi normalizację, a liczbę bierze ze wspólnej stałej — to zabezpiecza przed rozjazdem między stałą, schematem zod i atrybutem `maxlength`. Samego odrzucania za długiej wartości moduł nie robi (to zod), więc nie ma tu czego testować.

#### 4. Typ `Submission`

**File**: `src/types.ts`

**Intent**: Utrzymać typ w zgodzie z tabelą.

**Contract**: `Submission` dostaje `handling_note: string | null`. `SubmissionStatusView` **zostaje bez zmian** — to lustro bariery prywatności i notatki w nim nie ma.

#### 5. Zapis notatki w endpoincie

**File**: `src/pages/api/submissions/handle.ts`

**Intent**: Zapisać notatkę razem ze zmianą statusu, w jednym zapytaniu, bez gubienia tego, co ksiądz wpisał, gdy walidacja odrzuci wartość.

**Contract**: Podział odpowiedzialności jest rozłączny. Surowa wartość z `FormData` przechodzi najpierw przez moduł ze zmiany #2, który rozstrzyga `null` kontra `""` (L-02), a dopiero wynik — `string | null` — trafia do schematu zod, który egzekwuje limit długości przez `.max(<stała>)` i dopuszcza `null` przez `.nullable()`. Zod jest jedynym miejscem, które odrzuca wartość; moduł jest jedynym miejscem, które ją normalizuje.

Odrzucenie zbyt długiej notatki idzie istniejącym kanałem `?error=` z komunikatem po polsku — **bez odsyłania wpisanej treści**, bo `maxlength` nie dopuszcza do tego stanu z formularza, a żaden endpoint w repo nie zwraca wpisanych danych.

Endpoint rozróżnia **dwie akcje** po wartości przycisku, którym wysłano formularz (zwykłe `name`/`value` na `<button type="submit">`, bez JavaScriptu). „Zapisz notatkę" aktualizuje wyłącznie `handling_note` i nie dotyka statusu; „Oznacz jako obsłużone" aktualizuje `{ status: "handled", handling_note }`. Brak rozpoznanej akcji traktujemy jako zapis samej notatki — domyślna ścieżka ma być nieniszcząca, a nie zamykać sprawę przez przypadek.

**Wartość `null` nadpisuje istniejącą notatkę, czyli ją kasuje** — to zamierzone i jest jedynym sposobem wycofania źle napisanej notatki. Zapis statusu pozostaje idempotentny dla wiersza już obsłużonego. Walidacja `id` przez zod, przenoszenie filtrów przez wszystkie cztery przekierowania wracające na dashboard i poleganie na RLS zamiast sprawdzania uprawnień w kodzie — bez zmian.

#### 6. Pole notatki i jej wyświetlenie w panelu

**File**: `src/pages/dashboard.astro`

**Intent**: Dać księdzu miejsce na notatkę przy zamykaniu sprawy, pokazać ją przy sprawach zamkniętych i pozwolić poprawić.

**Contract**: `SUBMISSION_COLUMNS` (`:32`) i `SubmissionListItem` (`:34-37`) dostają `handling_note` — obie listy aktualizowane ręcznie, bo klient jest `any`-typowany.

Formularz przestaje być warunkowany `status !== "handled"` i renderuje się przy **każdym** zgłoszeniu. Dostaje `<textarea name="...">` z `maxlength` równym stałej z modułu — nie literałem, żeby limit miał jedno źródło — oraz wartością wypełnioną istniejącą notatką, jeśli zgłoszenie ją ma. Z adresu nic nie jest odtwarzane.

Etykieta pola **podaje limit wprost** („Notatka (do 500 znaków)" albo równoważnie), bo `maxlength` ucina wklejony tekst bez żadnego komunikatu — przy 5000 znakach to abstrakcja, przy 500 realne. Widoczna liczba jest tańsza niż licznik znaków i nie wymaga JavaScriptu. (Ustalenie F4 przeglądu planu.)

Przyciski zależą od stanu zgłoszenia. Przy **nieobsłużonym** są dwa: „Zapisz notatkę" (zapisuje treść, sprawa zostaje otwarta) i „Oznacz jako obsłużone" (zapisuje i zamyka). Przy **obsłużonym** jest jeden: „Zapisz notatkę". Każdy niesie `name`/`value` rozpoznawane przez endpoint; „Zapisz notatkę" stoi pierwszy, żeby domyślnym wyborem przeglądarki była akcja nieniszcząca. Ukryte pole `filters` **zostaje nietknięte** — bez niego łamiemy kryterium 1.12 z S-01.

Zapisana notatka jest wyświetlana przy zgłoszeniu, wizualnie odróżniona od treści zgłoszenia (to dwa różne głosy: parafianina i księdza) i renderowana przez zwykłą interpolację Astro, która escapuje HTML. Brak notatki nie zostawia pustego bloku.

### Success Criteria:

#### Automated Verification:

- Testy jednostkowe przechodzą: `npm test`
- Lint przechodzi: `npm run lint`
- Kontrola typów przechodzi: `npx astro check` (0 błędów)
- Build produkcyjny przechodzi: `npm run build`
- Audyt bezpieczeństwa przechodzi próg CI: `npm audit --audit-level=high`
- Wpisy `@emnapi/core` i `@emnapi/runtime` nadal obecne w `package-lock.json` (lekcja L-01)

#### Manual Verification:

- Zamknięcie sprawy z notatką zapisuje ją, a notatka jest widoczna przy tym zgłoszeniu
- „Zapisz notatkę" przy sprawie nieobsłużonej zapisuje treść i **zostawia sprawę otwartą** — etap się nie zmienia
- Zamknięcie sprawy bez notatki działa jak przed zmianą i nie zostawia pustego bloku na liście
- Notatkę przy sprawie już obsłużonej da się poprawić, a przycisk mówi wtedy „Zapisz notatkę"
- Pole nie przyjmuje więcej niż 500 znaków, a etykieta podaje ten limit przed wpisywaniem
- Wyczyszczenie pola i zapis **usuwa** notatkę przy sprawie obsłużonej
- Zapis notatki przy aktywnych filtrach wraca na tę samą zawężoną listę (kryterium odziedziczone z S-01)
- Strona statusu parafianina (`/zgloszenie/status/<token>`) nadal nie pokazuje notatki ani żadnej nowej informacji

**Implementation Note**: Po przejściu weryfikacji automatycznej zatrzymaj się i poczekaj na ręczne potwierdzenie przed zamknięciem fazy. Migracja musi zostać wypchnięta (`npx supabase db push`) **przed** weryfikacją ręczną — bez niej kolumna nie istnieje i panel zwróci błąd.

---

## Testing Strategy

### Unit Tests:

- Brak pola w `FormData` (`null`) → brak notatki
- Pusty string i same białe znaki → `null`, nie `""`
- Tekst otoczony białymi znakami → przycięty
- Wartość niebędąca stringiem → `null`
- Tekst o długości równej wspólnej stałej → przechodzi nietknięty (przypina zgodność stałej z limitem)

Odrzucania zbyt długiej wartości moduł nie wykonuje — to zod — więc nie ma tu czego testować. Walidacji zod projekt nie testuje nigdzie (brak testów endpointów), co jest świadomie przyjętym ograniczeniem, nie przeoczeniem tego planu.

### Integration Tests:

Brak. Projekt nie ma testów endpointów ani ścieżek panelu — pozycja jest w `## Parked` roadmapy. Ta zmiana nie jest właściwym momentem na założenie tej warstwy, ale właśnie dlatego logika normalizacji została wydzielona do czystej funkcji: inaczej nie miałaby żadnego pokrycia automatycznego.

### Manual Testing Steps:

1. Wypchnąć migrację: `npx supabase db push`.
2. Zalogować się jako ksiądz, otworzyć `/dashboard`.
3. Przy nieobsłużonym zgłoszeniu wpisać notatkę i kliknąć „Oznacz jako obsłużone" — zgłoszenie zmienia etap, notatka jest widoczna.
4. Przy innym nieobsłużonym zgłoszeniu kliknąć bez wpisywania czegokolwiek — zamyka się, bez pustego bloku notatki na liście.
5. Przy zgłoszeniu z punktu 3 poprawić notatkę i kliknąć „Zapisz notatkę" — nowa treść zastępuje starą.
6. Spróbować wkleić 600 znaków — pole przyjmuje 500 i nie więcej; etykieta podaje limit, zanim ksiądz zacznie pisać.
7. Wyczyścić pole przy zgłoszeniu z notatką i kliknąć „Zapisz notatkę" — notatka znika z listy.
8. Ustawić filtr (np. etap „Nowe"), zamknąć sprawę z notatką — powrót na zawężoną listę, filtr nietknięty.
9. Otworzyć `/zgloszenie/status/<token>` dla zgłoszenia z notatką — strona wygląda dokładnie jak przed zmianą.

## Performance Considerations

Brak wpływu. Jedna kolumna `text` więcej w zapytaniu, które i tak pobiera `message`; zero nowych zapytań, zero nowych indeksów. Notatka nie jest filtrowana ani sortowana, więc nie potrzebuje indeksu — a przy skali z PRD indeks na kolumnie panelu byłby kosztem przy każdym zapisie bez zysku przy odczycie (`context/changes/priest-sorts-and-filters/reviews/impl-review.md:120`).

## Migration Notes

Migracja jest addytywna i nie rusza istniejących danych — wszystkie wiersze dostają `handling_note = null`, co jest poprawnym stanem „bez notatki". Kod odczytujący kolumnę trafia na produkcję razem z migracją, ale odwrotna kolejność też jest bezpieczna: dopóki migracja nie pójdzie, panel pyta o nieistniejącą kolumnę i pokaże błąd wczytywania — stan widoczny i odwracalny, bez utraty danych.

Wycofanie: `alter table public.submissions drop column handling_note;` skasowałoby zapisane notatki, więc nie jest to wycofanie bezkosztowe. Przy wycofaniu samego kodu kolumna może zostać — nieużywana kolumna nullable nikomu nie przeszkadza.

## References

- Element roadmapy: `context/foundation/roadmap.md` — S-02 `priest-adds-handling-note`
- Badanie: `context/changes/priest-adds-handling-note/research.md`
- Wymagania: `context/foundation/prd.md` — FR-012, FR-009, §Access Control
- Lekcje: `context/foundation/lessons.md` — L-02 (granica `FormData`), L-01 (wpisy lockfile)
- Wzorzec `add column` dla kolumny nullable: `supabase/migrations/20261217160000_confirmation_code.sql:10-12`
- Wzorzec walidacji tekstu: `src/pages/api/submissions.ts:15-30`
- Konwencja asercji z komunikatem: `src/lib/profanity.test.ts`, `src/lib/categories.test.ts`
- Przenoszenie stanu przez przekierowanie: `src/pages/api/submissions/handle.ts:25-31`
- Kryterium, którego nie wolno złamać: `context/changes/priest-sorts-and-filters/plan.md:256` (1.12)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Kolumna notatki, zapis przy zamykaniu i podgląd w panelu

#### Automated

- [x] 1.1 Testy jednostkowe przechodzą: `npm test` — 392c3b5
- [x] 1.2 Lint przechodzi: `npm run lint` — 392c3b5
- [x] 1.3 Kontrola typów przechodzi: `npx astro check` (0 błędów) — 392c3b5
- [x] 1.4 Build produkcyjny przechodzi: `npm run build` — 392c3b5
- [x] 1.5 Audyt bezpieczeństwa przechodzi próg CI: `npm audit --audit-level=high` — 392c3b5
- [x] 1.6 Wpisy `@emnapi/core` i `@emnapi/runtime` nadal obecne w `package-lock.json` (lekcja L-01) — 392c3b5

#### Manual

- [x] 1.7 Zamknięcie sprawy z notatką zapisuje ją, a notatka jest widoczna przy tym zgłoszeniu — 4ccf862
- [x] 1.8 „Zapisz notatkę" przy sprawie nieobsłużonej zapisuje treść i zostawia sprawę otwartą — etap się nie zmienia — 4ccf862
- [x] 1.9 Zamknięcie sprawy bez notatki działa jak przed zmianą i nie zostawia pustego bloku na liście — 4ccf862
- [x] 1.10 Notatkę przy sprawie już obsłużonej da się poprawić, a przycisk mówi wtedy „Zapisz notatkę" — 4ccf862
- [x] 1.11 Pole nie przyjmuje więcej niż 500 znaków, a etykieta podaje ten limit przed wpisywaniem — 4ccf862
- [x] 1.12 Wyczyszczenie pola i zapis usuwa notatkę przy sprawie obsłużonej — 4ccf862
- [x] 1.13 Zapis notatki przy aktywnych filtrach wraca na tę samą zawężoną listę (kryterium odziedziczone z S-01) — 4ccf862
- [x] 1.14 Strona statusu parafianina nadal nie pokazuje notatki ani żadnej nowej informacji — 4ccf862
