---
title: Ksiądz usuwa zgłoszenie (FR-014)
created: 2026-12-30
status: wdrożone
---

# FR-014 — ksiądz usuwa zgłoszenie z panelu

## Po co

Panel księdza miał trzy z czterech operacji na zgłoszeniu: zakładanie (formularz
parafianina), odczyt (lista i strona statusu) i zmianę (status, notatka).
Usuwania nie było dla **żadnej roli aplikacji** — jedynym kasującym był
`purge_unconfirmed_submissions()` wołany przez właściciela tabeli, czyli reguła
retencji, a nie czyjaś decyzja.

Dwie sytuacje w parafii nie miały wobec tego żadnej ścieżki: parafianin prosi
o wycofanie sprawy, oraz ta sama sprawa przychodzi dwa razy. Jedyną odpowiedzią
było „nie da się".

## Co zostało zrobione

| warstwa     | zmiana                                                                                                     |
| ----------- | ---------------------------------------------------------------------------------------------------------- |
| baza        | `20261230120000` — polityka `admin_delete_submissions` **oraz** `grant delete ... to authenticated`        |
| endpoint    | `src/pages/api/submissions/delete.ts` — osobny od `handle.ts`                                              |
| panel       | `src/pages/dashboard.astro` — rozwijany blok z ostrzeżeniem, formularz **poza** formularzem notatki        |
| log         | nowy obszar `delete` w `src/lib/logging.ts`                                                                |
| komunikaty  | `delete_id_invalid`, `delete_failed` w `src/lib/form-errors.ts`                                            |
| testy       | `tests/e2e/delete-submission.spec.ts` (3 przypadki), `submissionExists` w `tests/e2e/db-client.ts`         |
| dokumentacja | PRD FR-014 i §Access Control, `test-plan.md` §6.6 „Etap FR-014"                                           |

## Cztery decyzje warte zapamiętania

**Sam `create policy` nie wystarcza.** Projekt nadaje uprawnienia tabelowe
operacja po operacji (`20261217101500`), więc `authenticated` miał SELECT,
UPDATE i INSERT, ale nie DELETE. Pierwsze uruchomienie testu skończyło się
odpowiedzią 503, a wiersz został nietknięty: PostgREST zwraca `42501` zanim
polityka w ogóle dojdzie do głosu. Dopiero `grant delete` domyka ścieżkę.
To jest **zmierzone, nie przewidziane** — i jest to argument za tym, żeby
testować politykę zapytaniem, a nie czytaniem migracji.

**Kasować można tylko to, co się widzi.** Polityka powtarza warunek
z `admin_select_submissions` — `is_parish_admin() and status <> 'pending_confirmation'`.
Wiersz niepotwierdzony nie jest dla księdza celem kasowania, bo nie jest dla
niego celem niczego; znika sam po upływie okna retencji.

**Osobny endpoint, nie trzeci przycisk w `handle.ts`.** Tamten formularz niesie
notatkę i rozróżnia dwie akcje **nieniszczące**. Dołożenie do niego akcji
nieodwracalnej znaczyłoby, że pomyłka w polu `action` kasuje sprawę zamiast
zapisać notatkę.

**Bez miękkiego kasowania.** Kolumna `deleted_at` trzymałaby treść prywatnej
sprawy dalej w tabeli — dokładnie to, przed czym broni bariera z PRD —
tyle że bez śladu widocznego dla parafianina, który prosił o usunięcie.

## Weryfikacja

- `npx astro check` 0 błędów, `npm run lint` czysto, `npm test` 154 testy, `npm run build` przechodzi
- `npx playwright test` — 23 testy zielone (było 20 przed tą zmianą)
- **Celowe zepsucie:** zdjęcie polityki `admin_delete_submissions` z bazy testowej
  zaczerwieniło test 3.1 i tylko jego; po odtworzeniu polityki test znów zielony.
  Dowodzi, że test mierzy regułę w bazie, a nie zachowanie interfejsu.
- `npm run db:types` — plik typów bez zmian, bo zmiana nie rusza kształtu schematu

## Czego ta zmiana nie robi

Nie zawiadamia parafianina o usunięciu jego zgłoszenia i nie prowadzi rejestru
usunięć. Jedynym śladem jest wpis `[delete] deleted` w logu — identyfikator
i konto, które usunęło, nigdy treść. Gdyby parafia kiedyś potrzebowała
odpowiedzieć na pytanie „co się stało z moją sprawą", trzeba to zaprojektować
osobno; dzisiaj odpowiedź brzmi „nie wiadomo".
