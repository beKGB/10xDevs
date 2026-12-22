# Dowody: język w dokumentach

> Agent `docs-language`. Źródło: **wyłącznie dokumenty** z `context/domain/evidence/0-documents.md`.
> Kodu nie otwierano. Terminy domenowe zostawione w języku źródła (polski).
> Każdy cytat zweryfikowany w tej sesji przez odczyt pliku z numeracją linii.

## Co przeczytano

**Wymagania (w całości):** `context/foundation/prd.md` (118 w.), `context/foundation/shape-notes.md` (132 w.).

**Referencja i inżynieria (w całości lub w częściach niosących reguły):**
`context/foundation/roadmap.md` (213 w., całość), `context/foundation/lessons.md` (107 w., całość),
`context/foundation/test-plan.md` (212 w., całość),
`context/audits/observability/2026-12-22_zgloszenie-potwierdzenie-panel-auth.md` (§1–§2),
`context/map/repo-map.md` (w. 1–140).

**Narracja — próba 12 dokumentów w całości** (z 30 przejrzanych po tytule), wybrane jako
najnowsze i nazywające rzeczowniki biznesowe; briefy, decyzje i badania przed logami:

1. `context/archive/2026-12-22-unconfirmed-stays-out/research.md` (439 w.)
2. `context/archive/2026-12-22-unconfirmed-stays-out/change.md`
3. `context/archive/2026-12-22-urgent-notification-throttled/research.md` (180 w.)
4. `context/archive/2026-12-22-urgent-notification-throttled/change.md`
5. `context/archive/2026-12-21-testing-critical-path-coverage/research.md` (250 w.)
6. `context/archive/2026-12-22-unconfirmed-stays-private/change.md`
7. `context/archive/2026-12-22-unconfirmed-stays-private/plan-brief.md`
8. `context/archive/2026-12-17-priest-sorts-and-filters/plan-brief.md`
9. `context/archive/2026-12-21-priest-adds-handling-note/plan-brief.md`
10. `context/archive/2026-12-21-email-failure-visibility/plan-brief.md`
11. `context/archive/2026-12-22-polished-mobile-experience/change.md`
12. `context/changes/observability-logging/change.md` + `plan-brief.md` (w. 1–60)

**Przejrzane wyłącznie po tytule (18):** pięć pełnych `plan.md`, pięć plików `reviews/*`,
`context/archive/2026-12-21-email-failure-visibility/research.md`,
`context/archive/2026-12-21-priest-adds-handling-note/research.md`,
`context/map/evidence/1-4`, `context/deployment/deploy-plan.md`,
`context/changes/bootstrap-verification/verification.md`, `README.md`, `TODO.md`.

**Pominięte i dlaczego:** `tech-stack.md`, `infrastructure.md`, `health-check.md` — inwentaryzacja
klasyfikuje je jako „bez domeny" (`context/domain/evidence/0-documents.md:20-22`);
`CLAUDE.md`, `AGENTS.md` — konwencje kodu, nie domena (tamże `:27`).

---

## Terminy

