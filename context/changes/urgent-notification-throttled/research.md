---
date: 2026-12-22T12:20:04+01:00
researcher: Krystian Jaworski
git_commit: 24ce3c26ee708876fd3b846477e20addb378bfd6
branch: main
repository: 10xDevs
topic: "Powiadomienie o sprawie pilnej z limitem raz dziennie — ugruntowanie S-03"
tags: [research, codebase, urgent, email, throttling, rls]
status: complete
last_updated: 2026-12-22
last_updated_by: Krystian Jaworski
---

# Research: Powiadomienie o sprawie pilnej, najwyżej raz dziennie

**Date**: 2026-12-22T12:20:04+01:00
**Researcher**: Krystian Jaworski
**Git Commit**: 24ce3c26ee708876fd3b846477e20addb378bfd6
**Branch**: main
**Repository**: 10xDevs

## Research Question

Ugruntować wycinek S-03: ksiądz dostaje e-mail o sprawie pilnej, najwyżej raz dziennie z jednego źródła. Decyzja użytkownika przy otwieraniu zmiany: powiadomienie niesie **wyłącznie sygnał**, bez treści, nazwiska i adresu parafianina.

Siedem pytań: ścieżka flagi pilności, stan modułu e-mail po F-01, istniejące mechanizmy okna czasowego, definicja „źródła", miejsce na stan „wysłano dziś", skąd wziąć adres księdza, istniejące pokrycie testowe.

## Summary

**Wycinek jest w całości greenfield.** `is_urgent` zapisuje się przy wstawieniu i jest czytana wyłącznie przez dwie plakietki oraz filtr i sortowanie w panelu (`src/pages/dashboard.astro:52`, `:58`, `:292-294`). Żaden trigger, żadna funkcja, żaden kod nie reaguje dziś na pilność. Nic w repozytorium nie liczy wysłanych powiadomień — jedyne, co liczy cokolwiek w oknie czasowym, to trigger limitu zgłoszeń, a on liczy **wiersze**, nie wiadomości.

**Trzy twarde ograniczenia przesądzają kształt rozwiązania, zanim ktokolwiek napisze linijkę kodu:**

1. **Rola `anon` może na tabeli `submissions` wyłącznie `INSERT`.** Nie ma SELECT ani UPDATE i mieć nie powinna (`20261217090000:85-86` zakazuje tego wprost). Pytanie „czy ktoś był już dziś powiadomiony?" wymaga odczytu **innych wierszy**, więc jest nieosiągalne z aplikacji przez PostgREST. To jest dokładnie ten sam problem, który repozytorium rozwiązało już dwa razy — i oba razy tak samo.
2. **Adresu księdza nie zna nic w kodzie, i to celowo.** Migracja zasiewająca administratora mówi: *„Adres e-mail celowo NIE jest tu zapisany — to repozytorium jest publiczne"* (`20261217113000:3`). `parish_admins` trzyma sam `user_id`. Żadna funkcja, widok ani polityka nie wystawia adresu.
3. **Baza nie potrafi wysłać e-maila.** Brak `pg_net`, brak `pg_cron`, brak Edge Functions, brak KV i cronów w `wrangler.jsonc`. Decyzja o wysyłce może mieszkać w bazie; samo wysłanie musi zostać w aplikacji.

**Najpoważniejsze ustalenie dotyczy jednak nie kodu, tylko PRD: dwa zdania reguły domenowej są ze sobą sprzeczne** i rozstrzygnięcie zmienia implementację. Zob. Open Questions #1 — to jedyna rzecz blokująca planowanie.

## Detailed Findings

### Flaga pilności — dziś martwa poza wyglądem

| Miejsce | Kotwica |
|---|---|
| Checkbox w formularzu, bez JS | `src/pages/zgloszenie.astro:112-124` |
| Parsowanie: `value === "on"` | `src/pages/api/submissions.ts:30` |
| Ładunek insertu | `src/pages/api/submissions.ts:114` |
| Kolumna `is_urgent boolean not null default false` | `20261217090000_create_submissions.sql:59` |
| Zwracana przez `submission_status()` | `20261217121000:19-28` |
| Filtr i sortowanie w panelu | `src/pages/dashboard.astro:52`, `:57-58` |
| Plakietka „Pilne" u księdza i u parafianina | `dashboard.astro:292-294`, `status/[token].astro:87-91` |

