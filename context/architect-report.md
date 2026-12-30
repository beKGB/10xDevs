# Raport architektoniczny — moduł 4 (10xArchitect)

> Wszystkie cztery artefakty powstały na **jednym repozytorium**: `beKGB/10xDevs`,
> projekt „Strona Parafii". Żaden artefakt nie pochodzi z innego projektu.
>
> Źródła: `context/map/repo-map.md` (L2) · `context/changes/submission-flow-analysis/research.md` (L3)
> · `context/changes/refactor-opportunities/{research,plan}.md` (L4) · `context/domain/` (L5):
> `domain-distillation.md`, `glossary.md`, `02-invariant-aggregate-refactor.md`,
> `03-anti-corruption-layer.md`

## 1. Opisany projekt

**Skąd to się wzięło.** Moja parafia ma starą, brzydką stronę — bez treści, które dawałyby
komukolwiek powód, żeby tam zaglądać. Ten projekt jest przymiarką: czymś, co mogę księdzu
pokazać i na tej podstawie namówić go na zmianę.

Problem znam z własnej kolejki. Po mszy ludzie ustawiają się do księdza, bo później jest
nieuchwytny — stojąc trzeci w kolejce czekałem ponad godzinę. Do tego większość spraw,
z którymi się do niego idzie, to sprawy, o których nie chce się mówić przy innych. Stąd dwie
rzeczy, które w tej aplikacji są najważniejsze: że można zapytać poza godzinami i bez stania
w kolejce, oraz że zgłoszenie jest prywatne i nikt poza księdzem go nie przeczyta. To nie jest
funkcja dodana dla bezpieczeństwa — to jest powód, dla którego ktokolwiek miałby z tego
skorzystać.

Statusy i kategorie dołożyłem, bo moim zdaniem przydadzą się księdzu. Ale to on zdecyduje,
jak ma wyglądać produkt końcowy — na razie to propozycja, nie wdrożenie.

**Najtrudniejszy był czas, nie kod.** Zacząłem we wrześniu, wróciłem do tego dopiero
w grudniu, i to mówi o moich warunkach więcej niż jakakolwiek deklaracja: po pracy mam zbyt
wiele obowiązków, żeby takie rzeczy szły płynnie, a rodzina nie pozwala angażować się w nie
zbyt mocno kosztem wspólnego czasu.

---

**Strona Parafii** — parafianin opisuje prywatną sprawę przez formularz, potwierdza ją
sześciocyfrowym kodem z e-maila i dostaje prywatny link do sprawdzania statusu; ksiądz loguje
się do panelu, filtruje listę i zamyka sprawę notatką.

|       |                                                                                                     |
| ----- | --------------------------------------------------------------------------------------------------- |
| Stack | Astro 7 SSR + React 19 + Tailwind 4, Supabase (Postgres + Auth + RLS), Cloudflare Workers           |
| Skala | 23 migracje SQL, ~80 plików w `src/`, 7 miejsc dostępu do danych, 154 testy jednostkowe + 26 e2e |
| Stan  | na produkcji, realizuje całe główne kryterium sukcesu z PRD                                         |
| Tempo | **94% pracy powstało w pięciu dniach grudnia**, po dwunastotygodniowej przerwie od scaffoldu        |

Wszystkie cztery artefakty (L2–L5) dotyczą tego samego repozytorium.

## 2. Mapa projektu (L2)

1. **Jeden niemechaniczny sygnał presji w całym repozytorium.** Po odfiltrowaniu poprawek
   mechanicznych zostaje wyłącznie **bariera prywatności**, poprawiana merytorycznie trzy razy
   w trzech niezależnych epizodach: granty PostgREST, blokada zalogowanego użytkownika,
   polityki przepuszczające niepotwierdzone.
2. **Dwie możliwości o krytyczności `high` nie mają ani jednego planu, ani przeglądu** —
   `prywatnosc-i-rls` i `dostep-i-sesja`. Brak uwagi jest tu sygnałem, nie jej nadmiar.
3. **Największa rozbieżność między narzędziami a rzeczywistością**: bariera prywatności
   w grafie importów praktycznie nie istnieje (jedna krawędź — baner ciasteczek), a naprawdę
   żyje w **czterech plikach SQL i zerze krawędzi**. Żadne narzędzie jej nie zobaczy.