| Termin | Warianty | Rodzaj | Definicja w słowach źródła | Źródło |
|---|---|---|---|---|
| **Parafianin** | — | rola | „członek jednej, konkretnej parafii, który chce przekazać księdzu prywatną sprawę bez konieczności czekania w kolejce w godzinach przyjęć lub dojazdu do parafii specjalnie w tym celu" | `context/foundation/prd.md:22`; powtórzone `context/foundation/shape-notes.md:37` |
| **Ksiądz** | „ksiądz (administrator)", „administrator" | rola | „osobne logowanie do panelu, w którym widzi wszystkie zgłoszenia od parafian i może oznaczać je jako obsłużone" | `prd.md:108`; `prd.md:110` |
| **Parafia** | — | encja (jednoegzemplarzowa) | „system obsługuje jedną, konkretną parafię i jednego księdza, nie platformę wieloparafialną" | `prd.md:114` |
| **Zgłoszenie** | „sprawa", „wiadomość" (zob. Wiele znaczeń) | encja (tożsamość + cykl życia) | brak definicji wprost; konstytuowane przez FR-002: „email wymagany, imię i nazwisko opcjonalne, rodzaj sprawy z listy, treść wiadomości, opcjonalne oznaczenie «pilne»" | `prd.md:58`; `prd.md:28`; `prd.md:41` |
| **Rodzaj sprawy** | „kategoria", „lista kategorii", „podkategoria" | wartość (słownik zamknięty) | „Parafianin musi wybrać rodzaj sprawy z listy kategorii." Lista: 4 grupy / 16 podkategorii — „Sprawy sakramentalne i duchowe", „Sprawy kancelaryjne (formalno-prawne)", „Poradnictwo i rozmowy wspierające", „Sprawy administracyjne i społeczne" | `prd.md:50`; pełne brzmienie `prd.md:61-65` |
| **Kod weryfikacyjny** | „kod potwierdzający", „kod z e-maila" | wartość | „System wysyła parafianinowi e-mail z treścią zgłoszenia i kodem weryfikacyjnym po kliknięciu «wyślij»"; „Parafianin może wpisać kod weryfikacyjny na stronie, aby potwierdzić i faktycznie wysłać zgłoszenie" | `prd.md:66`; `prd.md:68` |
| **Link do statusu** | „unikalny link dostępowy / token", „link do sprawdzania statusu" | wartość | „otrzymuje unikalny link dostępowy / token, dzięki któremu może wrócić i sprawdzić status swojego zgłoszenia — bez zakładania konta ani hasła" | `prd.md:107`; `prd.md:72` |
| **Status zgłoszenia** | — | stan | brak definicji wprost w PRD; PRD mówi tylko „link do sprawdzania jego statusu" | `prd.md:28`; nazwy stanów — zob. Cykle życia |
| **„Pilne"** | „oznaczenie «pilne»", „sprawa pilna", „pilność" | stan / znacznik | „opcjonalne oznaczenie «pilne»"; po wycofaniu S-03: „flaga `is_urgent` zostaje wyłącznie wizualna — plakietka «Pilne» w panelu i wiersz na stronie statusu parafianina" | `prd.md:58`; `context/foundation/roadmap.md:135` |
| **Obsłużone** | „oznaczyć jako obsłużone", „zamknięcie sprawy" | stan | „Ksiądz może oznaczyć zgłoszenie jako obsłużone." | `prd.md:81`; `prd.md:108` |
| **Notatka** | „krótka notatka", „notatka księdza" | wartość | „Ksiądz może dodać krótką notatkę do zgłoszenia przy oznaczaniu go jako obsłużone." | `prd.md:86`; decyzje: `context/archive/2026-12-21-priest-adds-handling-note/plan-brief.md:22-30` |
| **Panel** | „panel księdza", „panel administracyjny" | encja / widok | „Ksiądz może przeglądać listę wszystkich zgłoszeń w panelu." | `prd.md:79`; `prd.md:77` |
| **Limit dobowy** | „maksymalnie 3 dziennie", „limit 3/dobę" | polityka | „System ogranicza liczbę zgłoszeń z tego samego źródła do maksymalnie 3 dziennie." | `prd.md:70` |
| **Źródło** | „to samo źródło", „dane źródło" | miara (niezdefiniowana) | „dokładny mechanizm identyfikacji źródła to decyzja techniczna na później" | `prd.md:71`; użyte też w regule pilności `prd.md:99`, `:101` |
| **Wulgaryzmy** | „treści obraźliwe", „treść obraźliwa" | polityka | „System sprawdza treść zgłoszenia pod kątem wulgaryzmów i treści obraźliwych przed dopuszczeniem go do wysyłki" | `prd.md:97` |
| **Powiadomienie o sprawie pilnej** | „dodatkowe powiadomienie e-mail" | zdarzenie — **WYCOFANE** | „System wysyła księdzu powiadomienie e-mail, gdy zgłoszenie jest oznaczone jako «pilne». Priority: nice-to-have" | `prd.md:83` (FR-010); wycofanie: `roadmap.md:53`, `:133-135` |
| **Godziny przyjęć parafian** | — | teza (kontekst problemu) | „sztywne godziny przyjęć parafian — co oznacza czekanie w kolejce, gdy jest więcej osób" | `prd.md:18` |
| **Kancelaria** | — | teza (kontekst) | „Parafianin przekazuje księdzu prywatną sprawę bez wizyty w kancelarii" | `roadmap.md:34`; jako kategoria: „Sprawy kancelaryjne" `prd.md:63` |
| **Bariera ochronna** | „guardrail" | polityka | dwie: „Treść prywatnej wiadomości parafianina nie jest widoczna dla nikogo poza księdzem"; „Strona działa poprawnie na telefonie (urządzenia mobilne)" | `prd.md:36-37` |
| **Skrzynka spraw** | — | teza (nazwa kamienia milowego) | „M-2: Ksiądz panuje nad skrzynką spraw" | `roadmap.md:23` |

