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

### Drugie wystąpienie, inna poprawka — 2026-12-23

Ten sam mechanizm wywrócił `npm ci` w jobie `reviewer` dla pakietu
`.github/actions/ai-reviewer`: `promptfoo` ciągnie kilkanaście zależności
opcjonalnych (aws-sdk, azure, redis, `pg`, google-auth-library, serwer MCP),
których lockfile wygenerowany na Windowsie nie zapisał, a Linux w CI ich zażądał.

**Tutaj rozwiązanie z `@emnapi` było złe.** Deklarowanie kilkunastu cudzych
zależności opcjonalnych wprost w `package.json` to fikcja — nie są nasze, nie
wiemy, kiedy znikną, a lista rośnie z każdą wersją narzędzia. Zamiast tego
`promptfoo` **przestało być zależnością**: skrypt `eval` woła `npx --yes
promptfoo@<przypięta wersja>`.

Rozróżnienie, które z tego wynika: jeśli pakiet jest potrzebny **bramce CI albo
buildowi**, deklaruj go wprost i płać za to lockfilem. Jeśli jest narzędziem
uruchamianym **ręcznie**, nie wpuszczaj jego drzewa zależności do lockfile'a,
który decyduje o zieloności CI — przypnij wersję w `npx` i tyle.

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

---

## L-04: Maskowanie wobec użytkownika to nie to samo co niezapisywanie nigdzie

- **Context**: Każda gałąź obsługi błędu w kodzie serwerowym — endpointy API, strony SSR,
  middleware. Tym mocniej w projekcie bez trackera błędów, gdzie jedynym potokiem jest
  log platformy, a jedynym alertem kod odpowiedzi HTTP.

- **Problem**: Audyt obserwowalności (2026-12-22) wykazał, że w całym `src/` były **dwa**
  wywołania `console.*`, oba w jednym pliku, a **dwanaście** miejsc odczytywało obiekt błędu
  z Supabase wyłącznie po to, żeby wybrać kod przekierowania, i porzucało go razem z `code`,
  `message` i `status`. Każda z tych decyzji była lokalnie rozsądna: komunikat dla
  użytkownika ma być ogólny, żeby nie wyciekał szczegół techniczny. Dwie różne decyzje —
  „nie pokazujmy tego użytkownikowi" i „nie zapisujmy tego nigdzie" — zostały pomylone,
  bo w kodzie wyglądają identycznie: jedna gałąź `if (error) return redirect(...)`.

  Skutek był gorszy niż niewidoczność. Padnięty RPC `is_parish_admin` renderował księdzu
  „To konto nie ma uprawnień do zgłoszeń", padnięta funkcja statusu mówiła parafianinowi
  „Ten link jest nieprawidłowy", a niedostępne Supabase Auth wyglądało jak pomylone hasło.
  Przy zerowym logowaniu **jedynym kanałem diagnostycznym jest zgłoszenie od użytkownika**
  — a ten mechanizm sprawiał, że niosło ono fałszywą przyczynę.

- **Rule**: W gałęzi obsługi błędu rozdziel **odpowiedź dla użytkownika** od **sygnału dla
  operatora**; jedno nie zastępuje drugiego. Ogólny komunikat zostaje, diagnostyka idzie do
  logu. Nigdy nie renderuj awarii infrastruktury jako winy użytkownika — jeśli nie wiesz,
  czy to awaria, czy błąd wejścia, to jest to pytanie do rozstrzygnięcia w kodzie, nie do
  pominięcia. Awarii infrastruktury nadaj kod 5xx, bo licznik odpowiedzi platformy jest
  jedynym alertem działającym bez dodatkowej pracy.

  Trzy pułapki potwierdzone przy wdrożeniu tej reguły:
  1. **Reguła prywatności należy do modułu logującego, nie do dyscypliny wywołujących.**
     Dwanaście miejsc nie zapamięta, czego nie wolno logować; jedno zapamięta.
  2. **Stan normalny zgłaszany jako błąd zalewa potok.** Supabase zwraca brak sesji jako
     `AuthSessionMissingError`, więc logowanie każdego błędu z `getUser()` dawało wpis przy
     każdym anonimowym wejściu — czyli przy większości ruchu.
  3. **Filtr po nazwie klucza ma fałszywe trafienia.** `error_message` wpadało w zakaz dla
     `message`, przez co log mówił wyłącznie, że coś padło.

- **Applies to**: plan, implement, impl-review

---

## L-05: Helper, który zwęża wyścig, udając że go zamyka

