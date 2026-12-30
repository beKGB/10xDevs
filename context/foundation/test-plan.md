# Test Plan

> Phased test rollout for this project. Strategy is frozen at the top
> (§1–§5); cookbook patterns at the bottom (§6) fill in as phases ship.
> Read before writing any new test.
>
> Refresh: re-run `/10x-test-plan --refresh` when stale (see §8).
>
> Last updated: 2026-12-22

## 1. Strategy

Testy w tym projekcie podlegają trzem regułom, od których nie ma odstępstw:

1. **Koszt × sygnał.** Wygrywa najtańszy test dający rzeczywisty sygnał dla
   danego ryzyka. Nie awansuj do e2e dlatego, że e2e „wydaje się
   bezpieczniejsze". Nie nakładaj modelu wizji na deterministyczny diff,
   który już wykrywa regresję.
2. **Obawy użytkownika są dowodem pierwszej kategorii.** Ryzyko zakotwiczone
   w „zespół obawia się X, a awaria ujawniłaby się gdzieś w `<obszar>`" waży
   tyle samo co linia PRD czy dane hot-spotów.
3. **Ryzyka to scenariusze, nie lokalizacje w kodzie.** Ten plan dokumentuje,
   *co może zawieść* i *dlaczego uważamy to za prawdopodobne* — na podstawie
   dokumentów, wywiadu i *sygnału* z bazy kodu (zmienność, struktura, profil
   testów). NIE twierdzi, że wie, która linia odpowiada za awarię. Tę wiedzę
   wytwarza `/10x-research` podczas każdego etapu wdrożenia. Jeśli plan i
   badanie różnią się co do tego, gdzie mieszka awaria, prawdą jest badanie.

Zakres hot-spotów użyty do ważenia prawdopodobieństwa: `src`,
`supabase/migrations`, `scripts`.

## 2. Risk Map

Najpoważniejsze scenariusze awarii, przed którymi ten projekt musi się
bronić, uporządkowane wg ryzyka = wpływ × prawdopodobieństwo. Ryzyka są
scenariuszami awarii w kategoriach użytkownika/biznesu, nie nazwami testów.
Kolumna Źródło cytuje *dowód, który wyniósł to ryzyko na wierzch* — nigdy
konkretnego pliku jako „miejsca, gdzie mieszka awaria" (to zadanie badania,
zob. §1 zasada #3).

