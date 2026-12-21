# Widoczność nieudanej wysyłki e-maila — plan implementacji

## Overview

Nieudana wysyłka zostawia ślad w Workers Logs z rozróżnialną przyczyną, awaria sieci przestaje gubić token parafianina, a wyłączony kanał jest widoczny zanim ktokolwiek spróbuje wysłać zgłoszenie. Realizuje F-01 i odblokowuje S-03, którego nie da się zweryfikować inaczej niż pytaniem „a przyszło?".

## Current State Analysis

Kanał obserwowalności jest **włączony i pusty**: `wrangler.jsonc:12-14` ma `observability.enabled: true`, a `grep` po `console.|logger|Sentry|captureException` w `src/` daje zero trafień. Cloudflare już zbiera i opłaca logi, do których nic nie pisze.

Ograniczenia zastane, w których trzeba się zmieścić:

- **Rozróżnienie istnieje w typie, ale nie przeżywa wywołującego.** `EmailResult` (`src/lib/email.ts:15-16`) niesie `reason`, a `send_failed` dodatkowo `detail` ze statusem HTTP i 300 znakami odpowiedzi Brevo (`:53`). `reason` nie jest odczytywany **nigdzie w repozytorium**, a `detail` ginie w `src/pages/api/submissions.ts:138` — w tej samej linii, w której powstaje wynik.
- **Zapis poprzedza wysyłkę i tej kolejności nie odwracamy.** Komentarz `submissions.ts:125-127` nazywa to świadomą decyzją: treść parafianina nie może przepaść przez awarię kanału powiadomień.
- **Bariera prywatności obejmuje także logi.** PRD (`prd.md:92`) mówi, że treść zgłoszenia nie jest widoczna dla nikogo poza księdzem **na żadnym etapie procesu**. Log jest kolejnym miejscem poza tą granicą i nie wolno do niego wpisać treści wiadomości.
- **Reguła `no-console: warn`** (`eslint.config.js:25`) i zero precedensu użycia `console` w `src/`. Ten wycinek ustala konwencję, więc ustala też regułę.

### Key Discoveries:

- `src/lib/email.ts:35` — **`await fetch` bez `try/catch`**. Typ opisuje trzy warianty, ale istnieje czwarty stan poza typem: awaria DNS, zerwane połączenie lub timeout wylatują jako wyjątek. Wywołujący też go nie łapie, więc handler kończy się stroną 500, a `access_token` wygenerowany w `submissions.ts:101` nigdy nie trafia ani na ekran, ani do e-maila. Zgłoszenie zostaje w bazie **nieosiągalne dla parafianina**.
- `src/pages/api/submissions.ts:89-95` — wynik `send()` dla e-maila o odrzuceniu **nie jest nawet przypisany do zmiennej**. To przesądza, gdzie ma trafić logowanie (patrz Implementation Approach).
- `src/pages/zgloszenie/wyslane.astro:7` — `mail=0` to dziś jeden bit; `:17-24` pokazuje ten sam komunikat przy awarii Brevo i przy wyłączonym kanale, choć pierwsze warto ponowić, a drugie nigdy.
- `src/pages/zgloszenie/odrzucone.astro:11-12` — **bezwarunkowa obietnica** „Wysłaliśmy Ci o tym informację e-mailem", nieprawdziwa gdy kanał jest wyłączony i gdy Brevo zwróciło błąd.
- `src/lib/email.ts:51` — komentarz powołuje się na „logi serwera", których w projekcie nie ma. Nieprawda do usunięcia razem z jej przyczyną.
- `src/lib/config-status.ts:15-21` — jeden wpis, `"database"`. Mechanizm banera istnieje i kosztuje jeden wpis w tablicy.
- `src/lib/form-errors.ts` — wzorzec „kod w adresie, tekst po stronie strony" ustalony przy poprzedniej zmianie; `mail=` idzie tym samym śladem.

## Desired End State

Każda nieudana wysyłka zostawia w Workers Logs jeden wpis z kodem przyczyny i szczegółem technicznym — także ta, której wynik nikt nie sprawdza. Diagnoza sprowadza się do `npx wrangler tail` albo panelu Cloudflare.

Awaria sieci przestaje kończyć się stroną 500. Parafianin dostaje stronę „Zgłoszenie zapisane" ze swoim tokenem, dokładnie tak jak przy błędzie HTTP z Brevo.

