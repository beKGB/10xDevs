---
title: Anti-Corruption Layer — przeciekająca zależność i plan izolacji
created: 2026-12-29
type: refactor-plan
---

# Anti-Corruption Layer

> **To jest PLAN, nie implementacja.** Żadna linia kodu produkcyjnego nie została tu zmieniona.
>
> Wszystkie liczby i ścieżki pochodzą z wyszukiwań wykonanych 2026-12-29 na stanie `main`
> po scaleniu refaktoryzacji D-2.

## Krok 0 — Ustalenie, które zmienia ton całego dokumentu

Prompt tego ćwiczenia traktuje jako mocny sygnał **deklarację wymienialności** w dokumentach
(„X jest odseparowany, żeby dało się go wymienić"), bo rozjazd intencji z kodem jest wtedy
oczywisty.

**Taka deklaracja tu nie istnieje.** Przeszukałem `prd.md`, `tech-stack.md` i
`infrastructure.md` wzorcami `wymien`, `zamien`, `swap`, `vendor lock`, `uzaleznien`:
zero trafień mówiących o wymienialności Supabase. Jedyne trafienie dotyczy adaptera Astro
i jest argumentem **za** Cloudflare, nie za luźnym wiązaniem (`infrastructure.md:17`).

To zmienia charakter ustalenia: **przeciek jest faktem, ale projekt nigdy nie obiecał, że go
nie będzie.** Nie jest to więc złamana obietnica, tylko niezaciągnięta polisa. Piszę to wprost,
bo łatwiej byłoby udawać rozjazd, którego nie ma.

## Krok 1 — Zależności przeciekające przez granice warstw

Kandydaci wyłonieni z manifestu i z kodu:

| zależność                             | gdzie żyje                                                | ocena                                                      |
| ------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------- |
| `@supabase/*` (`ssr` + `supabase-js`) | migracje SQL, klient, typy, trasy API, strony, middleware | **najgorszy przeciek**                                     |
| `pg`                                  | wyłącznie `tests/e2e/db-client.ts`                        | bez przecieku — jedna warstwa, tylko testy                 |
| `zod`                                 | trasy API i `src/lib/`                                    | bez przecieku — walidacja ma prawo być wszędzie na wejściu |
| Brevo (e-mail)                        | `src/lib/email.ts`                                        | **już odizolowany** — jeden moduł, reszta go nie zna       |

Brevo jest tu ważnym kontrprzykładem: pokazuje, że ten projekt **umie** izolować dostawcę,
kiedy uzna to za potrzebne. Supabase nie jest wyjątkiem z braku umiejętności, tylko z braku
decyzji.

## Krok 2 — Wybór #1: Supabase / PostgREST

### Kto dziś zna tę zależność

**Import pakietu wprost — 5 plików w `src/`:**

| plik                           | co importuje                             | ocena                                                           |
| ------------------------------ | ---------------------------------------- | --------------------------------------------------------------- |
| `src/lib/supabase.ts:1`        | `createServerClient`                     | **właściwe miejsce** — to jest fabryka klienta                  |
| `src/lib/auth-errors.ts:1-2`   | `isAuthRetryableFetchError`, `AuthError` | granica rozpoznana, moduł wydzielony świadomie                  |
| `src/env.d.ts:3`               | `User`                                   | **typ biblioteki w kontrakcie globalnym** — `Astro.locals.user` |
| `src/pages/dashboard.astro:16` | `QueryData`                              | **typ biblioteki w widoku**                                     |
| `src/lib/auth-errors.test.ts`  | j.w.                                     | test, pomijam                                                   |

**Obiekt klienta — 11 plików** woła `.from()`, `.rpc()` albo `.auth.*`: `src/middleware.ts`,
sześć tras w `src/pages/api/`, `src/pages/dashboard.astro`,
`src/pages/zgloszenie/status/[token].astro`.

**Kody błędów dostawcy w warstwie tras:** `src/pages/api/submissions.ts:148` rozpoznaje
`P0001` — kod wyjątku Postgresa — **wprost w trasie API**, żeby odróżnić limit dobowy
od innej awarii.

**Warstwa, która miała to przyjąć, nie powstała.** `CLAUDE.md:82` przewiduje
`src/lib/services/` „for extracted business logic". Katalog **nie istnieje**.

### Cztery warstwy, przez które przecieka

1. **migracje SQL** — 22 pliki; kształt danych i reguły
2. **fabryka klienta** — `src/lib/supabase.ts`
3. **typy** — `src/db/database.types.ts` (generowane) i zwężenie w `src/types.ts`
4. **trasy, strony i middleware** — 11 plików wołających klienta

Między warstwą 3 a 4 **nie ma niczego**. Nie istnieje obiekt domenowy, przez który przechodzi
zgłoszenie; trasa rozmawia z PostgREST bezpośrednio.

### Dwa przecieki, które powstały niedawno i warto je nazwać

**`QueryData` w `dashboard.astro:16`** — ten import pojawił się **wczoraj**, przy refaktoryzacji
D-2. Zmiana była słuszna i poprawiła kontrolę typów, ale jej skutkiem ubocznym jest typ
biblioteki w pliku widoku. To dobra ilustracja mechanizmu: przecieki nie biorą się ze złych
decyzji, tylko z dobrych decyzji podejmowanych bez warstwy, w której mogłyby wylądować.

**`User` w `src/env.d.ts:3`** — `Astro.locals.user` niesie typ `@supabase/supabase-js` do
**każdego** pliku, który czyta zalogowanego użytkownika. To najszerszy zasięg ze wszystkich
wymienionych, bo nie wymaga żadnego importu w miejscu użycia.

## Krok 3 — Czego ten przeciek realnie kosztuje

Uczciwie, bo od tego zależy, czy plan w ogóle warto realizować:

- **Wymiana Supabase na inną bazę nie jest w tym projekcie scenariuszem.** Darmowy plan,
  jeden odbiorca, RLS jako fundament bariery prywatności. Koszt „gdybyśmy chcieli wymienić"
  jest tu argumentem słabym.
- **Realny koszt jest inny i codzienny:** nie ma miejsca, w którym mieszka wiedza o kształcie
  zgłoszenia. Dlatego lista kolumn była przez tydzień utrzymywana ręcznie w dwóch miejscach
  (D-2), kod `P0001` siedzi w trasie, a `src/lib/services/` z `CLAUDE.md` nigdy nie powstało.
  Każda nowa reguła ląduje tam, gdzie akurat było wygodnie.

## Krok 4 — Projekt portu i adaptera

**Port** (wąski interfejs domenowy, zna go cała reszta kodu):

```ts
export interface RepozytoriumZgloszen {
  zloz(dane: NoweZgloszenie): Promise<{ token: string } | OdmowaZlozenia>;
  dlaKsiedza(filtry: FiltryZgloszen): Promise<PozycjaListy[]>;
  status(token: string): Promise<StatusZgloszenia | null>;
  zamknij(id: string, notatka: string | null): Promise<void>;
}

/** Nazwany wynik domenowy zamiast kodu Postgresa w trasie. */
export type OdmowaZlozenia =
  | { powod: "limit-dobowy" } // dziś: P0001 rozpoznawane w src/pages/api/submissions.ts:148
  | { powod: "tresc-odrzucona" }
  | { powod: "kategoria-nieznana" };
```

**Adapter** — `src/lib/services/zgloszenia.supabase.ts`: **jedyny** plik poza fabryką klienta,
który wie o PostgREST. Mapuje `P0001` na `{ powod: "limit-dobowy" }`, tłumaczy kolumny na
pojęcia domenowe i oddaje gotowe dane.

**`Astro.locals.user` przestaje nieść typ biblioteki.** `src/env.d.ts` deklaruje własny
`ZalogowanyKsiadz { id, email }`, a middleware mapuje `User` → ten typ w jednym miejscu.
To najtańszy krok z całego planu i zdejmuje najszerszy zasięg.

## Krok 5 — Dowód izolacji

**Kryterium sukcesu z zadania:** `grep -rn "@supabase/" src/` zwraca wyłącznie pliki
w katalogu adaptera.

| plik                                      | dziś zna             | po refaktorze                        |
| ----------------------------------------- | -------------------- | ------------------------------------ |
| `src/lib/supabase.ts`                     | tak                  | **tak** (fabryka — właściwe miejsce) |
| `src/lib/services/zgloszenia.supabase.ts` | —                    | **tak** (adapter)                    |
| `src/lib/auth-errors.ts`                  | tak                  | **tak** (adapter błędów dostawcy)    |
| `src/env.d.ts`                            | tak (`User`)         | **nie**                              |
| `src/pages/dashboard.astro`               | tak (`QueryData`)    | **nie**                              |
| 11 plików wołających klienta              | `.from()` / `.rpc()` | **nie** — wołają port                |
| `src/pages/api/submissions.ts`            | `P0001`              | **nie** — dostaje `OdmowaZlozenia`   |

Z czterech warstw zostają dwie: migracje i adapter.

## Krok 6 — Fazy

1. **`ZalogowanyKsiadz` w `env.d.ts`** — najtańsza, zdejmuje najszerszy zasięg, nie dotyka bazy.
2. **Port plus adapter dla jednej operacji** (`status`) — najmniejsza powierzchnia, jedno
   wywołanie do przepięcia.
3. **`zloz` przez adapter**, razem z mapowaniem `P0001` — zdejmuje kod Postgresa z trasy API.
   Naturalnie łączy się z fazą 3 planu z `02-invariant-aggregate-refactor.md`.
4. **`dlaKsiedza`** — zdejmuje `QueryData` z widoku.
5. **`zamknij`**, sprzątanie, zapis reguły w `CLAUDE.md`: nowe wywołania wyłącznie przez port.

Weryfikacja po każdej fazie: `npm run lint`, `npx astro check`, `npm test`, `npm run test:e2e`
**bez zmian w asercjach** — tak jak przy D-2.

## Podsumowanie

Najgorzej przeciekającą zależnością jest **Supabase/PostgREST**, obecny w czterech warstwach:
22 migracjach, fabryce klienta, wygenerowanych typach oraz w jedenastu plikach tras, stron
i middleware'u, które wołają klienta bezpośrednio. Przeciek sięga aż do kontraktów: typ `User`
stoi w `src/env.d.ts`, więc jedzie do każdego pliku czytającego zalogowanego użytkownika, typ
`QueryData` siedzi w pliku widoku, a kod wyjątku Postgresa `P0001` jest rozpoznawany wprost
w trasie API. Warstwa, która miała to przyjąć — `src/lib/services/` zapowiedziane w `CLAUDE.md`
— nigdy nie powstała. Uczciwie trzeba jednak powiedzieć dwie rzeczy: żaden dokument nie
deklarował wymienialności Supabase, więc nie jest to złamana obietnica, a wymiana bazy nie jest
w tym projekcie realnym scenariuszem. Prawdziwy koszt jest codzienny, nie hipotetyczny: brak
miejsca na wiedzę o kształcie zgłoszenia jest tym samym brakiem, który przez tydzień kazał
utrzymywać listę kolumn ręcznie w dwóch miejscach. Plan ma pięć faz, a pierwsza — własny typ
zalogowanego księdza — zdejmuje najszerszy zasięg najmniejszym kosztem i nie dotyka bazy.
