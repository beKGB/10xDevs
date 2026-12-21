# Sortowanie i filtrowanie listy zgłoszeń — plan brief

> Full plan: `context/changes/priest-sorts-and-filters/plan.md`

## What & Why

Ksiądz dostaje możliwość zawężenia listy zgłoszeń w panelu po etapie sprawy, pilności i rodzaju sprawy oraz zmiany kolejności. Dziś jedynym narzędziem jest przewijanie całej listy. PRD odnotował to zastrzeżenie już przy FR-008 i skierował je do FR-011 — ten plan je domyka.

## Starting Point

`src/pages/dashboard.astro` pobiera wszystkie zgłoszenia jednym zapytaniem i renderuje od najnowszych. Zero filtrowania, zero wyboru kolejności. Panel jest renderowany po stronie serwera; dostępu pilnuje RLS przez `is_parish_admin()`. Wszystkie trzy wymiary filtrowania — `status`, `is_urgent`, `category_id` — są już kolumnami w tabeli.

## Desired End State

Nad listą pojawia się pasek z czterema polami wyboru. Po zatwierdzeniu lista się zawęża, a wybór jest widoczny w adresie — można go zapisać w zakładkach i odtworzyć po przeładowaniu. Obsłużenie sprawy przy aktywnych filtrach wraca na tę samą zawężoną listę. Wejście na `/dashboard` bez parametrów wygląda dokładnie jak dziś. Gdy filtry nie dopasują niczego, ksiądz widzi komunikat mówiący wprost, że to wynik filtrowania, a nie ekran sugerujący, że nikt nic nie napisał.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Zestaw filtrów | Etap sprawy + pilność + rodzaj sprawy | Użytkownik wybrał pełną trójkę; rodzaj sprawy pozwala zebrać jednym ruchem wszystkie sprawy kancelaryjne. |
| Widok domyślny | Wszystkie zgłoszenia, od najnowszych | Filtr, którego ksiądz nie ustawił, a który chowa część spraw, jest pułapką — zawężenie ma być świadomym ruchem. |
| Sortowanie | Najnowsze / najstarsze / pilne najpierw | Data jest wymieniona w FR-011 wprost; „pilne najpierw" wynosi je na górę, nie ukrywając reszty. |
| Nośnik stanu | Parametry w URL, formularz `GET` | Adres staje się stanem: zawężoną listę da się zapisać w zakładkach i wysłać linkiem, a serwer nie musi niczego pamiętać. |
| Zatwierdzanie jawne | Przycisk „Pokaż", bez autowysyłki | Ksiądz ustawia zwykle dwa–trzy filtry naraz; wysyłka przy każdej zmianie pola to tyleż przeładowań i zapytań do bazy zamiast jednego. |
| Miejsce filtrowania | Zapytanie do bazy (`.eq()`) | Filtrowanie w pamięci i tak wymagałoby pobrania wszystkiego, więc nie upraszcza kodu. |
| Nazwy parametrów | `status`, `urgent`, `category`, `sort` | Adres ma się dać zapisać w zakładkach, więc nazwy są kontraktem widocznym dla użytkownika, a nie szczegółem implementacji. |
| Pilność | Trójstanowa: dowolna / tylko pilne / tylko niepilne | Koercja `v === "on"` z formularza zgłoszeń skleja „nieobecne" z „false" — dla filtru to błąd, więc potrzebne osobne mapowanie. |
| Filtry przy oznaczaniu sprawy | Przenoszone przez ukryte pole do `handle.ts` | Bez tego obsłużenie jednej sprawy wyrzuca księdza na pełną listę — czyli psuje tę ścieżkę, dla której wycinek powstaje. |
| Nieprawidłowy parametr | Ignorowany, bez błędu | Ręcznie zepsuty adres ma pokazać listę, nie komunikat walidacji. |
| Parsowanie | Osobny moduł z testami jednostkowymi | Parsowanie parametrów z URL to miejsce, w którym projekt już raz się potknął (lekcja L-02). |
| Pusty wynik | Osobny komunikat + link czyszczący | Inaczej ksiądz z ustawionym filtrem zobaczy ekran sugerujący brak zgłoszeń. |

## Scope

**In scope:**

- Moduł `src/lib/submission-filters.ts` z walidacją parametrów i testami jednostkowymi
- Filtrowanie i sortowanie w zapytaniu w `src/pages/dashboard.astro`
- Pasek filtrów `GET` z odtworzeniem zaznaczeń z adresu, przyciskiem zatwierdzenia i linkiem czyszczącym
- Rozdzielenie komunikatów „brak zgłoszeń" i „brak dopasowań"
- Przeniesienie filtrów przez akcję „oznacz jako obsłużone" (`src/pages/api/submissions/handle.ts`)

**Out of scope:**

- Wyszukiwanie pełnotekstowe po treści zgłoszenia
- Stronicowanie listy
- Zapisywanie preferencji filtrów w profilu lub ciasteczku
- Jakakolwiek zmiana polityk RLS, uprawnień tabelowych lub schematu bazy
- React island do filtrowania bez przeładowania strony

## Architecture / Approach

```
adres URL ──► submission-filters.ts ──► zapytanie Supabase (.eq + .order)
   ▲          (walidacja, wartości             │
   │           domyślne, predykat)             ▼
formularz GET ◄──── dashboard.astro ◄──── lista zgłoszeń
```

Parametry filtrów żyją wyłącznie w adresie. Moduł parsujący jest czystą funkcją — da się go pokryć testami bez uruchamiania przeglądarki. Widok dostaje gotowy, zwalidowany obiekt i buduje z niego zarówno zapytanie, jak i zaznaczenia w formularzu.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Filtrowanie, sortowanie i stany pustej listy | Działające filtry, kolejność, pasek w panelu i rozdzielone komunikaty pustej listy | Rozrost zakresu w stronę panelu filtrów, z którego przy jednej parafii nikt nie skorzysta |

**Prerequisites:** Brak. Panel, RLS i wszystkie potrzebne kolumny istnieją; S-01 nie ma warunków wstępnych w roadmapie.
**Estimated effort:** Jedna sesja, jedna faza.

## Open Risks & Assumptions

- **Ryzyko rozrostu zakresu.** Roadmapa ostrzega przy S-01 wprost: przy jednej parafii lista długo nie urośnie, więc łatwo zbudować rozbudowany panel filtrów, z którego nikt nie skorzysta. Trzy pola wyboru to górna granica tej zmiany.
- **Założenie o skali.** Brak stronicowania opiera się na deklaracji z PRD o kilkudziesięciu użytkownikach miesięcznie. Gdyby zgłoszeń przybywało szybciej, stronicowanie wróci jako osobna zmiana.
- **Brak testów ścieżki panelu.** Weryfikacja interfejsu pozostaje ręczna — projekt nie ma testów endpointów, a ta zmiana nie jest właściwym momentem na założenie takiej warstwy. Pozycja jest w `## Parked` roadmapy.

## Success Criteria (Summary)

- Ksiądz znajduje nieobsłużone sprawy pilne bez przewijania całej listy
- Ustawione filtry przeżywają przeładowanie strony i dają się zapisać w zakładkach
- Ręcznie zepsuty adres pokazuje listę zamiast komunikatu o błędzie walidacji