Komunikat rozróżnia dwie sytuacje: awaria chwilowa mówi „spróbuj za kilka minut", wyłączony kanał mówi „skontaktuj się z parafią". Strona po odrzuceniu treści nie obiecuje wiadomości, której nie wysłano.

Gdy `BREVO_*` nie są ustawione, baner konfiguracyjny mówi o tym **zanim** ktokolwiek wypełni formularz.

Weryfikacja: ustawienie `BREVO_API_KEY` na nieprawidłową wartość daje wpis w `wrangler tail` z kodem `send_failed` i statusem HTTP, a parafianin widzi komunikat zachęcający do ponowienia; usunięcie zmiennych daje kod `not_configured`, inny komunikat i baner na każdej stronie.

## What We're NOT Doing

- **Nie dodajemy trwałego śladu w bazie.** Decyzja użytkownika: widoczność to log. Świadomy koszt — retencja 7 dni jest sufitem, więc pytanie „czy w zeszłym miesiącu maile dochodziły" zostaje bez odpowiedzi. Kolumna wróci, jeśli okaże się potrzebna.
- **Nie dodajemy sygnału w panelu księdza.** `dashboard.astro` jest równolegle zmieniany przez otwarte S-02; dokładanie tam czegokolwiek teraz to proszenie się o konflikt.
- **Nie budujemy ścieżki ponowienia wysyłki kodu.** Decyzja użytkownika. Świadomy koszt — nieudane próby nadal liczą się do limitu 3/dobę (`20261217122000:21-29` nie filtruje po statusie), więc trzy awarie z rzędu blokują parafianina na dobę i zostawiają trzy martwe wiersze. Odnotowane jako następny krok.
- **Nie dokładamy biblioteki logowania, śledzenia błędów ani metryk.** `## Parked` roadmapy odstawia to świadomie, a Risk przy F-01 ostrzega: „jeśli rezultat zaczyna brzmieć »mamy obserwowalność«, zakres się rozlał".
- **Nie dodajemy timeoutu ani ponowienia w `send()`.** `AbortSignal` i retry to zmiana zachowania kanału, nie jego widoczności.
- **Nie zmieniamy kolejności zapis → wysyłka** ani niczego w module Supabase.
- **Nie logujemy treści zgłoszenia.** Bariera prywatności z PRD obejmuje każdy etap procesu, a log jest etapem.

## Implementation Approach

**Logowanie żyje w `send()`, nie u wywołujących.** Moduł jest jedynym miejscem, które zna wszystkie cztery stany awarii, więc jedno `console.error` w nim pokrywa każdą ścieżkę — także tę, której wynik nie jest dziś nawet przypisany do zmiennej (`submissions.ts:89-95`). Logowanie u wywołujących wymagałoby powtórzenia go w każdym miejscu wywołania i rozjechałoby się przy pierwszym nowym. Moduł zyskuje drugą odpowiedzialność i to jest świadomy koszt.

Warunkiem działania tego wyboru jest usunięcie strażnika `isEmailConfigured()` przed wywołaniem (`:90`) — dopóki stoi, `send()` przy wyłączonym kanale nie wykonuje się wcale i log nie powstaje. Strażnik jest redundantny wobec identycznego warunku wewnątrz `send()`, więc jego usunięcie upraszcza kod i jednocześnie domyka Desired End State. (Ustalenie F1 przeglądu planu.)

**Czwarty wariant zamiast wyjątku.** `try/catch` wokół `fetch` zamienia awarię sieci w zwykły `EmailResult`, dzięki czemu wszystkie ścieżki awaryjne wychodzą z `send()` tym samym kanałem i wszystkie są logowane w jednym miejscu. To jednocześnie naprawia utratę tokenu — wywołujący dociera do swojego `return` niezależnie od tego, co zrobiła sieć.

**Kod w adresie, tekst po stronie strony.** Parametr `mail=` przestaje być bitem i niesie `reason`. Mapowanie na komunikat jest czystą funkcją w module e-mail — testowalną, tak jak `formErrorMessage` przy poprzedniej zmianie. Trzy kody dają dwa komunikaty: `send_failed` i `network_error` to ta sama instrukcja dla parafianina („spróbuj za kilka minut"), `not_configured` to inna („skontaktuj się z parafią").

