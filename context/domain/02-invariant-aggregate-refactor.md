---
title: Niezmiennik #1 i agregat-strażnik — plan refaktoru
created: 2026-12-29
type: refactor-plan
---

# Niezmiennik #1 i agregat-strażnik

> **To jest PLAN, nie implementacja.** Żadna linia kodu produkcyjnego nie została tu zmieniona.
>
> Artefakt powstał **po** destylacji domeny i korzysta z jej ustaleń: identyfikatory `R-xx`
> są przeniesione jeden do jednego z `context/domain/domain-distillation.md`, żeby dało się
> czytać oba dokumenty obok siebie. Nowe są: wybór niezmiennika #1, diagnoza i projekt agregatu.

## Krok 1 — Niezmienniki, z których wybieram

Pełna lista z dowodami stoi w destylacji (sekcja „Invariants and policies", 32 reguły).
Tutaj pięciu kandydatów, którzy w ogóle weszli do finału:

| id   | reguła                                                                    | status                                   |
| ---- | ------------------------------------------------------------------------- | ---------------------------------------- |
| R-04 | treść zgłoszenia niewidoczna dla nikogo poza księdzem, na żadnym etapie   | **enforced** (twardo w danych)           |
| R-05 | maksymalnie 3 zgłoszenia dziennie z tego samego źródła                    | **enforced** (wyzwalacz) z trzema lukami |
| R-07 | treść sprawdzana pod kątem wulgaryzmów **przed dopuszczeniem do wysyłki** | **declared** — wyłącznie w aplikacji     |
| R-26 | kod potwierdzający jest jednorazowy                                       | **declared** — bez blokady `for update`  |
| R-30 | liczba prób wpisania kodu jest ograniczona                                | **undocumented** — nie istnieje          |

## Krok 2 — Wybór #1: R-07, dopuszczenie treści

Zadanie każe wybrać regułę jednocześnie **najbardziej rdzeniową** i **najsłabiej egzekwowaną**.

**Dlaczego nie R-04**, mimo że jest rdzeniem produktu. Jest egzekwowana twardo po stronie
danych: brak polityki SELECT dla `anon`, `grant insert` bez `select`, `admin_select_submissions`
wymagający `is_parish_admin()`. Oś „najsłabiej egzekwowana" jej nie wybiera.

**Dlaczego R-07.** Trzy powody, każdy zmierzony:

1. **Żyje wyłącznie w aplikacji.** Jedna ścieżka, jeden `return` przed `insert`
   (`src/pages/api/submissions.ts:95-106`). Po stronie bazy **zero**: `message` to zwykły
   `text not null` bez `check`.
2. **Obejście nie jest teoretyczne — zdarzyło się i jest zapisane w repozytorium.**
   `supabase/migrations/20261221160000_cleanup_diagnostic_row.sql:2-4` sprząta wiersz, który
   powstał _„przez bezposredni POST do PostgREST rola anon"_. Rola `anon` ma `grant insert
on table public.submissions` (`20261217101500:15`) i politykę `for insert to anon`
   (`20261217090000:82`). Formularz w przeglądarce nie jest jedyną drogą do tabeli.
3. **Ta sama dziura unieważnia cztery inne reguły naraz.** Wszystko, co pilnuje wyłącznie
   trasa API, jest obchodzone tym samym POST-em: R-03 (kategoria z listy — `category_id` to
   `text not null` bez `check` i bez klucza obcego, `20261217090000:57`), R-07, R-20
   (`.nullish()`) oraz 30-minutowa ważność kodu, która stoi jako stała w TypeScripcie
   (`src/pages/api/submissions.ts:14`), nie w bazie.

**Uwaga o jawności tego opisu.** Recenzent AI na PR #20 zgłosił, że dokument opisuje sposób
obejścia polityki w publicznym repozytorium. Zostaje, z trzech powodów, i warto je nazwać:
oba fakty są **już jawne** w zacommitowanych migracjach (`grant insert … to anon` oraz komentarz
w migracji sprzątającej), analiza słabości jest całą treścią tego ćwiczenia, a **skutek jest
ograniczony** — obejście pozwala wstawić wiersz, nie odczytać cudzy. Bariera prywatności (R-04)
pozostaje nienaruszona: `anon` nie ma polityki SELECT, a limit dobowy dławi masowy zapis.
Gdyby którykolwiek z tych trzech warunków przestał być prawdziwy, ten akapit wymaga ponownej
decyzji.

**Niezmiennik #1 brzmi więc szerzej niż sam filtr wulgaryzmów:**

> Zgłoszenie trafia do tabeli **wyłącznie przez bramę, która wykonała komplet kontroli
> dopuszczenia**. Nie istnieje druga droga wstawienia wiersza rolą parafianina.

## Krok 3 — Diagnoza

| warstwa      | co dziś egzekwuje                                     | dowód                                                  |
| ------------ | ----------------------------------------------------- | ------------------------------------------------------ |
| przeglądarka | nic wiążącego (HTML `required`)                       | `src/pages/zgloszenie.astro`                           |
| trasa API    | walidacja zod, filtr wulgaryzmów, normalizacja adresu | `src/pages/api/submissions.ts:19-30`, `:91`, `:95-106` |
| polityka RLS | wyłącznie `status = 'pending_confirmation'`           | `20261217090000:82-83`                                 |
| tabela       | `not null` na `email`, `category_id`, `message`       | `20261217090000:54-64`                                 |

**Gdzie reguła nie jest egzekwowana:** wszędzie poza trasą API. Polityka INSERT sprawdza
jedynie stan początkowy wiersza, nie treść.

**Gdzie klient jest jedynym strażnikiem:** nigdzie — i to jest dobra wiadomość. Problem nie
polega na tym, że pilnuje tego przeglądarka, tylko że pilnuje **jedna warstwa serwera, którą
da się ominąć**, bo brama nie jest jedynym wejściem.

**Gdzie błąd jest połykany:** nigdzie. Odrzucenie wulgaryzmu zwraca przekierowanie z kodem
błędu i nie wstawia wiersza. Reguła działa — dopóki ktoś z niej korzysta.

## Krok 4 — Projekt agregatu-strażnika

Agregatem jest **Zgłoszenie**, a jego korzeniem ma być **funkcja SQL `security definer`**,
nie klasa w TypeScripcie. Powód jest ustrojowy: jedynym sposobem, żeby brama była _jedyną_
drogą, jest odebranie roli `anon` prawa wstawiania wprost do tabeli. Wtedy nie ma znaczenia,
czy ktoś woła PostgREST ręcznie — nie ma czego wołać poza bramą.

Projekt wpisuje się w konwencję, która już w tym repozytorium istnieje: `confirm_submission`
i `submission_status` są dokładnie takimi bramami (`20261217160000:60`, `20261217121000:32`).

```sql
-- JEDYNE wejście dla roli parafianina. Nazwany błąd domenowy, nie ciche przejście.
create function public.zloz_zgloszenie(
  p_email        text,
  p_full_name    text,
  p_category_id  text,
  p_message      text,
  p_is_urgent    boolean
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token uuid;
begin
  -- precondition 1: kategoria ze słownika (dziś: zod w TS, niewidoczny dla bazy)
  if not exists (select 1 from public.kategorie where id = p_category_id) then
    raise exception 'kategoria spoza slownika' using errcode = 'P0002';
  end if;

  -- precondition 2: dopuszczenie treści (dziś: containsProfanity w TS)
  if public.tresc_niedopuszczalna(p_message) then
    raise exception 'tresc odrzucona' using errcode = 'P0003';
  end if;

  -- limit dobowy zostaje tam, gdzie jest: wyzwalacz before insert (R-05).
  insert into public.submissions (email, full_name, category_id, message, is_urgent)
  values (lower(trim(p_email)), nullif(trim(p_full_name), ''), p_category_id, p_message, p_is_urgent)
  returning access_token into v_token;

  return v_token;
end;
$$;

revoke insert on table public.submissions from anon;   -- brama staje się jedyną drogą
grant execute on function public.zloz_zgloszenie(...) to anon;
```

Trasa API chudnie do trzech kroków: **parsuj wejście → wywołaj bramę → zmapuj nazwany błąd
na odpowiedź**. `P0002` i `P0003` dołączają do `P0001`, który trasa rozpoznaje już dziś
(`src/pages/api/submissions.ts:148`).

**Czego ten projekt świadomie NIE przenosi do bazy.** Filtru wulgaryzmów w obecnym kształcie —
`src/lib/profanity.ts` to lista i normalizacja w TypeScripcie, a przepisanie jej na SQL byłoby
drugą implementacją tej samej reguły, czyli nowym rozjazdem. `tresc_niedopuszczalna` ma być
**cienka**: minimalny wariant w SQL plus zachowanie bogatszego filtru w trasie jako pierwszej
linii. Baza odpowiada za „nie da się obejść", aplikacja za „komunikat jest zrozumiały".

## Krok 5 — Before / after, fazy, testy

| miejsce                         | dziś                                              | po                               |
| ------------------------------- | ------------------------------------------------- | -------------------------------- |
| `anon` wstawia do `submissions` | tak, wprost (`20261217101500:15`)                 | nie — `revoke insert`            |
| kategoria spoza listy           | przechodzi przy POST wprost                       | `P0002`, wiersz nie powstaje     |
| treść odrzucona przez filtr     | przechodzi przy POST wprost                       | `P0003`, wiersz nie powstaje     |
| adres bez normalizacji          | omija `lower()`, psuje limit dobowy (R-05 luka a) | normalizacja w bramie            |
| trasa API                       | waliduje i wstawia                                | parsuje, woła bramę, mapuje błąd |

**Fazy**, każda jako osobny commit, pierwsza najtańsza i odwracalna:

1. **Charakteryzacja.** Test e2e dowodzący **obecnego** zachowania: POST wprost do PostgREST
   rolą `anon` z wulgaryzmem **przechodzi**. Test ma być zielony na dzisiejszym kodzie —
   to jest zapis stanu, który zmieniamy, i jedyny sposób, żeby po refaktorze zobaczyć różnicę.
2. **Słownik kategorii w bazie** (`kategorie`) plus klucz obcy — domyka R-03 niezależnie od reszty.
3. **Brama `zloz_zgloszenie`** obok istniejącej ścieżki, jeszcze bez odbierania grantu.
   Trasa API przełącza się na bramę. Zachowanie użytkownika bez zmian.
4. **`revoke insert … from anon`** — dopiero teraz niezmiennik staje się nieobchodzalny.
   Test z fazy 1 **musi tu zmienić się z zielonego na czerwony**; to jest moment, w którym
   widać, że refaktor cokolwiek zmienił.
5. **Sprzątanie:** usunięcie martwych ścieżek, zapis reguły w `CLAUDE.md`.

**Przypadki testowe dla niezmiennika** (operacje legalne i nielegalne):

- legalna: pełne poprawne zgłoszenie przez bramę → wiersz w `pending_confirmation`, token wraca
- nielegalna: kategoria spoza słownika → `P0002`, **zero wierszy**
- nielegalna: treść odrzucona → `P0003`, **zero wierszy**
- nielegalna: `insert` wprost rolą `anon` → odmowa uprawnień (po fazie 4)
- graniczna: adres `JAN@Example.COM ` → wiersz z `jan@example.com`, limit dobowy liczy go razem z `jan@example.com`
- graniczna: czwarte zgłoszenie w dobie → `P0001` z wyzwalacza, kolejność bram zachowana

**Nowe nazwy nośne do rejestru kontraktów:** `zloz_zgloszenie`, `tresc_niedopuszczalna`,
`kategorie`, kody `P0002` i `P0003`.

## Podsumowanie

Niezmiennikiem #1 jest **dopuszczenie treści (R-07)**, wybrany dlatego, że jako jedyny
z kandydatów łączy wysoką rdzeniowość z brakiem jakiejkolwiek egzekucji poza jedną warstwą
aplikacji. Wybór nie opiera się na przeczuciu: w repozytorium stoi migracja sprzątająca wiersz,
który powstał przez bezpośredni POST do PostgREST rolą `anon` — obejście jest udokumentowanym
faktem, nie hipotezą. Ta sama dziura unieważnia jednocześnie R-03, R-20 i 30-minutową ważność
kodu, bo wszystkie trzy pilnuje wyłącznie trasa API. Projekt agregatu-strażnika przenosi
egzekucję do funkcji `security definer` i odbiera roli `anon` prawo wstawiania wprost do tabeli,
czyli czyni bramę jedyną drogą zamiast drogi domyślnej. Wzorzec nie jest obcy temu repozytorium:
`confirm_submission` i `submission_status` już tak działają. Plan ma pięć faz, a jego sednem
jest faza 1 — test charakteryzujący, który dziś jest zielony i **ma zczerwienieć po fazie 4**.
Świadomie nie przenoszę całego filtru wulgaryzmów do SQL: to byłaby druga implementacja tej
samej reguły, czyli nowy rozjazd model ↔ kod zamiast usuniętego.
