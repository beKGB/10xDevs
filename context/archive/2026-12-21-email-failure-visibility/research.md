---
date: 2026-12-21T14:40:33Z
researcher: Krystian Jaworski
git_commit: 8260a84263d2dc40c1d01c8b9811f8e84e70c690
branch: main
repository: 10xDevs
topic: "F-01 — widoczność nieudanej wysyłki e-maila (FR-010, §Business Logic)"
tags: [research, codebase, email, brevo, observability, cloudflare-workers, error-handling]
status: complete
last_updated: 2026-12-21
last_updated_by: Krystian Jaworski
---

# Research: F-01 — widoczność nieudanej wysyłki e-maila

**Date**: 2026-12-21T14:40:33Z
**Researcher**: Krystian Jaworski
**Git Commit**: 8260a84263d2dc40c1d01c8b9811f8e84e70c690
**Branch**: main
**Repository**: 10xDevs

## Research Question

Co dzieje się dziś, gdy wysyłka e-maila zawodzi, czym to się różni od „nie było nic do wysłania", i jakimi środkami można uczynić tę awarię widoczną po fakcie?

## Summary

Wycinek był opisany jako „awaria jest niewidoczna". Badanie pokazało, że to opis zbyt łagodny — **jedna ze ścieżek awaryjnych nie tylko znika, ale gubi dane parafianina**, a dwa miejsca w aplikacji składają obietnice, których kod nie spełnia.

Cztery ustalenia, które najmocniej kształtują plan:

1. **`fetch` do Brevo nie jest w `try/catch`** (`src/lib/email.ts:35`). Typ `EmailResult` (`:15-16`) opisuje trzy warianty, ale istnieje czwarty stan poza typem: awaria DNS, zerwane połączenie lub timeout runtime'u wylatują jako wyjątek. Wywołujący też go nie łapie (`src/pages/api/submissions.ts:136`), więc handler kończy się stroną 500 — **a `access_token` wygenerowany w `:101` nigdy nie trafia ani na ekran, ani do e-maila**. Zgłoszenie zostaje w bazie nieosiągalne dla parafianina: bez dostępu do `/zgloszenie/potwierdz/<token>` i `/zgloszenie/status/<token>`. To utrata danych, nie tylko utrata widoczności.

2. **Kanał obserwowalności jest otwarty i pusty.** `wrangler.jsonc:12-14` ma `observability.enabled: true`, ale `grep` po `console.|logger|Sentry|captureException` w `src/` daje **zero trafień**. Nic nie pisze do logów, które Cloudflare już zbiera i opłaca.