**Terminy nazwane dopiero w dokumentach inżynierskich**, nie w PRD — `evidence` co do obecności
w dokumencie, ale to słownictwo implementacji, nie biznesu:
`pending_confirmation` / `submitted` / `handled`
(`context/archive/2026-12-21-testing-critical-path-coverage/research.md:142`),
`access_token`, `confirmation_code`, `code_expires_at`, `is_urgent`, `handling_note`,
`parish_admins`, `submissions` (tamże `:98`, `:102`;
`context/archive/2026-12-22-unconfirmed-stays-out/research.md:35-42`).

**Niezależna próba nazwania domeny** (`inference` — autorstwa agenta, nie biznesu):
dziesięć „możliwości" w `context/map/repo-map.md:59-68` — `zgloszenie-wyslanie`,
`zgloszenie-potwierdzenie`, `zgloszenie-status`, `panel-ksiedza`, `obsluga-sprawy`,
`prywatnosc-i-rls`, `dostep-i-sesja`, `kanal-email`, `obserwowalnosc`, `strona-informacyjna`.

---

## Cykle życia

### Zgłoszenie — jedyna encja z cyklem życia opisanym przez biznes

Stany i przejścia **w słowach PRD** (`evidence`):

| # | Z | Do | Kto/co porusza | Co musi zachodzić | Źródło |
|---|---|---|---|---|---|
| 1 | — | wypełnione i wysłane | parafianin | email wymagany; rodzaj sprawy wybrany z listy | `prd.md:44`, `:49-50` |
| 2 | wysłane | **odrzucone jako obraźliwe** | system | treść uznana za obraźliwą → „dostaje e-mail informujący, że zgłoszenie jest obraźliwe i nie zostanie wysłane (zamiast kodu weryfikacyjnego)" | `prd.md:103`; `prd.md:101`: „albo zgłoszenie zostaje dopuszczone do dalszego procesu (wysyłka kodu weryfikacyjnego), albo zostaje odrzucone jako obraźliwe" |
| 3 | wysłane | oczekuje na potwierdzenie | system | „System wysyła parafianinowi e-mail z treścią zgłoszenia i kodem weryfikacyjnym po kliknięciu «wyślij»" | `prd.md:66` |
| 4 | oczekuje na potwierdzenie | potwierdzone / „faktycznie wysłane" | parafianin | „Parafianin może wpisać kod weryfikacyjny na stronie, aby potwierdzić i faktycznie wysłać zgłoszenie"; „zgłoszenie trafia do panelu księdza" | `prd.md:68`; `prd.md:45` |
| 5 | potwierdzone | obsłużone | ksiądz | „Ksiądz może oznaczyć zgłoszenie jako obsłużone", opcjonalnie z notatką | `prd.md:81`; `prd.md:86` |

**Przejścia brakujące w dokumentach biznesowych:**

- **Co się dzieje po wygaśnięciu kodu.** PRD mówi tylko: „Kod weryfikacyjny wysyłany e-mailem
  traci ważność po ograniczonym czasie i nie może zostać użyty bezterminowo" (`prd.md:91`).
  Żaden dokument nie nazywa stanu końcowego ani wartości czasu. Roadmapa trzyma to jako
  nierozstrzygnięte: „Czy wiersze, których kod wygasł, mają być usuwane, i po jakim czasie?
  Dziś żyją bezterminowo z pełną treścią i zajmują limit dobowy" (`roadmap.md:161`).
