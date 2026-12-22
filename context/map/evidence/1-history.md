# Dowody: historia

**Okno:** 2026-09-21..2026-12-22 (HEAD `bb5eafb`) — CAŁA historia repozytorium.
**Koszyki trendu:** miesięczne (zgodnie z kontraktem).
**Commity w oknie:** 140 · **policzone:** 138 · **merge:** 0.
**Wykluczone commity (mass):** `28fd5abe` (sync skilli, 69 plików), `f2b720a5` (bootstrapper, 64 pliki).
**Wykluczone ścieżki:** `.claude/**`, `package-lock.json`, `skills-lock.json`, `public/**`, `dist/**`.
**Boty:** 0. **Commity autorstwa agenta:** 0 — ale **95/138 (69%)** niesie trailer `Co-authored-by` agenta AI.
**Autorzy-ludzie w oknie: 1** — każda statystyka koncentracji to LINIA BAZOWA, nie ustalenie (`false-signals.md` #6).

Zmian plikowych po filtrze szumu: **424** (z tego 207 to proza/planowanie, 217 to kod i konfiguracja).

---

## Aktywność na możliwość

Reguły liczenia z kontraktu: *zmiany* per plik, *commity* raz na możliwość, przypisanie przez
`capabilities.tsv` (globy, potem najdłuższy prefiks pełnosegmentowy). Zmiany nazw (`context/changes/` →
`context/archive/`, 28 wpisów `R`) złożone do ścieżki docelowej — oba katalogi należą do tej samej możliwości.

| możliwość | zmiany | udział całości | udział kodu* | commity | commity z agentem |
|---|---:|---:|---:|---:|---:|
| `dokumentacja-i-planowanie` | 207 | 48,8% | — | 108 | 65 (60%) |
| `zgloszenie-wyslanie` | 41 | 9,7% | 18,9% | 20 | 18 (90%) |
| `dostep-i-sesja` | 35 | 8,3% | 16,1% | 10 | 7 (70%) |
| `platforma-i-wdrozenie` | 32 | 7,5% | 14,7% | 20 | 14 (70%) |
| `panel-ksiedza` | 21 | 5,0% | 9,7% | 15 | 14 (93%) |
| `fundamenty-wspolne` | 14 | 3,3% | 6,5% | 11 | 10 (91%) |
| **`unmapped`** | **13** | **3,1%** | **6,0%** | 11 | 5 (45%) |
| `prywatnosc-i-rls` | 12 | 2,8% | 5,5% | 8 | 6 (75%) |
| `obsluga-sprawy` | 11 | 2,6% | 5,1% | 9 | 7 (78%) |
| `zgloszenie-potwierdzenie` | 9 | 2,1% | 4,1% | 6 | 5 (83%) |
| `strona-informacyjna` | 9 | 2,1% | 4,1% | 9 | 9 (100%) |
| `kanal-email` | 8 | 1,9% | 3,7% | 5 | 5 (100%) |
| `obserwowalnosc` | 7 | 1,7% | 3,2% | 3 | 3 (100%) |
| `zgloszenie-status` | 5 | 1,2% | 2,3% | 4 | 4 (100%) |

\* udział po odjęciu koszyka `dokumentacja-i-planowanie` (217 zmian) — patrz „Sygnały mechaniczne".

**`unmapped` — 13 zmian, 9 plików** (`evidence`): `.env.example` (3), `.gitignore` (3),
`.editorconfig`, `.gitattributes`, `.10x-cli.json`, `CLAUDE.md.scaffold` (skasowany) oraz **trzy
migracje spoza footprintu**: `20261221130000_handling_note.sql`,
`20261217140000_delete_verification_submissions.sql`, `20261217113000_seed_first_parish_admin.sql`.
To luka footprintu, nie szum — pierwsza należy merytorycznie do `obsluga-sprawy`, trzecia do
`dostep-i-sesja` (`inference`).

## Najczęściej dotykane pliki w czołowych możliwościach

| możliwość | plik | dotknięć | stan w HEAD |
|---|---|---:|---|
| `dokumentacja-i-planowanie` | `context/foundation/roadmap.md` | 26 | żyje |
| | `CLAUDE.md` | 19 | żyje |
| | `context/changes/testing-critical-path-coverage/plan.md` | 15 | **przeniesiony** → `context/archive/2026-12-21-…/plan.md` |
| | `context/changes/observability-logging/plan.md` | 12 | żyje |
| | `context/deployment/deploy-plan.md` | 9 | żyje |
| `zgloszenie-wyslanie` | `src/pages/api/submissions.ts` | 7 | żyje |
| | `src/pages/zgloszenie.astro` | 5 | żyje |
| | `src/pages/zgloszenie/wyslane.astro` | 5 | żyje |
| | `src/pages/zgloszenie/odrzucone.astro` | 4 | żyje |
| `dostep-i-sesja` | `src/middleware.ts`, `api/auth/reset-password.ts`, `api/auth/forgot-password.ts`, `auth/{forgot-password,reset-password,signin}.astro` | po 3 | żyją |
| `platforma-i-wdrozenie` | `package.json` | 7 | żyje |
| | `.github/workflows/ci.yml` | 7 | żyje |
| | `eslint.config.js`, `vitest.config.ts` | po 3 | żyją |
| `panel-ksiedza` | `src/pages/dashboard.astro` | **14** | żyje |
| | `src/lib/submission-filters.ts` | 3 | żyje |
| `obsluga-sprawy` | `src/pages/api/submissions/handle.ts` | 7 | żyje |
| `strona-informacyjna` | `src/components/Welcome.astro` | 9 | żyje |
| `fundamenty-wspolne` | `src/lib/form-errors.ts`, `src/types.ts`, `src/layouts/Layout.astro` | po 3 | żyją |

**Najgorętszy pojedynczy plik produkcyjny: `src/pages/dashboard.astro` — 14 dotknięć** (`evidence`),
więcej niż cały `kanal-email`, `obserwowalnosc` i `zgloszenie-status` razem wzięte.

## Trend

Koszyki miesięczne są **zdegenerowane**: w oknie są tylko dwa niepuste miesiące, a commity leżą
w sześciu dniach. Podaję wymagany koszyk miesięczny i, jako kontekst, rozkład dzienny — bez niego
etykieta trendu byłaby zmyślona.

| możliwość | 2026-09 | 2026-12 | etykieta |
|---|---:|---:|---|
| `dokumentacja-i-planowanie` | 8 | 100 | rosnący |
| `zgloszenie-wyslanie` | 0 | 20 | rosnący |
| `platforma-i-wdrozenie` | 2 | 18 | stały (obecny w obu) |
| `panel-ksiedza` | 0 | 15 | rosnący |
| `fundamenty-wspolne` | 1 | 10 | stały |
| `dostep-i-sesja` | 0 | 10 | rosnący (skok na końcu) |
| pozostałe (8) | 0–2 | 3–9 | rosnące |

Rozkład dzienny commitów (`evidence`): 09-21 → **8**; przerwa ~12 tygodni; 12-15 → 5, 12-16 → 10,
12-17 → 24, 12-21 → 32, 12-22 → **59**.

| możliwość | 09-21 | 12-15 | 12-16 | 12-17 | 12-21 | 12-22 |
|---|---:|---:|---:|---:|---:|---:|
| `dokumentacja-i-planowanie` | 8 | 4 | 6 | 11 | 28 | 51 |
| `zgloszenie-wyslanie` | 0 | 0 | 0 | 9 | 5 | 6 |
| `platforma-i-wdrozenie` | 2 | 1 | 3 | 7 | 2 | 5 |
| `panel-ksiedza` | 0 | 0 | 1 | 3 | 6 | 5 |
| `dostep-i-sesja` | 0 | 0 | 0 | 1 | 1 | **8** |
| `strona-informacyjna` | 0 | 0 | 1 | 1 | 0 | **7** |
| `prywatnosc-i-rls` | 0 | 0 | 0 | 3 | 1 | 4 |
| `obserwowalnosc` | 0 | 0 | 0 | 0 | 0 | **3** |

**Ustalenie (`evidence`):** to nie jest projekt o stałym tempie, tylko **jedna krótka kampania
budowy** — 94% commitów powstało w pięciu dniach grudnia, po trzymiesięcznej przerwie od scaffoldu.
Każda etykieta „rosnący" to po prostu „nie istniało wcześniej".

**Kampanie widoczne w tematach commitów** (zakresy Conventional Commits, `evidence`):

| dzień | kampania (zakres) | commity | możliwości |
|---|---|---:|---|
| 12-16 | `docs(deploy)` + `fix(ci)` | 7 | `platforma-i-wdrozenie` |
| 12-17 | `docs(roadmap)`, `chore(db)`, `fix(deps)`, `ci(deploy)` | 12 | `platforma-i-wdrozenie`, `zgloszenie-wyslanie`, `prywatnosc-i-rls` |
| 12-21 | `feat(priest-adds-handling-note)`, `fix(security)` ×2, `fix(dashboard)` ×2 | 9 | `obsluga-sprawy`, `panel-ksiedza`, `fundamenty-wspolne` |
| 12-22 | `*(testing-critical-path-coverage)` | 15 | `platforma-i-wdrozenie`, `zgloszenie-potwierdzenie`, `dostep-i-sesja` |
| 12-22 | `*(observability-logging)` (5 faz) | 12 | `obserwowalnosc`, `kanal-email`, `dostep-i-sesja` |
| 12-22 | `*(unconfirmed-stays-private)` | 6 | `prywatnosc-i-rls`, `panel-ksiedza`, `obsluga-sprawy` |
| 12-22 | `style(strona glowna)` + `*(polished-mobile-experience)` | 6 | `strona-informacyjna`, `fundamenty-wspolne` |
| 12-22 | `chore(archive)` | 6 | `dokumentacja-i-planowanie` (mechaniczne) |

Skok `dostep-i-sesja` 12-22 (8 z 10 commitów) nie jest kampanią własną — to **efekt uboczny**
dwóch kampanii: `observability-logging` (faza 4 dodała logi do `api/auth/*` i `middleware.ts`) oraz
`testing-critical-path-coverage` (projekt `auth.setup.ts`, `supabase-admin.ts`). `evidence`.

## Presja poprawek

**Heurystyka (jawnie):** commit liczy się jako poprawka, gdy temat zaczyna się typem Conventional
Commits `fix(` / `revert(` albo zawiera słowo `fix|bug|hotfix|revert|regression|broken|incident|usterka|naprawa`.
Odrzuciłem szerszy wariant ze słowem `popraw*`, bo dawał fałszywe trafienia na
`…kod bledny, wygasly i poprawny` i `test chroniacy poprawke` (to testy, nie poprawki) — różnica
20 vs 18 commitów. Brak odwołań do zgłoszeń z etykietą „bug" (repo bez issues).

**18 commitów-poprawek na 138 (13%).** Commit przekrojowy = dotykający >3 możliwości.

| możliwość | poprawki/commity | udział | przekrojowe (>3) |
|---|---:|---:|---:|
| `kanal-email` | 2/5 | 40% | 0 |
| `prywatnosc-i-rls` | 3/8 | 38% | 0 |
| `fundamenty-wspolne` | 4/11 | 36% | 1 |
| `panel-ksiedza` | 5/15 | 33% | 2 |
| `zgloszenie-wyslanie` | 5/20 | 25% | 2 |
| `platforma-i-wdrozenie` | 5/20 | 25% | 1 |
| `obsluga-sprawy` | 2/9 | 22% | 1 |
| `zgloszenie-potwierdzenie` | 1/6 | 17% | 1 |
| `strona-informacyjna` | 1/9 | 11% | 0 |
| `dostep-i-sesja` | 1/10 | 10% | 1 |
| `dokumentacja-i-planowanie` | 9/108 | 8% | 1 |
| `obserwowalnosc`, `zgloszenie-status`, `unmapped` | 0 | 0% | 0 |

**Wycofania: 0 prawdziwych** (`evidence`). Trzy tematy brzmią jak wycofanie i żaden nim nie jest:
`51668936` i `133cb885` (`docs(…): wycofanie S-03/F-03 bez implementacji`) to **decyzje zakresowe
zapisane w dokumencie** — zero plików kodu; `55c84ed9` (`fix(deps): restore the two lockfile
entries`) to naprawa, nie `git revert`. W repo nie ma ani jednego commitu `git revert`.

**Po zastosowaniu reguły #5 (iteracja zamiast defektu)** — przeczytane tematy:

- `platforma-i-wdrozenie` 25%: cztery z pięciu to `fix(ci)` / `fix(deps)` wokół **jednego problemu** —
  blokada npm zależna od systemu operacyjnego (`bbbdd937`, `0277c3f0`, `55c84ed9`, `86bd79e6`,
  `4116e6ca`). To zielenienie pipeline'u metodą prób, **sygnał mechaniczny**, nie zepsuta możliwość.
- `fundamenty-wspolne` 36% i `panel-ksiedza` 33%: `fix(ui)`, `fix(dashboard): ciemny motyw`,
  `fix(dashboard): lamanie dlugich ciagow` to **szlif UI** — mechaniczne. Ale `fix(security)` ×2
  (`8260a842`, `6e613190`) to **prawdziwe defekty bezpieczeństwa**: komunikat awarii zdradzał
  dostawcę bazy, a adres URL niósł gotowy tekst błędu. Trafiły w 3 i 6 możliwości.
- `prywatnosc-i-rls` 38% przy 8 commitach: trzy poprawki, wszystkie **merytoryczne** —
  `6e6f18af` (brak grantów dla ról PostgREST), `8733d0c3` (zalogowany użytkownik nie mógł złożyć
  zgłoszenia), `7a8b1e12` (polityki przepuszczały niepotwierdzone). Trzy razy poprawiana ta sama
  bariera prywatności. Mała próbka, ale **żadnej z nich reguła #5 nie tłumaczy**.
- `kanal-email` 40% to 2 z 5 — przy pięciu commitach to szum statystyczny, nie ranking.

**Po zastosowaniu reguły #12 (rozlew z jednego dużego commitu):** `6e613190` (`fix(security)`,
6 możliwości) dotyczy **jednej** sprawy — przeniesienia tekstu błędu z URL do kodu —
i sam odpowiada za „przekrojową" poprawkę w `dostep-i-sesja`, `zgloszenie-potwierdzenie` i
`obsluga-sprawy`. Bez niego te trzy mają odpowiednio 0/10, 0/6 i 1/9. Przypisuję go do
`fundamenty-wspolne` (`src/lib/form-errors.ts`), reszta to rozlew.

