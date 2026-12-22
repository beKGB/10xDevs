# Dowody: ludzie

`humans_in_window = 1` — **Krystian Jaworski**, 138 commitów liczonych (140 w oknie minus
dwa `mass`: `28fd5abe`, `f2b720a5`). Botów: 0. Autorów-agentów: 0 — wszystkie commity mają
człowieka jako autora. `evidence`

> **Linia bazowa, odnotowana raz, żeby nikt nie wziął jej za odkrycie.** Przy jednym
> autorze 100% własności każdej możliwości, „bus factor = 1" i dowolny wskaźnik
> koncentracji **nie są ustaleniem** — to definicja projektu jednoosobowego
> (`false-signals.md` reguła 6). W dalszej części raportu te liczby **się nie pojawiają**.
> Wartość leży gdzie indziej: w udziale agenta AI per możliwość, w rozkładzie w czasie
> i w tym, które możliwości nigdy nie dostały skupionej zmiany.

Filtry: wykluczone `.claude/**`, `public/**`, `dist/**`, pliki blokady oraz dwa commity
`mass`. Atrybucja per plik przez `capabilities.tsv` (wygrywa najdłuższy pasujący wzorzec).
Tylko nazwisko wyświetlane, bez adresów.

## Obszary

Wszystkie możliwości `high`/`medium` plus top-5 po liczbie zmian. Liczba zmian = plik×commit.

| możliwość | krytyczność | commity | zmiany | dni pracy |
|---|---|---|---|---|
| `zgloszenie-wyslanie` | high | 20 | 41 | 3 |
| `dostep-i-sesja` | high | 10 | 35 | 3 |
| `zgloszenie-potwierdzenie` | high | 6 | 9 | 3 |
| `prywatnosc-i-rls` | high | 8 | 12 | 3 |
| `panel-ksiedza` | medium | 15 | 21 | 4 |
| `obsluga-sprawy` | medium | 9 | 11 | 3 |
| `zgloszenie-status` | medium | 4 | 5 | **2** |
| `kanal-email` | medium | 5 | 8 | 3 |
| `obserwowalnosc` | medium | 3 | 7 | **1** |
| `dokumentacja-i-planowanie` | koszyk | 108 | 207 | 6 |
| `platforma-i-wdrozenie` | koszyk | 20 | 32 | 6 |
| `fundamenty-wspolne` | koszyk | 11 | 14 | 6 |

Top-5 po zmianach: `dokumentacja-i-planowanie` (207), `zgloszenie-wyslanie` (41),
`dostep-i-sesja` (35), `platforma-i-wdrozenie` (32), `panel-ksiedza` (21). `evidence`

Trzy koszyki i `platforma-i-wdrozenie` są jedynymi obszarami obecnymi we **wszystkich
sześciu** dniach pracy — to szkielet, przez który przechodzi każda zmiana. `evidence`

## Ludzie per możliwość

Jeden autor dla wszystkich czternastu możliwości, więc zamiast nazwisk podaję **grupy
tematyczne**, które ten autor prowadził — wyprowadzone z zakresów commitów
(`typ(zakres):`) i dotkniętych ścieżek. To jest to, o co da się zapytać konkretnie.

| możliwość | grupy tematyczne (zakresy zmian) | okres aktywny |
|---|---|---|
| `zgloszenie-wyslanie` | `db` (limit dzienny, czyszczenie), `submissions`, `roadmap`, `email-failure-visibility`, `polished-mobile-experience`, `observability-logging` | 12-17 → 12-22 |
| `zgloszenie-potwierdzenie` | `testing-critical-path-coverage` (kod błędny/wygasły/poprawny), `security`, `observability-logging` | 12-17 → 12-22 |
| `zgloszenie-status` | `polished-mobile-experience`, `observability-logging` | 12-17 → 12-22 |
| `panel-ksiedza` | `dashboard`, `priest-sorts-and-filters`, `priest-adds-handling-note`, `unconfirmed-stays-private`, `ui` | 12-16 → 12-22 |
| `obsluga-sprawy` | `priest-adds-handling-note` (notatka + migracja), `unconfirmed-stays-private` | 12-17 → 12-22 |
| `dostep-i-sesja` | `testing-critical-path-coverage` (`auth.setup.ts`, klient admin), `dashboard`, `observability-logging` (faza auth) | 12-17 → 12-22 |
| `kanal-email` | `email-failure-visibility`, `security`, `observability-logging` (faza 5 — usterka modułu e-mail) | 12-17 → 12-22 |
| `prywatnosc-i-rls` | `unconfirmed-stays-private` (polityki RLS, panel, endpoint), `db` (granty), `polished-mobile-experience` | 12-17 → 12-22 |
| `obserwowalnosc` | wyłącznie `observability-logging` (`logging.ts`, `http-errors.ts`, `500.astro`) | **tylko 12-22** |
| `strona-informacyjna` | `strona glowna`, `ui`, `polished-mobile-experience` | 12-16 → 12-22 |
| `platforma-i-wdrozenie` | `deploy` (Cloudflare), `ci` (lockfile na Linuksie), `deps`, `testing-critical-path-coverage` (Playwright w CI) | 09-21 → 12-22 |
| `fundamenty-wspolne` | `ui`, paleta i typy w `polished-mobile-experience`, `form-errors` w `observability-logging` | 09-21 → 12-22 |
| `dokumentacja-i-planowanie` | `roadmap`, `plan`, `research`, `archive`, `test-plan`, `lessons`, `audit`, `10x-cli` | 09-21 → 12-22 |