**Nic poza tym.** Zakres przeszukania negatywnego: `grep -rniE "is_urgent|isUrgent|urgent|pilne"` po całym repozytorium; wszystkie 20 migracji; wszystkie funkcje SQL (`is_parish_admin`, `submission_status`, `enforce_daily_submission_limit`, `confirm_submission`); brak katalogu `supabase/functions/`; brak `pg_net`.

Warto odnotować rozjazd: `src/components/Welcome.astro:163` obiecuje użytkownikowi, że „ksiądz dostanie wtedy dodatkowe powiadomienie". Dziś to nieprawda.

### Moduł e-mail po F-01

`EmailResult` ma cztery warianty (`src/lib/email.ts:19-23`): `ok`, `not_configured`, `send_failed` z detalem, `network_error` z detalem. Powierzchnia eksportu to pięć rzeczy: `send`, `emailFailureMessage`, `confirmationEmail`, `rejectionEmail` i dwa typy. **Nie ma buildera powiadomienia ani helpera przyjmującego innego odbiorcę niż `to` w `send()`.**

Strażnik konfiguracji (`src/lib/email.ts:59-61`) wymaga `BREVO_API_KEY` **i** `BREVO_SENDER_EMAIL`; `BREVO_SENDER_NAME` ma domyślną wartość i nie bramkuje. Logowanie awarii to jedno `console.error` z kodem przyczyny i detalem dostawcy — **nigdy odbiorca, temat ani treść** (`:40-49`), bo bariera prywatności z PRD obejmuje też log.

**Dwa wywołania `send()` w całym `src/`**, oba w `src/pages/api/submissions.ts`: odmowa za wulgaryzmy (`:94`) i kod potwierdzający (`:141`). Oba wysyłają **do parafianina** (`to: email`). Żadna ścieżka nie pisze dziś do księdza.

Konwencja wiadomości: otwarcie `"Dzień dobry,"`, druga osoba liczby pojedynczej, czysty tekst bez HTML, bez stopki i podpisu. `rejectionEmail()` nie przyjmuje **żadnych** argumentów i nie osadza niczego — to dobry precedens dla powiadomienia, które ma być samym sygnałem.

### Okno czasowe — istnieje dokładnie jedno

`supabase/migrations/20261217122000_daily_submission_limit.sql:21-24`:

```sql
select count(*) into recent_count
from public.submissions
where email = new.email
  and created_at >= now() - interval '1 day';
```

- Liczy **wiersze**, nie wiadomości.
- „To samo źródło" = kolumna `email`, porównanie surowym `=`. Normalizacja (`toLowerCase`) żyje **tylko w aplikacji** (`src/pages/api/submissions.ts:85`), więc wstawienie wprost przez PostgREST z inną wielkością liter liczyłoby się jako inne źródło.
- Okno **przesuwne 24 h**, nie kalendarzowe.
- Próby niepotwierdzone liczą się; odrzucone za wulgaryzmy nie, bo nigdy nie docierają do bazy.

Uzasadnienie, dlaczego reguła mieszka w bazie, jest w nagłówku migracji (`:3-7`) i stosuje się **dosłownie** do S-03: *„rola anon nie ma prawa SELECT na submissions i mieć go nie powinna, więc policzenie zgłoszeń po stronie klienta wymagałoby wystawienia funkcji ujawniającej, ile razy pisał dany adres"* oraz *„limit obowiązuje każdą ścieżkę zapisu, także przyszłe"*.

Adres IP świadomie odrzucono jako identyfikator źródła (`:9-11`): *„oznaczałby przechowywanie danych osób pytających o spowiedź"*.

**Nic nie liczy wysłanych wiadomości.** Zakres przeszukania: `grep -rniE "notified|notification|sent_at|last_sent|email_count|emails_sent|notify|digest|powiadomie"` po `src/`, `supabase/`, `scripts/`, `tests/`. Trzy trafienia, wszystkie nieistotne (proza marketingowa i zakomentowany blok Supabase Auth). Moduł e-mail jest celowo bezstanowy (`src/lib/email.ts:9-10`).

### Dwa precedensy na dokładnie ten problem

Repozytorium rozwiązało już dwukrotnie problem „anon musi wywołać regułę, której danych nie wolno mu czytać":