- **Brak kasowania i retencji.** Żadnej reguły w dokumentach biznesowych.
  `context/archive/2026-12-22-unconfirmed-stays-private/plan-brief.md:24`: „Kasowanie zgłoszeń
  parafian jest nieodwracalne i zasługuje na własną decyzję."
- **Ponowienie wysyłki kodu** — jawnie poza zakresem, bez reguły biznesowej
  (`context/archive/2026-12-21-email-failure-visibility/plan-brief.md:24`).

**Nazwy stanów w dokumentach inżynierskich** (`evidence`, słownictwo implementacji):
`pending_confirmation` → `submitted` → `handled`, z uwagą, że przejście
`pending_confirmation → submitted` jest „jedyne strzeżone", a przejście „dowolny → `handled`"
nie miało warunku na stan wyjściowy
(`context/archive/2026-12-21-testing-critical-path-coverage/research.md:144-150`).
Wada zaadresowana wycinkiem F-02 (`roadmap.md:151-163`).

### Kamień milowy i wycinek — cykl życia artefaktu planistycznego, nie domeny

`open → done | dropped`: „Done when: każde `F-NN` i `S-NN` poniżej jest rozstrzygnięte —
`done` albo `dropped` ze świadomą decyzją i zapisanym powodem" (`roadmap.md:27`).
Oznaczam jako `inference` co do przynależności do domeny — to proces pracy, nie produkt.

---

## Reguły

Każdy wiersz to kandydat na inwariant. Egzekwowania nie oceniam — nie widziałem kodu.

