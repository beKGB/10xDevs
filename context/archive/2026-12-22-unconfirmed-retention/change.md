---
change_id: unconfirmed-retention
title: Niepotwierdzone zgłoszenie znika po 12 godzinach
status: archived
created: 2026-12-22
updated: 2026-12-23
archived_at: 2026-12-23T11:25:04Z
---

## Notes

Niepotwierdzone zgłoszenie ma przestać istnieć po 12 godzinach. Dziś żyje bezterminowo: pozycja #1 rankingu z context/domain/domain-distillation.md (reguła R-32, status `ignored`) — wiersz `pending_confirmation` trzyma pełną treść prywatnej sprawy, od F-02 jest niewidoczny dla księdza (polityka RLS `status <> 'pending_confirmation'` w `supabase/migrations/20261222110000_hide_unconfirmed_from_admin.sql:33-35`), więc nikt go nigdy nie przejrzy ani nie zamknie, a jednocześnie zajmuje miejsce w limicie dobowym.

DECYZJE UŻYTKOWNIKA (2026-12-22), nie podważaj ich:

1. Kasujemy CAŁY wiersz, nie zerujemy pól. Po 12 godzinach od `created_at`.
2. Niepotwierdzona próba nadal zajmuje jedną z trzech prób na dobę — NIE dokładamy żadnego mechanizmu, którego **celem** byłoby zwolnienie limitu wcześniej. Wyzwalacz `enforce_daily_submission_limit` zostaje bez zmian. **Czytaj razem z punktem 3**: samo kasowanie wiersza zwalnia miejsce w limicie jako skutek uboczny, i to jest świadomie przyjęte.
3. Świadomy skutek do zapisania w planie: okno limitu jest przesuwne 24 h, a wiersz znika po 12 h, więc niepotwierdzona próba blokuje miejsce przez 12 h zamiast 24. Z jednego adresu wychodzi do 6 niepotwierdzonych zgłoszeń na dobę zamiast 3. Uznane za akceptowalne — takie zgłoszenie i tak nie dociera do księdza.

FAKTY Z KODU, zweryfikowane przy destylacji domeny — sprawdź je, nie przyjmuj na wiarę:

- Kod weryfikacyjny wygasa po 30 minutach (`CODE_TTL_MINUTES` w `src/pages/api/submissions.ts:14`), a `confirm_submission` odrzuca przeterminowany kod (`supabase/migrations/20261217160000_confirmation_code.sql:39-41`). Wiersz starszy niż 30 minut NIGDY nie stanie się zgłoszeniem.
- Kolumna `code_expires_at` jest nullable, bez `default` i bez `check` — wartość ustawia wyłącznie aplikacja. Regułę retencji opieraj na `created_at`, nie na `code_expires_at`, bo tamtego pola nic nie gwarantuje.
- W CAŁYM repozytorium nie ma żadnego harmonogramu: przeszukane `wrangler.jsonc` (`cron`, `trigger`, `queue`, `scheduled`), `supabase/migrations/*.sql` (`pg_cron`, `cron.schedule`), `.github/workflows/*.yml` (`schedule`), `src/**`, `scripts/*.mjs` (`setInterval`) — zero trafień. To jest pierwszy mechanizm czasowy w tym projekcie i trzeba go wybrać świadomie.
- Nie ma polityki DELETE dla żadnej roli (świadoma decyzja, komentarz w `20261217090000_create_submissions.sql:99`, potwierdzona w `20261222110000:30`). Sześć migracji kasowało wiersze rolą uprzywilejowaną, poza RLS. Każde rozwiązanie kasujące musi powiedzieć, czyimi uprawnieniami działa i dlaczego to nie otwiera furtki dla roli `anon` ani `authenticated`.

KANDYDACI NA MECHANIZM do rozważenia w badaniu — wybierz uzasadnieniem, nie upodobaniem:

- (a) `pg_cron` w Supabase — reguła mieszka obok danych, tak jak każde inne zabezpieczenie w tym projekcie (RLS, wyzwalacz limitu, `confirm_submission`). Sprawdź dostępność rozszerzenia na planie darmowym.
- (b) leniwe czyszczenie w istniejącym wyzwalaczu `before insert` — zero harmonogramu, ale przy braku ruchu nic się nie dzieje.
- (c) Cloudflare Cron Trigger — wymaga handlera `scheduled`, a adapter `@astrojs/cloudflare` eksportuje handler `fetch`; sprawdź, czy to w ogóle wykonalne bez własnego entrypointu.
- (d) zaplanowany workflow GitHub Actions wołający endpoint — potrzebuje sekretu i nowej publicznej ścieżki; najsłabszy kandydat pod kątem bariery prywatności.

OGRANICZENIA:

- Bariera prywatności z PRD obejmuje też logi: do logu nie trafia treść zgłoszenia, notatka księdza ani adres parafianina. Jeśli kasowanie ma zostawiać ślad, to wyłącznie liczba usuniętych wierszy.
- Nigdy `grant ... to service_role` na `public.submissions`.
- Baza produkcyjna i testowa `parish-test` mają to samo hasło — nie wkleja się go do czatu, nie pisze do produkcji.
- lessons.md L-03: migracja zasiewająca idzie w parze ze sprzątającą; `delete` w komentarzu nie jest mechanizmem.
- 18 testów e2e musi przejść bez zmiany asercji.

