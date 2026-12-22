# Evidence: discussion

Źródła: `gh` działa dla `beKGB/10xDevs` (repo publiczne, utworzone 2026-09-15), ale
**forge jest pusty jako źródło dyskusji**: `gh pr list --state all --limit 100` → `[]`,
`gh issue list --state all --limit 100` → `[]`. Zero PR-ów, zero zgłoszeń, zero merge
commitów — cała praca idzie bezpośrednio na `main`. To nie jest „brak tarcia", tylko
**brak forge jako nośnika dyskusji**. Dostępne pozostają: 75 przebiegów GitHub Actions,
`context/` (plany, badania, przeglądy, lekcje, audyt), roadmapa ze statusami `dropped`
oraz tematy commitów.

Okno: 2026-09-21..2026-12-22, HEAD `bb5eafb`, 140 commitów, 138 po regule mass.
Uwaga o kadencji (`evidence`): 9 commitów we wrześniu, 131 w grudniu, zero w X i XI —
projekt leżał odłogiem ~2,5 miesiąca. `humans_in_window = 1`, więc brak przeglądu kodu
przez drugą osobę jest linią bazową, nie ustaleniem; rolę przeglądu pełnią tu **pisane
przeglądy planu i implementacji** w `context/*/reviews/`.

## Buzz per capability

PR-y, PR-y zamknięte bez scalenia, przegląd ludzki i otwarte zgłoszenia są **wszędzie
zerowe albo niedostępne** (brak forge), więc kolumny zastąpione tym, co to repozytorium
faktycznie produkuje. „Przeglądy" = pliki w `reviews/` wraz z liczbą ustaleń.
„Markery" = `TODO|FIXME|HACK|XXX` w `src/ supabase/ tests/ scripts/`.

| możliwość | commity | zmiany | `fix:` | plan / badanie | przeglądy (ustaleń) | otwarte pytania | wycofania | markery |
|---|---|---|---|---|---|---|---|---|
| `dokumentacja-i-planowanie` | 108 | 208 | 9 | — | — | — | 2 commity „wycofanie" | 0 |
| `zgloszenie-wyslanie` | 20 | 41 | 5 | 1 plan + 1 badanie | 0 | 4 | 0 | 0 |
| `platforma-i-wdrozenie` | 20 | 32 | 5 | `deploy-plan.md` (9 dotknięć) | 0 | 12 poz. w `TODO.md` | 0 | 0 |
| `panel-ksiedza` | 15 | 21 | 5 | 1 plan | **2 (11 ustaleń)** | 0 | 0 | 0 |
| `fundamenty-wspolne` | 11 | 14 | 4 | **0 planu, 0 badania** | 1 (4 ustalenia) | 1 (wada otwarta) | 1 (poprawka wycofana) | 0 |
| `dostep-i-sesja` | 10 | 35 | 1 | — | 0 | 0 | 0 | 0 |
| `obsluga-sprawy` | 9 | 11 | 2 | 1 plan + 1 badanie | 1 (4 ustalenia) | 6 | 0 | 0 |
| `strona-informacyjna` | 9 | 9 | 1 | 0 | wspólny z `fundamenty-wspolne` | 1 | 1 | 0 |
| `prywatnosc-i-rls` | 8 | 12 | 3 | 1 plan | 0 | 0 | 0 | 0 |
| `zgloszenie-potwierdzenie` | 6 | 9 | 1 | 1 badanie (**wycofane**) | 0 | 2 blokujące + 1 | **1 (F-03)** | 0 |
| `kanal-email` | 5 | 8 | 2 | 2 wycinki (1 **wycofany**) | 1 (4 ustalenia) | 7 + 4 | **1 (S-03)** | 0 |
| `zgloszenie-status` | 4 | 5 | 0 | — | 0 | 0 | 0 | 0 |
| `obserwowalnosc` | 3 | 7 | 0 | 1 plan + **audyt (7 RC)** | — | 1 (pkt 8 poza zakresem) | 0 | 0 |
| `unmapped` | 11 | 12 | 0 | — | — | — | — | 0 |