3. **`reason` nie jest odczytywany nigdzie w repozytorium.** `not_configured` i `send_failed` zapadają się do jednego bitu `&mail=0` (`src/pages/api/submissions.ts:138`), a `detail` — status HTTP i 300 znaków odpowiedzi Brevo, złożone w `email.ts:53` — jest odrzucany w tej samej linii, w której powstał wynik. Rozróżnienie wymagane przez Outcome F-01 („odróżnialna od »nie było nic do wysłania«") **istnieje w typie, ale nie przeżywa pierwszego wywołującego**.

4. **Siedem dni to sufit dla „widoczna po fakcie".** Badanie zewnętrzne (patrz §7): plan darmowy Workers daje 0,5 GB dziennie ingestii i 7 dni retencji. Log jest wystarczający dla diagnozy w tym tygodniu i bezużyteczny dla pytania „czy w zeszłym miesiącu maile dochodziły".

Dwa teksty w aplikacji są dziś nieprawdziwe i to nie są literówki: komentarz `email.ts:51` powołuje się na logi serwera, których nie ma, a `src/pages/zgloszenie/odrzucone.astro:11-12` zapewnia parafianina „Wysłaliśmy Ci o tym informację e-mailem" **bezwarunkowo** — także gdy kanał jest wyłączony i gdy Brevo zwróciło błąd.

## Detailed Findings

### 1. Moduł e-mail — cztery stany w kodzie, trzy w typie

`src/lib/email.ts:15-16`:

```ts
export type EmailResult =
  { ok: true } | { ok: false; reason: "not_configured" } | { ok: false; reason: "send_failed"; detail: string };
```

| Stan | Gdzie powstaje | Co niesie |
| --- | --- | --- |
| `not_configured` | `email.ts:31-33`, guard przed `fetch` | nic poza nazwą; zero ruchu sieciowego |
| `send_failed` | `email.ts:50-54` | `${status}: ${body.slice(0, 300)}` — odpowiedź Brevo **jest** odczytywana |
| `ok` | `email.ts:56` | nic |
| **wyjątek** | `email.ts:35` — `await fetch` bez `try/catch` | nie jest `EmailResult`; wylatuje z funkcji |

Brak `AbortSignal` i jakiejkolwiek konfiguracji timeoutu (`email.ts:35-48`). Brak ponowienia — jedno `fetch`, jedna próba. `isEmailConfigured()` (`:19-21`) sprawdza wyłącznie obecność dwóch zmiennych środowiskowych, bez kontaktu z Brevo.

### 2. Jeden wywołujący, trzy użycia, zero sprawdzeń

Import z `@/lib/email` występuje **dokładnie raz** w całym `src/` — `src/pages/api/submissions.ts:6`. Ani `confirm.ts`, ani `handle.ts` nie dotykają e-maila.

**E-mail o odrzuceniu** (`submissions.ts:89-95`) — wynik `send()` nie jest nawet przypisany do zmiennej. `isEmailConfigured()` służy tu wyłącznie do pominięcia wywołania, nie do poinformowania kogokolwiek. Przekierowanie na `/zgloszenie/odrzucone` następuje identycznie w każdym przypadku, a strona docelowa twierdzi bezwarunkowo, że wiadomość poszła.

**E-mail z kodem** (`submissions.ts:136-139`) — sprawdzane jest wyłącznie `result.ok`:

```ts
const result = await send({ ... });
const mailFlag = result.ok ? "" : "&mail=0";
```

### 3. Co widzi parafianin

Zapis poprzedza wysyłkę świadomie — komentarz `submissions.ts:125-127` mówi „Nieudana wysyłka NIE wycofuje zapisu". Wiersz zostaje w `pending_confirmation`.

**Gdy `send()` zwróci `ok: false`**: przekierowanie na `/zgloszenie/wyslane?token=…&mail=0`, a `wyslane.astro:17-24` pokazuje bursztynową ramkę mówiącą, że kod nie został wysłany, sprawa jest zapisana, i że należy skontaktować się z parafią. **Parafianin jest więc o awarii informowany** — to działa.

Trzy słabości tego komunikatu, wszystkie do rozstrzygnięcia w planie:
- jest **identyczny** dla „Brevo padło" i „kanał nigdy nie był skonfigurowany", choć pierwsze warto ponowić za chwilę, a drugie nigdy;
- „Skontaktuj się z parafią" nie podaje żadnego kontaktu;
- stan żyje **w query stringu, nie w bazie** — po odświeżeniu adresu bez `&mail=0` ten sam wiersz pokazuje ścieżkę sukcesu (`wyslane.astro:28`).

**Gdy `fetch` rzuci wyjątkiem**: `submissions.ts:139` nigdy się nie wykonuje. Strona 500, token stracony, wiersz nieosiągalny dla parafianina na zawsze. Ksiądz widzi go jako wieczne „Oczekuje na potwierdzenie".

**Ścieżka ponowienia nie istnieje.** W `src/pages/` nie ma endpointu „wyślij kod ponownie"; `confirm.ts` nie dotyka e-maila. Jedyne ponowienie to wypełnienie formularza od nowa — a wyzwalacz `enforce_daily_submission_limit` (`supabase/migrations/20261217122000_daily_submission_limit.sql:21-29`) liczy **wszystkie** wiersze z danego adresu z ostatniej doby, bez filtra po statusie. Wiersze powstałe przy nieudanych wysyłkach liczą się do limitu, więc **po trzech nieudanych próbach parafianin jest zablokowany na 24 godziny, zostawiając trzy martwe wiersze**.

### 4. Co zostaje po awarii: nic

- **Logi** — zero trafień `console.|logger|Sentry|captureException` w `src/`. Potwierdza to komentarz dopisany przy ostatniej zmianie w `src/pages/dashboard.astro:70-72`, wskazujący właśnie ten wycinek jako miejsce ustalenia konwencji.
- **Baza** — przeczytane wszystkie 17 migracji. Kolumny `public.submissions` to `id, created_at, email, full_name, category_id, message, is_urgent, status` (`20261217090000:50-66`), `access_token` (`20261217121000:6-7`), `confirmation_code, code_expires_at` (`20261217160000:10-12`), `handling_note` (`20261221130000:19-20`). **Żadna nie mówi nic o wysyłce.** Nie ma osobnej tabeli zdarzeń.
- **Odpowiedź HTTP** — `&mail=0` w nagłówku `Location` przekierowania 302, żyjące do pierwszego odświeżenia.
- **Panel księdza** — wiersz `pending_confirmation` jest na liście z etykietą „Oczekuje na potwierdzenie" (`dashboard.astro:89`). **Nic nie odróżnia „parafianin nie wpisał jeszcze kodu" od „kodu nigdy mu nie wysłano".**

### 5. Konfiguracja obserwowalności

`wrangler.jsonc:12-14` — cały wpis to `"observability": { "enabled": true }`. Brak `head_sampling_rate`, `logs.invocation_logs`, `logpush`, `tail_consumers` i alertów. Logi inwokacji istnieją; nic do nich nie pisze.

### 6. Kanał e-mail jest opcjonalny i niemonitorowany

`astro.config.mjs:23-25` deklaruje wszystkie trzy zmienne `BREVO_*` jako `optional: true`, z komentarzem „bez nich aplikacja działa, tylko nie wysyła maili". Aplikacja buduje się i startuje bez nich.

Konsekwencje, których nikt dziś nie widzi:
- `src/lib/config-status.ts:15-21` ma **dokładnie jeden wpis, `"database"`** — baner konfiguracyjny nigdy nie powie, że maile są wyłączone;
- `.env.example` zawiera dwie linie (`SUPABASE_URL`, `SUPABASE_KEY`) i **ani słowa o `BREVO_*`**; nie ma `.dev.vars.example`. Programista stawiający projekt lokalnie domyślnie nie ma kanału e-mail i nie dowie się o tym poza `email.ts`;
- `.github/workflows/ci.yml:92-98` wypycha sekrety warunkowo, więc wdrożenie przechodzi także bez nich; `scripts/smoke.mjs` nie dotyka ścieżki zgłoszenia.

### 7. Badanie zewnętrzne — co daje Cloudflare Workers

Jedyne pytanie tego wycinka, którego nie da się rozstrzygnąć z repozytorium: czy `console.error` wystarcza, czy potrzebna jest biblioteka.

- **`console.*` jest natywnym mechanizmem.** Przy włączonym `observability` wywołania `console.*`, wyjątki i metadane żądania są przechwytywane automatycznie i emitowane jako JSON. Od sierpnia 2026 wpisy zachowują nazwę wyjątku, komunikat i stos. Zero zależności do dołożenia.
- **Podgląd**: `npx wrangler tail` na żywo oraz panel Cloudflare po fakcie.
- **Retencja i limity (plan darmowy, stan na grudzień 2026)**: od 1 grudnia 2026 Workers Logs przeszło na model Cloudflare Observability — **0,5 GB dziennie ingestii i 7 dni retencji**. Po wyczerpaniu limitu dobowego ingestia zatrzymuje się do 00:00 UTC. Pojedynczy wpis ma limit 256 KB i jest obcinany powyżej.
- **Starsze źródła podają 200 000 zdarzeń dziennie i 3 dni retencji** — to poprzedni model, nieobowiązujący od 1 grudnia 2026.

Wniosek dla planu: `console.error` pokrywa diagnozę bieżącą bez żadnego kosztu i bez nowej zależności, ale **7 dni to sufit**. Pytanie „czy w zeszłym miesiącu maile dochodziły" wymaga śladu trwałego, czyli kolumny albo tabeli — i to jest decyzja o zakresie, bo roadmapa ostrzega przy F-01 wprost przed rozlaniem się w stronę telemetrii.

## Code References

- `src/lib/email.ts:15-16` — `EmailResult`, trzy warianty
- `src/lib/email.ts:31-33` — guard `not_configured`
- `src/lib/email.ts:35` — **`await fetch` bez `try/catch`**
- `src/lib/email.ts:50-54` — `send_failed` z `detail`; `:51` komentarz o nieistniejących logach
- `src/pages/api/submissions.ts:6` — jedyny import modułu e-mail w `src/`
- `src/pages/api/submissions.ts:89-95` — wynik `send()` zignorowany (e-mail o odrzuceniu)
- `src/pages/api/submissions.ts:101` — generowanie `access_token`
- `src/pages/api/submissions.ts:125-127` — świadoma decyzja: nieudana wysyłka nie wycofuje zapisu
- `src/pages/api/submissions.ts:136-139` — `result.ok` sprawdzone, `reason` i `detail` odrzucone
- `src/pages/zgloszenie/wyslane.astro:7`, `:17-24` — odczyt `&mail=0` i komunikat o awarii
- `src/pages/zgloszenie/odrzucone.astro:11-12` — bezwarunkowa obietnica „Wysłaliśmy Ci o tym informację e-mailem"
- `wrangler.jsonc:12-14` — `observability.enabled: true`, ustawienia domyślne
- `astro.config.mjs:23-25` — `BREVO_*` jako `optional`
- `src/lib/config-status.ts:15-21` — jeden wpis, bez kanału e-mail
- `supabase/migrations/20261217122000_daily_submission_limit.sql:21-29` — limit liczy wszystkie wiersze, bez filtra po statusie

## Architecture Insights

- **Typ niesie rozróżnienie, którego nikt nie konsumuje.** `EmailResult` to najbliższy repozytorium wzorzec wyniku rozstrzygającego (potwierdzone przy badaniu S-02: pozostałe moduły w `src/lib/` nie mają kanału błędu). Wzorzec jest dobry; brakuje wyłącznie odczytu po stronie wywołującego.
- **Zapis przed wysyłką jest świadomą decyzją** i nie należy jej odwracać — treść parafianina nie może przepaść przez awarię kanału powiadomień. Problem leży w tym, co dzieje się **po** nieudanej wysyłce, nie w kolejności.
- **Projekt konsekwentnie przenosi stan przez adres URL** (`&mail=0`, `?error=`, filtry panelu). Dla stanu, który ma przeżyć odświeżenie, ten nośnik nie wystarcza — i to jest różnica między „parafianin zobaczył komunikat" a „awaria jest widoczna po fakcie".
- **Kanał obserwowalności jest już opłacony i włączony.** Nie trzeba niczego wybierać ani instalować; trzeba zacząć pisać.

## Historical Context (from prior changes)

- `context/foundation/roadmap.md:90` — granica zakresu F-01: „widoczność błędów **kanału e-mail**, nie telemetria całej aplikacji. (…) jeśli rezultat zaczyna brzmieć »mamy obserwowalność«, zakres się rozlał".
- `context/foundation/roadmap.md:85` — F-01 odblokowuje S-03: „powiadomienie, które po cichu nie dojdzie, jest gorsze niż jego brak".
- `context/foundation/roadmap.md:165` — `## Parked`: „Śledzenie błędów, metryki i dashboardy" są świadomie odstawione.
- `context/foundation/roadmap.md:131` — S-03 Risk: dostarczalność stoi na adresie Gmail bez SPF i DKIM. **Mail przyjęty przez Brevo z `ok: true` i mail, który dotarł do skrzynki, to dwie różne rzeczy** — tego rozróżnienia ten kod nie robi i nie może.
- `src/pages/dashboard.astro:70-72` — komentarz dopisany 2026-12-21 wskazuje F-01 jako miejsce ustalenia konwencji logowania; błąd bazy w panelu czeka na ten sam mechanizm.
- `context/changes/priest-adds-handling-note/research.md` — ustalenia o `src/lib/`, konwencji testów i braku testów endpointów obowiązują tu tak samo.
- `context/foundation/lessons.md` **L-02** — granica przeglądarka↔serwer; dotyczy wyłącznie, jeśli plan doda pole formularza (np. ponowienie wysyłki).

## Related Research

`context/changes/priest-adds-handling-note/research.md` (2026-12-21) — ten sam obszar `src/lib/` i `src/pages/api/`, pełny obraz tabeli `submissions`, wzorzec `add column` i konwencja testów. Drugi artefakt badawczy w projekcie.

## Open Questions

Wszystkie wymagają decyzji użytkownika.

1. **Co znaczy „widoczna po fakcie"** — log w Workers Logs (7 dni, zero kosztu, zero zależności), trwała kolumna w `submissions`, czy sygnał w panelu księdza? To rozstrzyga rozmiar wycinka i jest jedynym pytaniem, które musi paść przed planowaniem.
2. **Czy wyjątek z `fetch` naprawiamy w tym wycinku.** To nie jest widoczność, tylko utrata danych — ale leży dokładnie na tej samej ścieżce i naprawa to `try/catch` z jednym wariantem `EmailResult` więcej. Pominięcie zostawia znaną dziurę; dołożenie lekko rozszerza Outcome.
3. **Czy rozróżnienie `not_configured` / `send_failed` ma dojść do parafianina**, czy wystarczy w logu. Dziś oba dają ten sam komunikat, a tylko jedno warto ponowić.
4. **Czy powstaje ścieżka ponowienia wysyłki kodu** i czy wtedy wiersze z nieudaną wysyłką nadal liczą się do limitu 3/dobę.
5. **Czy kanał e-mail dołącza do `configStatuses`** i czy baner o wyłączonych mailach widzi parafianin, czy tylko ksiądz.
6. **Co zrobić z dwoma nieprawdziwymi tekstami** — komentarzem `email.ts:51` i obietnicą `odrzucone.astro:11-12`. Poprawić tekst czy zachowanie.
7. **Czy `.env.example` dostaje zmienne `BREVO_*`.** Poza Outcome, ale to ta sama klasa problemu: kanał, o którego istnieniu nie wiadomo.
