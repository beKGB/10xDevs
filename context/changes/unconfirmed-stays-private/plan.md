# Niepotwierdzone zgłoszenie nie dociera do księdza — plan implementacji

## Overview

Zgłoszenie, którego nikt nie potwierdził kodem z e-maila, przestaje być widoczne i edytowalne dla księdza. Egzekwowane w **politykach RLS**, nie w szablonie panelu — inaczej poprawka byłaby obejściowalna każdą nową ścieżką w kodzie.

## Current State Analysis

Wiersz powstaje **przed** potwierdzeniem (`src/pages/api/submissions.ts:109`), a domyślny widok panelu nie filtruje po statusie (`src/pages/dashboard.astro:49-52`): predykat stosowany jest wyłącznie przy jawnym wyborze, a domyślną wartością jest `null` (`src/lib/submission-filters.ts:81`). Niepotwierdzone zgłoszenia renderują się więc z pełną treścią (`dashboard.astro:297-299`), e-mailem i nazwiskiem (`:285`), plakietką „Oczekuje na potwierdzenie" (`:88-92`, `:293`) i działającym przyciskiem „Oznacz jako obsłużone" (`:341`).

Konsekwencja, którą wykryło badanie `testing-critical-path-coverage` 2026-12-21: **każdy może wpisać cudzy adres i cudze nazwisko, a sprawa ląduje u księdza podpisana tą osobą**. Kod weryfikacyjny idzie wtedy do skrzynki ofiary, ale szkoda jest już zrobiona. To przewraca sens całego kroku potwierdzania.

Drugi, niezależny defekt: `src/pages/api/submissions/handle.ts:91` wykonuje `update(changes).eq("id", parsed.data.id)` bez warunku na stan wyjściowy i bez kontroli w SQL. Sprawę nigdy niepotwierdzoną da się zamknąć jako obsłużoną.

Ograniczenia zastane:

- **Panel czyta przez RLS.** `admin_select_submissions` wymaga `is_parish_admin()` (`supabase/migrations/20261217090000_create_submissions.sql:90-92`), `admin_update_submissions` tak samo (`:95-97`). To jest miejsce, w którym bariera widoczności z PRD jest faktycznie egzekwowana.
- **Jedyne strzeżone przejście statusu** to `pending_confirmation → submitted` w `confirm_submission` (`20261217160000_confirmation_code.sql:49-53`). Funkcja jest `security definer`, więc omija RLS i zmiana polityk jej nie dotknie.
- **Domena statusu jest przypięta ograniczeniem**: `pending_confirmation`, `submitted`, `handled` (`20261217090000:61-63`, `src/types.ts:9`).
- **Warstwa e2e istnieje**: Playwright, 8 testów w `tests/e2e/`, cookbook w `context/foundation/test-plan.md` §6, bezpiecznik i kontrola dryfu w `tests/e2e/guards.ts`, dostęp do bazy przez `tests/e2e/db-client.ts`.

### Key Discoveries:

- **`update()` bez `.select()` nie odróżnia odmowy od sukcesu.** RLS odfiltrowuje wiersz **po cichu, bez błędu** — PostgREST zwraca wtedy powodzenie i zero zmienionych wierszy. Po zmianie polityk `handle.ts:93-98` raportowałby więc księdzu sukces, nie robiąc nic. To jest najpoważniejsza pułapka tej zmiany i powód, dla którego Faza 2 nie jest kosmetyką.
- **Opcja filtra `pending_confirmation` stanie się ślepa.** `submission-filters.ts:42-43` wypisuje ją jako prawidłową wartość, a `dashboard.astro:158` renderuje jako opcję `<select>`. Po zmianie polityk wybranie jej da pustą listę bez wyjaśnienia.
- **`satisfies` w `STATUS_VALUES`** (`submission-filters.ts:39`) jest celowym bezpiecznikiem: usunięcie statusu z tej mapy wywróci kontrolę typów wszędzie, gdzie ktoś zakłada komplet. To ułatwia Fazę 2 — kompilator wskaże miejsca do poprawienia.
- **Plakietka statusu w panelu** (`dashboard.astro:88-92`) utrzymuje wpis dla `pending_confirmation`. Po zmianie staje się martwa, ale **nie usuwamy jej** — `SubmissionStatus` nadal zawiera tę wartość, a mapa musi pozostać kompletna.