`evidence`: `obserwowalnosc` ma **najmniej commitów (3)** i **najgęstszy dokument** —
327-wierszowy audyt z siedmioma przyczynami źródłowymi. Liczba commitów nie mierzy tu uwagi.

## Friction

1. **Drugie podejście do tej samej bariery prywatności — F-02 → F-03** (`evidence`).
   `F-02` (`unconfirmed-stays-private`) wdrożono i zarchiwizowano 2026-12-22 10:38.
   Tego samego dnia otwarto `F-03` (`unconfirmed-stays-out`), który — cytat z roadmapy
   l. 174 — *„Częściowo unieważnia `F-02`, wdrożone dzień wcześniej"*. Po badaniu `F-03`
   **wycofano** (roadmap l. 175–176): każdy wariant wymagał „dokładnie tego zapisu,
   którego wycinek miał uniknąć". Koszt: pełne badanie (2 pytania **blokujące** z liczbami —
   87 wierszy `pending_confirmation` na bazie testowej, 75 z wygasłym kodem, 12 bez
   `code_expires_at`, czyli niepotwierdzalnych nigdy) bez jednej linii kodu.
   Przypisanie: `zgloszenie-potwierdzenie` + `prywatnosc-i-rls`.

2. **Wycofanie S-03 po pełnym badaniu** (`evidence`). `urgent-notification-throttled`:
   `change.md` + `research.md` z 4 otwartymi pytaniami, w tym **PRD przeczący samemu sobie**
   (`prd.md:101` — limit per-źródło, vs `prd.md:103` — limit globalny; „Block: tak — bez
   tego nie da się napisać warunku w SQL"). Commit `51668936 docs(urgent-notification-throttled):
   wycofanie S-03 bez implementacji`. Powód (roadmap l. 134): odbiorca nie chce powiadomień
   e-mail w ogóle. FR-010 świadomie niezrealizowane. Przypisanie: `kanal-email`.

3. **Dwa z siedmiu wycinków kamienia milowego M-2 wycofano** (`evidence`, roadmap l. 50, 53,
   206) — 29% zaplanowanego zakresu rozstrzygnięto jako `dropped`. Oba wycofania padły
   **po** badaniu, żadne po implementacji. `inference`: etap badania działa jako bramka
   i oszczędza implementację, ale pytania produktowe („czego właściwie chce odbiorca",
   „co mówi PRD") padają po pracy badawczej, nie przed nią.

4. **`panel-ksiedza` — jedyna możliwość z dwoma pisanymi przeglądami i 11 ustaleniami**
   (`evidence`). `priest-sorts-and-filters`: plan-review (5 ustaleń, m.in. „Oznacz jako
   obsłużone" kasuje ustawione filtry; `select("*")` ciągnie `confirmation_code`) +
   impl-review (6 ustaleń: dane testowe na produkcji bez migracji sprzątającej, obietnica
   nieistniejącej ochrony typów, importy relatywne łamiące konwencję `@/` z 29 plików,
   3 pliki poza kontraktem planu, brak `.limit()` → ciche obcięcie listy na 1000 wierszy).
   Domknięte commitem `c5f5a140 fix(priest-sorts-and-filters): ustalenia przegladu implementacji`,
   dotykającym 4 możliwości. `src/pages/dashboard.astro` to **najczęściej zmieniany plik
   produkcyjny w repo — 14 dotknięć**.

5. **`fundamenty-wspolne` / `strona-informacyjna` — jedyny wycinek bez badania i bez planu,
   z kryterium zmienionym w locie** (`evidence`). `polished-mobile-experience` ma wyłącznie
   `change.md` i przegląd implementacji. Z `change.md`: pracowano wobec Outcome „bez
   zoomowania i poziomego przewijania", **którego nie było ani w PRD, ani w materiałach
   kursu — dopisał je agent**, zamieniając miękką barierę na dwa warunki mierzalne skryptem;
   zdanie usunięto z roadmapy *już po wdrożeniu* (commit `de47622a docs(polished-mobile-experience):
   korekta po usunieciu kryterium z S-04`). Sekcja „Co zostaje otwarte": przygotowana
   poprawka odstępów na telefonie **wycofana na polecenie użytkownika** — kod produkcyjny
   ma stan sprzed poprawki, wada żyje. Lekcja zapisana w roadmapie: *„zamiana kryterium
   trudnego do zmierzenia na łatwe nie jest tym samym kryterium — pomiar był zielony
   i bezużyteczny"*.

6. **Sprzątanie danych testowych w bazie produkcyjnej — 6 migracji `cleanup`/`delete` na 20**
   (`evidence`: `20261217120000_delete_test_submissions`, `…140000_delete_verification_submissions`,
   `…150000_cleanup_test_domain_submissions`, `…170000_cleanup_f02_verification`,
   `…180000_cleanup_final_test`, `20261221160000_cleanup_diagnostic_row`). Lekcja L-03
   opisuje incydent z 2026-12-21: dziewięć zgłoszeń testowych z realistycznymi nazwiskami
   i treścią kryzysową, trzy oznaczone jako pilne, w panelu nieodróżnialne od prawdziwych
   spraw. **Dług nadal otwarty** (`evidence`): `20261221103000_test_submissions_for_s01.sql`
   zasiewa, `20261221110000_mark_test_submissions.sql` oznacza prefiksem, **migracji
   kasującej te dziewięć wierszy w katalogu nie ma**. Powtórzone jako otwarte pytanie #4
   badania `testing-critical-path-coverage`. Przypisanie: `zgloszenie-wyslanie`.

7. **Luki w pokryciu testowym zapisane wprost** (`evidence`, `test-plan.md` §3 Phased Rollout):
   Faza 1 `complete`; Faza **2 (granica dostępu i prywatności — ryzyka #3, #4)**, Faza
   **3 (reguły domenowe na bazie — #5, #6)** i Faza **4 (bramki jakości, e2e w CI)** →
   `not started`. Oznacza to, że `prywatnosc-i-rls` i `dostep-i-sesja` mają 0 planów,
   0 przeglądów i nieobsłużone ryzyka oznaczone w planie testów jako `High`.
   Stan faktyczny pokrycia: 8 plików `*.spec.ts`/`setup` w `tests/e2e/` i 8 testów
   jednostkowych w `src/lib/`.

8. **Nieograniczone zgadywanie kodu potwierdzającego** (`evidence`, otwarte pytanie #3
   badania `testing-critical-path-coverage`): przestrzeń 10^6, kod jawnym tekstem, RPC
   nadana roli `anon`, brak licznika i blokady; jedyną granicą jest TTL 30 minut.
   Oznaczone jako „kandydat do dopisania przy `--refresh`, nie blokada Fazy 1" —
   nierozstrzygnięte. Przypisanie: `zgloszenie-potwierdzenie`.

9. **Audyt obserwowalności: 7 przyczyn źródłowych, punkt 8 świadomie poza zakresem, przy
   okazji druga naprawa tej samej usterki** (`evidence`).
   `context/audits/observability/2026-12-22_zgloszenie-potwierdzenie-panel-auth.md` (327
   wierszy, RC-1..RC-7). `observability-logging` zamknął punkty 1–7 w pięciu fazach tego
   samego dnia; punkt 8 (ErrorBoundary wokół wysp React + endpoint na błędy klienta)
   odłożony jako osobna zmiana. Przy okazji znaleziono realną usterkę `src/lib/email.ts:87-91`
   — `await response.text()` poza blokiem `try`, co, cytat z `change.md`, „odtwarza błąd
   opisany w komentarzu obok jako naprawiony" (commit `31482bd9`, lekcja L-04).
   To **drugie podejście do tej samej usterki** w `kanal-email`.

10. **Komunikaty błędów naprawiane dwa razy tego samego dnia** (`evidence`, 2026-12-21):
    `8260a842 fix(security): komunikaty o awarii nie nazywaja dostawcy bazy` (3 możliwości),
    a po nim `6e613190 fix(security): adres niesie kod bledu zamiast gotowego tekstu`
    (**6 możliwości**) — ten sam problem, drugie podejście szersze. Rdzeń:
    `src/lib/form-errors.ts` w `fundamenty-wspolne`; reszta to rozlanie (reguła 12).

## Planning attention

Rozkład artefaktów planistycznych (`evidence`, zliczenie katalogów `context/changes/` +
`context/archive/`; analiz archiwalnych typu `*-repo-map/` ani `*-domain-distillation/`
w tym repo nie ma):

- **Kompletny cykl** (change + badanie + plan + przegląd): `kanal-email` (F-01
  `email-failure-visibility`), `obsluga-sprawy` (S-02 `priest-adds-handling-note`).
- **Bez badania, plan od razu**: `panel-ksiedza` (S-01 — nadrobione dwoma przeglądami),
  `prywatnosc-i-rls` (F-02), `obserwowalnosc` (audyt wprost zastąpił etap badania — zapisane
  w `change.md`: „czytaj go w całości, zastępuje etap badania").
- **Samo badanie, bez planu i bez kodu**: `zgloszenie-potwierdzenie` (F-03),
  `kanal-email` (S-03) — oba `dropped`.
- **Ani badania, ani planu**: `fundamenty-wspolne` / `strona-informacyjna` (S-04) — zob. Friction 5.
- **Zero artefaktów planistycznych**: `dostep-i-sesja`, `zgloszenie-status`.
  `platforma-i-wdrozenie` ma zamiast nich `context/deployment/deploy-plan.md` (9 dotknięć,
  sekcje „Rzeczywisty przebieg", „Do domknięcia", „Znane ryzyka").

`evidence`: `context/foundation/roadmap.md` to **najczęściej zmieniany plik w repo —
26 dotknięć**, przed `CLAUDE.md` (19). Plany `testing-critical-path-coverage/plan.md` (15)
i `observability-logging/plan.md` (12) biją każdy plik produkcyjny poza `dashboard.astro`.
`inference`: to proza i planowanie (reguła 8) — dowód, gdzie idzie uwaga, nie hot-spot kodu.

Cztery lekcje w `context/foundation/lessons.md`, każda to zapis czegoś, co poszło źle:
**L-01** → `platforma-i-wdrozenie` (lockfile zależny od platformy psuł `npm ci`; ma własną
sekcję „Co NIE zadziałało — nie powtarzaj tych prób"), **L-02** → `zgloszenie-wyslanie`
(`FormData.get()` zwraca `null`, `.optional()` vs `.nullish()`; „bramki przeszły na zielono",
bo błąd był wyłącznie w danych czasu wykonania), **L-03** → `zgloszenie-wyslanie` (dane
testowe w bazie współdzielonej), **L-04** → `obserwowalnosc` (maskowanie wobec użytkownika
to nie to samo co niezapisywanie nigdzie; w całym `src/` były **dwa** miejsca logujące).

`TODO.md` — **12 niezaznaczonych pozycji**, wszystkie ręczne, wszystkie
`platforma-i-wdrozenie`: sekrety Cloudflare i GitHub, pierwszy deploy, backup bazy wobec
braku rollbacku na Supabase Free.

## Debt markers

`evidence`: **zero** wystąpień `TODO|FIXME|HACK|XXX` w `src/`, `supabase/`, `tests/`,
`scripts/` (`grep -rnE … | wc -l` → `0`). Jedyne trafienie na „tymczas" to komentarz
historyczny w `supabase/migrations/20261217114500_drop_tmp_admin_probe.sql`, opisujący
sondę już usuniętą — nie dług. Normalizacja na 1000 linii nie ma tu sensu: licznik jest zerowy.

`inference`: dług w tym repozytorium **nie mieszka w kodzie, tylko w prozie**. Nośnikami są:
sekcje „Open Questions" w badaniach (**23 pytania w 5 plikach**), „Co zostaje otwarte"
w `polished-mobile-experience/change.md`, „Open Roadmap Questions" (2, obie `Owner: user`,
obie nieblokujące: własna domena wobec braku SPF/DKIM → `kanal-email`; luka w numeracji PRD
→ `dokumentacja-i-planowanie`), „Parked" (3 pozycje, w tym „Testy endpointów i ścieżek
panelu" oraz „Śledzenie błędów, metryki i dashboardy"), „Do domknięcia" i „Znane ryzyka"
w `deploy-plan.md`, oraz `TODO.md` (12 poz.). Skan szukający markerów wyłącznie w kodzie
dałby tu fałszywe „zero długu".

Otwarte ryzyka produkcyjne z `deploy-plan.md` §Znane ryzyka, nieprzypisane do żadnego
wycinka: **Supabase Free wstrzymuje projekt po 7 dniach bez ruchu — logowanie przestaje
działać do ręcznego wznowienia** (w dokumencie opisane jako „realne ryzyko, nie teoretyczne"
przy skali „kilkadziesiąt osób miesięcznie"), limit maili potwierdzających na free tier,
brak preview per PR, każdy push na `main` wdraża. Przypisanie: `platforma-i-wdrozenie`,
z bezpośrednim skutkiem dla `dostep-i-sesja`.

## Mechanical signals

- **Wysoki udział `fix:` w `platforma-i-wdrozenie`** (5/20 commitów) oraz **9 z 10 czerwonych
  przebiegów CI** skupionych w dwóch dniach (2026-12-16: 4, 2026-12-17: 3, plus
  `ci: temporary workflow to regenerate the lockfile on Linux` i dwa `ci(deploy)`) —
  **reguła 5**: tak się robi konfigurację CI i deployu, iteracją. Demotowane, ale
  **z adnotacją**: L-01 ma własną sekcję „Co NIE zadziałało", więc projekt sam
  zaklasyfikował to jako drugie podejścia, a nie rutynę. Dziś CI jest zielone —
  **65/75 przebiegów `success`, ostatnie 20 bez porażki**; zapis „CI w tym projekcie
  nigdy nie przeszło" w `deploy-plan.md` §Do domknięcia jest **nieaktualny** (reguła 11).
- **Pięć commitów `style(strona glowna)` w ciągu ~1 h** 2026-12-22 (13:16–14:17) na
  `src/components/Welcome.astro` (9 dotknięć) — **reguła 5**: polerowanie UI przez
  iterację, nie dowód łamiącej się możliwości. Prawdziwe ustalenie dla tego obszaru
  jest innej natury (Friction 5).
- **`dokumentacja-i-planowanie`: 108 commitów i 208 zmian** — **reguła 8**: proza
  i planowanie, dyskusja *o* innych możliwościach. Jej 9 commitów `fix:` i 6 zawierających
  „wycofanie/korekta" to cień pracy nad możliwościami, które opisuje. Nie rankować jako
  gorący obszar.
- **`dostep-i-sesja`: 10 commitów, ale 35 zmian plików** — druga najwyższa gęstość
  zmian na commit. `inference`: rozlanie z commitów przekrojowych (`6e613190` dotknął
  6 możliwości, `1363689f feat(observability-logging) faza 3/5` — siedmiu,
  `b56ab48c feat(polished-mobile-experience)` — dziewięciu) — **reguła 12**, nie własne
  tarcie tej możliwości.
- **96 ze 140 commitów (69%) niesie trailer `Co-authored-by` wskazujący agenta AI**
  (z kontraktu skanowania). **Reguła 7**: to aktywność, nie ludzie i nie przegląd.
  Przeglądem są tu wyłącznie pliki w `reviews/`.
- **`zgloszenie-wyslanie`: 5 commitów `fix:` na 20** — po przeczytaniu tematów trzy
  (`fix(db)`, `fix(deps)`, `fix(security)`) to rozlanie z prac przekrojowych, a realny
  defekt walidacji jest jeden (`abb01755 fix(submissions): accept an omitted full_name`,
  opisany jako L-02). Nie rankować po samym udziale.
- **`unmapped`: 11 commitów, 12 zmian** — wyłącznie pliki okołoprojektowe:
  `.env.example` (3), `.gitignore` (3), `.editorconfig`, `.gitattributes`, `.10x-cli.json`
  oraz 3 migracje o nazwach spoza wzorców `capabilities.tsv`
  (`*_handling_note.sql` → faktycznie `obsluga-sprawy`,
  `*_delete_verification_submissions.sql` → `zgloszenie-wyslanie`,
  `*_seed_first_parish_admin.sql` → `dostep-i-sesja`). Luka w footprintach, nie szary obszar
  produktu.

## Unknowns

- **Brak forge jako kanału dyskusji** (`evidence`): 0 PR-ów, 0 zgłoszeń, 0 merge commitów.
  Mediany przeglądu, PR-y zamknięte bez scalenia i wiek otwartych błędów są
  **niemierzalne**, a nie „zerowe". Jeśli dyskusja techniczna toczy się gdzie indziej
  (czat z agentem, materiały kursu, rozmowa z odbiorcą), jest poza zasięgiem tego skanu —
  a cytaty „Decyzja użytkownika: …" w czterech plikach `change.md` dowodzą, że taki kanał istnieje.
- **Brak trackera błędów produkcyjnych** (`evidence`, `observability-logging/change.md`:
  „Potok to Cloudflare Workers Logs, bez trackera. Nie dokładamy Sentry"; roadmap §Parked:
  „Śledzenie błędów, metryki i dashboardy"). Błędy produkcyjne są niewidoczne dla tego skanu
  **i dla samego projektu** poza oknem retencji Workers Logs (7 dni).
- **Nie wiadomo, czy wycofanie `F-03` i `S-03` było trafne** — obie decyzje podjęła jedna
  osoba, bez zapisanego przeciwnego głosu. Przy `humans_in_window = 1` to linia bazowa,
  nie ustalenie, ale zostawia je bez niezależnego sprawdzenia.
- **Ile z 23 otwartych pytań w badaniach faktycznie rozstrzygnięto** — pytania spisano,
  odpowiedzi nie wracają do tych samych plików. Część widać pośrednio w planach, reszty
  nie da się domknąć z repozytorium.
- **Czy wady z „Co zostaje otwarte" i z L-03 żyją dziś na produkcji** — dla L-03 odpowiedź
  jest twierdząca po stronie migracji (brak pliku kasującego dziewięć zasianych wierszy),
  ale stan samej bazy produkcyjnej jest poza zasięgiem skanu tylko-do-odczytu.
- **Luka 2,5 miesiąca w historii** (X–XI 2026, zero commitów) — nie wiadomo, czy to przerwa
  w pracy, czy praca prowadzona poza repozytorium.
- **`gh run list` zwraca 75 przebiegów** — nie wiadomo, czy to pełna historia Actions,
  czy limit retencji; starsze porażki mogły zniknąć.

## Polecenia uruchomione w tej sesji

`gh pr list --state all --limit 100 --json number,title,state,createdAt,mergedAt,closedAt` ·
`gh issue list --state all --limit 100 --json number,title,state,labels,createdAt,closedAt` ·
`gh repo view --json name,owner,isPrivate,createdAt,pushedAt` ·
`gh run list --limit 200 --json conclusion,createdAt,displayTitle,headSha` ·
skrypt w Pythonie parsujący `context/map/.work/git-log.txt` i przypisujący pliki do
możliwości wg `capabilities.tsv` (commity, zmiany, udział `fix:`, commity z „poprawka/
korekta/wycofanie/revert", trend miesięczny, commity przekrojowe >3 możliwości, pliki wg
liczby dotknięć, pliki `unmapped`) ·
`grep -rnE 'TODO|FIXME|HACK|XXX|do usuni|tymczas' src/ supabase/ tests/ scripts/` ·
`grep -rnEi '^#{1,4}.*(open question|unknown|pytani|otwart|Parked|Backlog)' context/` ·
`find context/changes context/archive -type f` · `ls supabase/migrations/` ·
`grep -c '\[ \]' TODO.md` · `grep -rln 'DANE TESTOWE' supabase/ src/` ·
`ls tests/e2e/` · `find src -name '*.test.ts'` ·
odczyty nagłówków i wskazanych sekcji: `roadmap.md`, `lessons.md`, `test-plan.md`,
`deploy-plan.md`, `TODO.md`, `audits/observability/*.md`, wszystkie `*/change.md`,
`*/research.md` §Open Questions, `*/reviews/*.md`.
