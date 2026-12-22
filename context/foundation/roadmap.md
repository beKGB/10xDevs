---
project: "Strona Parafii"
version: 2
status: draft
created: 2026-12-16
updated: 2026-12-22
prd_version: 1
main_goal: quality
top_blocker: none
milestone_id: ksiadz-panuje-nad-sprawami
milestone_seq: 2
milestone_status: done
---

# Roadmap: Strona Parafii

> Wyprowadzone z `context/foundation/prd.md` (v1) + automatycznie zbadanego punktu bazowego kodu.
> Edytuj w miejscu; następny kamień milowy kontynuuje ten plik. Archiwizuj tylko wtedy, gdy zastąpi go niezależna mapa drogowa.
> Wycinki poniżej są uporządkowane według zależności. Tabela „At a glance" jest indeksem.

## Milestone

**M-2: Ksiądz panuje nad skrzynką spraw** — Status: done

- **Intent:** Ksiądz nie musi przeglądać całej listy, żeby znaleźć to, co pilne, zostawia ślad po obsłużonej sprawie i dowiaduje się o pilnym zgłoszeniu bez otwierania panelu. Strona wygląda i działa jak skończony produkt, także na telefonie.
- **Source materials:** `context/foundation/prd.md` (v1) — kolejna transza tego samego PRD.
- **Done when:** każde `F-NN` i `S-NN` poniżej jest rozstrzygnięte — `done` albo `dropped` ze świadomą decyzją i zapisanym powodem. Zamknięty 2026-12-22 przy pięciu `done` i dwóch `dropped`.
- **Scope anchors:** FR-010, FR-011, FR-012 oraz niezrealizowana połowa sekcji `## Business Logic` (ograniczenie powiadomień o sprawach pilnych do jednego dziennie z jednego źródła) i niezrealizowane punkty `## Success Criteria` — drugorzędny („estetyczny, dopracowany wizualnie wygląd") oraz bariera ochronna („strona działa poprawnie na telefonie").

  Wymagania `must-have` nie należą do tego kamienia milowego — wszystkie dziesięć dostarczył M-1, patrz `## Milestone History`.

## Vision recap

Parafianin przekazuje księdzu prywatną sprawę bez wizyty w kancelarii: wypełnia formularz, potwierdza zgłoszenie kodem z e-maila, a ksiądz odbiera je w panelu. Ta pętla działa od M-1.

Ten kamień milowy nie dokłada nowego kanału — poprawia pracę po stronie księdza i wykańcza to, co PRD nazwał drugorzędnym kryterium sukcesu. Wszystkie trzy wymagania mają w PRD priorytet `nice-to-have`; zostały świadomie odstawione w M-1 pod ograniczenie „niska złożoność" i wracają teraz, gdy to ograniczenie przestało obowiązywać.

## North star

**S-01: Ksiądz znajduje właściwe zgłoszenie bez przewijania całej listy** — pierwszy wycinek, po którym panel przestaje być tylko dowodem, że produkt działa, i staje się narzędziem do codziennej pracy.

> „Gwiazda przewodnia" oznacza tutaj: najmniejszy przepływ od końca do końca, którego dostarczenie dowodzi, że kamień milowy ma sens — umieszczony tak wcześnie, jak pozwalają warunki wstępne.

## At a glance

| ID   | Change ID                     | Outcome (użytkownik może …)                                     | Prerequisites | PRD refs                                 | Status   |
| ---- | ----------------------------- | ---------------------------------------------------------------- | ------------- | ---------------------------------------- | -------- |
| F-01 | email-failure-visibility      | (foundation) nieudana wysyłka e-maila przestaje być niewidoczna   | —             | FR-010, §Business Logic                  | done        |
| F-02 | unconfirmed-stays-private     | (parafianin) mieć pewność, że jego treść nie trafi do księdza przed potwierdzeniem | —             | FR-004, §US-01 AC, §Guardrails           | done        |
| F-03 | unconfirmed-stays-out         | (parafianin) mieć pewność, że jego treść nie trafia do tabeli zgłoszeń, dopóki nie potwierdzi kodem | —             | FR-004, §US-01 AC, §Guardrails           | dropped     |
| S-01 | priest-sorts-and-filters      | (ksiądz) sortować i filtrować listę zgłoszeń                     | —             | FR-011, FR-008                           | done        |
| S-02 | priest-adds-handling-note     | (ksiądz) dopisać notatkę przy oznaczaniu sprawy jako obsłużonej  | —             | FR-012, FR-009                           | done        |
| S-03 | urgent-notification-throttled | (ksiądz) dostać e-mail o sprawie pilnej, najwyżej raz dziennie    | F-01          | FR-010, §Business Logic                  | dropped  |
| S-04 | polished-mobile-experience    | (parafianin) wygodnie wysłać zgłoszenie z telefonu                | —             | §Success Criteria (drugorzędne, bariery) | done     |

