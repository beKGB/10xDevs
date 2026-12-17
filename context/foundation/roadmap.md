---
project: "Strona Parafii"
version: 1
status: draft
created: 2026-12-16
updated: 2026-12-17
prd_version: 1
main_goal: low-complexity
top_blocker: skills
milestone_id: sprawa-dociera-do-ksiedza
milestone_seq: 1
milestone_status: done
---

# Roadmap: Strona Parafii

> Wyprowadzone z `context/foundation/prd.md` (v1) + automatycznie zbadanego punktu bazowego kodu.
> Edytuj w miejscu; następny kamień milowy kontynuuje ten plik. Archiwizuj tylko wtedy, gdy zastąpi go niezależna mapa drogowa.
> Wycinki poniżej są uporządkowane według zależności. Tabela „At a glance" jest indeksem.

## Milestone

**M-1: Sprawa parafianina dociera do księdza** — Status: done

- **Intent:** Parafianin może przekazać księdzu prywatną sprawę przez stronę, a ksiądz ją odbiera, weryfikuje i zamyka — bez wizyty w kancelarii. Kamień milowy zamyka pełną pętlę z głównego kryterium sukcesu PRD, razem z bramką wiarygodności i ochroną przed nadużyciem.
- **Source materials:** `context/foundation/prd.md` (v1); wejścia pomocnicze: `context/foundation/tech-stack.md`, `context/foundation/infrastructure.md`, `context/deployment/deploy-plan.md`.
- **Done when:** każde `F-NN` i `S-NN` poniżej ma status `done`.
- **Scope anchors:** FR-001 … FR-009, FR-013, US-01, wszystkie trzy wymagania niefunkcjonalne, sekcja Business Logic oraz sekcja Access Control z PRD. Poza zakresem tego kamienia: FR-010, FR-011, FR-012 (patrz `## Parked`).

## Vision recap

Parafianin załatwia dziś prywatne sprawy z księdzem wyłącznie osobiście, w sztywnych godzinach przyjęć — co oznacza kolejkę, dojazd i dopasowanie się terminem. Nie istnieje żaden kanał pozwalający przekazać sprawę bez fizycznej obecności. Produkt tworzy ten kanał: prywatne zgłoszenie z potwierdzeniem tożsamości przez e-mail, trafiające wyłącznie do księdza.

Najważniejsza cecha wyróżniająca — ta, bez której produkt staje się zwykłym formularzem kontaktowym — to **prywatność połączona z wiarygodnością nadawcy**: treść widzi wyłącznie ksiądz, a zgłoszenie wchodzi do systemu dopiero po potwierdzeniu kodem z e-maila.

## North star

**S-02: Ksiądz widzi w panelu zgłoszenie wysłane przez parafianina** — to pierwszy moment, w którym twierdzenie z wizji staje się prawdziwe: sprawa dotarła do księdza bez wizyty w kancelarii.

> „Gwiazda przewodnia" oznacza tutaj: najmniejszy przepływ od końca do końca, którego udane dostarczenie dowodzi, że główna hipoteza produktu działa — umieszczony tak wcześnie, jak pozwalają warunki wstępne, bo cała reszta ma znaczenie dopiero wtedy, gdy to zadziała.

## At a glance

| ID    | Change ID                          | Outcome (użytkownik może …)                              | Prerequisites | PRD refs                   | Status   |
| ----- | ---------------------------------- | -------------------------------------------------------- | ------------- | -------------------------- | -------- |
| F-01  | submission-store-and-privacy-rules | (foundation) zgłoszenia mają gdzie trwale wylądować, z regułą dostępu wymuszaną przez bazę | —             | §NFR (prywatność treści), §Access Control | done     |
| F-02  | transactional-email-channel        | (foundation) aplikacja potrafi wysłać e-mail do osoby bez konta | —             | FR-003, FR-013             | done  |
| S-01  | parishioner-submits-matter         | wypełnić i wysłać formularz zgłoszenia ze strony głównej  | F-01          | FR-001, FR-002, US-01      | done     |
| S-02  | priest-sees-submissions            | (ksiądz) zobaczyć listę zgłoszeń po zalogowaniu do panelu | F-01, S-01    | FR-007, FR-008, US-01      | done     |
| S-03  | email-code-confirms-submission     | potwierdzić zgłoszenie kodem otrzymanym e-mailem          | F-02, S-01    | FR-003, FR-004, US-01, §NFR (ważność kodu) | done  |
| S-04  | parishioner-checks-status          | sprawdzić status swojego zgłoszenia przez unikalny link   | S-03          | FR-006, §NFR (prywatność treści) | done     |
| S-05  | daily-submission-limit             | — (system ogranicza do 3 zgłoszeń dziennie z jednego adresu e-mail) | S-01          | FR-005                     | done     |
| S-06  | priest-marks-handled               | (ksiądz) oznaczyć zgłoszenie jako obsłużone               | S-02          | FR-009                     | done     |
| S-07  | priest-recovers-access             | (ksiądz) odzyskać dostęp do panelu linkiem e-mail         | —             | FR-013                     | done     |
| S-08  | offensive-content-gate             | — (system odrzuca zgłoszenia o obraźliwej treści)         | S-03          | FR-003, §Business Logic    | done  |
| S-09  | cookie-and-privacy-compliance      | zobaczyć i zaakceptować informację o ciasteczkach i prywatności | —         | §NFR (ciasteczki)          | done     |