`evidence` (zakresy i ścieżki z `git-log.txt`), `inference` (nazwanie grup tematycznych).

## Koncentracja

Zespół jednoosobowy — **koncentracja jest linią bazową, nie ustaleniem**; język
„bus factor" nie ma tu zastosowania (`false-signals.md` reguła 6). Jedyna lista, która
przy jednym autorze niesie informację: **wszystkie czternaście możliwości dotknął
dokładnie jeden człowiek**, więc nie ma możliwości „dotkniętej tylko przez jedną osobę"
w sensie wyróżniającym. Pomijam. `evidence`

## Współautorstwo agenta

Trailer `Co-authored-by: Claude Opus 5 (1M context)` niesie **96 ze 140** commitów (69%).
Po podziale na rodzaj pracy różnica jest wyraźna:

- commity dotykające **kodu** (pliki poza `context/**` i `*.md`): **82%** (45/55)
- commity **wyłącznie prozowe/planistyczne**: **60%** (50/83) `evidence`

### Per możliwość

| możliwość | udział agenta | uwaga |
|---|---|---|
| `obserwowalnosc` | **100%** (3/3) | cała możliwość powstała w parze z agentem, w jednym dniu |
| `kanal-email` | **100%** (5/5) | |
| `zgloszenie-status` | **100%** (4/4) | |
| `strona-informacyjna` | **100%** (9/9) | |
| `panel-ksiedza` | 93% (14/15) | |
| `fundamenty-wspolne` | 91% (10/11) | |
| `zgloszenie-wyslanie` | 90% (18/20) | |
| `zgloszenie-potwierdzenie` | 83% (5/6) | |
| `obsluga-sprawy` | 78% (7/9) | |
| `prywatnosc-i-rls` | **75%** (6/8) | najniższy wśród możliwości `high` |
| `dostep-i-sesja` | **70%** (7/10) | |
| `platforma-i-wdrozenie` | **70%** (14/20) | |
| `dokumentacja-i-planowanie` | 60% (65/108) | proza i stemple `Progress` |
| `unmapped` | 45% (5/11) | pliki konfiguracyjne korzenia |

`evidence`

### Gdzie kod powstawał bez trailera agenta

Dziesięć commitów kodu nie ma trailera. **Trzy** to dzień scaffoldu (2026-09-21).
Pozostałe **siedem** to jeden spójny blok z 2026-12-22 i wszystkie należą do przepływu
testów E2E / poprawki wywołanej testem: `testing-critical-path-coverage` (2/16 z agentem),
`unconfirmed-stays-private` (**0/6**), `priest-adds-handling-note` (test). Dotyczy to nie
tylko plików testowych — w tym bloku są też migracja RLS
(`20261222110000_hide_unconfirmed_from_admin.sql`), `dashboard.astro`,
`api/submissions/handle.ts` i `submission-filters.ts`. `evidence`

**Interpretacja:** to najpewniej konwencja trailera w skillach `/10x-e2e-setup` i `/10x-e2e`
(nie dodają `Co-authored-by`), a nie zmiana sposobu pracy — bo blok jest ciągły w czasie,
ograniczony do dwóch zmian i obejmuje commity typu `test:` w 100% (0/4 z agentem),
podczas gdy `feat`, `fix`, `style`, `ci` i `docs` w tym samym tygodniu mają 89–100%.
`inference` — alternatywne wyjaśnienie (autor rzeczywiście pisał te testy i poprawki
ręcznie) jest zgodne z tymi samymi danymi i z samego gita nierozstrzygalne. `unknown`

### Rozkład w czasie

Koszyki miesięczne są tu mylące: historia to **jeden dzień we wrześniu i sześć dni
w grudniu**, z przerwą 2026-09-22 → 2026-12-14 bez ani jednego commita. Podaję więc
koszyki miesięczne zgodnie z kontraktem i od razu rozbicie dzienne. `evidence`

