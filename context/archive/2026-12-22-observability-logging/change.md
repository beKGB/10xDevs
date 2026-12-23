---
change_id: observability-logging
title: Awaria przestaje być niewidzialna i przestaje udawać winę użytkownika
status: archived
created: 2026-12-22
updated: 2026-12-23
archived_at: 2026-12-23T17:56:53Z
---

## Notes

Zamknąć luki z audytu obserwowalności: `context/audits/observability/2026-12-22_zgloszenie-potwierdzenie-panel-auth.md` — czytaj go w całości, zastępuje etap badania.

Zakres: punkty 1-7 z sekcji §6 raportu (zalecana kolejność poprawek). Punkt 8 (ErrorBoundary wokół wysp React + endpoint na błędy klienta) ZOSTAJE POZA zakresem — najwięcej pracy, najwęższy zasięg, osobna zmiana.

Trzy przyczyny źródłowe do zamknięcia:
1. Obiekt błędu z Supabase odczytywany tylko po to, żeby wybrać kod przekierowania, i porzucany — 12 miejsc.
2. Awaria infrastruktury renderowana jako wina użytkownika — cztery ekrany mówią człowiekowi nieprawdę o przyczynie.
3. `createClient` zwraca `null` po cichu — sześć ścieżek, sześć różnych zachowań, w tym `signout.ts` udające sukces.

Plus dwie rzeczy spoza obserwowalności, wykryte przy okazji:
- `src/lib/email.ts:87-91` — `await response.text()` leży POZA blokiem `try`; realna usterka, odtwarza błąd opisany w komentarzu obok jako naprawiony.
- Trzy komentarze w ścieżce auth (`reset-password.ts:33`, `signin.ts:16-17`, `signup.ts:16`) zapewniają o logowaniu, którego nie ma — do poprawienia razem z dodaniem logów, nie osobno.

Twarde ograniczenia:
- Bariera prywatności z PRD obejmuje także logi. Do logu nigdy nie trafia treść zgłoszenia, notatka księdza ani adres e-mail parafianina. `access_token` i `submission.id` wystarczają do odnalezienia wiersza.
- Maskowanie komunikatów wobec użytkownika zostaje — poprawki rozdzielają odpowiedź dla użytkownika od sygnału dla operatora.
- `forgot-password` musi nadal zawsze odpowiadać `?sent=1`, żeby nie ujawniać, kto ma konto.
- Wzorzec istnieje w repo: `src/lib/email.ts:33-48` (stały prefiks, kod przyczyny, szczegół techniczny). Nowy helper ma go uogólnić, nie wymyślać od nowa.
- Potok to Cloudflare Workers Logs, bez trackera. Nie dokładamy Sentry — to byłaby decyzja z `/10x-infra-research`.