## Współzmiana między możliwościami

Reguła kontraktu: pomijam commity dotykające >połowy możliwości (7 z 14) — takich nie ma.
Confidence = wspólne ÷ commity mniej aktywnej strony. Podaję obraz **po odjęciu koszyka
`dokumentacja-i-planowanie`** — jego pary są mechaniczne (reguła #8: każda zmiana w tym repo
dopisuje wiersz do `plan.md`, więc proza paruje się ze wszystkim).

| para | support | confidence | odczyt |
|---|---:|---:|---|
| `obsluga-sprawy` + `panel-ksiedza` | 7 | **78%** | `evidence` — realne sprzężenie: notatka zamykająca sprawę jest renderowana i zapisywana z tego samego widoku |
| `zgloszenie-potwierdzenie` + `zgloszenie-wyslanie` | 4 | **80%** | `evidence` — jeden przepływ: wysyłka tworzy kod, potwierdzenie go konsumuje |
| `obsluga-sprawy` + `zgloszenie-status` | 3 | 100% | `inference` — `zgloszenie-status` ma tylko 3 commity; 100% przy n=3 nie jest ustaleniem |
| `zgloszenie-status` + `zgloszenie-wyslanie` | 3 | 100% | j.w., ta sama mała próbka |
| `obsluga-sprawy` + `zgloszenie-potwierdzenie` | 3 | 60% | `inference` — wspólna tabela `submissions` |
| `kanal-email` + `platforma-i-wdrozenie` | 3 | 60% | `inference` — klucze Brevo wchodzą przez konfigurację/CI |
| `fundamenty-wspolne` + `panel-ksiedza` | 5 | 50% | `evidence` — kampania szlifu UI |
| `dostep-i-sesja` + `panel-ksiedza` | 4 | 44% | `evidence` — panel jest jedyną trasą chronioną |
| `dostep-i-sesja` + `platforma-i-wdrozenie` | 4 | 44% | `evidence` — projekt `setup` Playwrighta + `storageState` |
| `obsluga-sprawy` + `zgloszenie-wyslanie` | 4 | 44% | `evidence` |
| `prywatnosc-i-rls` + `zgloszenie-wyslanie` | 3 | 43% | `evidence` — RLS wpisu |
| `platforma-i-wdrozenie` + `zgloszenie-wyslanie` | 6 | 32% | `evidence` — testy E2E ścieżki wysyłki |