## Streams

Pomoc nawigacyjna — grupuje elementy dzielące łańcuch warunków wstępnych. Kanoniczna kolejność nadal mieszka w grafie zależności poniżej.

| Stream | Theme                   | Chain           | Note                                                                                                        |
| ------ | ----------------------- | --------------- | ----------------------------------------------------------------------------------------------------------- |
| A      | Panel księdza           | `S-01` → `S-02` | Oba wycinki są od siebie **niezależne** — można je prowadzić równolegle. Zawiera gwiazdę przewodnią `S-01`.   |
| B      | ~~Powiadomienia o pilnych~~ | `F-01` (zrobione) | Strumień zamknięty 2026-12-22 — `S-03` wycofane. `F-01` dostarczone i zarchiwizowane, jego wartość (widoczność nieudanej wysyłki) zostaje przy e-mailu z kodem. |
| C      | Wygląd i telefon        | `S-04`          | Samodzielny. Dotyka tych samych widoków co strumień A — warto robić po nim, żeby nie poprawiać wyglądu dwa razy. |

## Baseline

Co już stoi w kodzie na dzień `2026-12-17` (zbadane automatycznie).
Fundamenty poniżej zakładają, że to istnieje, i NIE budują tego ponownie.

- **Frontend:** present — Astro 7.5.1 SSR + Tailwind 4, 13 stron, pełne ścieżki parafianina i księdza. Formularze to zwykłe `POST`/`GET` bez React islands — tam, gdzie island nie był potrzebny. Islands są dostępne i używane (strony logowania); JavaScript w przeglądarce uznajemy za dostępny i nie projektujemy interfejsu pod jego brak.
- **Backend / API:** present — 8 endpointów w `src/pages/api/`; `src/middleware.ts` rozwiązuje użytkownika i wymienia kod resetu hasła.
- **Data:** present — `submissions` (12 kolumn) i `parish_admins`, RLS na obu, 14 migracji, 4 funkcje `SECURITY DEFINER`.
- **Auth:** present — Supabase SSR; uprawnienia z listy `parish_admins`, nie z roli `authenticated`.
- **E-mail transakcyjny:** present — Brevo przez HTTP API (`src/lib/email.ts`), klucz i adres nadawcy na Workerze. Zweryfikowane: wiadomość z kodem dotarła do skrzynki odbiorczej.
- **Deploy / infra:** present — Cloudflare Workers, CI `ci → smoke → deploy` w całości zielone, sekrety wypychane z GitHuba przy wdrożeniu.
- **Observability:** partial — `observability.enabled` w `wrangler.jsonc` daje logi Workers i `wrangler tail`. Brak biblioteki logowania, śledzenia błędów i metryk. **Jedyna niepełna warstwa** — i stąd `F-01`.
- **Testy:** partial — 12 testów jednostkowych (`utils`, `categories`, `profanity`) plus smoke w CI. Zero testów endpointów i ścieżek panelu.

## Foundations

### F-01: Widoczność nieudanej wysyłki e-maila

- **Outcome:** (foundation) nieudana wysyłka przestaje ginąć — jest odróżnialna od „nie było nic do wysłania" i da się ją zobaczyć po fakcie, bez zgadywania.
- **Change ID:** email-failure-visibility
- **PRD refs:** FR-010, §Business Logic (powiadomienie o sprawie pilnej)
- **Unlocks:** pierwotnie `S-03` (wycofane 2026-12-22). Wartość fundamentu została — chroni dziś jedyną pozostałą ścieżkę wysyłki, czyli e-mail z kodem potwierdzającym: wysyłka, która po cichu nie dojdzie, zostawia parafianina z kodem, którego nigdy nie zobaczy.
- **Prerequisites:** —
- **Parallel with:** S-01, S-02, S-04
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Zakres celowo wąski: widoczność błędów **kanału e-mail**, nie telemetria całej aplikacji. Pokusa dołożenia przy okazji śledzenia błędów, metryk i dashboardów jest tu realna — to byłoby budowanie warstwy na zapas. Granica: jeśli rezultat zaczyna brzmieć „mamy obserwowalność", zakres się rozlał.
- **Status:** done

