---
artifact: repo-map
generated: 2026-12-22
repo_root: .
history_window: 12 months ago..HEAD @ bb5eafb (efektywnie 2026-09-21..2026-12-22 — cała historia)
evidence_sources: git + gh (beKGB/10xDevs) — forge pusty, patrz Ograniczenia
graph_coverage: "JS/TS/Astro: fallback tekstowy, medium (TypeScript nie czyta .astro — 20 z 76 plików); SQL: dopasowanie po nazwach, medium"
evidence: context/map/evidence/
---

# Mapa projektu — Strona Parafii

## TL;DR

Parafianin opisuje prywatną sprawę przez formularz, potwierdza ją kodem z e-maila
i dostaje prywatny link do sprawdzania statusu; ksiądz loguje się do panelu, filtruje
listę i zamyka sprawę notatką. Produkt stoi na produkcji i realizuje całe główne
kryterium sukcesu z PRD.

**Gdzie jest szum.** 94% pracy powstało w **pięciu dniach grudnia**, po dwunastotygodniowej
przerwie od scaffoldu — to nie jest repozytorium o stałym tempie i żadna etykieta trendu
nie byłaby tu uczciwa. Najwięcej dotknięć zebrały ścieżka wysyłania zgłoszenia, warstwa
dostępu i panel księdza.

**Gdzie boli.** Po odfiltrowaniu poprawek mechanicznych zostaje **jeden** niemechaniczny
sygnał presji w całym repozytorium: bariera prywatności, poprawiana merytorycznie trzy razy.
Jednocześnie dwie możliwości o krytyczności `high` — `prywatnosc-i-rls` i `dostep-i-sesja` —
**nie mają ani jednego planu, ani jednego przeglądu**, a `middleware.ts`, który wykonuje się
przy każdym żądaniu, nie ma testu na żadnym poziomie.

**Największa rozbieżność między narzędziami a rzeczywistością**: bariera prywatności
w grafie importów praktycznie nie istnieje (jedna krawędź — baner ciasteczek), a naprawdę
żyje w czterech plikach SQL i zerze krawędzi. Żadne narzędzie jej nie zobaczy.

```mermaid
graph TD
  W[zgloszenie-wyslanie] --> P[zgloszenie-potwierdzenie]
  P --> S[zgloszenie-status]
  P --> K[panel-ksiedza]
  K --> O[obsluga-sprawy]
  D[dostep-i-sesja] --> K
  D --> O
  W -.kod potwierdzajacy.-> E[kanal-email]
  P -.informacja o odrzuceniu.-> E
  R[prywatnosc-i-rls] -.wymusza w bazie.-> W
  R -.wymusza w bazie.-> K
  R -.wymusza w bazie.-> P
  L[obserwowalnosc] -.importowana przez 7 mozliwosci.-> D
  I[strona-informacyjna] --> W
```

Linie przerywane to powiązania, których **nie widzi graf importów**: wiązanie po nazwach
funkcji SQL i tabel oraz zależność biznesowa z PRD bez krawędzi w kodzie.

## Teren

| Możliwość | Co robi | Kryt. | zmiana | poprawki | tarcie | uwaga | zasięg | Gdzie mieszka |
|---|---|---|---|---|---|---|---|---|
| `zgloszenie-wyslanie` | parafianin opisuje sprawę i wysyła | **high** | **high** | low | med | med | **high** | `src/pages/zgloszenie.astro`, `api/submissions.ts`, `lib/profanity.ts`, 6 migracji |
| `zgloszenie-potwierdzenie` | bramka kodem z e-maila | **high** | med | low | **high** | **high** | med | `api/submissions/confirm.ts`, `zgloszenie/potwierdz/`, migracja `confirmation_code` |
| `prywatnosc-i-rls` | bariera prywatności w bazie | **high** | low | **high** | **high** | **low** | niewidoczny w grafie | 4 pliki SQL, `PrivacyNotice.astro`, `prywatnosc.astro` |
| `dostep-i-sesja` | logowanie, sesja, reset hasła | **high** | **high** | low | low | **low** | **high** | `middleware.ts`, `lib/supabase.ts`, `api/auth/*`, `auth/*` |
| `panel-ksiedza` | lista spraw, filtry, sortowanie | med | **high** | med (mech.) | **high** | med | **high** | `dashboard.astro`, `lib/submission-filters.ts` |
| `obsluga-sprawy` | zamknięcie sprawy i notatka | med | med | low | med | med | med | `api/submissions/handle.ts`, `lib/handling-note.ts` |
| `kanal-email` | wysyłka transakcyjna | med | low | low | **high** | med | med | `lib/email.ts`, `lib/config-status.ts` |
| `zgloszenie-status` | prywatny link do stanu sprawy | med | **low** | low | **low** | **low** | low | `zgloszenie/status/[token].astro`, migracja `access_token` |
| `obserwowalnosc` | widoczność awarii | med | **high** | low | low | **high** | **high** | `lib/logging.ts`, `lib/http-errors.ts`, `500.astro` |
| `strona-informacyjna` | strona główna | low | med | med (mech.) | med | low | low | `components/Welcome.astro`, `pages/index.astro` |