## Streams

Pomoc nawigacyjna — grupuje elementy dzielące łańcuch warunków wstępnych. Kanoniczna kolejność nadal mieszka w grafie zależności poniżej; ta tabela to proponowana kolejność czytania przez równoległe ścieżki.

| Stream | Theme                      | Chain                                | Note                                                                                           |
| ------ | -------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| A      | Pętla do księdza           | `F-01` → `S-01` → `S-02` → `S-06`    | Rdzeń kamienia milowego; zawiera gwiazdę przewodnią `S-02`. Najkrótsza droga do działającego produktu. |
| B      | Wiarygodność i ślad        | `F-02` → `S-03` → `S-04` → `S-08`    | `S-04` i `S-08` obie odgałęziają się od `S-03`, nie od siebie nawzajem. Dołącza do strumienia A przy `S-01`. |
| C      | Ochrona przed nadużyciem   | `S-05`                               | Dołącza do strumienia A przy `S-01`. Licznik na adresie e-mail (decyzja z 2026-12-17). |
| D      | Dostęp i zgodność          | `S-07` · `S-09`                      | Dwa niezależne wycinki bez warunków wstępnych — można je robić kiedykolwiek, także jako rozgrzewkę. |

## Baseline

Co już stoi w kodzie na dzień `2026-12-16` (zbadane automatycznie + potwierdzone przez użytkownika).
Fundamenty poniżej zakładają, że to istnieje, i NIE budują tego ponownie.

- **Frontend:** present — Astro 7.5.1 SSR + React 19 islands + Tailwind 4; `src/layouts/Layout.astro`, strona główna parafialna gotowa. Z shadcn/ui zainstalowany tylko `src/components/ui/button.tsx`.
- **Backend / API:** partial — trasy API istnieją, ale wyłącznie auth (`src/pages/api/auth/{signin,signup,signout}.ts`); `src/middleware.ts` rozwiązuje użytkownika na każde żądanie. Zero endpointów domenowych.
- **Data:** absent — `supabase/config.toml` i nic więcej. Brak `supabase/migrations/`, zero zapytań `.from(` w `src/`, brak `src/types.ts`.
- **Auth:** present — Supabase SSR, sesja w ciasteczkach (`src/lib/supabase.ts`), strażnik tras w `src/middleware.ts` (`PROTECTED_ROUTES = ["/dashboard"]`). Zweryfikowane end-to-end na produkcji 2026-12-16.
- **Deploy / infra:** present — Cloudflare Workers (`wrangler.jsonc`, worker `parish-website`), GitHub Actions `ci → smoke → deploy` w całości zielone, live pod `parish-website.kris-devs.workers.dev`. Szczegóły w `context/deployment/deploy-plan.md`.
- **Observability:** partial — `observability.enabled` w `wrangler.jsonc` (logi Workers, `wrangler tail`). Brak biblioteki logowania, śledzenia błędów i metryk.
- **E-mail transakcyjny:** absent — zero bibliotek wysyłki, zero kodu wysyłki, SMTP w `supabase/config.toml` zakomentowane. Wbudowany mailer Supabase obsługuje wyłącznie przepływy auth, więc pokryje FR-013, ale nie wyśle kodu do parafianina bez konta.

## Foundations

### F-01: Magazyn zgłoszeń z regułą prywatności wymuszaną przez bazę