**Co trafia do logu.** Kod przyczyny i szczegół techniczny z Brevo — status HTTP i fragment odpowiedzi. **Nigdy treść wiadomości.** Adres odbiorcy może pojawić się w echu błędu Brevo przy nieprawidłowym adresie; uznajemy to za dopuszczalne, bo logi widzi wyłącznie właściciel konta Cloudflare, a adres nie jest chronioną treścią w rozumieniu PRD. To decyzja, nie przeoczenie.

## Faza 1: Ślad awarii, odporność na wyjątek i widoczność wyłączonego kanału

### Overview

Cała zmiana w jednej fazie: moduł e-mail z logiem i czwartym wariantem, testy mapowania, dwa komunikaty dla parafianina, wpis kanału w banerze, reguła eslint i dwie poprawki nieprawdziwych tekstów.

### Changes Required:

#### 1. Moduł e-mail — log, czwarty wariant, mapowanie komunikatów

**File**: `src/lib/email.ts`

**Intent**: Sprawić, by każda awaria kanału wychodziła z `send()` tym samym kanałem, zostawiała ślad i niosła przyczynę dalej.

**Contract**: `EmailResult` zyskuje czwarty wariant dla awarii sieci — `{ ok: false; reason: "network_error"; detail: string }` — a `fetch` trafia w `try/catch`, który go produkuje. `detail` niesie komunikat wyjątku, przycięty tak samo jak odpowiedź Brevo.

`send()` loguje przez `console.error` **każdy** wynik `ok: false`, zanim go zwróci. Wpis ma stały, wyszukiwalny prefiks identyfikujący kanał, kod przyczyny i szczegół techniczny. **Nie zawiera treści wiadomości ani tematu** — bariera prywatności obejmuje log.

Moduł eksportuje czystą funkcję mapującą kod przyczyny na komunikat dla parafianina. Trzy kody, dwa komunikaty: `send_failed` i `network_error` zachęcają do ponowienia za kilka minut, `not_configured` kieruje do kontaktu z parafią. Wartość nieznana, ale obecna, daje komunikat ogólny o nieudanej wysyłce; wartość nieobecna daje `null`, czyli ścieżkę sukcesu. Funkcja jest totalna.

Komentarz `:51` powołujący się na nieistniejące logi znika — po tej zmianie logi istnieją, więc zdanie trzeba przepisać na prawdziwe, a nie usunąć.

Eksport `isEmailConfigured()` (`:19-21`) **znika**. Po zmianie #3 nie ma w repozytorium żadnego konsumenta, a jego warunek jest dokładnym duplikatem guardu wewnątrz `send()`. (Ustalenie F1.)

#### 2. Testy mapowania komunikatów

**File**: `src/lib/email.test.ts` (nowy)

**Contract**: `describe` + `it`, tytuły po polsku, import relatywny `./email`, każda asercja z komunikatem mówiącym, co się zepsuło i dlaczego to ma znaczenie — konwencja z `profanity.test.ts` i `form-errors.test.ts`. Pokrywa: brak wartości daje `null`; każdy z trzech kodów daje niepusty komunikat; `send_failed` i `network_error` dają **ten sam** tekst, a `not_configured` **inny**; nieznana wartość daje komunikat ogólny, nie `null` i nie treść wejścia; nazwa z prototypu (`toString`) nie jest kodem.

Samego `send()` nie testujemy — wymagałby mockowania `fetch`, czego projekt nie robi nigdzie, a wartość byłaby niewielka wobec kosztu wprowadzenia tej konwencji.

#### 3. Przekazanie przyczyny ze ścieżki zgłoszenia

**File**: `src/pages/api/submissions.ts`

**Intent**: Dowieźć rozróżnienie przyczyn do strony, zamiast spłaszczać je do jednego bitu.

**Contract**: Parametr `mail=` niesie `reason` zamiast `0`. Przy wyniku `ok` parametr nie jest dodawany w ogóle — ścieżka sukcesu wygląda jak dziś.