**Koszyki niebiznesowe.** `platforma-i-wdrozenie` — 32 zmiany, presja poprawek wysoka,
ale w całości mechaniczna (jeden problem blokady npm, L-01). `fundamenty-wspolne` —
`Layout.astro` o Ca 14 i `form-errors.ts` o Ca 8. `dokumentacja-i-planowanie` — **48,8%
całej objętości zmian**; 78 ze 138 commitów nie dotyka ani jednego pliku kodu. Zgodnie
z regułą fałszywych sygnałów #8 nie jest to obszar gorący, tylko dyskusja o obszarach.

**Pokrycie.** Przypisanie zmian: **96,9%** (411 z 424). `unmapped` to 13 zmian w 9 plikach,
z czego 3 migracje (`handling_note`, `delete_verification_submissions`,
`seed_first_parish_admin`) i `src/components/Banner.astro` powinny mieć footprint —
luka opisana w Ograniczeniach. Koszyki niebiznesowe razem to 48,8% objętości, głównie proza.

## Realne powiązania

| Para | Jak wiem | Mechaniczne? |
|---|---|---|
| `obsluga-sprawy` ↔ `panel-ksiedza` | współzmiana, sup=7, conf=78% | nie — jeden plik strony zawiera listę i cel akcji |
| `zgloszenie-potwierdzenie` ↔ `zgloszenie-wyslanie` | współzmiana, sup=4, conf=80% | nie — token i kod powstają w endpointcie zapisu |
| `obserwowalnosc` → 7 możliwości | graf runtime: `lib/logging.ts` Ca 14, Ce 0, I=0,00 | nie — prawdziwy hub |
| `fundamenty-wspolne` → `kanal-email` | graf: `Layout.astro:5 → config-status.ts` | nie — **każda strona** zależy od stanu kanału e-mail |
| `strona-informacyjna` → `panel-ksiedza` | graf: `Welcome.astro:2 → Topbar.astro` | nie — strona publiczna importuje komponent panelu |
| `fundamenty-wspolne` → `obsluga-sprawy` | graf: `form-errors.ts:21 → handling-note.ts` | nie — fundament importuje możliwość |
| kod ↔ SQL (3 funkcje RPC, tabela `submissions`) | dopasowanie po nazwach; **zero krawędzi w grafie** | nie — wiązanie po stringach, bez typów z bazy |
| migracje ↔ instancja bazy | `tests/e2e/guards.ts` → `assertNoSchemaDrift()` | **mechaniczne** — strzeżone bramką, reguła #3 |

**Dwie sprzeczności warte pytania:**

1. **`kanal-email` i `zgloszenie-potwierdzenie` nigdy nie zmieniły się razem** (sup=0),
   mimo że PRD wiąże je wprost: kod potwierdzający idzie e-mailem. Albo granica jest
   czystsza, niż się wydaje, albo zmiana w jednym cicho psuje drugie i nikt tego nie
   sprawdził.
2. **`src/types.ts` dotknięty 3 razy przy ponad 15 migracjach.** To ręczne lustro schematu
   bazy, utrzymywane rzadziej niż schemat, który odbija.

## Strefy ryzyka

### 1. `prywatnosc-i-rls` — jedyna realna presja poprawek w repozytorium

**Dlaczego.** Krytyczność `high` (bariera ochronna z PRD, wymuszana przez bazę, defekt =
wyciek treści) przy trzech **niezależnych** sygnałach szumu.