| # | Reguła (słowa źródła) | Wiąże terminy | Zakres | Źródło |
|---|---|---|---|---|
| R-01 | „Zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu weryfikacyjnego z e-maila." | zgłoszenie, kod weryfikacyjny | encja | `prd.md:48` |
| R-02 | „Pole email jest wymagane; imię i nazwisko są opcjonalne." | zgłoszenie, parafianin | encja | `prd.md:49` |
| R-03 | „Parafianin musi wybrać rodzaj sprawy z listy kategorii." | zgłoszenie, rodzaj sprawy | encja | `prd.md:50` |
| R-04 | „Treść prywatnego zgłoszenia parafianina nie jest widoczna dla nikogo poza księdzem, **na żadnym etapie procesu**." | zgłoszenie, ksiądz, parafianin | **polityka produktowa** | `prd.md:92`; wariant `prd.md:36` |
| R-05 | „System ogranicza liczbę zgłoszeń z tego samego źródła do maksymalnie 3 dziennie." | zgłoszenie, źródło | polityka | `prd.md:70` |
| R-06 | „Kod weryfikacyjny wysyłany e-mailem traci ważność po ograniczonym czasie i nie może zostać użyty bezterminowo." | kod weryfikacyjny | encja | `prd.md:91` |
| R-07 | „System sprawdza treść zgłoszenia pod kątem wulgaryzmów i treści obraźliwych **przed dopuszczeniem go do wysyłki**." | zgłoszenie, wulgaryzmy | polityka | `prd.md:97` |
| R-08 | „link może pokazywać **tylko status, nie treść** zgłoszenia" | link do statusu, zgłoszenie | polityka | `prd.md:73` (rozstrzygnięcie sokratejskie przy FR-006) |
| R-09 | „Strona przestrzega obowiązujących wymogów dot. plików cookie i prywatności użytkownika (np. zgoda na cookies, brak zbędnego śledzenia)." | — | polityka | `prd.md:93` |
| R-10 | „Strona działa poprawnie na telefonie (urządzenia mobilne)." | — | polityka (bariera ochronna) | `prd.md:37` |
| R-11 | „Model ról: płaski, dwuosobowy podział — parafianin (bez konta, dostęp przez token) i ksiądz/administrator (zalogowany) — bez dodatkowych ról pośrednich na tym etapie." | parafianin, ksiądz | polityka | `prd.md:110` |
| R-12 | „system obsługuje jedną, konkretną parafię i jednego księdza, nie platformę wieloparafialną" | parafia, ksiądz | polityka (Non-Goal) | `prd.md:114` |
| R-13 | „Ksiądz może odzyskać dostęp do panelu poprzez link do nadania nowego hasła, wysyłany na jego e-mail." | ksiądz, panel | encja | `prd.md:87` (FR-013) |
| R-14 | „Do logu nigdy nie trafia treść zgłoszenia, notatka księdza ani adres e-mail parafianina. `access_token` i `submission.id` wystarczają do odnalezienia wiersza." | zgłoszenie, notatka, log | polityka (wyprowadzenie R-04 na log) | `context/changes/observability-logging/change.md:26`; tak samo `context/archive/2026-12-21-email-failure-visibility/plan-brief.md:29`: „Co trafia do logu — Kod przyczyny i szczegół techniczny, **nigdy treść**" |
| R-15 | Notatka jest „widoczna wyłącznie w panelu"; decyzja: „Widoczność notatki — Wyłącznie ksiądz" | notatka, ksiądz, parafianin | encja | `context/archive/2026-12-21-priest-adds-handling-note/plan-brief.md:8`, `:22` |
| R-16 | „Zgłoszenie bez potwierdzenia nie jest dla księdza osiągalne **żadną ścieżką w aplikacji**." + „Próba zamknięcia niepotwierdzonej sprawy nie zmienia statusu i nie udaje powodzenia." | zgłoszenie, ksiądz, obsłużone | encja | `context/archive/2026-12-22-unconfirmed-stays-private/plan-brief.md:59`, `:61` |
| R-17 | „`forgot-password` musi nadal **zawsze** odpowiadać `?sent=1`, żeby nie ujawniać, kto ma konto." | ksiądz, dostęp | polityka | `context/changes/observability-logging/change.md:28` |
| R-18 | „Nigdy nie renderuj awarii infrastruktury jako winy użytkownika (…) Awarii infrastruktury nadaj kod 5xx." | — | polityka (lekcja L-04) | `context/foundation/lessons.md:91-96` |
| R-19 | „Dane testowe trafiające do bazy współdzielonej z prawdziwymi muszą nieść jawny znacznik w polu, które interfejs faktycznie renderuje (prefiks `[DANE TESTOWE]` w treści) (…) Migracja zasiewająca zawsze idzie w parze z migracją sprzątającą." | zgłoszenie, panel | polityka (lekcja L-03) | `context/foundation/lessons.md:65` |
| R-20 | „Walidując wejście z formularza używaj `.nullish()`, nie `.optional()`." | formularz zgłoszenia | polityka inżynierska (lekcja L-02) | `context/foundation/lessons.md:55` |
| R-21 | „Widok domyślny — Wszystkie zgłoszenia, od najnowszych (…) Filtr, którego ksiądz nie ustawił, a który chowa część spraw, jest pułapką." | panel, zgłoszenie | encja | `context/archive/2026-12-17-priest-sorts-and-filters/plan-brief.md:22` |
| R-22 | Notatka: „Opcjonalna, pusta → `null`" oraz „Limit długości — 500 znaków"; puste pole przy zapisie „Kasuje notatkę" | notatka | encja | `context/archive/2026-12-21-priest-adds-handling-note/plan-brief.md:23-24`, `:30` |
| R-23 | Filtr wulgaryzmów **nie** obejmuje notatki księdza: „przy notatce autorem i czytelnikiem jest ta sama osoba" | notatka, wulgaryzmy | encja | `context/archive/2026-12-21-priest-adds-handling-note/plan-brief.md:27` |

### Reguły WYCOFANE — nie są wymaganiami oczekującymi na realizację

