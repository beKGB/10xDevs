# Widoczność nieudanej wysyłki e-maila — plan brief

> Full plan: `context/changes/email-failure-visibility/plan.md`
> Badanie: `context/changes/email-failure-visibility/research.md`

## What & Why

Gdy wysyłka e-maila zawodzi, nie zostaje po tym żaden ślad — ani w logach, ani w bazie, ani w panelu. Ksiądz nie wie, że parafianin nie dostał kodu; nikt nie wie, czy kanał w ogóle działa. F-01 odblokowuje S-03, bo powiadomienie, które po cichu nie dojdzie, jest gorsze niż jego brak.

## Starting Point

Kanał obserwowalności jest **włączony i pusty**: `wrangler.jsonc` ma `observability.enabled`, a w `src/` nie ma ani jednego `console.*`. Typ `EmailResult` niesie `reason` i `detail`, ale `reason` nie jest odczytywany nigdzie w repozytorium, a `detail` ginie w tej samej linii, w której powstaje. `await fetch` nie jest w `try/catch`.

## Desired End State

Każda nieudana wysyłka zostawia w Workers Logs jeden wpis z kodem przyczyny i szczegółem technicznym — także ta, której wynik nikt dziś nie sprawdza. Awaria sieci przestaje kończyć się stroną 500 i utratą tokenu. Parafianin dostaje inny komunikat przy awarii chwilowej, inny przy wyłączonym kanale. Wyłączony kanał widać w banerze, zanim ktokolwiek wypełni formularz.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Co znaczy „widoczna po fakcie" | Log, bez kolumny i bez sygnału w panelu | Kanał jest już włączony i opłacony; kolumna zbliżałaby wycinek do granicy, przed którą roadmapa ostrzega wprost. |
| Wyjątek z `fetch` | Naprawiamy tu | To utrata danych na tej samej ścieżce, którą i tak otwieramy — token przepada bezpowrotnie, a naprawa to kilka linii. |
| Ponowienie wysyłki kodu | Poza zakresem | Nowy endpoint i decyzja o liczeniu do limitu dobowego to dokładnie ten rozrost, przed którym ostrzega Risk przy F-01. |
| Komunikat dla parafianina | Dwa teksty, trzy kody | „Spróbuj za kilka minut" i „skontaktuj się z parafią" to różne instrukcje; dziś jedna z nich jest myląca. |
| Baner konfiguracyjny | Drugi wpis, kanał e-mail | Mechanizm istnieje i kosztuje jeden wpis, a to druga połowa Outcome: „nie było nic do wysłania" staje się widoczne zawczasu. |
| Gdzie trafia `console.error` | Wewnątrz `send()` | Moduł zna wszystkie cztery stany awarii, więc jedno miejsce pokrywa każdą ścieżkę — w tym tę, której wynik nie jest dziś nawet przypisany do zmiennej. |
| Strażnik `isEmailConfigured()` | Usuwamy | Jest redundantny wobec identycznego warunku w `send()`, a dopóki stoi, przy wyłączonym kanale `send()` nie wykonuje się wcale i log nie powstaje. |
| Co trafia do logu | Kod przyczyny i szczegół techniczny, **nigdy treść** | Bariera prywatności z PRD obejmuje każdy etap procesu, a log jest etapem. |
| Reguła `no-console` | `["warn", { allow: ["error"] }]` | Ten wycinek ustala logowanie jako konwencję projektu, więc ustala też regułę; `console.log` nadal ostrzega. |

## Scope

**In scope:**

- `src/lib/email.ts` — czwarty wariant `EmailResult` dla awarii sieci, `console.error` na każdej ścieżce awaryjnej, czysta funkcja mapująca przyczynę na komunikat
- `src/lib/email.test.ts` — testy mapowania
- `src/pages/api/submissions.ts` — `mail=` niesie przyczynę; wynik wysyłki po odrzuceniu treści przestaje być ignorowany
- `src/pages/zgloszenie/wyslane.astro` i `odrzucone.astro` — dwa komunikaty, warunkowa obietnica
- `src/lib/config-status.ts`, `eslint.config.js`, `.env.example` oraz trzy dokumenty wymieniające zamkniętą listę zmiennych (`README.md`, `CLAUDE.md`, `AGENTS.md`)

**Out of scope:**

- Trwały ślad w bazie i sygnał w panelu księdza
- Ścieżka ponowienia wysyłki kodu
- Timeout i retry w `send()`
- Biblioteka logowania, śledzenie błędów, metryki, dashboardy
- Zmiana kolejności zapis → wysyłka

## Architecture / Approach

```
send() ──► try/catch ──► cztery warianty EmailResult
   │                          │
   └── console.error ◄────────┘  (każdy ok:false, bez treści wiadomości)
                              │
submissions.ts ──► mail=<reason> ──► wyslane.astro ──► mapper ──► jeden z dwóch tekstów
```

Logowanie w module, nie u wywołujących — bo jeden z wywołujących ignoruje wynik całkowicie. Kod w adresie, tekst po stronie strony — ten sam wzorzec, co `form-errors.ts` z poprzedniej zmiany.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Ślad awarii, odporność na wyjątek i widoczność wyłączonego kanału | Log z przyczyną, brak utraty tokenu, dwa komunikaty, baner, konwencja logowania | Rozlanie się w stronę telemetrii — roadmapa ostrzega przed tym wprost |

**Prerequisites:** Brak. F-01 nie ma warunków wstępnych i jest oznaczony jako równoległy wobec S-01, S-02 i S-04.
**Estimated effort:** Jedna sesja, jedna faza. Osiem zmian w sześciu plikach plus testy.

## Open Risks & Assumptions

- **Siedem dni to sufit.** Retencja logów na planie darmowym (0,5 GB/dobę, 7 dni od 1 grudnia 2026) wystarcza do diagnozy bieżącej i nie odpowie na pytanie „czy w zeszłym miesiącu maile dochodziły". Świadomy koszt wyboru „tylko log".
- **Awaria nadal kaskaduje w blokadę.** Nieudane próby liczą się do limitu 3/dobę, bo wyzwalacz nie filtruje po statusie — trzy awarie z rzędu blokują parafianina na dobę. Ponowienie wysyłki jest poza zakresem, więc ten koszt zostaje.
- **Adres odbiorcy może trafić do logu** w echu błędu Brevo przy nieprawidłowym adresie. Uznane za dopuszczalne: logi widzi wyłącznie właściciel konta Cloudflare, a adres nie jest chronioną treścią w rozumieniu PRD. Decyzja, nie przeoczenie.
- **`ok: true` nie znaczy „dotarło".** Brevo przyjęło wiadomość; dostarczalność stoi na adresie Gmail bez SPF i DKIM (Risk przy S-03). Ten wycinek tego nie rozróżnia i nie może.
- **`dashboard.astro` jest równolegle zmieniany przez otwarte S-02** — dlatego sygnał w panelu świadomie poza zakresem.

## Success Criteria (Summary)

- Każda z czterech ścieżek awaryjnych zostawia wpis w logu z rozróżnialnym kodem, a żaden wpis nie zawiera treści zgłoszenia
- Awaria sieci nie kończy się stroną 500 — parafianin dostaje swój token
- Awaria chwilowa i wyłączony kanał dają różne komunikaty, a wyłączony kanał widać w banerze zawczasu