| Sygnał | Dowód |
|---|---|
| presja poprawek **high** | 3 z 8 commitów to poprawki, **jedyny niemechaniczny sygnał poprawek w całym repo** — trzy różne epizody: granty PostgREST, blokada zalogowanego użytkownika, polityki przepuszczające niepotwierdzone (`1-history.md`) |
| tarcie **high** | F-02 wdrożone i zarchiwizowane, tego samego dnia otwarto F-03 „częściowo unieważniający F-02", po badaniu wycofany (`2-discussion.md`) |
| uwaga **low**, mimo krytyczności `high` | **zero planów, zero przeglądów** (`2-discussion.md`) — brak uwagi jest tu sygnałem, nie jej nadmiar |

**Gdzie mieszka:** `supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql`
i trzy pozostałe pliki polityk; w kodzie prawie nieobecna.

### 2. `dostep-i-sesja` — najszerszy zasięg, najmniej uwagi

**Dlaczego.** Krytyczność `high` (kontrola dostępu) przy dwóch niezależnych sygnałach.

| Sygnał | Dowód |
|---|---|
| zmiana **high** | 35 zmian plikowych, drugi wynik wśród możliwości kodu (`1-history.md`) |
| zasięg **high** | `middleware.ts` wykonuje się przy **każdym** żądaniu i importuje dokładnie dwa moduły — `supabase.ts` (Ca 11) i `logging.ts` (Ca 14); oba huby leżą na gorącej ścieżce całego ruchu, łącznie z anonimowym (`3-structure.md`) |
| wzmocnienie | `middleware.ts` **nie ma testu na żadnym poziomie**; 0 planów, 0 przeglądów |

**Uwaga do odczytu grafu:** narzędzie daje `middleware.ts` Ca 0, bo routing Astro to
konwencja, nie import. To fałszywy odczyt — plik jest na ścieżce każdego żądania.

**Gdzie mieszka:** `src/middleware.ts`, `src/lib/supabase.ts`, `src/pages/api/auth/*`.

### 3. `zgloszenie-wyslanie` — główna droga wejścia i największy hub domenowy

**Dlaczego.** Krytyczność `high` (jedyna droga wejścia, dane wrażliwe) przy dwóch sygnałach.

| Sygnał | Dowód |
|---|---|
| zmiana **high** | 41 zmian, 18,9% całej objętości kodu (`1-history.md`) |
| zasięg **high** | `api/submissions.ts` ma 9 partnerów współzmiany i Ce 6 — w jednym endpointcie siedzą walidacja, filtr wulgaryzmów, generowanie tokenu, zapis, wysyłka i logowanie (`1-history.md`, `3-structure.md`) |

**Wspólna przyczyna, policzona raz:** oba sygnały wynikają z tego samego — brak warstwy
serwisów, więc punkt wejścia zawiera logikę zamiast delegować. `CLAUDE.md` przewiduje
`src/lib/services/`; katalog nie istnieje.

**Otwarty dług:** sześć z dwudziestu migracji to `cleanup`/`delete`, a dziewięć zasianych
wierszy `[DANE TESTOWE]` ma migrację oznaczającą, ale **nie ma kasującej** — dokładnie to,
przed czym ostrzega L-03 w `context/foundation/lessons.md`.

### Do obserwacji (nie kwalifikują się na strefę)

- **`panel-ksiedza`** — najgęstszy przegląd w repo (2 pliki `reviews/`, 11 ustaleń, w tym
  `select("*")` ciągnący `confirmation_code` i brak `.limit()`) oraz najczęściej zmieniany
  plik produkcyjny (`dashboard.astro`, 14 dotknięć, 8 partnerów). **Nie jest strefą**, bo
  krytyczność jest `medium`, a jej dwa najsilniejsze sygnały — zmiana i zasięg — mają
  wspólną przyczynę (cała logika w jednym pliku strony), więc liczą się raz.
- **`zgloszenie-potwierdzenie`** — tarcie i uwaga wysokie, ale oba pochodzą z tego samego
  epizodu F-02→F-03. Jedna rodzina, nie dwie.
- **`kanal-email`** — S-03 wycofane po badaniu, które wykazało, że **PRD przeczy samo
  sobie** (`prd.md:101` vs `:103`), plus druga naprawa tej samej usterki w `email.ts`.