| # | Reguła (słowa źródła) | Źródło reguły | Źródło wycofania |
|---|---|---|---|
| W-01 | „System wysyła księdzu powiadomienie e-mail, gdy zgłoszenie jest oznaczone jako «pilne»." (FR-010, `nice-to-have`) | `prd.md:83` | `roadmap.md:53` (status `dropped`); `roadmap.md:134`: „decyzja użytkownika — ksiądz nie chce powiadomień e-mail o sprawach pilnych, bo nie chce śmietnika w skrzynce" |
| W-02 | „oznaczenie «pilne» skutkuje dodatkowym powiadomieniem e-mail do księdza **co najwyżej raz dziennie z danego źródła** — kolejne tego dnia zgłoszenia oznaczone jako pilne nadal trafiają do panelu księdza, ale bez dodatkowego powiadomienia e-mail." | `prd.md:101` | jw.; `context/archive/2026-12-22-urgent-notification-throttled/change.md:31-44` |
| W-03 | „Ksiądz (…) dostaje **najwyżej jedno** powiadomienie e-mail o pilnej sprawie dziennie, nawet jeśli tego dnia oznaczono jako pilne więcej zgłoszeń." | `prd.md:103` | jw. |
| W-04 | Powiadomienie niesie „WYŁĄCZNIE sygnał — «jest pilna sprawa, zajrzyj do panelu» plus link. Bez treści zgłoszenia, bez nazwiska, bez adresu parafianina." | `context/archive/2026-12-22-urgent-notification-throttled/change.md:16` | tamże `:31-44` — wycinek wycofany w całości |
| W-05 | „`public.submissions` zawiera wyłącznie sprawy potwierdzone — z konstrukcji, nie z polityki." (F-03) | `roadmap.md:167` | `roadmap.md:175-176` (`dropped`): „każdy wariant tej przebudowy wymaga albo drugiej tabeli, albo licznika prób w bazie — czyli dokładnie tego zapisu, którego wycinek miał uniknąć" |
| W-06 | Kryterium mobilne „bez zoomowania i poziomego przewijania" | roadmapa przed 2026-12-22 | `roadmap.md:140`: „Tego zdania nie ma w PRD ani w materiałach kursu — dopisał je agent (…). Mierzone było to, co łatwo zmierzyć, zamiast tego, o co chodziło." |

**Skutek W-01…W-04 dla słownika:** „pilne" przestaje być wyzwalaczem i zostaje czystym
znacznikiem prezentacji — `roadmap.md:135`;
`context/archive/2026-12-22-urgent-notification-throttled/change.md:42-44`.

---

## Wiele znaczeń

1. **Zgłoszenie / wiadomość / sprawa — jeden byt, trzy nazwy, w jednym dokumencie.**
   - „treść prywatnej **wiadomości** parafianina" — `prd.md:36`
   - „treść prywatnego **zgłoszenia** parafianina" — `prd.md:92`
   - „przekazać księdzu prywatną **sprawę**" — `prd.md:22`; „skrzynką **spraw**" — `roadmap.md:23`

   To nie wyznacza granicy kontekstów — to synonimia nieuzgodniona wewnątrz jednego dokumentu.

2. **„Zgłoszenie" jako akt w świecie, nie encja systemu.** Wewnątrz listy kategorii:
   „**Zgłoszenie** chrztu dziecka", „**zgłoszenie** zgonu" (`prd.md:63`). Osobno, w znaczeniu
   „report od użytkownika o usterce": „jedynym kanałem diagnostycznym jest **zgłoszenie** od
   użytkownika" (`context/foundation/lessons.md:89`). Trzy denotacje jednego słowa.

3. **„Źródło" — trzy odczytania.**
   - PRD: celowo nierozstrzygnięte — „dokładny mechanizm identyfikacji źródła to decyzja
     techniczna na później" (`prd.md:71`).
   - Dokument inżynierski: „«To samo źródło» = **znormalizowany adres e-mail**"
     (`context/archive/2026-12-21-testing-critical-path-coverage/research.md:121`); adres IP
     świadomie odrzucono, bo „oznaczałby przechowywanie danych osób pytających o spowiedź"
     (cytat migracji w `context/archive/2026-12-22-urgent-notification-throttled/research.md:86`).
   - Dla reguły pilności „źródłem" byłby parafianin, a odbiorcą ksiądz — co podważa sens tej
     samej definicji: `context/archive/2026-12-22-urgent-notification-throttled/change.md:22`.