| # | Ryzyko (scenariusz awarii) | Wpływ | Prawdop. | Źródło (dowód — nie kotwica) |
|---|---|---|---|---|
| 1 | Parafianin wypełnia formularz poprawnie i dostaje komunikat o błędzie — legalna ścieżka wysyłki umiera po zmianie reguł dostępu w bazie | High | High | hot-spot dir `supabase/migrations/` (20 commits/30d); incydent produkcyjny udokumentowany w historii repo |
| 2 | Zgłoszenie trafia do systemu bez poprawnego kodu weryfikacyjnego albo kod działa po wygaśnięciu | High | Medium | PRD l.48 (AC US-01), PRD l.91 (NFR); hot-spot dir `src/pages/` (47 commits/30d) |
| 3 | Panel księdza otwiera się dla kogoś, kto księdzem nie jest — niezalogowanego albo zalogowanego na zwykłe konto | High | Medium | PRD l.107–110 (Access Control), FR-007, FR-008; hot-spot dirs `src/pages/` (47), `supabase/migrations/` (20) |
| 4 | Treść prywatnej sprawy wychodzi poza księdza — przez stronę statusu, komunikat błędu, log albo e-mail | High | Medium | PRD l.92 (Guardrails, „na żadnym etapie procesu"), PRD l.73 (FR-006 Socratic); hot-spot dirs `src/pages/` (47), `src/lib/` (17) |
| 5 | Limit 3 zgłoszeń na dobę albo throttle powiadomień „pilne" nie trzyma — zalew zgłoszeń lub e-maili | Medium | Medium | PRD l.70–71 (FR-005), PRD l.101 (Business Logic); roadmap: `S-03` jest następnym wycinkiem |
| 6 | Decyzja o wulgaryzmach błędna w którąkolwiek stronę — obraźliwe przechodzi albo niewinne zostaje odrzucone | Medium | Low | PRD l.97, l.103 (Business Logic); hot-spot dir `src/pages/` (47) |

Ryzyka #1 i #3 są scenariuszami nadużycia/dostępu wymaganymi przez soczewkę
bezpieczeństwa: produkt ma uwierzytelnianie i przyjmuje dowolne dane
wejściowe od anonimowych użytkowników. Ryzyko #5 pokrywa nadużycie zasobów.

Świadomie **nie** ujęto jako ryzyka: „CI przepuszcza build, który nie wstaje
na produkcji" (wywiad P2, `lessons.md` L-01). Ból jest realny, ale bramka już
istnieje — job `ci` wykonuje `npm ci` na ubuntu przy każdym pushu, czyli
dokładnie ten test, który złapał tamtą awarię. Zob. §5.

### Risk Response Guidance

| Ryzyko | Co dowiedzie ochrony | Należy zakwestionować | Kontekst do ugruntowania przez `/10x-research` | Prawdopodobnie najtańsza warstwa | Antywzorzec do uniknięcia |
|---|---|---|---|---|---|
| #1 | Pełna ścieżka wysyłki kończy się sukcesem dla **obu** ról — anonimowej i zalogowanej | „działa u mnie w przeglądarce" ≠ „działa dla roli, której nie sprawdziłem" | punkt wejścia zapisu, rola bazodanowa użyta przy zapisie, reguły dostępu i uprawnienia tabelowe, stan trwały po zapisie | HTTP przeciw zbudowanej aplikacji — powodzenie i porażka zapisu są rozróżnialne po samym przekierowaniu, bez dostępu do bazy (badanie 2026-12-21) | test jednej roli uznany za pokrycie obu |
| #2 | Zgłoszenie z błędnym lub wygasłym kodem **nie** zmienia statusu — zostaje w stanie oczekiwania, odczytanym przez funkcję statusu nadaną roli anonimowej | „kod się zgadza" ≠ „kod jest jeszcze ważny"; oraz „wiersza nie widać w panelu" ≠ „wiersz nie jest potwierdzony" — panel pokazuje niepotwierdzone zgłoszenia (korekta z badania 2026-12-21) | źródło prawdy o czasie ważności, przejście statusu, zachowanie przy ponownym użyciu kodu | HTTP dla gałęzi negatywnych; odczyt kodu z bazy rolą serwisową dla gałęzi pozytywnej | test wyłącznie happy path potwierdzenia; asercja na nieobecności w panelu zamiast na statusie |
| #3 | Niezalogowany i obcy zalogowany **nie** dostają listy zgłoszeń ani cudzej sprawy | „middleware przekierowuje" ≠ „dane są nieosiągalne" | granica auth/sesji, reguły wierszowe tabeli zgłoszeń, kształt tokenu dostępowego | e2e (bramka auth) + integracja (reguły wierszowe) | asercja tylko na przekierowaniu, bez próby dobrania się do danych |
| #4 | Strona statusu i strona błędu pokazują status, **nigdy** treść; log nie zawiera treści wiadomości | „nie renderujemy tego w szablonie" ≠ „nie ma tego w odpowiedzi" | kształt odpowiedzi strony statusu, zawartość komunikatów błędu, co trafia do logu | e2e + unit na warstwie komunikatów | asercja na fragmencie szablonu zamiast na całej odpowiedzi |
| #5 | Czwarte zgłoszenie tej doby odbija się; drugie „pilne" tego dnia nie generuje drugiego e-maila | „limit jest w kodzie" ≠ „limit liczy to, co myślisz" | definicja źródła zgłoszeń, okno czasowe, czy licznik obejmuje próby nieudane | integracja na bazie | mockowanie zegara i licznika naraz — zostaje tautologia |
| #6 | Treść obraźliwa nie dostaje kodu weryfikacyjnego; treść niewinna dostaje | słownik ≠ reguła biznesowa | wejście reguły w prawdziwej ścieżce, obie gałęzie decyzji, co widzi parafianin | unit (istnieje) + integracja w prawdziwej ścieżce | rozbudowa słownika zamiast testu ścieżki |

## 3. Phased Rollout

Każdy wiersz to odrębny etap wdrożenia, który otworzy własny folder zmiany
przez `/10x-new`. Status przesuwa się od lewej do prawej przez wartości
poniżej; orkiestrator aktualizuje Status w miarę pojawiania się artefaktów
na dysku.

| # | Phase name | Goal (one line) | Risks covered | Test types | Status | Change folder |
|---|---|---|---|---|---|---|
| 1 | Critical-path coverage | Udowodnić, że parafianin może wysłać i potwierdzić zgłoszenie — dla obu ról | #1, #2 | e2e + integration | complete      | `context/changes/testing-critical-path-coverage/` |
| 2 | Access and privacy boundary | Udowodnić, że dane zgłoszeń są nieosiągalne poza księdzem i właścicielem tokenu | #3, #4 | e2e + integration | not started | — |
| 3 | Domain rules on the database | Udowodnić, że limit dobowy, throttle „pilne" i filtr treści działają w prawdziwej ścieżce | #5, #6 | integration | not started | — |
| 4 | Quality-gates wiring | Utrwalić poziom bazowy — e2e jako bramka w CI | cross-cutting | gates | not started | — |

**Status vocabulary** (fixed — parser literals): `not started` → `change opened` → `researched` → `planned` → `implementing` → `complete`.

Faza 1 samodzielnie domyka wymóg certyfikacyjny 10xBuilder („co najmniej
jeden test weryfikujący działanie z perspektywy użytkownika"). Fazy 2–4 są
nadwyżką ponad ten wymóg.

## 4. Stack

Klasyczna baza testowa tego projektu. Narzędzia AI-native (jeśli są) niosą
datę `checked:`, żeby przyszły czytelnik widział, które linie wymagają
ponownej weryfikacji.

| Warstwa | Narzędzie | Wersja | Uwagi |
|---|---|---|---|
| unit | Vitest + jsdom | ^5.0.1 / ^30.1.0 | 7 plików testowych, wszystkie w `src/lib/`, wyłącznie czyste funkcje. `include: src/**/*.{test,spec}.{ts,tsx}` |
| integration | none yet — see Phase 1 | — | Lokalny Supabase istnieje (`supabase/config.toml`), ale żaden test go dziś nie używa |
| e2e | none yet — see Phase 1 | — | Brak Playwright. `/10x-e2e-setup` (M3L4) konfiguruje go jednorazowo |
| API mocking | none yet — see Phase 3 | — | Brevo to jedyna granica zewnętrzna; dziś niemockowana |
| smoke | `scripts/smoke.mjs` | n/a | Bezzależnościowy, 8 kroków ścieżki auth przez HTTP; CI uruchamia go na preview produkcyjnym z lokalnym Supabase |
| accessibility | brak | — | Poza zakresem — zob. §7 |

**Stack grounding tools (current session):**
- Docs: none — Context7 nie jest ujawniony w tej sesji; wersje odczytane z `package.json`; checked: 2026-12-21
- Search: WebSearch / WebFetch — dostępne, nieużyte na tym etapie (wybór narzędzi wynika z lokalnych manifestów); checked: 2026-12-21
- Runtime/browser: none — brak MCP przeglądarki; Playwright pojawi się przez `/10x-e2e-setup`; checked: 2026-12-21
- Provider/platform: none — brak MCP GitHub/Cloudflare/Supabase w tej sesji; bramki czytane z `.github/workflows/ci.yml`; checked: 2026-12-21

## 5. Quality Gates

Pełny zestaw bramek, które muszą przejść, zanim zmiana dotrze na produkcję.
„Required after §3 Phase N" znaczy, że bramka jest egzekwowana po
wylądowaniu tego etapu wdrożenia; wcześniej ma status `planned`.

| Bramka | Gdzie | Wymagana? | Co łapie |
|---|---|---|---|
| `npm ci` na Linuksie | CI | required (już podłączona) | niekompletny lockfile zależny od platformy — `lessons.md` L-01, wywiad P2 |
| lint + typecheck | lokalnie + CI | required (już podłączona) | dryf składniowy i typów |
| `npm audit --audit-level=high` | CI | required (już podłączona) | podatności w zależnościach |
| build | CI | required (już podłączona) | kod, który się nie kompiluje |
| smoke ścieżki auth | CI (preview + lokalny Supabase) | required (już podłączona) | zerwana ścieżka logowania na zbudowanym artefakcie |
| unit | lokalnie + CI | required (podłączone 2026-12-22) | regresje czystych funkcji |
| e2e ścieżek krytycznych | CI, job `smoke` | required (podłączone 2026-12-22) | zerwane krytyczne ścieżki użytkownika — 8 testów |
| hook po edycji | lokalnie (pętla agenta) | optional | regresje w momencie edycji; `/10x-configure-hook` (M3L3) |
| diff wizualny | CI na PR | wykluczona | zob. §7 |

## 6. Cookbook Patterns

Jak dodawać nowe testy w tym projekcie. Każda podsekcja wypełnia się po
wylądowaniu odpowiedniego etapu wdrożenia; wcześniej czyta się jako
„TBD — see §3 Phase N".

### 6.1 Dodanie testu jednostkowego

- **Lokalizacja**: obok testowanego modułu w `src/lib/`.
- **Nazewnictwo**: `<moduł>.test.ts`.
- **Test referencyjny**: `src/lib/form-errors.test.ts` — 33 przypadki, mapowanie kodu na komunikat, fail-closed.
- **Uruchomienie**: `npm run test`.

### 6.2 Dodanie testu integracyjnego

Warstwa integracyjna nie powstała jako osobny runner — jej rolę pełnią testy e2e
na poziomie żądania (zob. §6.3). Powód: konfiguracja Vitest stubuje `astro:env/server`
wartościami `undefined`, więc `createClient()` zwraca tam `null`. Rozszczepianie jej
na dwa projekty dałoby trzeci runner bez nowego sygnału.

- **Lokalizacja**: `tests/e2e/`, plik `*.spec.ts`.
- **Wzorzec**: `tests/e2e/submission-request.spec.ts` — `request.post` z `maxRedirects: 0`, asercja na nagłówku `location`.
- **Kiedy ta warstwa zamiast przeglądarki**: gdy przypadku nie da się wyrazić klikaniem. Pole **pominięte** w ładunku jest takim przypadkiem — puste pole tekstowe wysyła pusty ciąg, nie brak klucza (L-02).

### 6.3 Dodanie testu e2e

- **Lokalizacja**: `tests/e2e/<obszar>.spec.ts`, jeden obszar na plik.
- **Wzorzec**: `tests/e2e/submission-anonymous.spec.ts` — lokatory `getByLabel`/`getByRole`, oczekiwanie na stan przez `waitForURL`, nagłówek pochodzenia z identyfikatorem ryzyka.
- **Uruchomienie**: `npm run test:e2e`; jeden plik — `npx playwright test tests/e2e/<nazwa>.spec.ts`.
- **Sesja**: projekt `e2e` domyślnie ładuje `storageState` z `auth.setup.ts`. Test ścieżki anonimowej **musi ją jawnie odrzucić** przez `test.use({ storageState: { cookies: [], origins: [] } })` — inaczej biegnie jako rola `authenticated` i sprawdza co innego, niż deklaruje.
- **Formularze auth**: `fillHydrated` z `tests/e2e/helpers.ts`, nie gołe `fill`. To wyspy React; wartość wpisana przed hydratacją przepada, a objaw jest niedeterministyczny.
- **Dane**: `tests/e2e/fixtures.ts` — unikalny adres na przebieg (limit dobowy liczy po adresie), prefiks `[TEST E2E]` w treści (L-03), kategoria z `src/lib/categories.ts`.
- **Dostęp do bazy**, gdy HTTP nie wystarcza: `tests/e2e/db-client.ts`. Rola serwisowa **nie ma** uprawnień do `submissions` — idzie przez `pg` na `DB_URL`.

### 6.4 Dodanie testu dla nowego endpointu API

- **Typ**: e2e na poziomie żądania (§6.2), chyba że przepływ wymaga sesji w przeglądarce.
- **Wzorzec**: żądanie → **cel przekierowania**, a nie sam kod statusu. Strona błędu też zwraca 200, więc kod statusu niczego nie rozstrzyga.
- **Skutek uboczny**: czytaj przez publiczną stronę statusu (`submission_status`), nie przez tabelę. Funkcja jest `security definer`, nadana roli `anon`, i zwraca status **bez treści wiadomości** — test nie obchodzi bariery prywatności z PRD.
- **Granica e-mail**: w testach Brevo jest wyłączone, `send()` zwraca `not_configured`. Asertuj ścieżkę zapisu, nie dostarczenie wiadomości.

### 6.5 Dodanie testu dla reguły domenowej na bazie

- TBD — see §3 Phase 3 (wzorzec limitu dobowego i throttle'a powiadomień — okno czasowe i definicja źródła).

### 6.6 Notatki po etapach wdrożenia

**Etap 1 (2026-12-22)** — cztery rzeczy, których plan nie przewidział, a które kosztowały najwięcej:

1. **Środowiska są dwa i CI nie korzysta z bazy testowej.** Job `smoke` podnosi własny efemeryczny stos i go niszczy; lokalnie testy biją w osobny projekt Supabase. Jedna zdalna baza dla obu kolidowałaby przy równoległych przebiegach — limit dobowy liczy po adresie, a testy potwierdzania mutują status tych samych wierszy.
2. **Bezpiecznik zastępuje tu migrację sprzątającą z L-03.** Domyślny `.env` wskazuje na produkcję, więc samo `npx playwright test` bez konfiguracji celowałoby w bazę z prawdziwymi zgłoszeniami. Lista **dozwolonych** celów, nie zakazanych. Sprzątania nie udajemy: tabela nie ma polityki DELETE dla żadnej roli, co jest decyzją produktową.
3. **Kontrola dryfu schematu jest konieczna przy zdalnej bazie testowej.** Zapomniana migracja dawałaby testy zielone przeciw schematowi, którego produkcja nie ma — gorsze niż brak testów.
4. **Weryfikacja przez celowe uszkodzenie jest tańsza w worktree i w bazie testowej niż na gałęzi jednorazowej.** Dla warunku żyjącego w SQL uszkodzenie w kodzie aplikacji niczego nie dowodzi — trzeba podmienić funkcję w bazie i przywrócić ją z pliku migracji.

**Etap F-02 (2026-12-22)** — jedna pułapka warta zapamiętania przy każdej zmianie polityk:

**`update()` bez `.select()` nie odróżnia odmowy RLS od sukcesu.** PostgREST odfiltrowuje wiersz odrzucony przez politykę **po cichu**: zwraca powodzenie i zero zmienionych wierszy, nie błąd. Endpoint, który sprawdza wyłącznie `error`, zaraportuje sukces, nie robiąc nic. Każda zmiana zawężająca politykę UPDATE musi więc iść w parze z przeglądem kodu, który przez nią pisze — inaczej użytkownik dostaje potwierdzenie operacji, która się nie wydarzyła.

Drugie, mniejsze: Supabase odrzuca klucz serwisowy, gdy żądanie wygląda na wysłane z przeglądarki (`401 Forbidden use of secret API key in browser`). Kontekst żądań Playwrighta wpada w tę kontrolę; zwykły `fetch` z Node nie. Stąd `tests/e2e/supabase-admin.ts`.

**Niedokończone:** gałęzie negatywne ryzyka #2 utrwalają **brak** ograniczenia prób zgadywania kodu. Sześć cyfr, kod jawnym tekstem, RPC nadana `anon`, zero licznika i blokady; jedyną granicą jest 30-minutowy TTL. Kandydat do `--refresh` mapy ryzyk.

**Etap FR-014 (2026-12-30)** — pierwsza akcja nieodwracalna w panelu:

Tabela `submissions` ma od tej zmiany politykę DELETE (`admin_delete_submissions`, `20261230120000`) — wcześniej nie miała jej żadna rola aplikacji. Wszędzie, gdzie ten plan i komentarze w testach powoływały się na „brak polityki DELETE" jako na gwarancję, trzeba czytać wąziej: kasować może **konto z listy `parish_admins`, i tylko wiersze potwierdzone**. Zdanie z Etapu 1 („sprzątania nie udajemy") zostaje w mocy z innego powodu niż dotąd: sprzątanie przez interfejs wymagałoby, żeby test nadał sobie uprawnienia księdza.

Dwie rzeczy, które ta zmiana dołożyła do dyscypliny testowej. Po pierwsze, pułapka z Etapu F-02 dotyczy `delete()` tak samo jak `update()` — PostgREST kasuje zero wierszy i melduje powodzenie, więc endpoint czyta `.select("id")`, a test sprawdza stan wiersza **po `DB_URL`, z pominięciem RLS**: zniknięcie z panelu dowodzi tylko tego, że panel go nie pokazuje. Po drugie, test odmowy wysyła żądanie **wprost na endpoint**, nie przez interfejs — bramka ukryta w widoku przeszłaby test klikany i nie zatrzymałaby nikogo.

## 7. What We Deliberately Don't Test

Wykluczenia uzgodnione podczas wywiadu (Faza 2, P5). Przyszli
współpracownicy powinni ich przestrzegać, dopóki nie zmieni się leżące u
podstaw założenie.

- **Wygląd i układ stron** — testy wizualne, snapshoty, dark mode, responsywność. Budżet świadomie gdzie indziej. Zrewiduj, jeśli projekt zacznie przyjmować zmiany UI od kogoś poza autorem. (Źródło: wywiad P5.)
- **Treści statyczne** — strona główna, polityka prywatności, teksty informacyjne. Brak logiki, zmieniają się rzadko. Zrewiduj, jeśli jakikolwiek tekst zacznie być generowany z danych. (Źródło: wywiad P5.)
- **Dostępność (a11y)** — nieobjęta wywiadem ani PRD; nie przypisano etapu wdrożenia. Zrewiduj, jeśli pojawi się wymóg zgodności.

## 8. Freshness Ledger

- Strategy (§1–§5) last reviewed: 2026-12-22
- Stack versions last verified: 2026-12-21
- AI-native tool references last verified: 2026-12-21

Refresh (`/10x-test-plan --refresh`) when:

- a new top-3 risk surfaces from the roadmap or archive,
- a recommended tool's `checked:` date is older than three months,
- the project's tech stack changes (new framework, new test runner),
- §7 negative-space no longer matches what the team believes.