- **`zgloszenie-status`** — najmniej uwagi ze wszystkich możliwości skierowanych do
  użytkownika: **nigdy nie dostała skupionej zmiany** (zmieniała się wyłącznie przy
  przejściach przekrojowych), nie ma testu E2E, a jej rdzeń siedzi w funkcji SQL, więc
  jednostkowo jest nieosiągalny.

### Wygląda gorąco, nie jest

| Sygnał | Dlaczego zdegradowany |
|---|---|
| `obserwowalnosc` — wysoka zmiana, uwaga i zasięg naraz | **Reguła #4, podręcznikowy przypadek.** Jest aktywna, mocno planowana i szeroko sięgająca, **bo właśnie powstaje** (audyt + plan + 5 faz, 2026-12-22). Jedna przyczyna, nie trzy sygnały. Hub `logging.ts` jest realny i został opisany w Realnych powiązaniach — ale nie stawia tej możliwości w strefie ryzyka. |
| „cykl ośmiowęzłowy" między możliwościami | Artefakt fałdowania plików do możliwości. Agent struktury rozłożył go na najmniejsze pętle: **zero cykli runtime między plikami** (54 węzły, 89 krawędzi, DAG). |
| `dokumentacja-i-planowanie` — 48,8% objętości | Reguła #8: proza o możliwościach, nie aktywność kodu. |
| 9 z 10 czerwonych przebiegów CI (16–17.12) | Reguła #5 — iteracja na konfiguracji. Dziś 65 z 75 zielonych. Zapis „CI nigdy nie przeszło" w `deploy-plan.md` jest **nieaktualny**. |
| `dostep-i-sesja` 35 zmian przy 10 commitach | Reguła #12 — rozlew z jednego commitu `fix(security)` dotykającego 6 możliwości. Bez niego ta możliwość ma 0 z 10 poprawek. |
| 69% commitów z trailerem agenta AI | Reguła #7 — aktywność, nie ludzie. |
| 7 krawędzi `import type` | Reguła #9 — bez nich Ca `fundamenty-wspolne` spada z 13 do 8. |

## Kogo zapytać