Ścieżka odrzucenia treści (`:89-95`) traci strażnik `isEmailConfigured()`. Jest on w pełni redundantny — `send()` ma identyczny warunek wewnątrz (`email.ts:31-33`) — a przy wyłączonym kanale powoduje, że `send()` nie wykonuje się wcale i **ta ścieżka nie zostawia żadnego wpisu w logu**, wbrew Desired End State. Po usunięciu strażnika `send()` jest wołane zawsze, zwraca `not_configured` i loguje. Wynik zostaje **przypisany do zmiennej** i przekazany na `/zgloszenie/odrzucone` tym samym parametrem `mail=`, żeby strona przestała obiecywać wiadomość bezwarunkowo. (Ustalenie F1 przeglądu planu.)

Usunięcie strażnika osieroca eksport `isEmailConfigured()` — po tej zmianie nie ma w repozytorium żadnego konsumenta, więc znika razem z nim (zmiana #1).

Reszta handlera bez zmian: kolejność zapis → wysyłka, zachowanie przy błędzie zapisu i limit dobowy zostają nietknięte.

#### 4. Dwa komunikaty zamiast jednego

**File**: `src/pages/zgloszenie/wyslane.astro`

**Intent**: Powiedzieć parafianinowi, czy warto spróbować za chwilę, czy nie ma sensu.

**Contract**: Strona przepuszcza parametr `mail` przez funkcję mapującą ze zmiany #1 i renderuje zwrócony tekst w istniejącej bursztynowej ramce (`:17-24`). Brak parametru daje ścieżkę sukcesu bez zmian. Zdanie „Twoja sprawa jest zapisana i nic nie przepadło" zostaje w obu wariantach — jest prawdziwe niezależnie od przyczyny i to jest najważniejsza informacja dla parafianina. Komentarz `:5-6` opisujący `mail=0` trzeba zaktualizować.

#### 5. Warunkowa obietnica po odrzuceniu treści

**File**: `src/pages/zgloszenie/odrzucone.astro`

**Intent**: Przestać twierdzić, że wysłaliśmy wiadomość, której nie wysłaliśmy.

**Contract**: Zdanie „Wysłaliśmy Ci o tym informację e-mailem" (`:11-12`) pojawia się wyłącznie wtedy, gdy wysyłka się powiodła. Przy nieudanej wysyłce lub wyłączonym kanale strona mówi to samo o odrzuceniu treści, bez zdania o e-mailu. Pozostała treść strony bez zmian.

#### 6. Kanał e-mail w banerze konfiguracyjnym

**File**: `src/lib/config-status.ts`

**Intent**: Pokazać wyłączony kanał, zanim ktokolwiek wypełni formularz.

**Contract**: Drugi wpis w `configStatuses`, zbudowany tak samo jak istniejący wpis bazy: `configured` wyprowadzone z obecności `BREVO_API_KEY` i `BREVO_SENDER_EMAIL` (ta sama para co `isEmailConfigured()`), komunikat po polsku mówiący, że wysyłanie wiadomości jest wyłączone i co to znaczy dla zgłoszeń. **Bez nazwy dostawcy i bez linku do jego dokumentacji** — zgodnie z regułą przyjętą dla wpisu bazy, komunikat o awarii nie zdradza, na czym stoi aplikacja.

#### 7. Reguła eslint dla logowania

**File**: `eslint.config.js`

**Intent**: Uczynić `console.error` dozwolonym, skoro ten wycinek ustala go jako konwencję logowania projektu.

**Contract**: `no-console` (`:25`) przyjmuje `["warn", { allow: ["error"] }]`. `console.log` i `console.debug` nadal dają ostrzeżenie — logujemy awarie, nie przebieg. Komentarz przy regule wskazuje F-01 jako miejsce decyzji.

#### 8. Zmienne kanału e-mail w przykładzie środowiska

**File**: `.env.example`

**Intent**: Żeby programista stawiający projekt dowiedział się, że kanał e-mail istnieje.

**Contract**: Trzy zmienne `BREVO_*` dopisane do dwóch istniejących, z komentarzem, że są opcjonalne i że bez nich aplikacja działa, tylko nie wysyła wiadomości — to samo, co mówi `astro.config.mjs:21-22`.

Razem z tym aktualizują się **trzy dokumenty wymieniające dziś zamkniętą listę zmiennych**: `README.md:119`, `CLAUDE.md:112` i `AGENTS.md:43` mówią „Env vars: `SUPABASE_URL`, `SUPABASE_KEY`". Bez tego `cp .env.example .env` wrzuca zmienne, których żaden dokument nie opisuje. Po jednej linii w każdym pliku. (Ustalenie F4 przeglądu planu.)

CI nie wymaga zmian: `.github/workflows/ci.yml` nie korzysta z `.env.example` — job `smoke` generuje `.env` przez `printf` dla dwóch zmiennych Supabase, a job `deploy` ma sekrety Brevo z GitHuba.

### Success Criteria:

#### Automated Verification:

- Testy jednostkowe przechodzą: `npm test`
- Lint przechodzi: `npm run lint`
- Kontrola typów przechodzi: `npx astro check` (0 błędów)
- Build produkcyjny przechodzi: `npm run build`
- Audyt bezpieczeństwa przechodzi próg CI: `npm audit --audit-level=high`
- Wpisy `@emnapi/core` i `@emnapi/runtime` nadal obecne w `package-lock.json` (lekcja L-01)

#### Manual Verification:

- Nieprawidłowy `BREVO_API_KEY` daje wpis w `npx wrangler tail` z kodem `send_failed` i statusem HTTP z Brevo
- Usunięcie zmiennych `BREVO_*` daje wpis z kodem `not_configured` oraz baner na każdej stronie
- Żaden wpis w logu nie zawiera treści zgłoszenia
- Awaria chwilowa i wyłączony kanał dają **różne** komunikaty na stronie po wysłaniu zgłoszenia
- Odcięcie sieci w trakcie wysyłki lokalnie **nie** kończy się stroną 500 — parafianin dostaje stronę ze swoim tokenem
- Strona po odrzuceniu treści nie obiecuje wiadomości e-mail, gdy kanał jest wyłączony
- Zgłoszenie zapisuje się w bazie przy każdym wariancie awarii wysyłki

**Implementation Note**: Po przejściu weryfikacji automatycznej zatrzymaj się i poczekaj na ręczne potwierdzenie przed zamknięciem fazy.

Weryfikację ręczną prowadź przez **`npm run build && npm run preview`**, nie przez `npm run dev`. Powód: `dev` to goły `astro dev` (`package.json`), adapter Cloudflare jest wywołany bez opcji (`astro.config.mjs:16`), a `wrangler.jsonc` opisuje zbudowanego Workera w `dist/`. **Z konfiguracji repozytorium nie wynika, że `astro dev` biegnie w tym samym runtime co produkcja**, więc nie wolno zakładać, że `console.error` zachowa się tam tak samo. `preview` uruchamia artefakt z `dist/` — to ten sam build, który jedzie na produkcję, i tego samego używa job `smoke` w CI. (Ustalenie F3 przeglądu planu.)

Jeśli mimo to log nie pojawi się w `preview`, kryteria 1.7–1.9 weryfikuj przez `npx wrangler tail` na wdrożonym Workerze — Outcome dotyczy Workers Logs, więc to jest środowisko docelowe, a nie obejście.

---

## Testing Strategy

### Unit Tests:

- Brak parametru → `null`, czyli ścieżka sukcesu
- `send_failed` i `network_error` → ten sam komunikat
- `not_configured` → inny komunikat
- Nieznana wartość → komunikat ogólny, nigdy treść wejścia
- Nazwa z prototypu obiektu → nie jest kodem

### Integration Tests:

Brak. Projekt nie ma testów endpointów (`roadmap.md` §Baseline), a `send()` wymagałby mockowania `fetch` — konwencji, której repozytorium nie ma nigdzie. Wprowadzanie jej dla jednej funkcji byłoby kosztem bez pokrycia; dlatego mapowanie komunikatów zostało wydzielone jako czysta funkcja, która takiej konwencji nie potrzebuje.

### Manual Testing Steps:

1. `npm run build && npm run preview`, w `.dev.vars` poprawne `BREVO_*`. Wysłać zgłoszenie — mail dochodzi, strona bez ramki awarii, log pusty.
2. Zepsuć `BREVO_API_KEY`. Wysłać zgłoszenie — ramka z zachętą do ponowienia, w konsoli serwera wpis z `send_failed` i statusem 401.
3. Sprawdzić, że wpis **nie zawiera** treści wysłanej wiadomości.
4. Usunąć `BREVO_*`. Przeładować dowolną stronę — baner o wyłączonym kanale. Wysłać zgłoszenie — **inny** komunikat niż w kroku 2, wpis z `not_configured`.
5. Przy wyłączonym kanale wysłać zgłoszenie z wulgaryzmem — strona odrzucenia **bez** zdania o wysłanej wiadomości.
6. Przywrócić `BREVO_*`, odciąć sieć, wysłać zgłoszenie — strona „Zgłoszenie zapisane" z tokenem zamiast błędu 500, wpis z `network_error`.
7. Sprawdzić w panelu księdza, że wszystkie zgłoszenia z kroków 2–6 są w bazie.

## Performance Considerations

Brak wpływu. `console.error` wykonuje się wyłącznie na ścieżkach awaryjnych, a `try/catch` wokół jednego `fetch` nie zmienia kosztu ścieżki sukcesu. Przy skali z PRD („kilkadziesiąt osób miesięcznie") dobowy limit 0,5 GB ingestii logów jest nieosiągalny.

## Migration Notes

Brak zmian w schemacie bazy i w danych. Jedyna niezgodność wstecz: adresy `/zgloszenie/wyslane?...&mail=0` z wcześniejszych przekierowań niosą wartość obecną, ale nieznaną nowemu mapowaniu, więc pokażą **komunikat ogólny o nieudanej wysyłce** — nie ścieżkę sukcesu i nie jeden z dwóch nowych tekstów. Jest to zachowanie poprawne (stare `0` faktycznie oznaczało awarię) i bezpieczne. Adresy te są przejściowe, generowane przez przekierowanie 302 i nigdzie niezapisywane. (Ustalenie F2 przeglądu planu — pierwotna wersja tej notatki była sprzeczna z kontraktem zmiany #1.)

Wycofanie: cofnięcie kodu przywraca poprzednie zachowanie w całości; nie ma stanu do odwrócenia.

## References

- Element roadmapy: `context/foundation/roadmap.md` — F-01 `email-failure-visibility`
- Badanie: `context/changes/email-failure-visibility/research.md`
- Wymagania: `context/foundation/prd.md` — FR-010, §Business Logic, §Non-Functional (bariera prywatności)
- Lekcje: `context/foundation/lessons.md` — L-01 (wpisy lockfile)
- Wzorzec „kod w adresie, tekst po stronie strony": `src/lib/form-errors.ts`
- Wzorzec wpisu konfiguracyjnego: `src/lib/config-status.ts`
- Konwencja asercji z komunikatem: `src/lib/profanity.test.ts`, `src/lib/form-errors.test.ts`
- Retencja i limity logów: Cloudflare Observability, plan darmowy — 0,5 GB/dobę, 7 dni (patrz badanie §7)

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Ślad awarii, odporność na wyjątek i widoczność wyłączonego kanału

#### Automated

- [x] 1.1 Testy jednostkowe przechodzą: `npm test` — cdfce20
- [x] 1.2 Lint przechodzi: `npm run lint` — cdfce20
- [x] 1.3 Kontrola typów przechodzi: `npx astro check` (0 błędów) — cdfce20
- [x] 1.4 Build produkcyjny przechodzi: `npm run build` — cdfce20
- [x] 1.5 Audyt bezpieczeństwa przechodzi próg CI: `npm audit --audit-level=high` — cdfce20
- [x] 1.6 Wpisy `@emnapi/core` i `@emnapi/runtime` nadal obecne w `package-lock.json` (lekcja L-01) — cdfce20

#### Manual

- [ ] 1.7 Nieprawidłowy `BREVO_API_KEY` daje wpis w logu z kodem `send_failed` i statusem HTTP z Brevo
- [ ] 1.8 Usunięcie zmiennych `BREVO_*` daje wpis z kodem `not_configured` oraz baner na każdej stronie
- [ ] 1.9 Żaden wpis w logu nie zawiera treści zgłoszenia
- [ ] 1.10 Awaria chwilowa i wyłączony kanał dają różne komunikaty na stronie po wysłaniu zgłoszenia
- [ ] 1.11 Odcięcie sieci w trakcie wysyłki nie kończy się stroną 500 — parafianin dostaje stronę ze swoim tokenem
- [ ] 1.12 Strona po odrzuceniu treści nie obiecuje wiadomości e-mail, gdy kanał jest wyłączony
- [ ] 1.13 Zgłoszenie zapisuje się w bazie przy każdym wariancie awarii wysyłki