4. **„Status".** Status zgłoszenia (`prd.md:28`) kontra status wycinka/kamienia milowego
   `done | dropped | not started` (`roadmap.md:46-54`) i status etapu testów
   `not started → change opened → researched → planned → implementing → complete`
   (`context/foundation/test-plan.md:84`). Trzy rozłączne dziedziny tego samego słowa.

5. **„Panel".** Dla księdza narzędzie pracy („lista wszystkich zgłoszeń", `prd.md:79`);
   w wycofanym W-01 także cel linku z powiadomienia prowadzącego do panelu, w którym sprawy
   jeszcze nie ma (`context/archive/2026-12-22-urgent-notification-throttled/research.md:178`).

---

## Sprzeczne stwierdzenia

| # | Starsze | Nowsze | Dowód i rozstrzygnięcie |
|---|---|---|---|
| S-01 | `prd.md:101` — powiadomienie „co najwyżej raz dziennie **z danego źródła**" → limit **na parafianina** | `prd.md:103` — ksiądz „dostaje **najwyżej jedno** powiadomienie (…) dziennie" → limit **globalny** | Oba zdania w tej samej wersji dokumentu; sprzeczność nazwana wprost: „PRD sam sobie przeczy, i to rozstrzygnięcie zmienia implementację" (`context/archive/2026-12-22-urgent-notification-throttled/research.md:170-174`). **Rozstrzygnięcie: cała reguła wycofana** (`roadmap.md:133-135`, 2026-12-22) — sprzeczność bezprzedmiotowa, ale **nadal stoi w PRD**. |
| S-02 | `shape-notes.md:80` (FR-007) — „konto zapasowe/odzyskiwanie dostępu **zostaje jako temat do rozważenia później**"; `shape-notes.md:27` — `frs_drafted: 12` | `prd.md:78` — „odzyskiwanie dostępu **rozwiązane przez FR-013**"; dodano FR-013 (`prd.md:87`) | PRD jest warstwą późniejszą niż shape-notes (`context/domain/evidence/0-documents.md:16`). Nowsze: PRD. |
| S-03 | `prd.md:83` — FR-010 jako wymaganie (`nice-to-have`) | `roadmap.md:53`, `:133-135` (2026-12-22) — `dropped`, „FR-010 z PRD pozostaje niezrealizowane świadomie, jako `nice-to-have` odrzucone przez odbiorcę" | Nowsze: roadmapa. **PRD nie został zaktualizowany** — dokument kanoniczny nadal niesie wycofane wymaganie. |
| S-04 | `prd.md:48` — „Zgłoszenie nie trafia do systemu bez poprawnie wpisanego kodu weryfikacyjnego" | `context/archive/2026-12-21-testing-critical-path-coverage/research.md:38` — „wiersz jest wstawiany **przed** potwierdzeniem"; postawione jako pytanie produktowe tamże `:247`; „Dziś jest odwrotnie" — `context/archive/2026-12-22-unconfirmed-stays-out/change.md:16` | Rozstrzygnięcie 2026-12-22: F-03 **wycofane**, zostaje F-02 — „treść przed potwierdzeniem jest w bazie, ale poza zasięgiem kogokolwiek poza samym parafianinem" (`unconfirmed-stays-out/change.md:51-53`). Zdanie z PRD pozostaje **dosłownie niespełnione z wyboru**. |
| S-05 | `prd.md:70` — „maksymalnie 3 **dziennie**"; komunikat dla parafianina mówi „jutro" | `context/archive/2026-12-21-testing-critical-path-coverage/research.md:122` — „Okno jest **przesuwne, 24-godzinne** (…), nie kalendarzowe. Komunikat dla użytkownika mówi co innego (…). Rozjazd treści z zachowaniem"; powtórzone w `unconfirmed-stays-out/research.md:175-177` | Nowsze: badania. Rozjazd odnotowany, **nierozstrzygnięty**. |
| S-06 | Roadmapa do 2026-12-22 — kryterium S-04 „bez zoomowania i poziomego przewijania" | `roadmap.md:140` — kryterium usunięte, „zostaje zdanie z PRD" | Nowsze: roadmapa, decyzja użytkownika 2026-12-22. |
| S-07 | Strona główna „obiecuje użytkownikowi, że «ksiądz dostanie wtedy dodatkowe powiadomienie». **Dziś to nieprawda**" — `context/archive/2026-12-22-urgent-notification-throttled/research.md:56` | Po wycofaniu W-01 obietnica staje się trwale nieprawdziwa | Żaden przeczytany dokument nie odnotowuje domknięcia tej obietnicy — `unknown` co do stanu bieżącego tekstu. |