**Linia bazowa: jeden człowiek.** 140 commitów, jeden autor, zero botów. Przy jednym
autorze własność, bus factor i koncentracja **nie są ustaleniami** — są definicją projektu
jednoosobowego i zgłaszanie ich jako ryzyka byłoby fałszywym sygnałem (reguła #6).
Dlatego zamiast „kogo zapytać" użyteczna jest inna miara: **co autor pamięta najsłabiej**.

| Strefa | Co przeczytać przed zmianą, zamiast pytać |
|---|---|
| `prywatnosc-i-rls` | sekwencja `7a8b1e12 → 878175bf → c6157a20`; `tests/e2e/unconfirmed-stays-private.spec.ts` |
| `dostep-i-sesja` | `src/middleware.ts` w całości — nie ma testu, który opisywałby jego zachowanie |
| `zgloszenie-wyslanie` | L-03 w `context/foundation/lessons.md`; migracje `cleanup` |
| `zgloszenie-potwierdzenie` | `tests/e2e/confirmation.spec.ts` + commit `d47746bd` |
| `obserwowalnosc` | `context/changes/observability-logging/plan.md` i L-04 w `lessons.md` |

**Udział agenta AI per możliwość** (realne ustalenie, nie linia bazowa): 82% commitów kodu
powstało w parze z agentem wobec 60% prozy. Cztery możliwości mają **100%** udziału —
`obserwowalnosc`, `kanal-email`, `zgloszenie-status`, `strona-informacyjna`. Najniżej:
`platforma-i-wdrozenie` i `dostep-i-sesja` (70%), `prywatnosc-i-rls` (75%) — najniższy
wśród możliwości o krytyczności `high`.

## Pierwszy dzień

1. **`context/foundation/prd.md`** — po co to wszystko. Uwaga: dokument **przeczy sobie**
   w liniach 101 i 103 (ustalone przy badaniu S-03).
2. **`src/middleware.ts`** — 40 linii, wykonuje się przy każdym żądaniu, rozstrzyga sesję
   i chroni `/dashboard`. Nie ma testu; przeczytanie go jest jedyną drogą.
3. **`src/pages/api/submissions.ts`** — główna droga wejścia produktu i największy hub
   domenowy: walidacja, wulgaryzmy, token, zapis, e-mail, logowanie w jednym pliku.
4. **`supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql`** — jedna polityka
   RLS, która sama tłumaczy całą barierę prywatności i niesie instrukcję wycofania.
5. **`src/pages/dashboard.astro`** — najczęściej zmieniany plik produkcyjny; cała strona
   księdza, łącznie z zapytaniem i filtrami.
6. **`src/lib/logging.ts`** — hub numer jeden (Ca 14, 7 możliwości); wyjaśnia, co aplikacja
   wie o własnych awariach i gdzie przebiega bariera prywatności w logach.
7. **`tests/e2e/unconfirmed-stays-private.spec.ts`** — najlepszy opis działania RLS, jaki
   jest w repo; czyta się jak specyfikacja bariery.
8. **`context/foundation/lessons.md`** — cztery lekcje, każda zapisem czegoś, co poszło źle.

## Ograniczenia

**Okno.** Cała historia repozytorium: 2026-09-21..2026-12-22, 140 commitów. Repozytorium
jest młodsze niż domyślne okno 12 miesięcy. Miesięczne koszyki trendu są **zdegenerowane** —
dwa niepuste miesiące, 94% pracy w pięciu dniach. Żadna etykieta trendu w tym raporcie nie
opisuje tempa, tylko rozkład.

**Źródła.** `gh` działa, ale forge jest **pusty jako źródło dyskusji**: zero PR-ów, zero
zgłoszeń, zero commitów scalających — cała praca bezpośrednio na `main`. Mediany przeglądu
i wiek otwartych błędów są **niemierzalne, nie zerowe**. Dyskusja została odtworzona
z `context/`, 75 przebiegów Actions i tematów commitów.

**Pokrycie grafu.** JS/TS/Astro: fallback tekstowy po `^import`, pewność **medium** —
`typescript@6` nie czyta `.astro`, a to 20 z 76 plików i 14 z 31 punktów wejścia.
`dependency-cruiser` ani `madge` nie są zainstalowane i **nic nie instalowano**.
SQL: wyłącznie dopasowanie po nazwach. Routing Astro, `context.locals` i konsumenci
zewnętrzni pozostają `unknown`.

**Pokrycie możliwości.** 96,9% zmian przypisanych. `unmapped`: 13 zmian w 9 plikach.
Trzy migracje (`*_handling_note`, `*_delete_verification_submissions`,
`*_seed_first_parish_admin`) i `src/components/Banner.astro` — importowany przez `Layout`,
czyli obecny na każdej stronie — **powinny mieć footprint**; `capabilities.tsv` wymaga
uzupełnienia przed następnym uruchomieniem.

**Czego ta mapa NIE mówi.**

- Nie ocenia jakości kodu ani poprawności logiki — tylko gdzie skupia się zmiana i ryzyko.
- Nie widzi niczego, co działo się poza repozytorium: rozmów, decyzji, zgłoszeń od
  użytkowników. Przy pracy jednoosobowej bez PR-ów to główne ograniczenie, **nie brak tarcia**.
- Nie wie, ile z 23 otwartych pytań w dokumentach zostało faktycznie rozstrzygniętych.
- Nie zna przyczyny dwuipółmiesięcznej przerwy między wrześniem a grudniem.

**Niewiadome warte osobnego zbadania.**

1. **Luka schemat ↔ typy.** `src/types.ts` to ręczne lustro bazy, a `dashboard.astro:38`
   trzyma listę kolumn jako string. `assertNoSchemaDrift()` pilnuje migracje↔instancja,
   ale **nie** schemat↔typy. `supabase@^2.23.4` jest już w `devDependencies` — brakuje
   wyłącznie skryptu `supabase gen types`.
2. **Dlaczego `kanal-email` i `zgloszenie-potwierdzenie` nigdy nie zmieniły się razem**,
   mimo zależności opisanej w PRD.
3. **Supabase Free wstrzymuje projekt po 7 dniach bezczynności** — zapisane jako znane
   ryzyko w `deploy-plan.md`; przy parafialnym ruchu logowanie księdza może po prostu paść.
4. **Fazy 2–4 planu testów są `not started`**, a ryzyka `High` #3–#6 pozostają niepokryte.
5. **Luki testowe**: `middleware.ts` (zero testów), `supabase.ts`, `http-errors.ts`,
   `config-status.ts` (bez jednostkowych), `zgloszenie-status` (bez E2E),
   `email.send()` (niepokryty).