## Desired End State

Ksiądz zalogowany do panelu nie widzi zgłoszeń w stanie `pending_confirmation` — ani na liście, ani przez jakąkolwiek inną ścieżkę w aplikacji, bo polityka nie zwraca mu tych wierszy. Nie może ich też zamknąć jako obsłużonych.

Parafianin nie traci nic: zgłoszenie nadal się zapisuje, strona statusu nadal działa (opiera się na `submission_status`, funkcji `security definer`), a potwierdzenie kodem nadal przestawia status i sprawia, że sprawa pojawia się u księdza.

Weryfikacja: złożenie zgłoszenia bez potwierdzania nie zmienia tego, co widzi ksiądz; wpisanie poprawnego kodu sprawia, że zgłoszenie się pojawia; żądanie zamknięcia niepotwierdzonej sprawy nie przestawia statusu i nie kłamie o powodzeniu.

## What We're NOT Doing

- **Nie pokazujemy księdzu licznika niepotwierdzonych.** Decyzja użytkownika: całkowicie niewidoczne. Świadomy koszt — gdy parafianin zadzwoni, że wysłał zgłoszenie, a kod nie doszedł, ksiądz nie ma czym tego potwierdzić. Wróci, jeśli okaże się potrzebne.
- **Nie usuwamy ani nie anonimizujemy wierszy z wygasłym kodem.** Decyzja użytkownika. Świadomy koszt — treść leży w bazie bezterminowo, a limit 3/dobę nadal je liczy (`20261217122000_daily_submission_limit.sql:21-24` nie filtruje po statusie), więc parafianin, któremu kod wygasł dwa razy, zostaje zablokowany na dobę. Kasowanie zgłoszeń parafian jest nieodwracalne i zasługuje na własną decyzję, nie na doklejkę do poprawki widoczności.
- **Nie dodajemy polityki DELETE.** Brak usuwania dla wszystkich ról jest decyzją produktową (`20261217090000:99`) i ta zmiana jej nie rusza.
- **Nie zmieniamy `confirm_submission`.** Działa poprawnie i jest `security definer`, więc zmiana polityk jej nie dotyka.
- **Nie ruszamy ścieżki zapisu zgłoszenia** ani polityk INSERT. Parafianin ma dalej móc wysłać sprawę.
- **Nie usuwamy `pending_confirmation` z `SubmissionStatus`.** Status istnieje w bazie i w domenie; znika wyłącznie z **opcji filtra**, bo ta zwracałaby pustkę.
- **Nie dokładamy ograniczenia prób zgadywania kodu.** Osobna sprawa, odnotowana przy poprzedniej zmianie.

## Implementation Approach

