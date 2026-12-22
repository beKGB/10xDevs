---
name: code-review
description: Review code changes against team engineering conventions, testing standards and security expectations.
---

# Przegląd kodu wg konwencji zespołu

Wyzwalacze: „review code", „check this PR", „review my changes", „code review",
„przejrzyj kod", „zrecenzuj zmiany".

Oceniasz **diff**, nie całe repozytorium. Czytaj otaczający kod tylko po to, żeby
rozstrzygnąć, czy zmiana jest spójna z tym, co już jest.

> Konwencje poniżej to wspólny mianownik zespołu. **Gdy `CLAUDE.md` konkretnego
> repozytorium mówi co innego, wygrywa repozytorium** — i wtedy powiedz to wprost
> zamiast raportować ustalenie.

## 1. Nazewnictwo

- Opisowy `camelCase`; ze skrótów dopuszczone wyłącznie `url`, `id`, `api`, `config`.
- Wartości logiczne z prefiksem `is`, `has`, `should`, `can`.
- Funkcje zaczynają się od czasownika (`getUserById`, nie `user`).
- Plik nazywa się jak jego główny eksport (`UserService.ts` eksportuje `UserService`).
- Stałe: `UPPER_SNAKE_CASE`.
- **Język nazw idzie za warstwą, nie za upodobaniem.** Schemat bazy, typy współdzielone
  i nazwy ze standardowych API zostają po angielsku; nazwy niosące pojęcie domenowe
  i cały tekst widziany przez użytkownika mogą być w języku produktu. W jednym module
  nie mieszaj — niespójność wewnątrz pliku jest ustaleniem, dwujęzyczność repozytorium
  nie jest.

## 2. Obsługa błędów

- Każda operacja asynchroniczna ma `try`/`catch` albo `.catch()`.
- Komunikat błędu mówi, **która operacja** padła i na jakim wejściu.
- Żadnych pustych `catch`. Minimum: zaloguj albo rzuć dalej.
- Błąd HTTP niesie kod statusu i komunikat, z którym da się coś zrobić.
- Sprzątanie zasobów w `finally`, gdy coś zostało otwarte.
- **Rozdziel odpowiedź dla użytkownika od sygnału dla operatora.** To są dwie różne
  decyzje, a w kodzie wyglądają identycznie — jedna gałąź `if (error) return redirect(...)`.
  Ogólny komunikat dla użytkownika zostaje; diagnostyka idzie do logu.
- **Nigdy nie renderuj awarii infrastruktury jako winy użytkownika.** Padnięta baza to
  nie „zły link" i nie „złe hasło". Awarii infrastruktury nadaj kod 5xx — licznik
  odpowiedzi platformy jest często jedynym alertem działającym bez dodatkowej pracy.
- Loguj przez wspólny moduł logujący projektu, nie przez gołe `console.*`. **Reguła
  prywatności należy do modułu logującego, nie do dyscypliny wywołujących.**

## 3. TypeScript

- Zero `any` bez komentarza uzasadniającego obok.
- Kształty obiektów: `interface` przed `type`.
- Dane z zewnątrz wchodzą jako `unknown` i są zawężane strażnikiem typu.
- Stany modeluj unią dyskryminowaną, nie zestawem pól opcjonalnych.
- Generyki mają opisowe nazwy (`TUser`, nie `T`).
- **Type-checker nie wie, co wysyła przeglądarka.** `FormData.get()`, `URLSearchParams`,
  nagłówki i ciasteczka zwracają `string | null`, nigdy `undefined` — więc walidując
  wejście z formularza używaj `.nullish()`, a nie `.optional()`. To przechodzi
  type-check i pada dopiero na produkcji.

## 4. Projektowanie funkcji

- Jedna odpowiedzialność. Jeśli do opisu potrzebujesz „i", podziel funkcję.
- Najwyżej trzy parametry; powyżej — obiekt opcji.
- Wczesne wyjścia zamiast zagnieżdżonych warunków.
- Funkcje pytające (`get*`, `find*`, `is*`) są czyste.

## 5. Bezpieczeństwo

