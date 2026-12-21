# Lekcje projektowe

Powtarzalne reguły i pułapki wykryte w trakcie pracy. Dopisuj na końcu.

---

## L-01: Lockfile zależny od platformy psuł `npm ci` w CI — ROZWIĄZANE 2026-12-17

**Objaw.** Joby `ci` i `smoke` padały na `npm ci` z `code EUSAGE`:

```
npm error Missing: @emnapi/runtime@1.11.3 from lock file
npm error Missing: @emnapi/core@1.11.3 from lock file
```

Lokalnie wszystko działało — `npm install`, `npm run build`, nawet `npm ci` z czystego katalogu.

**Przyczyna.** [npm/cli#4828](https://github.com/npm/cli/issues/4828). npm zapisuje w lockfile zależności opcjonalne i ich tranzytywne zależności **zależnie od platformy, na której lockfile powstał**. Te dwa pakiety przychodzą przez `@img/sharp-wasm32` i `@tailwindcss/oxide-wasm32-wasi`; na Windowsie są zbędne, na Linuksie npm chce je mieć wyhoistowane na najwyższym poziomie. `npm ci` wymaga ścisłej zgodności, więc przerywał.

Trafiło nas dwa razy: przy `npm audit fix` (2026-12-16) i przy `npm install zod` (2026-12-17).

### Rozwiązanie

`@emnapi/core` i `@emnapi/runtime` są zadeklarowane wprost w `dependencies` w `package.json`. Bezpośrednia zależność nie podlega filtrowaniu platformowemu, więc npm musi ją zapisać w lockfile niezależnie od systemu. Potwierdzone empirycznie: lockfile przegenerowany od zera na Windowsie zawiera oba wpisy, `npm ci` przechodzi na Windowsie i na Linuksie w CI.

**Nie usuwaj tych dwóch zależności**, mimo że żaden plik źródłowy ich nie importuje. Ostrzeżenie jest też w `CLAUDE.md`.

### Co NIE zadziałało — nie powtarzaj tych prób

| Próba | Wynik |
|---|---|
| `npm install --package-lock-only` na Windowsie | wpisy nadal nieobecne |
| To samo z `--os=linux --cpu=x64` | bez zmian |
| Usunięcie lockfile'a i przeliczenie od zera na Windowsie | bez zmian, przy okazji zmieniła się struktura drzewa |
| **`optionalDependencies`** zamiast `dependencies` | **nie działa** — npm nadal filtruje platformowo i po cichu je pomija; `node_modules/@emnapi/` w ogóle nie powstaje, mimo że pakiety nie mają żadnych ograniczeń `os`/`cpu` |
| Hook `postinstall` naprawiający lockfile | niewykonalne — `npm ci` waliduje zgodność **przed** instalacją i skryptami cyklu życia, więc błąd leci zanim jakikolwiek hook zaistnieje |
| Łatanie lockfile'a w kroku CI przed `npm ci` | odrzucone jako obejście bramki — `npm ci` istnieje po to, żeby weryfikować lockfile z repo, a nie własną poprawkę sprzed sekundy |

### Reguła ogólna, którą to ilustruje

Gdy błąd pojawia się wyłącznie w CI, a lokalnie wszystko jest zielone, podejrzewaj **różnicę platformy zapisaną w artefakcie**, a nie niedeterminizm CI. Lockfile, binarki natywne i ścieżki plików to trzy najczęstsze nośniki takiej różnicy.

---

## L-02: Type-checker nie wie, co wysyła przeglądarka

**Objaw.** Formularz zgłoszenia odsyłał parafianina z komunikatem `Invalid input: expected string, received null` — surowy tekst z zod, dla pola, które PRD oznacza jako opcjonalne.

**Przyczyna.** `FormData.get()` zwraca `null` dla pola pustego lub nieobecnego. Schemat używał `.optional()`, które przyjmuje wyłącznie `undefined`. Poprawka: `.nullish()`.

**Dlaczego nie złapały tego bramki.** `astro check`, lint i build przeszły na zielono — schemat był poprawnym TypeScriptem. Mylił się wyłącznie co do **danych wejściowych w czasie wykonania**. Testy jednostkowe też nie pomogły, bo nie dotykają tej ścieżki.

Złapał to dopiero `POST` na żywy endpoint z brakującym polem.

**Reguła.** Każda granica między przeglądarką a serwerem — `FormData`, `URLSearchParams`, nagłówki, ciasteczka — zwraca `string | null`, nigdy `undefined`. Walidując wejście z formularza używaj `.nullish()`, nie `.optional()`. I testuj endpoint realnym żądaniem z **pominiętym** polem opcjonalnym, nie tylko z kompletem danych.

---

## L-03: Dane testowe w bazie produkcyjnej — znacznik w treści i migracja sprzątająca w parze

- **Context**: Każda migracja wstawiająca wiersze do tabel współdzielonych z prawdziwymi danymi użytkowników (`supabase/migrations/*`). Tym mocniej tutaj, gdzie `supabase db push` jest jedyną drogą zapisu do produkcji — nie ma `psql` ani komendy CLI wykonującej dowolny SQL, więc każde „wstaw dane testowe" oznacza trwały plik w historii migracji.

- **Problem**: 2026-12-21 migracja `20261221103000` wstawiła dziewięć zgłoszeń testowych z realistycznymi nazwiskami i treścią kryzysową, trzy oznaczone jako pilne. W panelu księdza nic nie odróżniało ich od prawdziwych spraw: ten sam układ, ta sama plakietka „Pilne", ten sam licznik. Jedynym znacznikiem była domena e-mail drobnym drukiem. Prawdziwa pilna sprawa mogła utonąć wśród fałszywych — czyli dokładnie to, przed czym bronił budowany wtedy wycinek. Sprzątanie istniało wyłącznie jako komentarz w pliku.

- **Rule**: Dane testowe trafiające do bazy współdzielonej z prawdziwymi muszą nieść jawny znacznik w polu, które interfejs faktycznie renderuje (prefiks `[DANE TESTOWE]` w treści) — adres z domeny testowej nie wystarcza, bo bywa niewidoczny lub ucięty. Migracja zasiewająca zawsze idzie w parze z migracją sprzątającą, dopisaną w tym samym commicie. Polecenie `delete` w komentarzu nie jest mechanizmem.

- **Applies to**: plan, implement, impl-review
