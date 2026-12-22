# Przegląd implementacji — polished-mobile-experience (S-04)

**Data:** 2026-12-22
**Zakres:** commit `b56ab48` (21 plików) + poprawka po przeglądzie
**Werdykt:** zaakceptowane po jednej poprawce

## Czym ten przegląd NIE jest

`/10x-impl-review` nie został uruchomiony. Jego Krok 1 brzmi „przeczytaj cały plik planu",
a ta zmiana planu nie ma — zakres ustaliły pomiary, nie analiza. Dopisanie planu wstecz
dałoby przegląd własnej pracy według kryteriów napisanych już po jej wykonaniu, czyli
pozór kontroli zamiast kontroli. Zamiast tego sprawdzono rzeczy, których pomiar
akceptacyjny nie obejmował.

## Ustalenie 1 — kontrast (nie był sprawdzany przez pomiar akceptacyjny)

Pomiar, który zamykał implementację, liczył poziome przewijanie, cele dotykowe i obecność
fioletu. **Ani razu nie sprawdził, czy złoty tekst da się przeczytać.**

Policzone wartości wobec tła `#0a0e1a`:

| Para | Kontrast | Próg | Wynik |
|---|---|---|---|
| gradient tytułu, stop jasny `#f2dda2` | 14,34 | 3,0 | OK |
| gradient tytułu, stop ciemny `#c9a227` | 7,36 | 3,0 | OK |
| linki `parafia-300` | 10,98 | 4,5 | OK |
| ciemny brąz na złotym przycisku | 9,24 | 4,5 | OK |
| ten sam przycisk w stanie hover | 12,06 | 4,5 | OK |

**Wynik wart zapamiętania:** biały tekst na złotym przycisku dałby **1,75** — ciężkie
naruszenie. Gdyby przelot fiolet→złoto był mechaniczny i zostawił `text-white` przy
`bg-purple-600`, każdy przycisk w aplikacji stałby się nieczytelny, a żaden z pomiarów
akceptacyjnych by tego nie wykrył. Mapowanie zamieniało tło i kolor tekstu razem właśnie
z tego powodu.

Automat zgłosił dwa teksty poniżej progu — oba fałszywe. Nagłówki używają gradientu
przyciętego do liter, więc właściwość `color` jest przezroczysta i skrypt liczył kontrast
dla przezroczystości, nie dla widocznego złota. Zweryfikowane ręcznie przed zgłoszeniem.

## Ustalenie 2 — czy zmiana jest naprawdę wizualna

Porównano zbiory atrybutów `href`, `for`, `id`, `name`, `action`, `type` przed i po, we
wszystkich zmienionych plikach `src/`: **0 plików z różnicą**. Zmiany poza klasami CSS to
wyłącznie przełamania wierszy po przeformatowaniu.

Kolory semantyczne nietknięte — czerwony (błędy), bursztynowy (ostrzeżenia), szmaragdowy
(sukces) zachowały wszystkie wystąpienia. Przelot celował wyłącznie w `purple-*`.

## Ustalenie 3 — WADA, naprawiona

**Strona główna jako jedyna nie korzystała z palety.** `Welcome.astro` miał pięć odcieni
wklejonych na sztywno (`bg-[#e2c069]`, `from-[#f2dda2]`…), podczas gdy pozostałych
dwadzieścia plików używało tokenów `parafia-*`.

To unieważniało uzasadnienie wpisane do komentarza przy palecie: *„następna zmiana odcienia
ma być jedną linijką, a nie kolejnym przelotem po repozytorium"*. Nie była — strona główna
wymagałaby osobnej edycji, i to ta, od której całe złoto się zaczęło.

Naprawione: `Welcome.astro` przeniesiony na tokeny. Dolny stop gradientu przesunął się
z `#c49a3a` na `parafia-500` (`#c9a227`); różnica niewidoczna na zrzucie, kontrast
poprawiony z 7,36 bez zmian w odbiorze.

Poza paletą zostają trzy wartości `rgba(201,162,39, …)` w poświatach `drop-shadow`
i `shadow`. To efekty rozmycia, nie kolory interfejsu, a Tailwind nie pozwala tu na token
bez utraty kontroli nad promieniem. Świadome.

## Ustalenie 4 — luka w pokryciu, świadoma

Nic nie broni tej zmiany przed regresją. Testy e2e nie asertują kolorów i nie powinny —
test pikselowy na gradiencie byłby kruchy i drogi, a chronione ryzyko jest estetyczne,
nie funkcjonalne. Gdyby ktoś przywrócił fiolet w jednym pliku, zestaw pozostanie zielony.

Tańszą strażą byłby lint zabraniający klas `purple-*` w `src/`, gdyby kiedyś to wróciło.
Nie dodane — jedna reguła lintera na jednorazowy przelot to więcej ceremonii niż ochrony.

## Co zweryfikowano ponownie po poprawce

- `npm run lint`, `npx astro check`, `npm run build` — czyste
- zrzut strony głównej przed i po migracji na tokeny — bez widocznej różnicy
- normalizacja końców wierszy w `src/pages/zgloszenie.astro` (CRLF→LF po zapisach skryptem)