- **Context**: Każdy pomocnik testowy, który „ponawia aż się uda" zamiast czekać na
  stan. Tym mocniej tam, gdzie stan zmienia framework poza kontrolą testu —
  hydratacja wyspy, zakończenie animacji, przejęcie pola przez kontrolowany komponent.

- **Problem**: `tests/e2e/helpers.ts` miał funkcję `fillHydrated`, która wpisywała
  wartość do pola wyspy React i sprawdzała `toHaveValue` z sekundowym limitem,
  ponawiając parę przez `toPass`. Jej komentarz twierdził: „pętla kończy się dopiero
  wtedy, gdy wartość przeżyła — a to może się stać wyłącznie po hydratacji".

  **To było nieprawdą.** Wartość wpisana tuż przed hydratacją przechodzi sekundowe
  sprawdzenie, a React zmiata ją chwilę później — już po wyjściu z pętli. Helper
  zmniejszał prawdopodobieństwo trafienia i nazywał to rozwiązaniem. 2026-12-23
  wywróciło to trzy testy w jednym przebiegu CI, a objaw — „Email is required" przy
  wypełnionym haśle — nie wskazywał na hydratację w żaden oczywisty sposób.

  Gorsze niż brak helpera: dopóki zestaw bywał zielony, nikt nie szukał przyczyny.

- **Rule**: Czekaj na **sygnał stanu**, nie na to, że skutek się utrzymał przez chwilę.
  Jeśli framework publikuje taki sygnał, użyj go (Astro trzyma atrybut `ssr` na
  `<astro-island>` do końca hydratacji). Jeśli nie publikuje — poproś o jego dodanie
  w kodzie, zamiast zgadywać z czasu.

  Dwie rzeczy, które to wymusza:
  1. **Hipotezę o sygnale trzeba udowodnić przyczynowo**, nie przez to, że testy
     zzieleniały. Dowód: zablokuj zasób, od którego sygnał zależy, i sprawdź, czy
     sygnał zostaje; zdław CPU i sprawdź, czy widać przejście.
  2. **Poprawkę wyścigu weryfikuj odwróconym zepsuciem** — zrób warunki, w których
     stara wersja pada, i pokaż, że nowa przechodzi. Zielony zestaw na szybkiej
     maszynie niczego nie dowodzi, bo wyścig tam nie występuje.

- **Applies to**: e2e, implement, impl-review

## L-06: Osłona dobrana "na oko" i raport, który chwali sam siebie cudzymi słowami

- **Context**: Każda stała, która przycina wejście do narzędzia oceniającego — limit
  znaków promptu, liczba plików w skanie, głębokość rekurencji — oraz każdy wynik,
  którego zasięg opisuje nie pomiar, tylko oceniany model.

- **Problem**: Recenzent AI (`.github/actions/ai-reviewer/`) miał
  `DIFF_MAX_CHARS = 120_000` z komentarzem "żeby zmieścić się w oknie kontekstowym
  typowego modelu". Żaden model nie był typowy — stała nie wskazywała ani jednego.
  Na pierwszym prawdziwym PR-ze (210 444 znaki) wycięła 43% zmiany, a model
  produkcyjny ma okno **1 048 576 tokenów**, czyli limit był ~30× za ostry.

  Drugi, gorszy skutek: o częściowej recenzji mówił wyłącznie model, w prozie
  podsumowania — i akurat tam urwał zdanie w pół. Komentarz na PR-ze zakończył się
  w połowie zarzutu, a check świecił na zielono, bo bramka czyta `verdict`, nie to,
  czy tekst obok ma sens. **Werdykt wystawiony na wycinku był w API nie do
  odróżnienia od werdyktu na całości.**

- **Rule**: Dwie rzeczy, osobno.

  1. **Stała przycinająca musi cytować pomiar i wiążące ograniczenie**, nie
     "typowy przypadek". Tutaj wiążący jest najmniejszy model z ewaluacji
     (`google/gemma-4-31b-it:free`, 262 144 tokeny), a nie produkcyjny — bo
     `promptfooconfig.yaml` karmi wszystkie tym samym promptem. Przy zmianie modelu
     limit przelicza się razem z nim.
  2. **O zasięgu własnej pracy raport mówi z pomiaru, nie z uprzejmości ocenianego.**
     Jeśli narzędzie obejrzało część wejścia albo skończyło nienormalnie, ma to
     policzyć samo i powiedzieć obok wyniku (`src/report.ts`, `finishReason`).
     Prośba w prompcie "napisz, że recenzja jest częściowa" jest życzeniem, nie osłoną.

- **Applies to**: ci-cd, implement, impl-review