## Slices

### S-01: Ksiądz sortuje i filtruje listę zgłoszeń

- **Outcome:** ksiądz może zawęzić listę do spraw pilnych albo nieobsłużonych i zmienić kolejność, zamiast przewijać wszystko od najnowszego.
- **Change ID:** priest-sorts-and-filters
- **PRD refs:** FR-011, FR-008
- **Prerequisites:** —
- **Parallel with:** F-01, S-02, S-04
- **Blockers:** —
- **Unknowns:**
  - Po czym realnie filtruje ksiądz — status, pilność, rodzaj sprawy, data? PRD wymienia „np. wg daty lub oznaczenia pilne", co jest przykładem, nie listą zamkniętą. — Owner: user. Block: no.
- **Risk:** To gwiazda przewodnia tego kamienia milowego. Przy jednej parafii lista długo nie urośnie, więc pokusą jest zbudowanie rozbudowanego panelu filtrów, z którego nikt nie skorzysta. Mniejszy zakres lepiej służy celowi `quality` niż większy.
- **Status:** done

### S-02: Ksiądz dopisuje notatkę przy zamykaniu sprawy

- **Outcome:** ksiądz może zostawić krótką notatkę, co zrobił ze sprawą, i zobaczyć ją później przy obsłużonym zgłoszeniu.
- **Change ID:** priest-adds-handling-note
- **PRD refs:** FR-012, FR-009
- **Prerequisites:** —
- **Parallel with:** F-01, S-01, S-04
- **Blockers:** —
- **Unknowns:**
  - Czy notatka ma być widoczna dla parafianina pod linkiem statusu? Bariera prywatności z PRD mówi o treści **zgłoszenia**, nie o notatce księdza — to nowa decyzja, nierozstrzygnięta wcześniej. — Owner: user. Block: no.
- **Risk:** PRD odnotował przy FR-009, że samo oznaczenie nie zostawia śladu, co ksiądz zrobił ze sprawą — ten wycinek domyka tamto zastrzeżenie. Uwaga na zakres: notatka to pole tekstowe przy zamykaniu, nie historia zmian ani wątek korespondencji.
- **Status:** done

### S-03: Ksiądz dostaje e-mail o sprawie pilnej, najwyżej raz dziennie

- **Outcome:** ksiądz dowiaduje się o pilnym zgłoszeniu bez otwierania panelu, ale nie więcej niż jedną wiadomością dziennie z jednego źródła — kolejne pilne sprawy tego dnia nadal trafiają do panelu, tylko bez e-maila.
- **Change ID:** urgent-notification-throttled
- **PRD refs:** FR-010, §Business Logic
- **Prerequisites:** F-01
- **Parallel with:** S-01, S-02, S-04
- **Blockers:** —
- **Unknowns:** — (bezprzedmiotowe po wycofaniu)
- **Risk:** Jedyny wycinek w tym kamieniu milowym dokładający automatyczną wysyłkę — a dostarczalność stoi dziś na adresie Gmail bez dopasowania SPF i DKIM. Powiadomienie w spamie jest gorsze niż jego brak, bo ksiądz nie wie, że czegoś nie dostał.
- **Status:** dropped
- **Dlaczego wycofane (2026-12-22):** decyzja użytkownika — ksiądz nie chce powiadomień e-mail o sprawach pilnych, bo nie chce śmietnika w skrzynce. Zero wiadomości to najmniej śmietnika, więc throttle „raz dziennie" nie rozwiązuje jego problemu, tylko go zmniejsza. Rozważona i odrzucona alternatywa: e-mail wyłącznie wtedy, gdy ksiądz od kilku dni nie otworzył panelu — wymagałaby zapamiętywania ostatniego logowania, czyli więcej pracy niż samo S-03.
- **Skutek:** flaga `is_urgent` zostaje wyłącznie wizualna — plakietka „Pilne" w panelu i wiersz na stronie statusu parafianina. Pilna sprawa jest zauważona wtedy, gdy ksiądz zajrzy do panelu. FR-010 z PRD pozostaje niezrealizowane świadomie, jako `nice-to-have` odrzucone przez odbiorcę.

