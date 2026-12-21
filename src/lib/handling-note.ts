/**
 * Notatka księdza przy zamykaniu sprawy (FR-012).
 *
 * Moduł odpowiada **wyłącznie za normalizację** surowej wartości z `FormData`.
 * Odrzucanie za długiej notatki należy do schematu zod w
 * `src/pages/api/submissions/handle.ts` — dzięki temu jedno pole ma jednego
 * walidatora, tak jak każde inne pole tekstowe w tym repo.
 *
 * Lekcja L-02: `FormData.get()` zwraca `string | File | null`, nigdy `undefined`,
 * a pusty `<textarea>` daje `""`, nie `null`. Bez świadomej normalizacji w bazie
 * lądowałyby puste stringi nieodróżnialne od braku notatki. Te trzy przypadki —
 * pole nieobecne, pole puste, pole wypełnione białymi znakami — schodzą się tu
 * do jednej wartości: `null`.
 */

/**
 * Limit długości notatki. Jedno źródło liczby dla schematu zod i atrybutu
 * `maxlength` w panelu — repo trzyma regułę „limit w zod ma lustrzany atrybut
 * HTML" (`src/pages/zgloszenie.astro`), a dwa literały rozjechałyby się po cichu.
 */
export const HANDLING_NOTE_MAX_LENGTH = 500;

/**
 * Zamienia surową wartość z `FormData` na to, co ma trafić do kolumny
 * `submissions.handling_note`. Funkcja jest totalna — nigdy nie rzuca i nie ma
 * kanału błędu, tak samo jak `parseSubmissionFilters`.
 *
 * Zwraca przyciętą treść albo `null`, gdy notatki nie ma. `null` nadpisuje
 * istniejącą notatkę, czyli ją kasuje — to zamierzone i jest jedynym sposobem
 * wycofania źle napisanej notatki.
 */
export function normalizeHandlingNote(raw: FormDataEntryValue | null): string | null {
  // Wartość niebędąca stringiem (pole nieobecne albo przesłany plik) to brak notatki.
  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}
