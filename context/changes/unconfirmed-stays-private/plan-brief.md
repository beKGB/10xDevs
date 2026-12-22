# Niepotwierdzone zgłoszenie nie dociera do księdza — Plan Brief

> Full plan: `context/changes/unconfirmed-stays-private/plan.md`
> Research: `context/changes/testing-critical-path-coverage/research.md`

## What & Why

Treść zgłoszenia trafia do panelu księdza **zanim** parafianin potwierdzi je kodem z e-maila. Każdy może więc wpisać cudzy adres i cudze nazwisko, a sprawa ląduje u księdza podpisana tą osobą — kod weryfikacyjny idzie wtedy do skrzynki ofiary, ale szkoda jest już zrobiona. To przewraca sens całego kroku potwierdzania i narusza barierę z PRD: treść nie jest widoczna dla nikogo poza księdzem, a zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu.

## Starting Point

Wiersz powstaje przed potwierdzeniem, a domyślny widok panelu nie filtruje po statusie — predykat stosowany jest wyłącznie przy jawnym wyborze. Niepotwierdzone zgłoszenia renderują się z pełną treścią, e-mailem, nazwiskiem i działającym przyciskiem „Oznacz jako obsłużone". Drugi, niezależny defekt: endpoint oznaczania aktualizuje wiersz po samym `id`, bez warunku na stan wyjściowy, więc sprawę nigdy niepotwierdzoną da się zamknąć.

## Desired End State

Ksiądz nie widzi zgłoszeń czekających na potwierdzenie — ani na liście, ani żadną inną ścieżką w aplikacji, bo baza nie zwraca mu tych wierszy. Nie może ich też zamknąć. Parafianin nie traci nic: zgłoszenie się zapisuje, strona statusu działa, a potwierdzenie kodem sprawia, że sprawa pojawia się u księdza.

## Key Decisions Made

| Decyzja | Wybór | Dlaczego | Źródło |
| --- | --- | --- | --- |
| Gdzie egzekwować | Polityki RLS, nie filtr w szablonie | Poprawka w zapytaniu panelu jest obejściowalna — wystarczy nowa strona albo endpoint. PRD stawia gwarancję na widoczność danych, a to zadanie warstwy, która o widoczności rozstrzyga. | Plan |
| Czy ksiądz ma widzieć licznik niepotwierdzonych | Nie, całkowicie niewidoczne | Najprostsze do uzasadnienia i przetestowania. **Koszt:** gdy parafianin zadzwoni, że wysłał, a kod nie doszedł, ksiądz nie ma czym tego potwierdzić. | Plan |
| Wiersze z wygasłym kodem | Zostają, poza zakresem | Kasowanie zgłoszeń parafian jest nieodwracalne i zasługuje na własną decyzję. **Koszt:** treść leży bezterminowo, a limit 3/dobę nadal je liczy. | Plan |
| Warunek na stan wyjściowy w `handle.ts` | Niepotrzebny | Polityka UPDATE nie pokazuje wiersza jako celu, więc kod go nie zamknie niezależnie od tego, co wyśle. | Plan |
| Reakcja endpointu na odmowę | Musi być głośna | RLS odfiltrowuje wiersz **bez błędu** — bez zmiany ksiądz dostałby potwierdzenie zamknięcia sprawy, która się nie zamknęła. | Plan |
| Opcja filtra `pending_confirmation` | Znika | Po zmianie polityk zwracałaby pustą listę bez wyjaśnienia. | Plan |

## Scope

**In scope:** migracja zmieniająca polityki SELECT i UPDATE administratora; usunięcie martwej opcji filtra; wykrywanie odmowy w endpoincie oznaczania; test e2e chroniący poprawkę; wpis w cookbooku.

**Out of scope:** licznik niepotwierdzonych dla księdza; kasowanie i anonimizowanie wygasłych wierszy; polityka DELETE; zmiany w `confirm_submission` i w ścieżce zapisu zgłoszenia; usunięcie `pending_confirmation` z typu `SubmissionStatus`.

## Architecture / Approach

Jedna migracja podmienia dwa warunki `using` — dla odczytu i dla aktualizacji — dokładając człon wykluczający `pending_confirmation`. To załatwia oba defekty naraz: wiersz nie jest zwracany na liście **i** nie jest widoczny jako cel aktualizacji. `confirm_submission` działa dalej, bo jest `security definer` i omija RLS. Kod aplikacji zmienia się w dwóch miejscach, oba wtórne: znika opcja filtra, która nie może nic zwrócić, a endpoint oznaczania zaczyna odróżniać odmowę od sukcesu.

## Phases at a Glance

| Faza | Co dowozi | Kluczowe ryzyko |
| --- | --- | --- |
| 1. Polityki odcinają niepotwierdzone | Wada naprawiona w bazie | Warunek łatwo napisać odwrotnie — stąd fragment SQL w planie |
| 2. Panel i endpoint dostosowane | Koniec mylącej opcji i cichego kłamstwa o sukcesie | `update()` bez `.select()` nie widzi odmowy RLS |
| 3. Test chroniący poprawkę | Regresja zapali test | Test potrzebuje konta w `parish_admins`, którego dzisiejszy setup nie tworzy |

**Prerequisites:** warstwa e2e z poprzedniej zmiany (Playwright, bezpiecznik, `db-client.ts`), baza testowa `parish-test`.
**Estimated effort:** jedna sesja na trzy fazy. Faza 1 sama naprawia wadę.

## Open Risks & Assumptions

- **Fazy 1 i 2 powinny trafić na produkcję razem.** Migracja działa od `db push`, kod od kolejnego deployu; w oknie między nimi ksiądz ma opcję filtra zwracającą pustkę i przycisk, który cicho nic nie robi.
- **Ksiądz traci sygnał o nieudanych próbach.** Świadoma decyzja, ale gdy ktoś zadzwoni z pytaniem „czy doszło", odpowiedzi nie będzie.
- **Test potrzebuje administratora.** Konto z dzisiejszego setupu nim nie jest — migracja promująca działa tylko przy dokładnie jednym użytkowniku w projekcie. Test musi założyć wiersz w `parish_admins` i po sobie posprzątać.
- **Nieświadome założenie do sprawdzenia w Fazie 1:** że żadna inna ścieżka w aplikacji nie czyta `submissions` jako ksiądz. Badanie wskazało tylko `dashboard.astro`, ale nie szukało pod tym kątem.

## Success Criteria (Summary)

- Zgłoszenie bez potwierdzenia nie jest dla księdza osiągalne żadną ścieżką w aplikacji.
- Po wpisaniu poprawnego kodu to samo zgłoszenie pojawia się w panelu.
- Próba zamknięcia niepotwierdzonej sprawy nie zmienia statusu i nie udaje powodzenia.