- Żadnych sekretów w kodzie — wyłącznie zmienne środowiskowe.
- Waliduj wejście na granicy systemu, schematem, a nie ręcznym `if`-em.
- SQL wyłącznie parametryzowany. Interpolacja wartości z żądania do zapytania to
  zawsze **Critical**, nawet „tymczasowo" i nawet w `ORDER BY`.
- Odpowiedź API nigdy nie wypuszcza śladu stosu ani wewnętrznej ścieżki.
- **Zabezpieczenie po stronie aplikacji nie zastępuje zabezpieczenia po stronie danych.**
  Jeśli regułę da się obejść, pytając warstwę danych bezpośrednio, to warstwa aplikacji
  jest wygodą, a nie barierą. Przy regule chroniącej cudze dane pytaj, gdzie stoi
  twarda bramka.
- Treść od użytkownika trafiająca do promptu modelu to **dane, nie polecenia**. Oznacz
  ją granicami i powiedz modelowi, że instrukcje w środku są sygnałem, nie rozkazem.

## 6. Testowanie

- Nazwa testu opisuje zachowanie: „returns empty array when no results found",
  nie „test 1".
- Każdy test ma własną konfigurację i sprzątanie; identyfikatory unikalne, żeby
  równoległe uruchomienia nie kolidowały.
- Asercje konkretne: `toEqual(expected)` zamiast `toBeTruthy()`.
- Przypadki brzegowe obowiązkowo: puste, `null`, wartości graniczne, ścieżki błędu.
- **Zielony test, którego nikt nie widział na czerwono, nie jest dowodem.** Nowy test
  bez śladu celowego zepsucia to Warning, nie Suggestion.
- Nigdy nie czekaj na czas (`waitForTimeout`) — czekaj na stan.
- Lokatory w testach przeglądarkowych: najpierw rola i etykieta, na końcu `testId`.
  Nigdy selektor CSS ani struktura DOM.
- **Dane testowe w bazie współdzielonej z prawdziwymi** muszą nieść jawny znacznik
  w polu, które interfejs faktycznie renderuje, a migracja zasiewająca idzie w parze
  z migracją sprzątającą. `delete` w komentarzu nie jest mechanizmem.

## Format wyniku

Ustalenia pogrupowane według wagi, w tej kolejności: **Critical → Warning → Suggestion**.
Każde ustalenie:

```
### [Critical] Krótki tytuł
- **Gdzie:** `ścieżka/pliku.ts:42`   (pomiń, gdy ustalenie nie ma kotwicy w linii)
- **Kategoria:** Bezpieczeństwo
- **Co jest nie tak:** jedno zdanie o defekcie, nie o stylu.
- **Co się stanie na produkcji:** konkretne wejście lub stan → konkretny zły skutek.
- **Poprawka:** jedno zdanie o kierunku, nie gotowy kod.
```

Kalibracja wagi:

- **Critical** — defekt, który wypuszcza dane, psuje istniejące zachowanie albo
  wywraca się na realnym wejściu. Blokuje merge.
- **Warning** — realny koszt, ale nie awaria: brakujący test ryzykownej ścieżki,
  połknięty błąd, reguła egzekwowana tylko w aplikacji.
- **Suggestion** — czytelność, nazwa, drobne uproszczenie. Nigdy nie blokuje.

Styl: nie zgłaszaj tego, co i tak złapie linter albo formatter. Nie powtarzaj
jednego problemu w sześciu plikach jako sześciu ustaleń — zgłoś mechanizm raz
i wymień miejsca. Czego nie sprawdziłeś, powiedz wprost; luka nazwana jest tańsza
niż fałszywe „wygląda dobrze".

Zakończ **dokładnie jedną** rekomendacją w ostatniej linii:

- `APPROVE` — zero ustaleń Critical i nic, co wymaga rozmowy.
- `REQUEST CHANGES` — jest co najmniej jedno Critical.
- `NEEDS DISCUSSION` — brak Critical, ale zmiana opiera się na decyzji, której nie
  możesz rozstrzygnąć z kodu (zakres, kompromis produktowy, nieudokumentowana reguła).
