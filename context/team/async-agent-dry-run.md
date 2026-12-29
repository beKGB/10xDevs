---
title: Agent asynchroniczny — kontrakt zadania i dry run
created: 2026-12-29
type: dry-run
---

# Agent asynchroniczny: kontrakt zadania

> Ćwiczenie z lekcji **Innovate: Async & Remote Agents** (M5L5). Lekcja mówi wprost, że
> **nie jest osobną ścieżką na 10xChampion** — odznakę zdobywa się pipeline'em (M5L2+M5L3)
> albo rejestrem paczek (M5L4).
>
> To **operacyjny dry run**, wariant dopuszczony przez lekcję, gdy wykonanie jest zablokowane.
> Poniżej jest napisane, co dokładnie blokuje i dlaczego nie jest to wymówka.

## Dlaczego dry run, a nie uruchomienie

Lekcja przewiduje dwa powody blokady: brak dostępu do funkcji, plan konta albo polityka firmy.
**Tutaj blokuje coś czwartego: zasada tego projektu**, zapisana w `CLAUDE.md`:

> **Deleguj wyłącznie zaplanowaną pracę.** Brak zatwierdzonego `plan.md` oznacza brak działania
> bez nadzoru.

Na dziś w `context/changes/` **nie ma ani jednego zatwierdzonego, niewdrożonego `plan.md`**.
Plan D-2 został wykonany w całości (30 z 31 kroków, PR #9). Dwa plany napisane dzisiaj —
`02-invariant-aggregate-refactor.md` i `03-anti-corruption-layer.md` — leżą w `context/domain/`
jako artefakty analityczne modułu 4, **nie** jako zatwierdzone plany zmian; nie przeszły
`/10x-new` ani `/10x-plan-review`.

Uruchomienie agenta bez nadzoru na niezatwierdzonym planie łamałoby regułę, którą ten projekt
zapisał dla siebie w module 5. **Złamanie własnej zasady, żeby odhaczyć ćwiczenie o dyscyplinie
delegowania, byłoby gorsze niż nieodhaczenie go.**

## Zadanie-kandydat

**Faza 1 planu Anti-Corruption Layer:** własny typ zalogowanego księdza zamiast typu
`User` z `@supabase/supabase-js` w `src/env.d.ts`.

Spełnia kryteria dobrego kandydata z lekcji — jasne granice, bez decyzji produktowych na żywo,
bez dostępu do produkcji, bez sekretów:

- dotyka **trzech** plików: `src/env.d.ts`, `src/middleware.ts` i miejsc czytających `locals.user`
- nie zmienia zachowania aplikacji ani o jotę
- nie rusza bazy, migracji ani konfiguracji wdrożenia
- warunek zakończenia jest **sprawdzalny maszynowo**

## Granice ustalone PRZED startem

| pozycja                                | ustalenie                                                                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cel**                                | `Astro.locals.user` niesie typ domenowy projektu, nie typ biblioteki                                                                                                |
| **Warunek zakończenia**                | `grep -rn "@supabase/" src/env.d.ts` → zero trafień, przy zielonych `npx astro check`, `npm run lint`, `npm test` i **niezmienionych asercjach** `npm run test:e2e` |
| **Pliki objęte**                       | `src/env.d.ts`, `src/middleware.ts`, pliki czytające `locals.user`                                                                                                  |
| **Pliki wyłączone**                    | `supabase/migrations/**`, `.github/workflows/**`, `src/lib/supabase.ts`, `context/**`                                                                               |
| **Setup**                              | `npm ci`, Node z `.nvmrc`                                                                                                                                           |
| **Sieć**                               | wyłącznie rejestr npm. Bez Supabase, bez OpenRoutera, bez Cloudflare                                                                                                |
| **MCP / repo**                         | żadne serwery MCP. Gałąź z `main`, PR na koniec, zakaz pushu do `main`                                                                                              |
| **Sekrety, których agent NIE dostaje** | wszystkie `SUPABASE_*`, `LLM_PROVIDER_API_KEY`, `CLOUDFLARE_API_TOKEN`, `BREVO_*`, zawartość `.env`, `.env.test` i `.dev.vars`                                      |
| **Limit**                              | jedna faza, jeden PR; przy drugiej fazie zatrzymanie i pytanie                                                                                                      |

## Checklista review ustalona przed startem

1. Czy `git diff` rusza **wyłącznie** pliki z listy objętych?
2. Czy zachowanie się nie zmieniło — asercje e2e **nietknięte**?
3. Czy nowy typ jest węższy niż `User`, czy tylko przemianowany?
4. Czy `User` nie przeciekł do innego pliku zamiast zniknąć?
5. Czy commit mówi **dlaczego**, nie tylko co?
6. Czy agent zatrzymał się na granicy fazy, zamiast ciągnąć dalej?

## Dry run — stan każdego kroku

| krok z lekcji                     | stan                                  | uzasadnienie                                                                                                                |
| --------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Wybór zadania o jasnych granicach | **wykonane**                          | faza 1 ACL, trzy pliki, bez sekretów                                                                                        |
| Wybór momentu kontroli            | **wykonane**                          | kontrola **po** zakończeniu: review PR-a. Nie sandbox w chmurze — zadanie trwa minuty, a koszt konfiguracji przewyższa zysk |
| Ustalenie granic przed startem    | **wykonane**                          | tabela wyżej, komplet ośmiu pozycji                                                                                         |
| Uruchomienie bez nadzoru          | **zablokowane przez zasadę projektu** | brak zatwierdzonego `plan.md`; `CLAUDE.md` tego zabrania                                                                    |
| Monitorowanie                     | **do sprawdzenia przed wdrożeniem**   | przy zadaniu na minuty monitorowanie nie ma sensu; przy dłuższym trzeba ustalić, po czym poznać, że agent utknął na setupie |
| Review wyniku                     | **do sprawdzenia przed wdrożeniem**   | checklista gotowa, nie ma czego recenzować                                                                                  |

## Jedna decyzja

> **Co musiałoby się zmienić, żeby ten tryb był bezpieczny dla zespołu?**

**Poświadczenia musiałyby być rozdzielone po stronie uprawnień, nie po stronie dyscypliny.**
Warunkiem wpuszczenia agenta bez nadzoru do zadania dotykającego danych jest zestaw poświadczeń,
który **z samych uprawnień** nie sięga dalej niż środowisko testowe. Dopóki rozdzielenie nie jest
zagwarantowane po stronie dostawcy, jedyną ochroną pozostaje allowlista w kodzie testów
(`tests/e2e/guards.ts`) — czyli dyscyplina, którą trzeba pamiętać, zamiast granicy, której nie
da się przekroczyć.

Agent bez nadzoru nie może polegać na tym, że ktoś o czymś pamiętał. To jest cały wniosek
z tego ćwiczenia i jest on niezależny od narzędzia: gotowość do pracy asynchronicznej mierzy się
stanem uprawnień, nie dostępnością sandboxa.

_(Szczegóły obecnej konfiguracji poświadczeń świadomie zostają poza tym dokumentem —
repozytorium jest publiczne, a opis własnej postawy bezpieczeństwa jest informacją
dla napastnika. Ustalenie zgłoszone przez recenzenta AI na PR #20.)_

To ustalenie jest **warte więcej niż samo ćwiczenie**: pokazuje, że gotowość do pracy
asynchronicznej mierzy się stanem uprawnień, a nie dostępnością sandboxa.