## Procedura operacyjna: wycofanie harmonogramu

Para sprzątająca do migracji `20261223091000_schedule_unconfirmed_purge.sql` **nie jest
commitowana jako migracja** — wykonałaby się w tym samym `db push` i skasowała harmonogram,
który właśnie założyliśmy. Reguła L-03 dotyczy jednorazowego zasiewu danych, nie zadania
cyklicznego. Dlatego polecenie wycofujące żyje tutaj:

```sql
-- Zatrzymuje kasowanie natychmiast, bez wdrażania kodu.
select cron.unschedule('purge-unconfirmed-submissions');

-- Kontrola:
select jobname, schedule, active from cron.job;
```

Wycofanie zatrzymuje kasowanie **na przyszłość**. Wierszy już usuniętych nie da się
odzyskać — Supabase na planie darmowym nie ma przywracania do punktu w czasie.

Sama funkcja `public.purge_unconfirmed_submissions()` może zostać w bazie po wycofaniu
harmonogramu: bez zadania nikt jej nie woła, a `revoke execute from public` sprawia, że
nie da się jej wywołać inaczej niż jako `postgres`.

## Upoważnienia nadane w trakcie przebiegu (2026-12-23)

Autonomiczny przebieg `/10x-goal-implement` zatrzymał się przy wstępnym sprawdzeniu bramek:
`npx supabase db reset` okazał się nieuruchamialny, bo na maszynie nie ma Dockera
(`docker: command not found`). Użytkownik odblokował przebieg dwiema osobnymi zgodami:

1. **`supabase db push --project-ref` na `parish-test`** — agent może aplikować migracje
   na zdalną bazę testową. Bez tego `assertNoSchemaDrift` wywraca wszystkie e2e przed
   startem, gdy tylko w repo pojawi się nowy plik migracji.
2. **`supabase db push` na produkcję, obie migracje** — zgoda udzielona osobno, po
   wyjaśnieniu, że hasło produkcyjne jest identyczne z testowym i leży w `.env.test`,
   więc jedyną barierą była dyscyplina, nie brak dostępu.

**Kolejność jest wiążąca:** produkcja dopiero po zielonym przebiegu wszystkich trzech faz
na `parish-test`. Przed migracją harmonogramu agent odczytuje i raportuje licznik

```sql
select count(*) from public.submissions
where status = 'pending_confirmation' and created_at < now() - interval '12 hours';
```

żeby było wiadomo, ile wierszy zniknie przy pierwszym przebiegu zadania. Sam odczyt
licznika nie narusza bariery prywatności z PRD.

Czego ta zgoda **nie** obejmuje: jakiegokolwiek innego zapisu do produkcji poza tymi
dwiema migracjami, i `supabase link` (CLI celuje w produkcję — zawsze `--project-ref`).


## Znalezisko przy wdrożeniu: produkcja nie miała F-02 (2026-12-23)

`supabase db push --dry-run` na produkcję pokazał **trzy** migracje do zastosowania,
nie dwie objęte upoważnieniem. `supabase migration list --project-ref bhiowsddcwepzioytdnp`
potwierdził: `20261222110000_hide_unconfirmed_from_admin.sql` miała `remote: ""`.

**Czyli od 22 grudnia do 23 grudnia ksiądz widział na produkcji niepotwierdzone
zgłoszenia z pełną treścią, nazwiskiem i adresem** — dokładnie ten defekt, dla którego
F-02 powstało. Wycinek był w repo jako `done` i zarchiwizowany, ale do bazy produkcyjnej
nie dojechał. Przez to część uzasadnień w `plan.md` („od F-02 ksiądz ich nie widzi")
była na produkcji nieprawdziwa w chwili pisania planu.

Przebieg autonomiczny zatrzymał się przed `db push` i oddał decyzję użytkownikowi.
Decyzja: wysłać wszystkie trzy. Wykonane 2026-12-23, zweryfikowane zapytaniem do
`pg_policies` — obie polityki administratora niosą `status <> 'pending_confirmation'`.

**Przyczyna systemowa, nierozwiązana tą zmianą.** Migracje bazy idą w tym projekcie
ręcznie i nic nie pilnuje, że baza produkcyjna nadąża za `supabase/migrations/`.
`assertNoSchemaDrift` (`tests/e2e/guards.ts`) chroni wyłącznie bazę testową, a job
`deploy` w CI wdraża tylko Workera. Dryf schematu produkcji jest dziś niewidoczny
do czasu, aż ktoś przypadkiem go zauważy — tutaj zauważył go `--dry-run` przy innej
pracy. Kandydat na osobny wycinek.

## Stan produkcji po wdrożeniu (2026-12-23)

Licznik odczytany przed migracją harmonogramu (same liczby, bez treści):

| | |
|---|---|
| niepotwierdzone razem | 2 |
| z tego starsze niż 12 h — znikną przy pierwszym przebiegu | 2 |
| potwierdzone | 6 |
| obsłużone | 4 |
| wszystkie | 12 |

Zweryfikowane po `db push`: zadanie `purge-unconfirmed-submissions` aktywne
(`0 * * * *`), funkcja obecna, `has_function_privilege` dla `anon`, `authenticated`
i `service_role` zwraca `false` dla każdej z trzech ról.