- **Outcome:** (foundation) zgłoszenia mają gdzie trwale wylądować, a reguła „treść widzi wyłącznie ksiądz" jest egzekwowana przez bazę, nie przez kod aplikacji.
- **Change ID:** submission-store-and-privacy-rules
- **PRD refs:** §Non-Functional Requirements („treść prywatnego zgłoszenia nie jest widoczna dla nikogo poza księdzem, na żadnym etapie procesu"), §Access Control (płaski model: parafianin bez konta z dostępem przez token, ksiądz zalogowany)
- **Unlocks:** S-01, S-02, S-04, S-05, S-06 — żaden z nich nie ma gdzie zapisać ani skąd odczytać zgłoszenia, dopóki to nie powstanie.
- **Prerequisites:** —
- **Parallel with:** F-02, S-07, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Odłożenie tego do pierwszego wycinka oznaczałoby zapisywanie treści o spowiedzi, kryzysie małżeńskim i żałobie zanim istnieje reguła dostępu — czyli stan niebezpieczny, nie tylko niewygodny. Dlatego jest osobnym fundamentem, mimo nastawienia na niską złożoność. Zakres celowo minimalny: jedna tabela zgłoszeń z regułami dostępu i typami, bez budowania „warstwy danych" na zapas.
- **Status:** done

### F-02: Kanał e-mail transakcyjnego

- **Outcome:** (foundation) aplikacja potrafi wysłać e-mail do osoby, która nie ma konta — jedna skonfigurowana usługa, jedna funkcja wysyłki, sekret podpięty w CI.
- **Change ID:** transactional-email-channel
- **PRD refs:** FR-003 (e-mail z treścią zgłoszenia i kodem weryfikacyjnym), FR-013 (link do nadania nowego hasła)
- **Unlocks:** S-03 (bez wysyłki nie ma kodu weryfikacyjnego, a bez niego nie ma kryterium akceptacji US-01), S-08 (odrzucone zgłoszenie informuje parafianina e-mailem zamiast kodu)
- **Prerequisites:** —
- **Parallel with:** F-01, S-01, S-02, S-07, S-09
- **Blockers:** — (rozwiązane 2026-12-17: konto Brevo założone, klucz i adres nadawcy na Workerze)
- **Unknowns:**
  - ~~Który dostawca?~~ Rozstrzygnięte: **Brevo**, HTTP API (Workers nie obsługują SMTP). Wysyłka z adresu zweryfikowanego jako pojedynczy nadawca, bez własnej domeny.
  - Czy wiadomości mają wychodzić z własnej domeny parafii (wymaga rekordów DNS), czy z domeny testowej dostawcy? — Owner: user. Block: no.
- **Risk:** Sonda punktu bazowego wykazała zero możliwości wysyłki, a trzy wymagania na niej stoją — to największa strukturalna luka w projekcie. Zakres celowo wąski: jedna funkcja „wyślij", a nie system szablonów. Start na domenie testowej dostawcy nie blokuje niczego; przejście na własną domenę to późniejsza, niezależna zmiana.
- **Status:** done

## Slices

### S-01: Parafianin wysyła zgłoszenie przez formularz

- **Outcome:** użytkownik może otworzyć formularz z wyraźnego linku na stronie głównej, wypełnić go (e-mail wymagany, imię i nazwisko opcjonalne, rodzaj sprawy z listy, treść, opcjonalne „pilne") i wysłać — zgłoszenie zostaje zapisane jako oczekujące na potwierdzenie.
- **Change ID:** parishioner-submits-matter
- **PRD refs:** FR-001, FR-002, US-01
- **Prerequisites:** F-01
- **Parallel with:** F-02, S-07, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Lista kategorii z FR-002 ma cztery grupy i kilkanaście podkategorii — pokusa, żeby zbudować przy okazji panel do zarządzania nimi. Przy nastawieniu na niską złożoność kategorie są stałą w kodzie; zarządzanie nimi to osobna, późniejsza decyzja.
- **Status:** done

### S-02: Ksiądz widzi zgłoszenia w panelu

- **Outcome:** ksiądz może zalogować się do panelu i zobaczyć listę wszystkich zgłoszeń od parafian wraz z ich treścią.
- **Change ID:** priest-sees-submissions
- **PRD refs:** FR-007, FR-008, US-01
- **Prerequisites:** F-01, S-01
- **Parallel with:** F-02, S-03, S-05, S-07, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** To gwiazda przewodnia — pierwszy moment, w którym pętla z wizji domyka się naprawdę. Logowanie i ochrona `/dashboard` już działają na produkcji, więc nowa praca to wyłącznie odczyt i prezentacja. Główne ryzyko: pokusa dołożenia sortowania i filtrowania od razu — to FR-011, odstawiony.
- **Status:** done

### S-03: Parafianin potwierdza zgłoszenie kodem z e-maila

- **Outcome:** użytkownik może wpisać na stronie kod otrzymany e-mailem i dopiero wtedy jego zgłoszenie wchodzi do systemu; ekran po wysłaniu przypomina o sprawdzeniu folderu spam.
- **Change ID:** email-code-confirms-submission
- **PRD refs:** FR-003, FR-004, US-01 (kryterium akceptacji: „zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu"), §Non-Functional Requirements (ograniczona ważność kodu)
- **Prerequisites:** F-02, S-01
- **Parallel with:** S-02, S-05, S-06, S-07, S-09
- **Blockers:** —
- **Unknowns:**
  - Jak długo kod weryfikacyjny zachowuje ważność? NFR-01 mówi „ograniczony czas", bez liczby. — Owner: user. Block: no.
- **Risk:** To bramka wiarygodności całego produktu — bez niej formularz jest otwarty na podszywanie się pod cudzy adres. Dotyka warstwy, której jeszcze nie budowałeś (obieg e-mail tam i z powrotem), więc przy głównym ryzyku „braki warsztatowe" warto ją zrobić na małym: jeden kod, jedna ścieżka, bez ponawiania wysyłki.
- **Status:** done

### S-04: Parafianin sprawdza status zgłoszenia

- **Outcome:** użytkownik może wrócić pod unikalny link otrzymany po potwierdzeniu i zobaczyć, czy jego sprawa została już obsłużona — bez zakładania konta.
- **Change ID:** parishioner-checks-status
- **PRD refs:** FR-006, §Non-Functional Requirements (prywatność treści)
- **Prerequisites:** S-03 (dostarczenie linku e-mailem) — **częściowo pominięte 2026-12-17**: link jest już wydawany i działa, ale pokazuje się na ekranie po wysłaniu formularza zamiast przychodzić e-mailem. Doręczenie e-mailem dołoży S-03.
- **Parallel with:** S-05, S-06, S-07, S-09
- **Blockers:** —
- **Unknowns:**
  - Czy link statusowy ma termin ważności, czy działa bezterminowo? — Owner: user. Block: no.
- **Risk:** PRD rozstrzygnął, że link pokazuje **tylko status, nie treść** — to bezpośrednia konsekwencja bariery prywatności przy przechwyconym e-mailu. Pokusa pokazania treści „dla wygody" jest tu realna i trzeba jej się oprzeć.
- **Status:** done

### S-05: System ogranicza liczbę zgłoszeń z jednego adresu e-mail

- **Outcome:** system odrzuca czwarte i kolejne zgłoszenie z tego samego adresu e-mail w ciągu doby, z czytelnym komunikatem dla parafianina.
- **Change ID:** daily-submission-limit
- **PRD refs:** FR-005
- **Prerequisites:** S-01
- **Parallel with:** S-02, S-03, S-04, S-06, S-07, S-09
- **Blockers:** —
- **Unknowns:** — (rozstrzygnięte 2026-12-17)
- **Decyzja:** „źródło zgłoszeń" = **znormalizowany adres e-mail**, nie adres IP. PRD odkładał tę decyzję („dokładny mechanizm identyfikacji źródła to decyzja techniczna na później"); wybrano e-mail, bo nie wymaga przechowywania adresów IP osób pytających o spowiedź czy żałobę, a to zderzałoby się z barierą prywatności PRD. Skutek uboczny: znika problem rodziny na wspólnym Wi-Fi, który PRD odnotował jako świadomy kompromis — przy liczniku na adresie e-mail on nie występuje.
- **Risk:** Jednorazowe skrzynki omijają limit. Mitygacja wynika z sekwencji, nie z dodatkowego kodu: bramka kodu weryfikacyjnego z S-03 wymaga realnego dostępu do skrzynki, więc obejście limitu kosztuje tyle, co założenie nowej działającej skrzynki na każde trzy zgłoszenia. Jeśli to okaże się za słabe, wariant „e-mail + IP" zostaje jako wzmocnienie — ale wraca wtedy koszt prywatnościowy.
- **Status:** done

### S-06: Ksiądz oznacza zgłoszenie jako obsłużone

- **Outcome:** ksiądz może zamknąć sprawę jednym działaniem w panelu, a zmiana jest widoczna dla parafianina pod jego linkiem statusowym.
- **Change ID:** priest-marks-handled
- **PRD refs:** FR-009
- **Prerequisites:** S-02
- **Parallel with:** S-03, S-04, S-05, S-07, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** PRD odnotował zastrzeżenie, że samo oznaczenie bez notatki nie zostawia śladu, co ksiądz zrobił ze sprawą — i skierował je do FR-012, który jest odstawiony. Ten wycinek celowo dowozi tylko przełącznik.
- **Status:** done

### S-07: Ksiądz odzyskuje dostęp do panelu

- **Outcome:** ksiądz może poprosić o link do nadania nowego hasła, dostaje go e-mailem i ustawia nowe hasło.
- **Change ID:** priest-recovers-access
- **PRD refs:** FR-013
- **Prerequisites:** —
- **Parallel with:** wszystkie pozostałe elementy
- **Blockers:** —
- **Unknowns:** —
- **Risk:** PRD nazwał to wprost rozwiązaniem pojedynczego punktu awarii — jedno konto księdza bez konta zapasowego. Mechanizm istnieje po stronie Supabase i obsługuje go wbudowany mailer, więc **ten wycinek nie potrzebuje F-02**; brakuje wyłącznie ekranów w aplikacji. Dobry pierwszy kawałek, jeśli chcesz oswoić warstwę auth na czymś małym.
- **Status:** done

### S-08: System odrzuca zgłoszenia o obraźliwej treści

- **Outcome:** zgłoszenie z wulgaryzmami lub treścią obraźliwą nie dostaje kodu weryfikacyjnego; zamiast niego parafianin otrzymuje e-mail z informacją, że zgłoszenie nie zostanie wysłane.
- **Change ID:** offensive-content-gate
- **PRD refs:** FR-003 (reguła poprzedza wysyłkę kodu), §Business Logic (reguła domenowa: sprawdzenie treści przed dopuszczeniem do wysyłki)
- **Prerequisites:** S-03
- **Parallel with:** S-04, S-05, S-06, S-07, S-09
- **Blockers:** —
- **Unknowns:**
  - Czym rozpoznajemy treść obraźliwą — słownikiem wulgaryzmów czy modelem językowym? PRD opisuje regułę, ale nie jej mechanizm. — Owner: user. Block: no.
- **Risk:** `context/foundation/infrastructure.md` ma w rejestrze ryzyk wiersz wprost o tym: darmowy próg Cloudflare Workers daje 10 ms CPU na żądanie, co może po cichu dławić właśnie tę regułę. Słownik i wyrażenia regularne mieszczą się w tym budżecie; wywołanie modelu językowego nie, więc wymagałoby innego kształtu (kolejka, osobny endpoint). To rozstrzygnięcie należy do planowania tej zmiany.
- **Status:** done

### S-09: Parafianin widzi informację o ciasteczkach i prywatności

- **Outcome:** użytkownik widzi informację o używanych ciasteczkach i zasadach prywatności oraz może wyrazić zgodę, zanim strona ustawi cokolwiek ponad to, co niezbędne.
- **Change ID:** cookie-and-privacy-compliance
- **PRD refs:** §Non-Functional Requirements (wymogi dot. plików cookie i prywatności użytkownika)
- **Prerequisites:** —
- **Parallel with:** wszystkie pozostałe elementy
- **Blockers:** —
- **Unknowns:**
  - Czy strona używa jakichkolwiek ciasteczek poza sesyjnym ciasteczkiem Supabase? Jeśli nie, wymagany zakres jest znacznie węższy niż typowy baner. — Owner: user. Block: no.
- **Risk:** Łatwo przeskalować ten wycinek do pełnego centrum preferencji zgód. Przy braku śledzenia i analityki — a punkt bazowy pokazuje, że ich nie ma — wystarczy informacja i polityka prywatności. Trzymaj to małe.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID                          | Suggested issue title                                        | Ready for `/10x-plan` | Notes |
| ---------- | ---------------------------------- | ------------------------------------------------------------ | --------------------- | ----- |
| F-01       | submission-store-and-privacy-rules | Magazyn zgłoszeń + reguły dostępu na poziomie wierszy         | done                   | Odblokowuje pięć wycinków; zacznij tutaj |
| F-02       | transactional-email-channel        | Kanał e-mail transakcyjnego (jedna funkcja wysyłki)           | yes                   | Można prowadzić równolegle z F-01 |
| S-01       | parishioner-submits-matter         | Formularz zgłoszenia sprawy do księdza                        | no                    | Czeka na F-01 |
| S-02       | priest-sees-submissions            | Lista zgłoszeń w panelu księdza                               | no                    | Gwiazda przewodnia; czeka na F-01 i S-01 |
| S-03       | email-code-confirms-submission     | Potwierdzanie zgłoszenia kodem z e-maila                      | no                    | Czeka na F-02 i S-01 |
| S-04       | parishioner-checks-status          | Link do sprawdzania statusu zgłoszenia                        | no                    | Czeka na S-03 |
| S-05       | daily-submission-limit             | Limit 3 zgłoszeń dziennie z jednego adresu e-mail             | no                    | Czeka na S-01 |
| S-06       | priest-marks-handled               | Oznaczanie zgłoszenia jako obsłużone                          | no                    | Czeka na S-02 |
| S-07       | priest-recovers-access             | Odzyskiwanie dostępu do panelu księdza                        | yes                   | Bez warunków wstępnych; nie wymaga F-02 |
| S-08       | offensive-content-gate             | Filtr treści obraźliwych przed wysyłką kodu                   | no                    | Czeka na S-03 |
| S-09       | cookie-and-privacy-compliance      | Informacja o ciasteczkach i polityka prywatności              | yes                   | Bez warunków wstępnych |

## Open Roadmap Questions

1. **Czy wiadomości mają wychodzić z własnej domeny parafii, czy z domeny testowej dostawcy?** — Owner: user. Block: F-02 (nieblokujące — start na domenie testowej jest możliwy), wpływa też na odbieralność wiadomości w S-03 i S-08.
2. **Luka w numeracji PRD: sekcje `## Business Logic` i `## Non-Functional Requirements` nie mają identyfikatorów.** Wszystkie wymagania funkcjonalne mają `FR-NNN`, a historia użytkownika `US-01`, ale reguła domenowa (filtr treści obraźliwych, ograniczenie powiadomień o pilnych sprawach) oraz trzy wymagania niefunkcjonalne są wyłącznie punktami listy. Dlatego `S-08` i `S-09` odwołują się do nazw sekcji zamiast do identyfikatorów, co osłabia śledzenie wstecz. — Owner: user. Block: roadmap-wide (nieblokujące — nadanie identyfikatorów w PRD przy następnej edycji wystarczy; wtedy warto odświeżyć pola `PRD refs`).

## Parked

- **Obsługa wielu parafii naraz** — Why parked: PRD §Non-Goals; system obsługuje jedną parafię i jednego księdza, nie platformę wieloparafialną.
- **FR-010: powiadomienie e-mail dla księdza o sprawie oznaczonej jako pilna** — Why parked: `nice-to-have` w PRD, a cel sekwencjonowania to niska złożoność. **Uwaga:** razem z nim odstawiona zostaje druga połowa reguły z Business Logic — ograniczenie powiadomień o pilnych sprawach do jednego dziennie z danego źródła. Pilne zgłoszenia nadal trafiają do panelu, tylko bez dodatkowego e-maila. Przy przywracaniu FR-010 wraca też ta reguła.
- **FR-011: sortowanie i filtrowanie listy zgłoszeń** — Why parked: `nice-to-have`; PRD uznał zastrzeżenie o czytelności listy za trafne, ale przy skali jednej parafii staje się ono realne dopiero po jakimś czasie.
- **FR-012: notatka księdza przy oznaczaniu sprawy jako obsłużonej** — Why parked: `nice-to-have`; S-06 dowozi sam przełącznik.

## Milestone History

- **M-1: Sprawa parafianina dociera do księdza** (`sprawa-dociera-do-ksiedza`) — zamknięty 2026-12-17. Parafianin wysyła prywatną sprawę przez stronę, potwierdza ją kodem z e-maila, ksiądz odbiera ją w panelu i zamyka. Pełna pętla z głównego kryterium sukcesu PRD działa na produkcji; 10/10 wymagań must-have pokrytych.

## Done

(Pusta przy pierwszym generowaniu. `/10x-archive` dopisuje tu wpis i zmienia status elementu na `done`, gdy archiwizowana zmiana ma pasujący `Change ID`.)