### S-04: Parafianin wygodnie wysyła zgłoszenie z telefonu

- **Outcome:** strona działa poprawnie na telefonie i wygląda estetycznie — oba sformułowania wprost z PRD (§Guardrails, §Success Criteria/Secondary). Ocena należy do użytkownika; nie ma tu kryterium liczbowego do odhaczenia.
- **Usunięte kryterium (2026-12-22):** pierwotny Outcome brzmiał „bez zoomowania i poziomego przewijania". Tego zdania nie ma w PRD ani w materiałach kursu — dopisał je agent przy `/10x-roadmap` (commit `b8981a0`, 2026-12-17), zamieniając miękką barierę na dwa warunki łatwe do zmierzenia skryptem. Zamiennik okazał się fałszywy: strona przechodziła oba pomiary, będąc jednocześnie niewygodną na telefonie, bo nagłówek zajmował cały ekran i trzeba było przewijać, żeby zobaczyć krzyż, tytuł i przycisk naraz. Mierzone było to, co łatwo zmierzyć, zamiast tego, o co chodziło. Decyzja użytkownika: kryterium znika, zostaje zdanie z PRD.
- **Change ID:** polished-mobile-experience
- **PRD refs:** §Success Criteria — kryterium drugorzędne („estetyczny, dopracowany wizualnie wygląd strony") oraz bariera ochronna („strona działa poprawnie na telefonie")
- **Prerequisites:** —
- **Parallel with:** F-01, S-01, S-02
- **Blockers:** —
- **Unknowns:**
  - Czy kosmiczna szata graficzna ze startera zostaje? Pole gwiazd i fioletowe poświaty to estetyka landingu technologicznego, niekoniecznie strony parafialnej. — Owner: user. Block: no.
- **Risk:** Jedyne niezrealizowane kryterium sukcesu z PRD, a zarazem jedyny wycinek bez identyfikatora `FR` — patrz otwarte pytanie nr 2. Bariera „strona działa poprawnie na telefonie" nie poddaje się automatowi: pomiar odpowiada na pytanie, czy coś wystaje poza ekran, a nie na pytanie, czy da się z tego wygodnie korzystać. Weryfikacja należy do człowieka patrzącego na telefon.
- **Status:** done

### F-02: Niepotwierdzone zgłoszenie nie dociera do księdza