1. **Trigger `before insert`** — `enforce_daily_submission_limit()` (`20261217122000:12-39`), `security definer`, liczy wiersze ponad granicą RLS, przerywa wyjątkiem z `errcode = 'P0001'`.
2. **Funkcja-furtka `security definer`** — `confirm_submission(uuid, text)` (`20261217160000:20-60`), uzasadniona jako *„rola anon nie ma ani SELECT, ani UPDATE na tabeli i mieć nie powinna. Funkcja jest jedyną furtką i robi dokładnie jedną rzecz"*, z `revoke execute from public` + `grant execute to anon, authenticated`.

Różnica istotna dla S-03: trigger potrafi **zablokować**, ale nie potrafi **powiedzieć aplikacji**, czy ma wysłać e-mail. Funkcja-furtka potrafi zwrócić wartość. Powiadomienie wymaga decyzji przekazanej do aplikacji, więc wzorzec nr 2 jest tym właściwym.

**Atomowość jest tu wymagana, nie opcjonalna.** Sprawdzenie „czy był dziś e-mail" i zapis „właśnie wysyłam" muszą być jedną operacją, inaczej dwa równoległe zgłoszenia pilne przejdą oba przez sprawdzenie i poślą dwa e-maile. Funkcja `security definer` robiąca `update ... where not exists (...)` i zwracająca liczbę zmienionych wierszy daje to za darmo.

### Konwencje migracji, których plan musi trzymać