| miesiąc | commity | z agentem | typy |
|---|---|---|---|
| 2026-09 | 8 | **0 (0%)** | wyłącznie etykiety bez konwencji (`start`, `shape`, `prd`, `tech`, `health-check`, `infra-research`) |
| 2026-12 | 130 | 95 (73%) | `chore` 48, `docs` 33, `fix` 18, `feat` 17, `style` 5, `test` 4, `ci` 3 |

| dzień | commity | z agentem | commity kodu / z agentem |
|---|---|---|---|
| 2026-09-21 | 9 | 0% | 3 / 0% |
| 2026-12-15 | 5 | 100% | 2 / 100% |
| 2026-12-16 | 10 | 100% | 4 / 100% |
| 2026-12-17 | 24 | 100% | 17 / 100% |
| 2026-12-21 | 32 | 97% | 9 / 100% |
| 2026-12-22 | 60 | 43% | 20 / 65% |

Trzy ustalenia z tego rozkładu:

1. **Udział agenta skokowo rośnie, nie maleje.** 0% w dniu scaffoldu → 100% przez cztery
   kolejne dni pracy. Dzień 2026-09-21 to osobny reżim: commity bez konwencji, etykiety
   kroków kursu, zero kodu produktu. `evidence`
2. **Spadek 2026-12-22 do 43% jest mechaniczny, nie merytoryczny.** Z 29 commitów `chore`
   tego dnia tylko 5 ma trailer — to stemple przebiegu planu („zapis SHA fazy 1",
   „SHA fazy 4", „close out plan (epilogue)"), czyli księgowanie, nie decyzje
   (`false-signals.md` reguła 7: generowany, powtarzalny zapis to churn bez decyzji).
   Po odjęciu księgowania i bloku E2E dzień wygląda jak poprzednie: `feat` 6/7,
   `style` 5/5, `fix` 2/4. `evidence` + `inference` (nazwanie przyczyny)
3. **Charakter commitów zmienił się raz, nie stopniowo.** Wrzesień: brak konwencji.
   Grudzień: pełne Conventional Commits z zakresem równym nazwie katalogu zmiany
   w `context/changes/`. Typy, w których agent uczestniczy najczęściej, to `feat` (94%),
   `docs` (91%), `fix` (89%), `style` i `ci` (100%); najrzadziej `chore` (48%)
   i `test` (0%). `evidence`

## Świeżość wiedzy per możliwość

Zwykła „data ostatniego dotknięcia" nic tu nie rozróżnia: **każda możliwość była dotknięta
w ciągu 10 godzin przed HEAD**, bo ostatnia zmiana (`observability-logging`) przeszła
przez dziewięć możliwości naraz. Nie ma obszaru zapomnianego. `evidence`

Rozróżnia natomiast **ostatni _skupiony_ dotyk** — commit kodu obejmujący ≤3 możliwości,
czyli praca *o* tej możliwości, a nie przelotem. Przy jednym autorze to jest realny sygnał
pamięci. `evidence`

| możliwość | commity kodu | z tego skupione | ostatni skupiony dotyk |
|---|---|---|---|
| `platforma-i-wdrozenie` | 20 | 14 | 12-22 11:32 |
| `zgloszenie-wyslanie` | 20 | 11 | 12-22 15:06 |
| `panel-ksiedza` | 15 | 10 | 12-22 17:52 |
| `fundamenty-wspolne` | 11 | 6 | 12-22 19:36 |
| `strona-informacyjna` | 9 | 6 | 12-22 16:16 |
| `prywatnosc-i-rls` | 8 | 5 | 12-22 11:32 |
| `dostep-i-sesja` | 10 | 4 | 12-22 19:36 |
| `obsluga-sprawy` | 9 | 4 | 12-22 11:52 |
| `kanal-email` | 5 | **2** | 12-22 20:17 |
| `obserwowalnosc` | 2 | **0** | **nigdy** |
| `zgloszenie-potwierdzenie` | 6 | **0** | **nigdy** |
| `zgloszenie-status` | 4 | **0** | **nigdy** |

**Ustalenie:** trzy możliwości — `zgloszenie-potwierdzenie` (**high**), `zgloszenie-status`
(medium) i `obserwowalnosc` (medium) — **nigdy nie dostały skupionej zmiany kodu**. Każdy
ich commit kodu powstał przy okazji przekrojowego przejścia (`observability-logging`,
`polished-mobile-experience`, `security`, `testing-critical-path-coverage`).
`zgloszenie-status` ma tylko **2 dni pracy**, `obserwowalnosc` — **1**. `evidence`