**Poprawka mieszka w politykach, nie w szablonie.** Gdyby ograniczyć ją do `.neq("status", "pending_confirmation")` w zapytaniu panelu, polityka nadal pozwalałaby odczytać te wiersze — wystarczyłaby nowa strona, nowy endpoint albo zapytanie z sesją księdza, żeby bariera przestała istnieć. PRD stawia gwarancję na **widoczność danych** (`prd.md:92`, „na żadnym etapie procesu"), a to jest zadanie warstwy, która o widoczności rozstrzyga. Filtr w zapytaniu panelu staje się wtedy zbędny i celowo go nie dokładamy — jedno miejsce prawdy zamiast dwóch, które mogą się rozjechać.

**Jedna polityka załatwia oba defekty.** Wykluczenie `pending_confirmation` z `using` polityki UPDATE sprawia, że wiersz nie jest nawet widoczny jako cel aktualizacji — więc `handle.ts` nie może go zamknąć, niezależnie od tego, co wyśle. Nie potrzeba warunku na stan wyjściowy w kodzie aplikacji; wystarczy, żeby kod **zauważył odmowę**.

**Odmowa musi być głośna.** To jedyna część, która wymaga zmiany w kodzie aplikacji, i wynika wprost z zachowania PostgREST: odfiltrowany wiersz to sukces z zerem zmienionych wierszy, nie błąd. Bez tej zmiany ksiądz klikałby „Oznacz jako obsłużone", dostawał potwierdzenie i nie rozumiał, dlaczego nic się nie dzieje.

**Migracje idą parą polityk, nie `alter policy`.** Konwencja projektu to `drop policy if exists` + `create policy` — tak powstały wszystkie dotychczasowe. Zachowujemy ją, żeby migracja czytała się jak reszta katalogu.

## Critical Implementation Details

**Kolejność wdrożenia ma znaczenie dla produkcji.** Migracja (Faza 1) zmienia zachowanie natychmiast po `db push`, a kod z Fazy 2 dociera dopiero przy kolejnym deployu. W oknie między nimi ksiądz ma w panelu opcję filtra zwracającą pustkę oraz przycisk zamykania, który cicho nic nie robi. Okno jest krótkie i dotyczy jednego użytkownika, ale jest realne — dlatego obie fazy powinny iść na produkcję razem, a nie jedna po kilku dniach.

**`satisfies` wskaże miejsca do poprawienia.** Usunięcie `pending_confirmation` z mapy opcji filtra wywróci kontrolę typów wszędzie, gdzie ktoś zakłada komplet statusów. To jest pożądane: kompilator prowadzi po Fazie 2 zamiast ręcznego szukania.

## Faza 1: Polityki odcinają niepotwierdzone

### Overview

Sedno poprawki: ksiądz przestaje widzieć i móc zmieniać wiersze `pending_confirmation`. Jedna migracja, dwie polityki, zero zmian w kodzie aplikacji.

### Changes Required:

#### 1. Migracja zmieniająca dwie polityki administratora

**File**: `supabase/migrations/<timestamp>_hide_unconfirmed_from_admin.sql` (nowy)

**Intent**: Przenieść barierę widoczności z PRD do warstwy, która o widoczności rozstrzyga. Wiersz niepotwierdzony ma być dla księdza nieosiągalny — nie ukryty w szablonie, tylko niezwracany przez bazę.

**Contract**: `drop policy if exists` + `create policy` dla `admin_select_submissions` i `admin_update_submissions` na `public.submissions`. Oba warunki `using` dostają dodatkowy człon wykluczający `status = 'pending_confirmation'`; `with check` polityki UPDATE zostaje bez zmian, bo kontroluje stan docelowy, a nie wyjściowy. Nagłówek migracji nazywa wadę i jej skutek, zgodnie z konwencją pozostałych plików w katalogu.

Fragment, bo od tego warunku zależy cała zmiana i łatwo go napisać odwrotnie:

```sql
using (public.is_parish_admin() and status <> 'pending_confirmation')
```

### Success Criteria:

#### Automated Verification:

- Migracja stosuje się czysto do bazy testowej
- Istniejące 8 testów e2e nadal przechodzi — ścieżka parafianina i potwierdzanie kodem są nietknięte
- `npm run lint` i `npx astro check` przechodzą

#### Manual Verification:

- Zgłoszenie wysłane i niepotwierdzone nie pojawia się w panelu księdza
- Po wpisaniu poprawnego kodu to samo zgłoszenie pojawia się w panelu

---

## Faza 2: Panel i endpoint dostosowane do nowej rzeczywistości

### Overview

Dwie konsekwencje Fazy 1, obie widoczne dla księdza: opcja filtra zwracająca pustkę i przycisk, który cicho nic nie robi.

### Changes Required:

#### 1. Opcja filtra znika z listy statusów

**File**: `src/lib/submission-filters.ts`

**Intent**: Po Fazie 1 wybranie „Oczekuje na potwierdzenie" daje pustą listę bez wyjaśnienia. Opcja, która nie może nic zwrócić, nie powinna być oferowana.

**Contract**: `STATUS_VALUES` (`:42-43`) przestaje zawierać `pending_confirmation`, przez co `parseStatus` odrzuca tę wartość także z adresu URL. Mapa przestaje być kompletem `SubmissionStatus`, więc `satisfies` wymaga zmiany typu na zbiór statusów **filtrowalnych** — i to jest właściwa nazwa dla tego, czym ta mapa jest po zmianie.

#### 2. Panel przestaje renderować martwą opcję

**File**: `src/pages/dashboard.astro`

**Intent**: Lista opcji `<select>` pochodzi z mapy zmienionej wyżej, więc opcja zniknie sama. Zostaje sprawdzić, że nic innego nie zakłada obecności tego statusu wśród filtrowalnych.

**Contract**: Mapa plakietek statusu (`:88-92`) **zostaje nietknięta** — `SubmissionStatus` nadal zawiera `pending_confirmation`, a mapa musi być kompletna. Kontrola typów wskaże wszystkie pozostałe miejsca wymagające korekty.

#### 3. Endpoint przestaje raportować sukces, gdy nic nie zmienił

**File**: `src/pages/api/submissions/handle.ts`

**Intent**: RLS odfiltrowuje wiersz bez błędu, więc dzisiejsze `const { error } = await ...update(...)` (`:91`) uzna odmowę za powodzenie. Ksiądz dostałby potwierdzenie zamknięcia sprawy, która się nie zamknęła.

**Contract**: Zapytanie zwraca zmienione wiersze (`.select("id")`), a brak wiersza jest traktowany jak niepowodzenie — tą samą ścieżką co `error`, z tym samym rozróżnieniem między zamknięciem sprawy a zapisem notatki (`:93-98`). Nowy kod błędu nie jest potrzebny: istniejące `handle_status_failed` i `handle_note_save_failed` opisują dokładnie to, co się stało z punktu widzenia księdza.

### Success Criteria:

#### Automated Verification:

- `npx astro check` przechodzi — kontrola typów potwierdza, że żadne miejsce nie zakłada już `pending_confirmation` wśród statusów filtrowalnych
- `npm run lint` przechodzi
- `npm run test` przechodzi — testy jednostkowe `submission-filters` odzwierciedlają zmienioną listę
- 8 istniejących testów e2e nadal przechodzi

#### Manual Verification:

- Lista filtra statusu w panelu nie zawiera już „Oczekuje na potwierdzenie"
- Adres z ręcznie dopisanym `?status=pending_confirmation` jest ignorowany, a panel pokazuje widok domyślny

---

## Faza 3: Test chroniący poprawkę

### Overview

Trzy asercje w jednym pliku: niewidoczne przed potwierdzeniem, widoczne po, zamknięcie niepotwierdzonego odrzucone.

### Changes Required:

#### 1. Test widoczności i odmowy zamknięcia

**File**: `tests/e2e/unconfirmed-stays-private.spec.ts` (nowy)

**Intent**: Utrwalić poprawkę w jedynej warstwie, która widzi ją tak jak ksiądz — przez zalogowaną sesję i realne RLS.

- **Asertowane zachowanie**: zgłoszenie złożone i niepotwierdzone nie jest widoczne w panelu; po wpisaniu poprawnego kodu staje się widoczne; żądanie zamknięcia niepotwierdzonego nie przestawia statusu.
- **Łapana regresja**: cofnięcie którejkolwiek z dwóch polityk z Fazy 1, a także powrót `handle.ts` do raportowania sukcesu przy zerze zmienionych wierszy.
- **Źródło**: `context/changes/testing-critical-path-coverage/research.md` → „Widoczność w panelu księdza — wskazówka planu jest nieprawdziwa".
- **Przypadek brzegowy**: ten sam token sprawdzany **przed i po** potwierdzeniu. Sama nieobecność niczego nie dowodzi — wiersz mógłby nie istnieć z zupełnie innego powodu. Dopiero para „nie ma → jest" pokazuje, że decyduje status.
- **Unikany antywzorzec**: asercja wyłącznie na braku tekstu na stronie. Panel ma paginację i filtry, więc nieobecność w widoku domyślnym nie znaczy nieosiągalności — asercja musi iść przez zalogowaną sesję na danych, nie przez wygląd listy.

**Contract**: Konto księdza. Testy e2e logują dziś zwykłego użytkownika (`tests/e2e/auth.setup.ts`), a ten **nie jest** administratorem: migracja promująca działa tylko przy dokładnie jednym użytkowniku w projekcie. Test potrzebuje więc wiersza w `parish_admins` dla swojego konta — zakładanego przez `tests/e2e/db-client.ts` i sprzątanego po sobie. To jedyny dostęp do bazy, jakiego ten test wymaga.

#### 2. Wpis w cookbooku

**File**: `context/foundation/test-plan.md`

**Intent**: §6.6 notuje rzeczy, których plan nie przewidział. Cicha odmowa RLS jest dokładnie taką rzeczą i następny wycinek dotykający polityk powinien ją znać.

**Contract**: Jedna pozycja w §6.6 o tym, że `update()` bez `.select()` nie odróżnia odmowy RLS od sukcesu.

### Success Criteria:

#### Automated Verification:

- Nowy test przechodzi lokalnie i w CI
- Wszystkie testy e2e przechodzą — 8 istniejących plus nowy
- Celowe cofnięcie polityki SELECT z Fazy 1 zapala nowy test, a pozostałe zostają zielone

#### Manual Verification:

- §6 planu testów opisuje cichą odmowę RLS

---

## Testing Strategy

### Co pokrywa ten test

Granicę widoczności między parafianinem a księdzem, na realnym RLS, przez zalogowaną sesję.

### Czego nie pokrywa

- Pozostałych ryzyk z `test-plan.md` (#3–#6) — należą do etapów 2–3 wdrożenia testów.
- Zachowania przy wygasłym kodzie w panelu — wiersze zostają w bazie, ale po tej zmianie są niewidoczne, więc nie ma czego obserwować.

### Testowanie ręczne

1. Wyślij zgłoszenie, nie potwierdzaj, zajrzyj do panelu — nie powinno go być.
2. Potwierdź kodem, odśwież panel — powinno się pojawić.
3. Sprawdź, że lista filtra nie ma już „Oczekuje na potwierdzenie".

## Migration Notes

Migracja wyłącznie podmienia dwie polityki; nie rusza danych, schematu ani uprawnień tabelowych. Wycofanie to odtworzenie poprzednich definicji z `20261217090000_create_submissions.sql:90-97`.

**Wdrożenie fazami 1 i 2 razem.** Migracja działa od `db push`, a kod od kolejnego deployu; w oknie między nimi ksiądz ma mylącą opcję filtra i przycisk, który cicho nic nie robi.

## References

- Related research: `context/changes/testing-critical-path-coverage/research.md`
- Wycinek: `context/foundation/roadmap.md` → `F-02`
- Polityki zastane: `supabase/migrations/20261217090000_create_submissions.sql:90-97`
- Cookbook testowy: `context/foundation/test-plan.md` §6
- Reguły projektowe: `context/foundation/lessons.md` L-02, L-03

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Polityki odcinają niepotwierdzone

#### Automated

- [x] 1.1 Migracja stosuje się czysto do bazy testowej — 7a8b1e1
- [x] 1.2 Istniejące 8 testów e2e nadal przechodzi — 7a8b1e1
- [x] 1.3 `npm run lint` i `npx astro check` przechodzą — 7a8b1e1

#### Manual

- [x] 1.4 Zgłoszenie wysłane i niepotwierdzone nie pojawia się w panelu księdza — c6157a2
- [x] 1.5 Po wpisaniu poprawnego kodu to samo zgłoszenie pojawia się w panelu — c6157a2

### Phase 2: Panel i endpoint dostosowane do nowej rzeczywistości

#### Automated

- [x] 2.1 `npx astro check` przechodzi — żadne miejsce nie zakłada `pending_confirmation` wśród statusów filtrowalnych — 878175b
- [x] 2.2 `npm run lint` przechodzi — 878175b
- [x] 2.3 `npm run test` przechodzi — testy jednostkowe odzwierciedlają zmienioną listę — 878175b
- [x] 2.4 8 istniejących testów e2e nadal przechodzi — 878175b

#### Manual

- [x] 2.5 Lista filtra statusu nie zawiera już „Oczekuje na potwierdzenie" — c6157a2
- [x] 2.6 Adres z ręcznie dopisanym `?status=pending_confirmation` jest ignorowany — 878175b

### Phase 3: Test chroniący poprawkę

#### Automated

- [x] 3.1 Nowy test przechodzi lokalnie i w CI — c6157a2
- [x] 3.2 Wszystkie testy e2e przechodzą — 8 istniejących plus nowy — c6157a2
- [x] 3.3 Celowe cofnięcie polityki SELECT zapala nowy test, a pozostałe zostają zielone — c6157a2

#### Manual

- [x] 3.4 §6 planu testów opisuje cichą odmowę RLS — c6157a2
