# Awaria przestaje być niewidzialna — brief planu

Pełny plan: [`plan.md`](plan.md) · Źródło: [`audyt obserwowalności`](../../audits/observability/2026-12-22_zgloszenie-potwierdzenie-panel-auth.md)

## What & Why

Aplikacja ma działający potok logów i prawie nic do niego nie wysyła. W całym `src/`
są **dwa** wywołania `console.*`, oba w jednym pliku. Dwanaście miejsc odczytuje obiekt
błędu z Supabase wyłącznie po to, żeby wybrać kod przekierowania, i porzuca go.

Skutek: pełna awaria bazy albo dostawcy auth jest nieodróżnialna od dnia bez ruchu.
Wykryje ją ksiądz albo parafianin telefonem.

## Starting Point

| | Dziś |
|---|---|
| Tracker błędów | brak — potokiem jest Cloudflare Workers Logs (`wrangler.jsonc`) |
| Wywołania `console.*` w `src/` | 2, oba w `lib/email.ts:47` |
| Miejsca porzucające obiekt błędu | 12 (8 destrukturyzuje i ignoruje, 4 nie destrukturyzują wcale) |
| Kody odpowiedzi | wyłącznie 302 — sukces i awaria bazy nieodróżnialne w metrykach |
| Ekrany opisujące awarię jako winę użytkownika | 4 |

Wzorzec, który ma zostać uogólniony, **już istnieje**: `src/lib/email.ts:33-48` — stały
prefiks, kod przyczyny, szczegół techniczny, jawna reguła prywatności. Nigdy nie wyszedł
poza moduł e-mail.

## Desired End State

Realna awaria zostawia wpis z kodem przyczyny i identyfikatorem encji, filtrowalny przez
`wrangler tail`. Awaria infrastruktury zwraca 503 i jest widoczna w metrykach bez czytania
logów. Żaden ekran nie przypisuje użytkownikowi winy za awarię systemu. Dwa przepływy mają
puls, względem którego cisza jest sygnałem.

## Key Decisions Made

| Decyzja | Wybór | Dlaczego |
|---|---|---|
| Kody HTTP | **503 tylko dla infrastruktury**, 302 zostaje dla błędów użytkownika | Cloudflare liczy kody bez linijki kodu po naszej stronie. Sprawdzone: żaden z 6 testów e2e zależnych od `302 + error=` nie dotyka ścieżek infrastruktury |
| Logi sukcesu | **Dwa punkty** — potwierdzenie kodem i zamknięcie sprawy | Bez linii bazowej spadek do zera jest nieodróżnialny od normy. Dwa zdarzenia na zgłoszenie, nie więcej |
| Głębokość zmian w ekranach | **Nowy komunikat, ten sam układ** | Usuwa kłamstwo, nie dotykając wyglądu uzgodnionego w `polished-mobile-experience` |
| Identyfikator błędu na ekranie | **Odrzucony** | Nadmiar przy jednym koncie administratora |
| Tracker błędów | **Nie dokładamy** | To decyzja z `/10x-infra-research`, nie z tego planu |

## Scope

**W zakresie:** współdzielony moduł logujący, głos dla `createClient`, 12 miejsc porzucających
błąd, 503 dla infrastruktury, własna strona błędu, cztery ekrany, dwa logi sukcesu, usterka
w `email.ts:89`, trzy nieprawdziwe komentarze.

**Poza zakresem:** `ErrorBoundary` wokół wysp React i endpoint na błędy klienta (punkt 8
audytu — osobna zmiana, najwięcej pracy, najwęższy zasięg), tracker błędów, typy `Database`,
zmiany w układzie czy wyglądzie ekranów.

## Architecture / Approach

Jeden moduł wie, jak wygląda wpis, i **on** egzekwuje regułę prywatności — nie dyscyplina
dwunastu wywołujących. Do logu nigdy nie trafia treść zgłoszenia, notatka księdza ani adres
parafianina; `access_token` i `submission.id` wystarczają do odnalezienia wiersza.

Rozróżnienie przechodzące przez cały plan:

| Klasa | Kod HTTP | Log |
|---|---|---|
| błąd użytkownika | 302 jak dziś | licznik albo nic |
| odmowa polityki RLS | 302 jak dziś | `console.error` — sygnał regresji uprawnień |
| awaria infrastruktury | **503** | `console.error` z kodem i encją |

## Phases at a Glance

| # | Faza | Co dowozi |
|---|---|---|
| 1 | Helper + głos dla `createClient` | Format, którego używają wszystkie następne fazy; sześć niemych ścieżek przestaje milczeć |
| 2 | Cztery miejsca bez destrukturyzacji | Najcięższe ślepe plamy, najkrótsze poprawki; `signout` przestaje udawać sukces |
| 3 | Awaria przestaje udawać winę użytkownika | 503, własna strona błędu, cztery ekrany mówią prawdę |
| 4 | Osiem gałęzi porzucających błąd | Kod Postgresa i identyfikator encji w logu; odmowa RLS odróżniona od awarii bazy |
| 5 | Puls + usterka + komentarze | Linia bazowa; naprawa `email.ts:89`; trzy komentarze przestają kłamać |

**Prerequisites:** brak — audyt zastępuje etap badania.
**Kolejność nie jest dowolna:** faza 1 ustala format, faza 3 ustala klasy awarii, z których
korzysta faza 4.

## Open Risks & Assumptions

- **Plan dokłada sygnał, nie odbiorcę.** Nie wiadomo, czy ktokolwiek czyta Workers Logs.
  Jeśli nie — realną wartość niesie wyłącznie faza 3, bo kody 503 widać w metrykach.
- **Ustalenia audytu są wyłącznie statyczne.** Sondy środowiska uruchomieniowego nie były
  uruchamiane; tabela „co dociera do potoku" opisuje, co *powinno* się stać.
- **503 zmienia to, co widzi parafianin** przy awarii. Uznane za poprawę, ale widoczne.
- **Objętość logów** oszacowana z liczb na `parish-test`, nie zmierzona na produkcji.

## Success Criteria (Summary)

Bramką regresji jest **brak zmian w osiemnastu testach e2e**. Ich zadaniem jest nie zmienić
się: każda poprawka w asercji oznaczałaby, że 503 trafiło w ścieżkę użytkownika zamiast
w ścieżkę infrastruktury.

Poza tym: zero gałęzi błędu Supabase bez wywołania helpera, strona błędu spójna na 1280
i 390 px, odebranie `grant execute` na `is_parish_admin` zostawia wpis w logu zamiast
renderować księdzu „brak uprawnień".
