# Pokrycie ścieżki krytycznej parafianina — Plan Brief

> Full plan: `context/changes/testing-critical-path-coverage/plan.md`
> Research: `context/changes/testing-critical-path-coverage/research.md`

## What & Why

Ścieżka, na której stoi cały produkt — parafianin wysyła zgłoszenie i potwierdza je kodem — nie ma dziś ani jednego testu. Regresja, która 2026-12-21 zablokowała wysyłkę dla zalogowanych użytkowników, nie zostawiła po sobie żadnej straży: ta sama zmiana w migracji złamałaby produkcję ponownie i nikt by się nie dowiedział przed zgłoszeniem od użytkownika. Ten plan dokłada warstwę e2e pokrywającą dwa pierwsze ryzyka z planu testów, nie dotykając kodu produkcyjnego.

## Starting Point

Siedem testów jednostkowych, wszystkie w `src/lib/`, wszystkie czysto funkcyjne. `scripts/smoke.mjs` pokrywa logowanie i asertuje wyłącznie kod statusu oraz cel przekierowania — nigdy nie dotyka formularza zgłoszenia. Zero testów na `src/pages/`, zero na politykach bazy. `npm run test` nie pada w żadnym jobie CI. Playwright nie jest zainstalowany.

## Desired End State

Każda zmiana łamiąca zapis zgłoszenia — dla parafianina bez konta albo dla kogoś z aktywną sesją — zapala czerwony test, zanim trafi na produkcję. To samo dla czterech gałęzi decyzji o kodzie weryfikacyjnym: błędny, wygasły, poprawny i użyty ponownie. Testy są bramką w jobie `smoke`, który sam podnosi i niszczy własną bazę, a lokalnie chodzą przeciw osobnemu projektowi Supabase — produkcja nie jest dotykana ani razu.

## Key Decisions Made

| Decyzja | Wybór | Dlaczego | Źródło |
| --- | --- | --- | --- |
| Gdzie biegną testy | Dwa środowiska: efemeryczny stos w CI, drugi projekt Supabase lokalnie. Nigdy produkcja. | Docker zablokowany polityką środowiska. Darmowy plan daje dwa aktywne projekty, produkcja zajmuje jeden. CI zostaje przy własnym stosie, bo równoległe przebiegi na jednej zdalnej bazie kolidują. | Plan |
| Dryf schematu bazy testowej | Twarda kontrola przerywająca przebieg | Zdalna baza testowa może zostać w tyle za migracjami. Zielone testy przeciw nieaktualnemu schematowi są gorsze niż brak testów. | Plan |
| Harness testowy | Playwright | Treść lekcji M3L4; Faza 2 wdrożenia naprawdę potrzebuje przeglądarki; wymóg certyfikacyjny czyta się jednoznaczniej. **Sam koszt × sygnał wskazywałby HTTP** — formularz to zwykły POST bez JS. | Plan |
| Wada „niepotwierdzone widoczne w panelu" | Poza zakresem, zapisana jako `F-02` | Treść dociera do księdza przed potwierdzeniem, więc każdy może wysłać zgłoszenie podpisane cudzym nazwiskiem. Za duże, żeby doklejać do fazy testowej. | Plan |
| Obserwowalna wartość dla ryzyka #2 | Status, nie nieobecność w panelu | Panel **pokazuje** niepotwierdzone zgłoszenia. Asercja na nieobecności byłaby czerwona od początku i nie z powodu wady. | Research |
| Dostęp do bazy w testach | Połączenie `pg` na `DB_URL` lokalnego stosu w CI, nie rola serwisowa | Kod weryfikacyjny nie opuszcza serwera inaczej niż przez Brevo. Sprawdzone 2026-12-22: `service_role` **nie ma uprawnień** do `submissions`, a nadanie ich dotknęłoby też produkcji. | Plan |
| Warstwa dla ryzyka #1 | HTTP, bez dostępu do bazy | Sukces i porażka zapisu są rozróżnialne po samym przekierowaniu. | Research |
| Ochrona przed L-03 | Bezpiecznik lokalności zamiast migracji sprzątającej | Te wiersze nigdy nie trafiają do bazy współdzielonej z prawdziwymi danymi — powstają w stosie, który CI niszczy. Reguła stosuje się inaczej, nie znika. | Plan |
| Pole opcjonalne pominięte | Test na poziomie żądania, nie przeglądarki | Puste pole w przeglądarce wysyła pusty ciąg, nie brak pola. Na tej różnicy wyłożyło się L-02. | Research |

## Scope