---

## Niewiadome

1. **Czym jest „źródło"** w R-05 — PRD odkłada to jako „decyzję techniczną na później"
   (`prd.md:71`). Decyzja biznesowa nigdy nie zapadła; dokumenty inżynierskie wybrały adres
   e-mail, bez zapisania tego wyboru w dokumencie wymagań.
2. **Czas ważności kodu.** `prd.md:91` mówi „ograniczony czas" i nie podaje wartości. Wartość
   30 minut żyje wyłącznie w dokumentach inżynierskich
   (`context/archive/2026-12-21-testing-critical-path-coverage/research.md:140`).
3. **Retencja i kasowanie zgłoszeń** — brak reguły w jakimkolwiek dokumencie biznesowym;
   otwarte w `roadmap.md:161`, odłożone w `unconfirmed-stays-private/plan-brief.md:24`.
4. **Czy notatka księdza ma być widoczna dla parafianina** — `roadmap.md:119` nazywa to „nową
   decyzją, nierozstrzygniętą wcześniej"; rozstrzygnięte „nie" dopiero na poziomie planu
   (`priest-adds-handling-note/plan-brief.md:22`), nie w PRD.
5. **Po czym realnie filtruje ksiądz** — „PRD wymienia «np. wg daty lub oznaczenia pilne», co
   jest przykładem, nie listą zamkniętą" (`roadmap.md:106`). Owner: user, nierozstrzygnięte.
6. **Brak ograniczenia prób zgadywania kodu** — żadnej reguły w dokumentach wymagań; luka
   odnotowana w `context/foundation/test-plan.md:189` i
   `testing-critical-path-coverage/research.md:249`.
7. **Skala.** `prd.md:9` deklaruje `users: medium`; „kilkadziesiąt użytkowników miesięcznie"
   pada wyłącznie w `priest-sorts-and-filters/plan-brief.md:75` i nie ma pokrycia w PRD.
8. **Brak identyfikatorów** dla `## Business Logic`, `## Non-Functional Requirements`
   i `## Success Criteria` — „reguła domenowa i kryteria sukcesu są wyłącznie punktami listy",
   co osłabia śledzenie wstecz (`roadmap.md:193`). Otwarte od M-1.
9. **Czy PRD zostanie zaktualizowany** po wycofaniach W-01…W-03 i po S-04 — żaden dokument
   tego nie zapowiada. PRD ma `status: draft`, `version: 1`, `created: 2026-09-21`
   (`prd.md:3-5`) i nie był zmieniany po decyzjach z 2026-12-22. `prd.md:118` nadal mówi:
   „Brak otwartych pytań."
10. **Wyszukiwanie negatywne, które nic nie znalazło.** Zakres: pełne odczytanie `prd.md`
    i `shape-notes.md` plus dwanaście dokumentów narracyjnych wymienionych wyżej. **Żaden
    dokument biznesowy nie definiuje**: czasu odpowiedzi księdza na sprawę (SLA), eskalacji
    sprawy nieobsłużonej, anonimowości zgłoszenia, załączników, wątku (więcej niż jednej
    wiadomości w jednej sprawie) ani reguły zatrzymywania danych. Raportuję jako „nie
    znalazłem w tym zakresie", nie jako „nie istnieje".

---

## Uruchomione polecenia

- `git ls-files --cached --others --exclude-standard` z filtrem na `context/`, `README.md`,
  `TODO.md` — spis i tytuły dokumentów narracyjnych
- `cat -n` oraz `sed -n '<zakres>p' | nl -ba` — odczyt każdego cytowanego pliku z numeracją linii
- `wc -l`, `head -5` — rozmiary i tytuły przy budowie próby narracyjnej
