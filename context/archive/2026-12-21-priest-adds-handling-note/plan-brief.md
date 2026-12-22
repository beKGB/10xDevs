# Notatka księdza przy zamykaniu sprawy — plan brief

> Full plan: `context/changes/priest-adds-handling-note/plan.md`
> Badanie: `context/changes/priest-adds-handling-note/research.md`

## What & Why

Ksiądz zamyka dziś sprawę jednym kliknięciem i nie zostawia śladu, co z nią właściwie zrobił. PRD odnotował to zastrzeżenie wprost przy FR-009 i skierował je do FR-012 — ten plan je domyka. Notatka jest widoczna wyłącznie w panelu.

## Starting Point

Formularz w wierszu listy (`src/pages/dashboard.astro:288-300`) wysyła dwa ukryte pola, `id` i `filters`, a endpoint zapisuje sztywny payload `{ status: "handled" }`. Zero pól tekstowych, zero kolumny na notatkę. Formularz renderuje się tylko przy sprawach nieobsłużonych.

## Desired End State

Przy nieobsłużonym zgłoszeniu ksiądz widzi pole tekstowe i przycisk „Oznacz jako obsłużone"; może wpisać notatkę albo zostawić puste. Przy zgłoszeniu obsłużonym notatka jest wyświetlona, a pod nią to samo pole z dotychczasową treścią i przyciskiem „Zapisz notatkę". Strona statusu parafianina wygląda dokładnie jak dziś.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Widoczność notatki | Wyłącznie ksiądz | Decyzja użytkownika; wariant „widoczna" wymagałby przepisania trzech **opublikowanych** obietnic prywatności, nie tylko dokumentu wewnętrznego. |
| Obowiązkowość | Opcjonalna, pusta → `null` | FR-009 jest must-have, FR-012 nice-to-have — wymuszenie notatki czyniłoby wymaganie krytyczne zakładnikiem opcjonalnego. |
| Limit długości | 500 znaków, stała → zod `.max()` + `maxlength` | 500 to trzy-cztery zdania: mieści „zadzwoniłem, umówiliśmy się na czwartek", nie mieści eseju; repo trzyma regułę „limit w zod ma lustrzany atrybut HTML" w obu istniejących przypadkach, więc liczba idzie ze wspólnej stałej do obu warstw. |
| Ograniczenie w bazie | Brak `check` | Żadna migracja w repo nie zakłada `check` na kolumnie dodawanej po fakcie, a zmiana limitu wymagałaby wtedy kolejnej migracji. |
| Edycja po zamknięciu | W pełni edytowalna | Wybór użytkownika; ratuje literówkę i sprawę zamkniętą w pośpiechu bez notatki. |
| Filtr wulgaryzmów | Nie stosujemy | Uzasadnienie filtru jest oparte na odbiorcy („ksiądz nie ma powodu tego oglądać"), a przy notatce autorem i czytelnikiem jest ta sama osoba. |
| Normalizacja wejścia | Osobny moduł z testami, **bez** kanału błędu | Granica `FormData` już raz wysypała projekt (L-02), a pusty `<textarea>` daje `""`, nie `null`; moduł tylko normalizuje, limit należy do zod — jedno pole, jeden walidator. |
| Odrzucenie za długiej | Istniejący kanał `?error=`, bez odsyłania treści | `maxlength` nie dopuszcza do tego stanu z formularza, a żaden endpoint w repo nie zwraca wpisanych danych — budowanie pierwszego takiego mechanizmu dla nieosiągalnej ścieżki byłoby martwym kodem. |
| Puste pole przy zapisie | Kasuje notatkę | To jedyny sposób wycofania źle napisanej notatki; przycisk mówi wtedy „Zapisz notatkę", więc zapis pustego pola jest czytelny jako skasowanie. |

## Scope

**In scope:**

- Kolumna `handling_note text` (nullable) — jedna migracja addytywna
- Moduł `src/lib/handling-note.ts` z testami jednostkowymi
- Zapis notatki w `src/pages/api/submissions/handle.ts`, w tym samym zapytaniu co status
- Pole tekstowe i wyświetlenie notatki w `src/pages/dashboard.astro`, z dwiema etykietami przycisku

**Out of scope:**

- Pokazywanie notatki parafianinowi — `submission_status` i trzy obietnice prywatności nietknięte
- Historia zmian notatki, kolumny `updated_at` i `handled_by`
- Filtr wulgaryzmów dla notatki
- Ograniczenie `check` na długość w bazie
- Filtrowanie i sortowanie po notatce
- Nowe dane testowe — w bazie leżą wiersze `[DANE TESTOWE]`, w tym nieobsłużone

## Architecture / Approach

```
<textarea> ──► handling-note.ts ──► handle.ts ──► update({status, handling_note})
    ▲          (trim, "" → null,         │
    │           limit 500)               ▼
odtworzenie ◄──── dashboard.astro ◄──── wiersz z notatką
```

Notatka to zwykła kolumna `text`. Uprawnienia nie wymagają zmian: `grant` jest tabelowy, a polityka `admin_update_submissions` ogranicza wiersze, nie kolumny. Zapis jest idempotentny dla wiersza już obsłużonego, więc ta sama ścieżka obsługuje zamknięcie sprawy i późniejszą poprawkę notatki.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Kolumna notatki, zapis przy zamykaniu i podgląd w panelu | Działająca notatka: zapis, edycja, wyświetlenie, walidacja limitu | Rozrost zakresu w stronę historii zmian, przed czym roadmapa ostrzega wprost |

**Prerequisites:** Brak. Roadmapa nie wskazuje warunków wstępnych dla S-02, a uprawnienia i polityki już wystarczają.
**Estimated effort:** Jedna sesja, jedna faza. Sześć zmian w pięciu plikach.

## Open Risks & Assumptions

- **Brak śladu, kiedy notatka powstała.** Konsekwencja wyboru „w pełni edytowalna" przy braku `updated_at`: z wiersza nie da się odczytać, czy notatka pochodzi z momentu zamknięcia sprawy, czy z poprawki sprzed chwili. Świadomy koszt — kolumna `updated_at` otwierałaby drzwi do historii zmian, którą roadmapa wyklucza.
- **Limit żyje tylko w kodzie.** Zapis z pominięciem endpointu (bezpośrednio przez PostgREST kontem księdza) nie jest ograniczony. To ta sama klasa ryzyka, która już istnieje: RLS nie zna pojęcia kolumny, więc konto z `parish_admins` może dziś nadpisać dowolną kolumnę.
- **`maxlength` ucina wklejony tekst bez komunikatu.** Przy 5000 znakach w formularzu zgłoszenia to abstrakcja, przy 500 realne — dlatego etykieta pola podaje limit, zanim ksiądz zacznie pisać. Licznik znaków byłby droższy i wymagałby JavaScriptu; świadomie go nie dodajemy.
- **Migracja musi wyprzedzić kod na produkcji.** Odwrotna kolejność nie niszczy danych, ale panel pokaże błąd wczytywania, dopóki kolumna nie istnieje.
- **Brak testów ścieżki panelu.** Weryfikacja interfejsu pozostaje ręczna; pozycja jest w `## Parked` roadmapy. Dlatego logika normalizacji została wydzielona do czystej funkcji — inaczej nie miałaby żadnego pokrycia.

## Success Criteria (Summary)

- Zamknięta sprawa niesie ślad tego, co ksiądz z nią zrobił, a sprawa zamknięta bez notatki wygląda jak przed zmianą
- Notatkę da się poprawić po fakcie, a zbyt długa jest odrzucona bez kasowania wpisanego tekstu
- Filtry przeżywają zapis notatki, a parafianin nie widzi pod swoim linkiem niczego nowego