**In scope:** konfiguracja Playwright; drugi projekt Supabase jako baza lokalna; bezpiecznik na liście dozwolonych celów; kontrola dryfu schematu; test anonimowego zgłoszenia; test zgłoszenia z aktywną sesją; żądanie z pominiętym polem opcjonalnym; cztery gałęzie potwierdzania kodem; klient z rolą serwisową dla testów; bezpiecznik lokalności; uruchomienie e2e i testów jednostkowych w CI; wypełnienie §6 planu testów.

**Out of scope:** jakakolwiek zmiana kodu produkcyjnego; wada `F-02`; brak ograniczenia prób zgadywania kodu; usunięcie wierszy `[DANE TESTOWE]` z produkcji; testy wizualne i a11y; rozszczepienie konfiguracji Vitest; zmiany w `scripts/smoke.mjs`.

## Architecture / Approach

Playwright uruchamiany przeciw **zbudowanemu artefaktowi produkcyjnemu**, tym samym, który sprawdza smoke i który wdraża `deploy`. Dwie warstwy wewnątrz jednego narzędzia: testy przeglądarkowe tam, gdzie liczy się sesja i ścieżka użytkownika, testy na poziomie żądania tam, gdzie przeglądarka nie potrafi wyrazić przypadku. Status odczytywany przez publiczną stronę statusu, która opiera się na funkcji nadanej roli anonimowej i nie zwraca treści wiadomości — więc test nie obchodzi bariery prywatności, której broni. Rola serwisowa wchodzi wyłącznie tam, gdzie nie ma alternatywy: odczyt kodu i cofnięcie czasu wygaśnięcia.

## Phases at a Glance

| Faza | Co dowozi | Kluczowe ryzyko |
| --- | --- | --- |
| 1. Infrastruktura, CI i test zalążkowy | Playwright skonfigurowany i podłączony do CI, anonimowe zgłoszenie zielone | Konfiguracja serwera w CI odwrotna do idiomu Playwright |
| 2. Ryzyko #1 domknięte | Zgłoszenie z sesją i z pominiętym polem | Limit dobowy wywraca powtarzane przebiegi przy stałym adresie |
| 3. Ryzyko #2 | Cztery gałęzie potwierdzania kodem | Przesuwanie czasu wygaśnięcia w danych zamiast czekania |
| 4. Domknięcie bramek i cookbook | Testy jednostkowe w CI, §6 wypełnione | Brak — czyszczenie zastanej luki |

**Prerequisites:** dla CI żadnych — job dostarcza bazę i klucz serwisowy sam. Dla uruchomień lokalnych bramka ręczna przed Fazą 1: założyć drugi projekt Supabase, wypchnąć do niego migracje i wpisać jego trzy zmienne do `.env.test`.
**Estimated effort:** ~2–3 sesje na cztery fazy. Faza 1 sama domyka wymóg certyfikacyjny 10xBuilder.

## Open Risks & Assumptions

- Instalacja przeglądarki Playwright dokłada ~60 s do joba `smoke`. Akceptowalne, ale to pierwszy raz, kiedy CI pobiera binarkę przeglądarki.
- Ponowne użycie serwera podniesionego przez smoke jest poprawne, ale odwraca powszechny idiom `reuseExistingServer: !process.env.CI`. Łatwe do „naprawienia" przez kogoś, kto zna idiom i nie zna tego joba — stąd wpis w Critical Implementation Details.
- Testy zapisują wiersze do bazy, a `.env` i CLI Supabase wskazują na produkcję. **Bezpiecznik jest jedyną rzeczą, która dzieli testowe zgłoszenia od panelu księdza** — dlatego działa na liście dozwolonych celów, nie zakazanych.
- `supabase link` przestawia cel wszystkich poleceń CLI i dziś wskazuje na produkcję. Pierwsze `db push` wykonane z pamięci poleciałoby na produkcyjną bazę.
- Darmowy projekt Supabase pauzuje po ~7 dniach niskiej aktywności. Tydzień bez testów i następne lokalne uruchomienie pada z mylącym błędem, dopóki projekt nie zostanie wznowiony.
- Weryfikacja przez celowe zepsucie migracji kosztuje gałąź jednorazową i pełny cykl CI.

## Success Criteria (Summary)

- Zerwanie polityki INSERT dla roli zalogowanej zapala test, a nie przechodzi niezauważone na produkcję.
- Kod wygasły i kod błędny nie przestawiają statusu zgłoszenia, a test to wykazuje.
- Testy blokują CI, gdy są czerwone, a produkcyjna baza nie jest przez nie dotykana ani razu.