4. **Fałszywy odczyt narzędzia**: `middleware.ts` dostaje `Ca 0`, bo routing Astro to konwencja,
   nie import — a plik wykonuje się przy **każdym** żądaniu i nie ma testu na żadnym poziomie.
5. **Unknown**: czy ktokolwiek czyta logi produkcyjne. Mapa dokłada sygnał, nie odbiorcę.

## 3. Analiza ficzera (L3)

**Badany przepływ: zapis i potwierdzenie zgłoszenia.** Wybrany, bo mapa wskazała go jako
główną drogę wejścia i największy hub domenowy, a jednocześnie przecina obie strefy ryzyka
o krytyczności `high`.

**Feature overview.** Wejście: anonimowy `POST` z formularza (`src/pages/zgloszenie.astro`)
do `src/pages/api/submissions.ts`. Stan zmienia się **natychmiast** — wiersz z pełną treścią
powstaje w `submissions` w stanie `pending_confirmation`, zanim parafianin cokolwiek potwierdzi.
Wraca 302 na stronę „wysłane" z prywatnym `access_token`. Dopiero wpisanie kodu przestawia
wiersz w `submitted` przez funkcję `confirm_submission`.

**Dług techniczny — trzy najważniejsze ryzyka:**

|     | ryzyko                                                                                                               | dowód                                                                                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1 | **Polityki RLS zapisane negatywnie** (`status <> 'pending_confirmation'`) — fail-open wobec każdego przyszłego stanu | **potwierdzone ast-grepem/rg**: predykat negatywny występuje 3×, z czego 2 w politykach (`20261222110000:35,42`); pozostałe 4 odwołania do stanu są pozytywne                |
| D-2 | **Brak typów generowanych z bazy** — każde `from()`/`rpc()` zwraca `any`                                             | **potwierdzone**: `Database` występuje w `src/` **raz i to w komentarzu** (`dashboard.astro:36`), z nieaktualnym odnośnikiem do `supabase.ts:9` (faktycznie `:19`)           |
| D-6 | **Reguły wyłącznie bazodanowe bez żadnego pokrycia** — blast radius                                                  | `assertNoSchemaDrift` **nie biegnie w CI** (zero trafień po `db push`/`migration` w `.github/workflows/`); po wypchnięciu migracji nie ma automatycznego sygnału poprawności |

**Wzorzec ważniejszy od pojedynczych ustaleń (D-4):** komentarze o pokryciu testowym są w tym
repozytorium niewiarygodne **w obie strony**. Trzy zawyżały pokrycie; czwarty — `dashboard.astro:34-36`,
„TypeScript niczego tu nie sprawdzi" — je **zaniża**: trzy sondy `tsc` dowiodły, że supabase-js
typuje łańcuch `select()` nawet bez parametru `Database`.

## 4. Plan refaktoryzacji (L4)

**Co refaktoryzowane.** Pozycja #1 rankingu: **materializacja granicy TypeScript ↔ Postgres**.
Docelowo klient Supabase sparametryzowany typami wygenerowanymi ze schematu, bramka pilnująca,
że wygenerowane równa się zacommitowanemu, i koniec ręcznie utrzymywanej listy kolumn w panelu.

Wybrana, bo jako jedyna materializuje granicę będącą **wspólną przyczyną czterech pozycji listy**
(D-2, D-3, D-8, B-1), a jej werdykt intencjonalności brzmi **przypadkowa złożoność** — refaktor
nie cofa niczyjej decyzji, tylko uzupełnia brakującą.