Dla porównania pary z koszykiem prozy (mechaniczne, nie rankować): `dokumentacja-i-planowanie` +
`platforma-i-wdrozenie` sup=12/conf=60%, + `unmapped` sup=9/conf=82%, + `panel-ksiedza` sup=7/conf=50%.

## Pliki-huby i ich świeżość

Hub = plik współzmieniający się z możliwościami innymi niż własna; liczone tylko partnerstwa
widziane w ≥2 commitach. Świeżość sprawdzona `git cat-file -e HEAD:<ścieżka>` dla każdego.

| plik | własna możliwość | partnerów | dotknięć | stan HEAD | co to jest |
|---|---|---:|---:|---|---|
| `src/pages/api/submissions.ts` | `zgloszenie-wyslanie` | **9** | 7 | żyje | endpoint zapisu — **prawdziwy hub domenowy**, dotyka walidacji, e-maila, RLS, logowania |
| `src/pages/dashboard.astro` | `panel-ksiedza` | **8** | 14 | żyje | jedna strona = lista + filtry + obsługa + notatka; `inference`: przypadkowa architektura, nie wspólny kontrakt |
| `src/pages/api/submissions/handle.ts` | `obsluga-sprawy` | 7 | 7 | żyje | endpoint zamknięcia sprawy |
| `context/foundation/roadmap.md` | `dokumentacja-i-planowanie` | 6 | 26 | żyje | **mechaniczny** (reguła #8) — rejestr wycinków, nie kod |
| `src/pages/zgloszenie/status/[token].astro` | `zgloszenie-status` | 5 | 4 | żyje | prywatny link statusu |
| `package.json` | `platforma-i-wdrozenie` | 5 | 7 | żyje | **mechaniczny** (reguła #2) — manifest; każda nowa zależność go dotyka |
| `CLAUDE.md` | `dokumentacja-i-planowanie` | 4 | 19 | żyje | **mechaniczny** — reguły dla agenta |
| `src/types.ts` | `fundamenty-wspolne` | 3 | 3 | żyje | wspólne DTO — **sprzężenie tanie** (reguła #2): typ łamiący się zatrzymuje `tsc` |
| `src/pages/auth/{signin,forgot-password,reset-password}.astro` + `api/auth/{forgot,reset}-password.ts` | `dostep-i-sesja` | po 4 | po 3 | żyją | **jeden klaster, jedna kampania** (reguła #4): wszystkie pięć zmieniły się razem w `fix(security)` i w fazie 4 `observability-logging` — to nie pięć hubów, tylko jeden |
| `context/changes/testing-critical-path-coverage/plan.md` | `dokumentacja-i-planowanie` | 4 | 15 | **brak w HEAD** | zarchiwizowany → `context/archive/2026-12-21-testing-critical-path-coverage/plan.md` (reguła #11) |

**Pliki skasowane w oknie (reguła #11):** `.github/workflows/lockfile-linux.yml` (usunięty
`bbbdd937`, tymczasowy workflow do diagnozy blokady npm) i `CLAUDE.md.scaffold` (usunięty
`c5b40c9e` w dniu scaffoldu). Obie historie są zamknięte, nie opisują dzisiejszego repo.

**Czego współzmiana nie pokazuje — pary, które powinny się zmieniać razem, a się nie zmieniają**
(`unknown`, do sprawdzenia przez agenta struktury):

- `src/types.ts` ↔ `supabase/migrations/*` — zaledwie 3 dotknięcia `types.ts` przy 15+ migracjach.
  Jeśli typy są pisane ręcznie, a nie generowane z bazy, dryf jest niewidoczny w historii.
- `src/pages/api/submissions.ts` ↔ `tests/e2e/submission-*.spec.ts` — endpoint 7 dotknięć,
  testy po 2. Nie wiem, czy testy nadążają.
- `kanal-email` ↔ `zgloszenie-potwierdzenie` — **sup=0**. Potwierdzenie bez wysłanego kodu nie
  działa, a mimo to te dwie możliwości nigdy nie zmieniły się w jednym commicie. To martwy punkt,
  **nie** dowód braku zależności.
- `prywatnosc-i-rls` ↔ `panel-ksiedza` — sup=1. Panel czyta dane chronione przez RLS; jedna
  wspólna zmiana (`878175bf`) to mało jak na tę zależność.

## Sygnały mechaniczne

| sygnał | surowa liczba | reguła | dlaczego zdegradowany |
|---|---|---|---|
| `dokumentacja-i-planowanie` = 48,8% objętości, 108/138 commitów | 207 zmian | #8 | To proza o możliwościach, nie aktywność kodu. **78 commitów (57%) nie dotyka ani jednego pliku kodu**, z czego 50 to commity jednoplikowe, a 11 to czysta księgowość `chore(…): SHA fazy N`. Nie rankować jako gorącego obszaru — przypisać dyskusję do omawianych możliwości. |
| Jeden autor niesie 100% | 138/138 | #6 | `humans_in_window = 1`. Linia bazowa, nie ryzyko. Bus factor nie jest w tym repo mierzalny. |
| 69% commitów z trailerem agenta AI | 95/138 | #7 | Aktywność, nie ludzie. Odnotowane jako cecha repo; nie wchodzi do rankingu własności. |
| `fix(ci)` / `fix(deps)` — 80% poprawek platformy | 4/5 | #5 | Zielenienie pipeline'u metodą prób wokół jednego problemu blokady npm. Tak się tę pracę robi. |
| `fix(ui)`, `fix(dashboard)` — szlif wizualny | 3 | #5 | Iteracja UI, nie defekt możliwości. |
| „Wycofania" S-03 i F-03 | 2 commity | #8 + #12 | Decyzje zakresowe w dokumencie, zero plików kodu. Nie są wycofaniami. |
| `6e613190` dotyka 6 możliwości | 1 commit | #12 | Jedna sprawa (tekst błędu w URL), rozlana na 6 liczników poprawek. Przypisana do `fundamenty-wspolne`. |
| `package.json`, `CLAUDE.md`, `roadmap.md` jako huby | 5/4/6 partnerów | #2, #8 | Fan-in z projektu: manifest, reguły agenta, rejestr wycinków. Tanie sprzężenie, zatrzymywane przez build albo w ogóle nie będące kodem. |
| Pięć plików `auth/*` jako pięć hubów | 5× 4 partnerów | #4 | Jedna wspólna przyczyna — dwie kampanie przeszły przez cały klaster naraz. Liczyć raz. |
| 100% confidence przy `zgloszenie-status` | n=3 | — | Nie ranking, tylko mała próbka. Oznaczone `inference`. |

## Niewiadome

1. **Koszyk miesięczny nie niesie informacji** (`evidence`): dwa niepuste miesiące, 94% pracy
   w 5 dniach. Nie da się odróżnić „stałego" od „rosnącego" — każda etykieta trendu w tym raporcie
   jest słaba. Ponowne skanowanie za kilka tygodni da pierwszy prawdziwy trend.
2. **Czy `prywatnosc-i-rls` jest naprawdę kruche?** (`unknown`) Trzy merytoryczne poprawki na
   8 commitów to najwyższy niemechaniczny udział w repo, ale n=8. Historia podnosi flagę;
   potwierdzenia musi dostarczyć agent struktury (złożoność polityk) albo dyskusji.
3. **`kanal-email` + `zgloszenie-potwierdzenie`: współzmiana = 0** (`unknown`). Zależność
   oczywista z PRD, niewidoczna w historii. Nie wiem, czy to dobra izolacja, czy martwy punkt.
4. **Trzy migracje poza footprintem** (`evidence`, luka): `handling_note`,
   `delete_verification_submissions`, `seed_first_parish_admin` wpadły do `unmapped`.
   `capabilities.tsv` wymaga uzupełnienia; do tego czasu `obsluga-sprawy` i `dostep-i-sesja`
   są lekko niedoszacowane.
5. **Brak odwołań do zgłoszeń/PR** (`unknown`): repo nie ma issues ani PR-ów w historii commitów,
   więc heurystyka poprawek opiera się wyłącznie na tematach. Agent dyskusji musi sprawdzić, czy
   `gh` widzi cokolwiek poza samymi commitami.
6. **Czy testy nadążają za kodem?** (`unknown`) `api/submissions.ts` ma 7 dotknięć, jego testy E2E
   po 2. Historia nie mówi, czy to dobre pokrycie, czy dryf.

## Pokrycie i pewność

- **Pokrycie przypisania: 96,9%** zmian plikowych (411/424); `unmapped` = 13 zmian / 9 plików,
  wyszczególnione wyżej.
- **Pewność wysoka** dla aktywności, plików szczytowych, listy poprawek i świeżości — wszystko
  policzone w tej sesji z jednego logu i zweryfikowane `cat-file`.
- **Pewność niska** dla trendu (koszyk zdegenerowany) i dla confidence współzmiany przy
  możliwościach z n < 6 (`zgloszenie-status`, `obserwowalnosc`, `kanal-email`,
  `zgloszenie-potwierdzenie`).

## Uruchomione polecenia

- `git -c core.quotepath=off cat-file -e HEAD:<ścieżka>` — 27 plików, kontrola świeżości
- `awk -F'\t' '/^@/{...}' context/map/.work/git-log.txt` — rozkład dat, tematy, zakresy Conventional Commits
- `grep -E '^(R|D)' context/map/.work/git-log.txt` oraz `grep -Ei 'revert|wycof|restore'` — zmiany nazw, kasowania, kandydaci na wycofania
- skrypt Python nad `context/map/.work/git-log.txt` (w katalogu tymczasowym sesji) — parsowanie logu, przypisanie przez `capabilities.tsv`, zmiany, commity, trend miesięczny i dzienny, presja poprawek, współzmiana, pliki-huby

Surowe dane: `context/map/.work/git-log.txt`, `context/map/.work/capabilities.tsv`,
`context/map/.work/excluded-commits.txt`.