- **Outcome:** treść zgłoszenia staje się widoczna dla księdza dopiero po potwierdzeniu kodem; sprawy niepotwierdzonej nie da się też zamknąć jako obsłużonej.
- **Change ID:** unconfirmed-stays-private
- **PRD refs:** FR-004 (kod potwierdza i faktycznie wysyła zgłoszenie), §US-01 Acceptance Criteria („zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu weryfikacyjnego"), §Guardrails (treść nie jest widoczna dla nikogo poza księdzem)
- **Prerequisites:** —
- **Parallel with:** S-02, S-03, S-04
- **Blockers:** —
- **Unknowns:**
  - Czy niepotwierdzone zgłoszenia mają zniknąć z panelu całkowicie, czy pojawiać się w osobnej, zwiniętej sekcji bez treści? — Owner: user. Block: no.
  - Czy wiersze, których kod wygasł, mają być usuwane, i po jakim czasie? Dziś żyją bezterminowo z pełną treścią i zajmują limit dobowy. — Owner: user. Block: no.
- **Risk:** Wycinek wykryty przez badanie `testing-critical-path-coverage` (2026-12-21), nie przez użytkownika. Wiersz powstaje przed potwierdzeniem, a domyślny widok panelu nie filtruje po statusie — więc dowolna osoba może wpisać cudzy adres i cudze nazwisko, a treść ląduje u księdza podpisana tą osobą, zanim właściciel skrzynki cokolwiek potwierdzi. To przewraca sens kroku potwierdzania i narusza barierę prywatności z PRD. Osobno: ścieżka oznaczania jako obsłużone nie sprawdza stanu wyjściowego, więc sprawę nigdy niepotwierdzoną da się zamknąć.
- **Status:** done

### F-03: Niepotwierdzone zgłoszenie w ogóle nie wchodzi do tabeli zgłoszeń

- **Outcome:** treść parafianina czeka w osobnym miejscu do czasu potwierdzenia kodem; `public.submissions` zawiera wyłącznie sprawy potwierdzone — z konstrukcji, nie z polityki.
- **Change ID:** unconfirmed-stays-out
- **PRD refs:** FR-004, §US-01 Acceptance Criteria („zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu weryfikacyjnego"), §Guardrails
- **Prerequisites:** —
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:** — (rozstrzygnięte przez wycofanie wycinka)
- **Risk:** Wycinek ujawniony przy planowaniu `S-03` (2026-12-22), nie przez użytkownika. Dotyka ścieżki, na której stoi cały produkt: zapis zgłoszenia, potwierdzanie kodem, limit dobowy i strona statusu — wszystko naraz. Częściowo unieważnia `F-02`, wdrożone dzień wcześniej: polityka ukrywająca niepotwierdzone przestaje mieć co ukrywać. W zamian rozwiązuje problem świadomie odłożony przy `F-02` — wygasłe zgłoszenia przestają leżeć bezterminowo z pełną treścią, bo w osobnej tabeli da się je kasować bez ryzyka dla prawdziwych spraw.
- **Status:** dropped
- **Dlaczego wycofane (2026-12-22):** przy planowaniu okazało się, że każdy wariant tej przebudowy wymaga albo drugiej tabeli, albo licznika prób w bazie — czyli dokładnie tego zapisu, którego wycinek miał uniknąć. Treść musi gdzieś przeczekać między wysłaniem formularza a wpisaniem kodu, a na Cloudflare Workers nie ma trwałej pamięci serwera. Decyzja użytkownika: zostajemy przy działającym wariancie. Problem, który wycinek miał rozwiązać, jest od `F-02` ograniczony polityką RLS — ksiądz nie widzi wierszy niepotwierdzonych. Badanie zostaje w `context/changes/unconfirmed-stays-out/research.md` jako opis faktyczny ścieżki zapisu, triggera limitu, grantów i precedensów migracyjnych.

## Backlog Handoff

| Roadmap ID | Change ID                     | Suggested issue title                          | Ready for `/10x-plan` | Notes |
| ---------- | ----------------------------- | ---------------------------------------------- | --------------------- | ----- |
| F-01       | email-failure-visibility      | Widoczność nieudanej wysyłki e-maila           | done                  | Chroni e-mail z kodem potwierdzającym |
| F-02       | unconfirmed-stays-private     | Niepotwierdzone zgłoszenie nie dociera do księdza | yes                   | Wykryte przez badanie Fazy 1 testów |
| F-03       | unconfirmed-stays-out         | Niepotwierdzone nie wchodzi do tabeli zgłoszeń | no                    | Wycofane 2026-12-22 — wymagało zapisu w bazie, czyli tego, czego miało uniknąć |
| S-01       | priest-sorts-and-filters      | Sortowanie i filtrowanie listy zgłoszeń        | yes                   | Gwiazda przewodnia |
| S-02       | priest-adds-handling-note     | Notatka księdza przy zamykaniu sprawy          | yes                   | Niezależny od S-01 |
| S-03       | urgent-notification-throttled | Powiadomienie o sprawie pilnej, raz dziennie   | no                    | Wycofane 2026-12-22 — ksiądz nie chce powiadomień e-mail |
| S-04       | polished-mobile-experience    | Dopracowanie wyglądu i obsługi na telefonie    | yes                   | Najlepiej po S-01 i S-02 |

## Open Roadmap Questions

1. **Czy wiadomości mają wychodzić z własnej domeny parafii, zamiast z adresu Gmail?** Dziś wysyłka nie ma dopasowania SPF ani DKIM. Stawka spadła po wycofaniu `S-03` — została jedna ścieżka wysyłki zamiast dwóch — ale nie zniknęła: kod potwierdzający w spamie blokuje zgłoszenie parafianina. — Owner: user. Block: `roadmap-wide` (nieblokujące — obecna konfiguracja działa).
2. **Luka w numeracji PRD: `## Business Logic`, `## Non-Functional Requirements` i `## Success Criteria` nie mają identyfikatorów.** Wymagania funkcjonalne mają `FR-NNN`, historia użytkownika `US-01`, ale reguła domenowa i kryteria sukcesu są wyłącznie punktami listy. Dlatego `S-04` odwołuje się do nazwy sekcji zamiast do identyfikatora, co osłabia śledzenie wstecz. Przeniesione z M-1, nadal otwarte. — Owner: user. Block: `roadmap-wide` (nieblokujące).

## Parked

- **Obsługa wielu parafii naraz** — Why parked: PRD §Non-Goals; system obsługuje jedną parafię i jednego księdza.
- **Śledzenie błędów, metryki i dashboardy** — Why parked: `F-01` celowo ogranicza się do widoczności kanału e-mail. Pełna telemetria to budowanie warstwy na zapas, bez wycinka, który by jej dziś potrzebował.
- **Testy endpointów i ścieżek panelu** — Why parked: punkt bazowy pokazuje tę lukę, ale żadne wymaganie z PRD jej nie wymusza, a smoke w CI pokrywa ścieżkę auth. Do rozważenia jako osobny kamień milowy, jeśli regresje zaczną się powtarzać.

## Milestone History

- **M-1: Sprawa parafianina dociera do księdza** (`sprawa-dociera-do-ksiedza`) — zamknięty 2026-12-17. Parafianin wysyła prywatną sprawę przez stronę, potwierdza ją kodem z e-maila, ksiądz odbiera ją w panelu i zamyka. Pełna pętla z głównego kryterium sukcesu PRD działa na produkcji; 10/10 wymagań must-have pokrytych.

- **M-2: Ksiądz panuje nad skrzynką spraw** (`ksiadz-panuje-nad-sprawami`) — zamknięty 2026-12-22. Ksiądz sortuje i filtruje listę, zostawia notatkę przy zamykanej sprawie, a treść niepotwierdzona do niego nie dociera. Strona dostała sakralną szatę i działa na telefonie. Dwa wycinki wycofano świadomie: `F-03` (każdy wariant wracał do zapisu w bazie przed potwierdzeniem, czyli tego, czego miał uniknąć) i `S-03` (ksiądz nie chce powiadomień e-mail). FR-010 pozostaje niezrealizowane z decyzji odbiorcy, nie z przeoczenia.

## Done

- **S-02: ksiądz może zostawić krótką notatkę, co zrobił ze sprawą, i zobaczyć ją później przy obsłużonym zgłoszeniu.** — Archived 2026-12-22 → `context/archive/2026-12-21-priest-adds-handling-note/`. Lesson: —.
- **F-01: (foundation) nieudana wysyłka przestaje ginąć — jest odróżnialna od „nie było nic do wysłania" i da się ją zobaczyć po fakcie, bez zgadywania.** — Archived 2026-12-22 → `context/archive/2026-12-21-email-failure-visibility/`. Lesson: —.
- **F-02: treść zgłoszenia staje się widoczna dla księdza dopiero po potwierdzeniu kodem; sprawy niepotwierdzonej nie da się też zamknąć jako obsłużonej.** — Archived 2026-12-22 → `context/archive/2026-12-22-unconfirmed-stays-private/`. Lesson: —.
- **S-01: ksiądz może zawęzić listę do spraw pilnych albo nieobsłużonych i zmienić kolejność, zamiast przewijać wszystko od najnowszego.** — Archived 2026-12-21 → `context/archive/2026-12-17-priest-sorts-and-filters/`. Lesson: —.
- **S-04: strona działa poprawnie na telefonie i wygląda estetycznie — oba sformułowania wprost z PRD (§Guardrails, §Success Criteria/Secondary). Ocena należy do użytkownika; nie ma tu kryterium liczbowego do odhaczenia.** — Archived 2026-12-22 → `context/archive/2026-12-22-polished-mobile-experience/`. Lesson: zamiana kryterium trudnego do zmierzenia na łatwe nie jest tym samym kryterium — pomiar był zielony i bezużyteczny.