**Czego świadomie NIE robimy:** klucza obcego i ograniczeń `check` z D-3 (część nieodwracalna —
brak PITR na darmowym planie); odwrócenia predykatu RLS (pozycja #2, osobny plan);
`ZAKAZANE_KLUCZE` (odrzucone — tylko 4 z 23 wpisów to nazwy kolumn, więc lista **nie jest**
projekcją schematu); żadnej zmiany migracji; żadnej zmiany zachowania widocznego dla użytkownika.

| faza | co dowozi                                                                                              | weryfikacja                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| 1    | Wyjątki dla lintera, plik typów, bramka „wygenerowane == zacommitowane" w CI                           | auto: `astro check`, lint, build, zielony krok bramki · ręcznie: celowa edycja pliku czerwieni bramkę |
| 2    | Test wartowniczy — każda kolumna dostaje unikalną wartość, test sprawdza, czy trafiła we właściwe pole | auto: `test:e2e`; test czerwieni się po usunięciu kolumny z listy                                     |
| 3    | Pilotaż: sparametryzowany klient + `dashboard.astro`                                                   | auto: pełne bramki · ręcznie: panel wyświetla to samo co przed zmianą                                 |
| 4    | Pozostałe cztery wywołania `from()`/`rpc()`                                                            | auto: pełne bramki + przeszukanie · ręcznie: zgłoszenie i strona statusu bez zmian                    |
| 5    | Usunięcie `SUBMISSION_COLUMNS`                                                                         | auto: przeszukanie, `test:e2e` · ręcznie: żadna kolumna nie zniknęła ani nie doszła                   |

Kolejność jest **guard-first**: fazy 1 i 2 nie zmieniają zachowania ani o linię, a test z fazy 2
powstaje **przed** zmianą, którą ma chronić (faza 5).

**Przegląd planu obalił premisę planu — a wdrożenie obaliło przegląd.** Plan twierdził, że
`supabase gen types --db-url` nie wymaga Dockera; pomiar dał `LegacyDockerRunError`. Przegląd
uogólnił to na „generowanie typów wymaga kontenera" i kazał generować wyłącznie w CI, z plikiem
do pobrania jako artefakt. **To uogólnienie było błędne i zakwestionował je właściciel projektu,
nie agent** (sekcja 6). Zmierzona prawda: wariant `--project-id` odpytuje API Supabase i kontenera
nie potrzebuje — typy wygenerowały się lokalnie przy `docker info` zwracającym błąd. Jedna
przestarzała flaga została wzięta za własność całego narzędzia.

### Wdrożenie

Plan został **wykonany w całości** (PR #9, pięć faz, sześć commitów): 30 z 31 kroków weryfikacji
odhaczonych. Zachowanie aplikacji bez zmian — dowodem jest to, że jedyną zmianą w `tests/e2e/`
na całej gałęzi jest **nowy** plik wartownika; żadna istniejąca asercja nie drgnęła.

Wykonanie obaliło **trzy** rzeczy, które plan i badanie uznawały za ustalone:

| twierdzenie                                                  | co pokazał pomiar                                                                                                                                                                                                                 |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generowanie typów wymaga Dockera                             | Fałsz. `--project-id` nie wymaga; token potrzebuje tylko `Database: Read`                                                                                                                                                         |
| Wartownik zaczerwieni się po zamianie dwóch kolumn miejscami | Fałsz, i słusznie. PostgREST kluczuje wynik nazwami, więc kolejność w `select` nie niesie znaczenia. Krok zastąpiony usunięciem kolumny — to czerwieni                                                                            |
| Sparametryzowanie klienta to czysty zysk                     | Niepełne. `status` jest kolumną `text` z więzem CHECK, nie typem wyliczeniowym, więc generator oddaje `string` — **szerzej** niż ręczna unia. Naiwna zmiana pogorszyłaby kontrolę typów w tym polu; potrzebne było jawne zwężenie |

Bramka nie została przyjęta na słowo, tylko zmierzona pełnym cyklem **zielone → czerwone →
zielone**. Zepsucie dobrano tak, żeby `astro check` nadal przechodził — inaczej nie dałoby się
odróżnić, czy zadziałała bramka, czy kompilator. Zielony przebieg dowiódł przy okazji symetrii
Windows ↔ Linux: ten sam plik powstaje lokalnie i na runnerze, co było największym ryzykiem
całości, bo rozjazd choćby o bajt uczyniłby bramkę nieprzechodnią.

## 5. Domena wg DDD (L5)

**Ubiquitous language — pięć pojęć nośnych:** _zgłoszenie_ (`submissions`), _treść zgłoszenia_
(`message` — najściślej chroniona dana w produkcie), _parafianin_ (**brak w kodzie** — dostęp
rolą `anon`, konta nie ma i nie będzie), _kod weryfikacyjny_ (`confirmation_code`),
_link do statusu_ (`access_token`).

**Najważniejsze rozjazdy model ↔ kod:**

- **D-01 — kanon mówi nieprawdę o konstrukcji.** PRD: „Zgłoszenie nie trafia do systemu bez
  poprawnie wpisanego kodu weryfikacyjnego". Kod zapisuje wiersz z pełną treścią **przed**
  potwierdzeniem; chroni go polityka RLS, nie konstrukcja. Decyzja świadoma (F-03 `dropped`),
  ale zdanie w PRD nietknięte.
- **D-03 — produkt składa obietnicę, której nigdy nie dotrzyma.** Strona główna: „ksiądz dostanie
  wtedy dodatkowe powiadomienie". Przeszukanie `src/`, `supabase/`, `scripts/`: **żadnej ścieżki
  wysyłki zależnej od pilności**. Po wycofaniu S-03 nie będzie jej w tej formie: ksiądz zapytany
  wprost powiedział, że gdyby powiadomienia miały kiedyś być, to aplikacją na telefon, nie mailem.
- **D-05 — tekst mówi co innego niż zachowanie.** „Kolejne będzie można wysłać jutro", a okno
  limitu jest **przesuwne, 24-godzinne**, nie kalendarzowe.

**Niezmiennik #1: R-07 — dopuszczenie treści** („treść sprawdzana pod kątem wulgaryzmów przed
dopuszczeniem do wysyłki", `prd.md` §Business Logic). Zadanie każe wybrać regułę jednocześnie
rdzeniową i **najsłabiej egzekwowaną**, a nie po prostu najważniejszą — dlatego **nie R-04**:
bariera prywatności jest rdzeniem produktu, ale egzekwuje ją twardo warstwa danych (brak
polityki SELECT dla `anon`, `grant insert` bez `select`, `admin_select_submissions` wymagający
`is_parish_admin()`), więc oś „najsłabiej egzekwowana" jej nie wybiera.

R-07 żyje **wyłącznie w aplikacji**: jeden `return` przed `insert` (`submissions.ts:95-106`),
a po stronie bazy `message` to zwykły `text not null` bez `check`. Obejście **nie jest
teoretyczne** — jest zapisane w repozytorium: `20261221160000_cleanup_diagnostic_row.sql:2-4`
sprząta wiersz powstały „przez bezposredni POST do PostgREST". Ta sama dziura unieważnia
naraz cztery reguły, bo wszystkich pilnuje wyłącznie trasa API.

**Agregat: Zgłoszenie**, z korzeniem w **funkcji SQL `security definer`**, nie w klasie
TypeScripta. Powód jest ustrojowy: brama jest jedyną drogą dopiero wtedy, gdy roli `anon`
odbierze się prawo wstawiania wprost do tabeli. Konwencja w repozytorium już istnieje —
`confirm_submission` i `submission_status` są dokładnie takimi bramami.

**Anti-Corruption Layer.** Przeciekającą zależnością jest **Supabase/PostgREST**, obecny
w **czterech warstwach bez jednego tłumaczenia**: migracja SQL → PostgREST → `supabase-js` →
trasa API/strona. Między warstwą trzecią a czwartą **nie ma niczego** — nie istnieje obiekt
domenowy, przez który przechodzi zapis. Dowody: kod błędu Postgresa `P0001` rozpoznawany
**wprost w trasie API** (`submissions.ts:148`), a `src/lib/services/` — warstwa zapowiedziana
w `CLAUDE.md` — **nigdy nie powstała**. Uczciwe ustalenie z artefaktu: **żaden dokument w tym
projekcie nie deklaruje wymienialności dostawcy**, więc przeciek nie jest złamaną obietnicą,
tylko kosztem, który trzeba znać. Projekt portu zostawia z czterech warstw dwie: migracje
i adapter.

## 6. Decyzje, które należą do mnie

**Zapytałem księdza, zamiast zgadywać.** PRD miało wymaganie FR-010: e-mail do księdza
o sprawie pilnej. Zapytałem go o to osobiście, na kolędzie. Powiedział, że nie chce — a gdyby
takie powiadomienia miały kiedyś być, to nie mailem, tylko osobną aplikacją na telefon.
Wycofałem FR-010 i wycinek S-03. Wymaganie z dokumentu przegrało z odpowiedzią jedynego
odbiorcy tego produktu.

**Dwa różne zegary, i to był mój zamysł, nie przypadek.** Limit: trzy zgłoszenia na dobę
z jednego adresu — po to, żeby nikt nie zalał księdza. Czyszczenie niepotwierdzonych: co
dwanaście godzin — po to, żeby ktoś, komu coś nie wyszło, nie musiał czekać pełnej doby.
Mail nie dotarł, trafił do spamu, ktoś zamknął stronę przed wpisaniem kodu: w każdym z tych
przypadków po dwunastu godzinach miejsce wraca i da się wysłać zgłoszenie jeszcze raz.
To nie jest skutek uboczny retencji — to jej drugi cel, obok tego, żeby niepotwierdzona
treść nie leżała w bazie bez końca.

Wyzwalacz limitu liczy przy tym **wszystkie** wiersze z danego adresu, także niepotwierdzone,
i tak ma zostać. Gdyby liczył wyłącznie potwierdzone, wstawiania niepotwierdzonych nie
ograniczałoby nic — jeden adres mógłby zapełnić tabelę prywatną treścią.

**Koszt był twardym ograniczeniem, nie preferencją.** Recenzent AI miał działać za darmo —
i gdy darmowe modele zaczęły zawodzić, odpowiedzią był łańcuch zapasowych darmowych modeli,
a nie płatny klucz. Dodatkowy argument: w pracy mamy własne modele wewnętrzne, których można
używać do takich zadań, więc wiązanie projektu płatnym API nie miało sensu.

**Nie przyjmowałem diagnoz agenta na wiarę.** Cztery momenty, w których to ja skorygowałem
kierunek:

- Agent ostrzegał alarmująco, że test retencji skasuje inne dane. Odpisałem, że przecież
  czyszczenie co 12 godzin było całym sensem tej zmiany, a po testach i tak kasuje się to, co
  się w nich stworzyło. Przyznał, że ostrzeżenie było nieproporcjonalne.
- Gdy trzy testy e2e nagle padły, nie przyjąłem pierwszej diagnozy. Zapytałem, czy nie da się
  podpiąć pod stan Reacta — i to okazało się właściwym tropem.
- Nie zgodziłem się na „wrzuć migracje na produkcję", dopóki nie usłyszałem, co konkretnie jest
  w każdej z nich i po co. Przy okazji wyszło, że jedna migracja nigdy nie trafiła na produkcję.
- Gdy agent orzekł, że do wygenerowania typów z bazy potrzebny jest Docker, nie kupiłem tego —
  zapytałem wprost, czemu niby do typów ma być potrzebny kontener. Okazało się, że zmierzył
  jedną przestarzałą flagę i uogólnił ją na całe narzędzie. Właściwa droga obywa się bez
  Dockera i to ona jest w repozytorium.

---

**Czego ten raport nie obejmuje.** Wszystkie twierdzenia strukturalne pochodzą z czterech
wymienionych artefaktów i ich sekcji weryfikacyjnych (`ast-grep` + `rg`, 12 twierdzeń w L4,
tabela weryfikacji w L3). Nie weryfikowałem ich ponownie przy pisaniu raportu.

Plan z L4 jest **zaplanowany, zrecenzowany i wdrożony** — wszystkie pięć faz wykonane (PR #9),
30 z 31 kroków weryfikacji odhaczonych. Jedyny krok otwarty to ten, który **pomiar obalił**:
zostaje przekreślony i opisany zamiast skasowany, bo obalone założenie jest wynikiem, nie
śmieciem do sprzątnięcia. Pozycje #2 (predykat RLS) i #3 (więzy `check`) z rankingu pozostają
niewdrożone i mają osobne plany.

---

**Poza zakresem tego raportu, dla pełnego obrazu repozytorium.** Ten dokument dotyczy modułu 4
i tylko jego. W tym samym repozytorium leżą jednak artefakty modułu 5, a oceniający modułu 4
czyta je obok siebie, więc wymieniam je, zamiast kazać ich szukać:

- **Pipeline do review kodu** (M5L2 + M5L3) — agent recenzujący pull requesty jako osobny
  pakiet w `.github/actions/ai-reviewer/`: wymuszony schemat wyjścia, wiążący werdykt jako
  bramka, łańcuch darmowych modeli zapasowych i ewaluacje promptfoo, które od 2026-12-28
  przechodzą **tą samą ścieżką produkcyjną**, co recenzje.
- **Rejestr artefaktów zespołowych** (M5L4) — `@bekgb/ai-toolkit@0.1.0` w `packages/ai-toolkit/`,
  opublikowany do GitHub Packages 2026-12-23 wraz z instalatorem, deinstalatorem i workflowem
  walidującym.

Zasady przewidują, że odznakę 10xChampion zdobywa się **jednym** z tych dwóch projektów.
Tutaj powstały oba. Lekcja M5L5 (agenci asynchroniczni) jest wprost oznaczona jako rozszerzenie
i nie stanowi osobnej ścieżki; jej ćwiczenie leży w `context/team/async-agent-dry-run.md`.

Dowody do zgłoszenia Championa zbiera osobny dokument: `context/champion-submission.md`.