- Nazwa: `YYYYMMDDHHmmss_snake_case.sql`, znacznik czasu **ręcznie wybrany okrągły**, kodujący kolejność, nie realny zegar.
- Nagłówek: blok komentarza po polsku **przed** jakimkolwiek DDL, median ~12 linii, zawierający identyfikator wymagania, **dlaczego a nie co**, odwołania do innych migracji z kotwicami linii, jawną listę rzeczy świadomie nieruszanych i instrukcję wycofania.
- Polityki: zawsze `drop policy if exists` + `create policy`, nigdy `alter`.
- Funkcje: zawsze `security definer` + `set search_path = public`, zawsze z uzasadnieniem w komentarzu, zawsze `revoke execute from public` + jawny `grant`.
- Trigger: `drop trigger if exists` + `create trigger`. W repozytorium jest dokładnie jeden.
- Cztery migracje z 2026-12-21 są celowo **bez polskich znaków diakrytycznych** (`20261221103000:11-12` — „żeby nie ryzykować kodowania przy transporcie migracji"), wcześniejsze i późniejsze używają pełnej polszczyzny.

### Gdzie trzymać stan „powiadomiono"

Precedens dla kolumny jest mocny i wprost dotyczy tej sytuacji — `20261221130000_handling_note.sql:15-18`: *„Bez indeksu i bez zmian polityk ani grantów: `grant select, update on table public.submissions to authenticated` jest tabelowy, a polityka `admin_update_submissions` ogranicza wiersze, nie kolumny — nowa kolumna jest objęta automatycznie."*

Trzy kolumny dodano w ten sposób: `access_token` (`20261217121000:6-7`), `confirmation_code` + `code_expires_at` (`20261217160000:10-12`), `handling_note` (`20261221130000:19-20`). Wszystkie przez `add column if not exists`, nullable, bez `check`.

Polityki INSERT ograniczają **wyłącznie** `status` (`with check (status = 'pending_confirmation')`), więc `anon` może już dziś zapisać dowolną inną kolumnę przy wstawieniu — robi to dla `access_token`, `confirmation_code` i `code_expires_at`.

Nowa tabela ma tylko jeden precedens (`parish_admins`) i wymagałaby własnych grantów oraz polityk; nadanie ich rolom `anon`/`authenticated` wystawiłoby „kto i kiedy był powiadamiany" dowolnemu anonimowemu wywołaniu przez PostgREST — odwrotność postawy z `20261217090000:85-86`.

### Powierzchnia testowa

17 testów e2e w `tests/e2e/`, `db-client.ts` daje gotowe `withDb`, `readSubmissionStatus`, `setCodeExpiry`, `grantParishAdmin`. Vitest stubuje `astro:env/server` wartościami `undefined` (`vitest.config.ts:22-34`), więc `createClient()` zwraca tam `null`, a `send()` zawsze zwraca `not_configured` — **funkcja czysta jest testowalna jednostkowo, cokolwiek dotykającego Supabase albo Brevo nie jest.**

**W testach Brevo jest wyłączone strukturalnie, nie przypadkiem.** `playwright.config.ts:20-24` **nadpisuje** `.dev.vars` dokładnie dwiema zmiennymi przed startem podglądu, więc nawet gdyby `.env` niosło klucze Brevo, serwer by ich nie zobaczył. W CI job `smoke` zapisuje te same dwie zmienne (`ci.yml:46-50`); `BREVO_API_KEY` pojawia się wyłącznie w jobie `deploy`.

Konsekwencja wprost z cookbooka (`test-plan.md:168`): *„Granica e-mail: w testach Brevo jest wyłączone, `send()` zwraca `not_configured`. Asertuj ścieżkę zapisu, nie dostarczenie wiadomości."*

Plan testów ma już na to ryzyko **#5** (`test-plan.md:47`), z najtańszą warstwą **„integracja na bazie"** i jawnie nazwanym antywzorcem: *„mockowanie zegara i licznika naraz — zostaje tautologia"* (`:67`). §6.5 cookbooka jest nadal `TBD` i czeka właśnie na ten wzorzec.

Wzorzec na regułę zależną od czasu istnieje i działa — `tests/e2e/confirmation.spec.ts:77-99` **przesuwa dane, nie zegar**: cofa `code_expires_at` przez `db-client.ts`, a sama reguła SQL biegnie nietknięta.

## Code References

- `src/pages/zgloszenie.astro:112-124` — checkbox pilności
- `src/pages/api/submissions.ts:30` — parsowanie `is_urgent`; `:85` normalizacja adresu; `:109-118` ładunek insertu; `:94`, `:141` jedyne wywołania `send()`; `:122` rozpoznanie błędu limitu po podciągu
- `src/lib/email.ts:19-23` warianty wyniku; `:45-49` logowanie; `:59-61` strażnik; `:140-194` buildery wiadomości
- `src/lib/supabase.ts:9` — klient na kluczu anonimowym z ciasteczkami sesji
- `supabase/migrations/20261217090000_create_submissions.sql:59` kolumna `is_urgent`; `:72-74` indeks `(email, created_at desc)`; `:81-99` polityki; `:85-86` celowy brak SELECT dla anon
- `supabase/migrations/20261217101500_grant_table_privileges.sql:15-16` — uprawnienia tabelowe
- `supabase/migrations/20261217113000_seed_first_parish_admin.sql:3-6` — dlaczego adresu księdza nie ma w repozytorium
- `supabase/migrations/20261217122000_daily_submission_limit.sql:1-39` — jedyne okno czasowe, wraz z uzasadnieniem
- `supabase/migrations/20261217160000_confirmation_code.sql:16-17`, `:20-60` — wzorzec funkcji-furtki
- `supabase/migrations/20261221130000_handling_note.sql:15-20` — precedens dodania kolumny bez zmian grantów
- `astro.config.mjs:17-27` — pięć zmiennych w `env.schema`, wszystkie opcjonalne sekrety
- `playwright.config.ts:20-24` — nadpisanie `.dev.vars` dwiema zmiennymi
- `context/foundation/test-plan.md:47`, `:67` — ryzyko #5 i wskazówka odpowiedzi; `:168` reguła o granicy e-mail
- `tests/e2e/confirmation.spec.ts:77-99` — wzorzec reguły zależnej od czasu

## Architecture Insights

- **Granica uprawnień jest tu projektem, nie przeszkodą.** Każda reguła domenowa, która musi czytać cudze wiersze, została dotąd zepchnięta do bazy — raz jako trigger, raz jako funkcja-furtka. S-03 jest trzecim przypadkiem tej samej klasy i powinien wyglądać jak drugi, bo musi **zwrócić decyzję**, a nie tylko zablokować zapis.
- **Decyzja i wysyłka muszą być rozdzielone.** Baza nie ma jak wysłać e-maila, aplikacja nie ma jak policzyć wierszy. Jedyny podział, który działa: baza rozstrzyga i rezerwuje, aplikacja wysyła.
- **Rezerwacja musi być atomowa.** Sprawdzenie i zapis w dwóch krokach dopuszczają podwójną wysyłkę przy dwóch równoczesnych zgłoszeniach.
- **Powiadomienie jest skutkiem ubocznym, nie częścią kontraktu z parafianinem.** Dzisiejsze `send()` wpływa na to, co parafianin widzi (parametr `mail=`). Powiadomienie księdza nie powinno — awaria tej wysyłki nie jest problemem parafianina i nie ma czego mu komunikować.
- **Stan „powiadomiono" jest jedynym obserwowalnym śladem w testach.** Skoro Brevo jest w testach wyłączone strukturalnie, test może asertować wyłącznie zapis w bazie. To nie jest ograniczenie testu — to argument za tym, żeby rezerwacja zostawiała ślad.

## Historical Context (from prior changes)

- `context/archive/2026-12-21-email-failure-visibility/` (F-01) — dała `EmailResult` z czterema wariantami, logowanie awarii i regułę „kod w adresie, tekst po stronie strony". Bez niej awaria powiadomienia byłaby niewidoczna.
- `context/archive/2026-12-22-unconfirmed-stays-private/` (F-02) — zawęziła politykę SELECT admina o `status <> 'pending_confirmation'`. Istotne dla S-03: powiadomienie wychodzi przy **wstawieniu**, czyli gdy wiersz jest jeszcze `pending_confirmation` i ksiądz go **nie widzi**. Link z e-maila zaprowadzi go do panelu, w którym tej sprawy jeszcze nie ma.
- `context/archive/2026-12-21-testing-critical-path-coverage/research.md` — ustaliło, że `service_role` nie ma uprawnień do `submissions` i że nadanie ich zostało świadomie odrzucone.
- `context/foundation/lessons.md` L-02 — granica przeglądarka-serwer zwraca `string | null`; dotyczy każdego nowego pola formularza. L-03 — dane testowe w bazie współdzielonej wymagają znacznika i migracji sprzątającej.

## Related Research

- `context/archive/2026-12-21-testing-critical-path-coverage/research.md` — ścieżka zapisu, role bazodanowe, potwierdzanie kodem.

## Open Questions

1. **PRD sam sobie przeczy, i to rozstrzygnięcie zmienia implementację.** Dwa zdania tej samej reguły mówią co innego:
   - `prd.md:101`: *„oznaczenie «pilne» skutkuje dodatkowym powiadomieniem e-mail do księdza co najwyżej raz dziennie **z danego źródła**"* → limit **na parafianina**: dwudziestu różnych parafian daje dwadzieścia e-maili.
   - `prd.md:103`: *„Ksiądz ... dostaje **najwyżej jedno** powiadomienie e-mail o pilnej sprawie dziennie, nawet jeśli tego dnia oznaczono jako pilne więcej zgłoszeń"* → limit **globalny**: jeden e-mail na dobę, kropka.

   Różnica nie jest kosmetyczna. Wariant per-źródło chroni przed nadużywaniem priorytetu przez jedną osobę, ale **w ogóle nie chroni skrzynki księdza**. Wariant globalny chroni skrzynkę, ale pierwsza pilna sprawa dnia „zużywa" powiadomienie — kolejna, być może poważniejsza, pójdzie bez e-maila. **Owner: user. Block: tak — bez tego nie da się napisać warunku w SQL.**

2. **Skąd adres księdza.** Funkcja SQL zwracająca adres jest wykluczona: wysyłka biegnie na kluczu anonimowym, który jest publiczny, więc taka funkcja ujawniałaby adres księdza każdemu. Zostaje zmienna środowiskowa obok `BREVO_*`, deklarowana w `astro.config.mjs` jako opcjonalny sekret. Wymaga ustawienia przez użytkownika w GitHubie i na Workerze — bramka ręczna przed implementacją. **Owner: user. Block: nie dla planu, tak dla weryfikacji.**

3. **Powiadomienie prowadzi do panelu, w którym sprawy jeszcze nie ma.** Po F-02 ksiądz nie widzi zgłoszeń `pending_confirmation`, a powiadomienie wychodziłoby przy wstawieniu — czyli przed potwierdzeniem kodem. Ksiądz dostałby e-mail „jest pilna sprawa", kliknął i zobaczył pustą listę. Trzy wyjścia: wysyłać dopiero po potwierdzeniu (opóźnienie, ale spójne), wysyłać przy wstawieniu i pogodzić się z rozjazdem, albo zmienić treść na taką, która tego nie obiecuje. **Owner: user. Block: nie, ale przesądza, gdzie wpiąć wywołanie.**

4. **`Welcome.astro:163` obiecuje powiadomienie, którego nie ma.** Po tym wycinku obietnica stanie się prawdziwa — warto sprawdzić, czy jej brzmienie zgadza się z wybranym wariantem limitu. Drobiazg, poza zakresem blokującym.