To nie jest ryzyko w sensie `false-signals.md` (nic nie jest zepsute i nic nie zostało
porzucone) — to opis tego, gdzie pamięć autora jest najcieńsza, bo nigdy nie siedział
w tym obszarze dłużej niż jedno przejście. `inference`

## Implikacje

- **Przed zmianą w `zgloszenie-potwierdzenie` lub `zgloszenie-status`:** nie licz, że
  autor pamięta szczegóły — nie było tu dedykowanej pracy. Czytaj zamiast tego
  `tests/e2e/confirmation.spec.ts` (jedyne miejsce, gdzie semantyka kodu potwierdzającego
  — błędny / wygasły / poprawny — jest zapisana wprost) i commit `d47746bd`.
- **Przed zmianą w `prywatnosc-i-rls` lub `obsluga-sprawy`:** czytaj blok
  `unconfirmed-stays-private` z 2026-12-22 (`7a8b1e12` → `878175bf` → `c6157a20`).
  To jedyna sekwencja, w której polityka RLS, panel i endpoint zmieniły się razem,
  i jedyna zmiana kodu produktu **w całości bez trailera agenta**.
- **Przed zmianą w `obserwowalnosc`:** cała możliwość to pięciofazowa zmiana
  `observability-logging` z jednego popołudnia. Czytaj `plan.md` tej zmiany i `lessons.md`
  (wpis L-04 powstał w fazie 5) — tam jest uzasadnienie, którego nie ma w kodzie.
- **Przed zmianą w `platforma-i-wdrozenie`:** to jedyny obszar z własną historią prób
  (`deploy`, `ci`, lockfile na Linuksie) rozłożoną na cztery dni. Wysoki udział commitów
  `fix` jest tu normalny dla tego rodzaju pracy (`false-signals.md` reguła 5) — nie traktuj
  go jako sygnału usterki.
- **Dla planującego pracę z agentem:** 82% kodu w tym repozytorium powstało w parze
  z agentem i udział rośnie. Jedyny obszar systematycznie pisany bez trailera to testy E2E
  — zanim wyciągniesz z tego wniosek, sprawdź konwencję trailera w `/10x-e2e`.

## Niewiadome

- `unknown` — **czy brak trailera w bloku E2E oznacza pracę ręczną, czy tylko inną
  konwencję skilla.** Z gita nierozstrzygalne. Rozstrzyga lektura
  `.claude/skills/10x-e2e*/` (wykluczone z tego skanu jako wendorowane) albo pytanie autora.
- `unknown` — **formalna własność.** Brak `CODEOWNERS`, brak `.mailmap`, brak zespołu.
  Projekt kursowy jednej osoby; „kogo zapytać" ma tu dokładnie jedną odpowiedź.
- `unknown` — **czy autor nadal pracuje nad projektem.** HEAD ma dziś 0 godzin, więc
  pytanie jest w tej chwili bezprzedmiotowe, ale okno obserwacji to osiem dni pracy.
- `unknown` — **przegląd kodu.** Brak commitów scalających i brak drugiego autora
  oznacza, że z historii gita nie da się stwierdzić, czy cokolwiek było recenzowane.
  Sygnał z PR-ów należy do dowodów o dyskusji, nie do tych.
- `unknown` — **1 commit nie dotknął żadnej możliwości** po filtrze szumu (dotykał
  wyłącznie plików wykluczonych).

## Uruchomione polecenia

1. `awk -F'\t' '/^@/{print $2"|"$3}' context/map/.work/git-log.txt | sort | uniq -c` — autorzy i identyczności
2. `awk -F'\t' '/^@/{print ($6==""?"(brak)":$6)}' … | sort | uniq -c` — trailery `Co-authored-by`
3. `awk -F'\t' '/^@/{d=substr($4,1,10); …}' …` — rozkład dzienny i miesięczny, typy commitów
4. `node scratchpad/people.mjs` — atrybucja plik→możliwość przez `capabilities.tsv`, commity/zmiany/udział agenta/typy per możliwość, koszyki miesięczne, rozpiętość commitów
5. `node scratchpad/code.mjs` — podział commity kodu vs. proza, udział agenta per dzień, lista commitów kodu bez trailera
6. `node scratchpad/fresh.mjs` — dni pracy, ostatni dotyk i ostatni dotyk kodu per możliwość
7. `node scratchpad/focus.mjs` — skupione commity (≤3 możliwości) i mapa zakresów zmian → możliwości

Wejścia: `context/map/.work/git-log.txt` (140 commitów), `context/map/.work/capabilities.tsv`,
`context/map/.work/scan-contract.md`. Żaden plik źródłowy nie był czytany.
