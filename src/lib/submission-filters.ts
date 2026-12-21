/**
 * Filtry i kolejność listy zgłoszeń w panelu księdza (FR-011).
 *
 * Stan filtrów żyje wyłącznie w adresie URL — dzięki temu zawężoną listę można
 * zapisać w zakładkach i wrócić do niej po przeładowaniu. Ten moduł jest jedynym
 * miejscem, które wie, jak nazywają się parametry i jakie wartości są dozwolone.
 *
 * Lekcja L-02: `URLSearchParams.get()` i `FormData.get()` zwracają `string | null`,
 * nigdy `undefined`. Każda funkcja parsująca przyjmuje tu `null` jako „nie ustawiono".
 * Wartość nieznana jest ignorowana, nie powoduje wyjątku — ksiądz z ręcznie zepsutym
 * adresem ma zobaczyć listę, a nie komunikat o błędzie walidacji.
 */

import { CATEGORY_IDS } from "@/lib/categories";
import type { SubmissionStatus } from "@/types";

/** Kolejność listy. `newest` jest domyślna i odpowiada zachowaniu sprzed zmiany. */
export type SubmissionSort = "newest" | "oldest" | "urgent";

/** Zwalidowany stan filtrów. `null` w polu filtru znaczy „brak zawężenia". */
export interface SubmissionFilters {
  status: SubmissionStatus | null;
  /** Trójstanowo: `true` tylko pilne, `false` tylko niepilne, `null` dowolne. */
  urgent: boolean | null;
  category: string | null;
  sort: SubmissionSort;
}

/** Nazwy parametrów adresu — kontrakt widoczny dla użytkownika w pasku przeglądarki. */
const STATUS_PARAM = "status";
const URGENT_PARAM = "urgent";
const CATEGORY_PARAM = "category";
const SORT_PARAM = "sort";

const DEFAULT_SORT: SubmissionSort = "newest";

/**
 * Unia `SubmissionStatus` nie istnieje w czasie wykonania, więc dozwolone wartości
 * muszą być wypisane. `satisfies` sprawia, że dopisanie lub usunięcie statusu
 * w `src/types.ts` zepsuje kompilację tutaj — listy nie da się rozjechać po cichu.
 */
const STATUS_VALUES = {
  pending_confirmation: true,
  submitted: true,
  handled: true,
} satisfies Record<SubmissionStatus, true>;

const SORT_VALUES = {
  newest: true,
  oldest: true,
  urgent: true,
} satisfies Record<SubmissionSort, true>;

function parseStatus(raw: string | null): SubmissionStatus | null {
  // Object.hasOwn, a nie operator `in` — `in` znalazłby też `toString` z prototypu.
  return raw !== null && Object.hasOwn(STATUS_VALUES, raw) ? (raw as SubmissionStatus) : null;
}

/**
 * Pilność jest trójstanowa: brak parametru to co innego niż `urgent=0`.
 * Nie wolno tu reużyć koercji `value === "on"` z `src/pages/api/submissions.ts` —
 * ona skleja „nieobecne" z „false", co dla checkboxa jest poprawne, a dla filtru nie.
 */
function parseUrgent(raw: string | null): boolean | null {
  if (raw === "1") return true;
  if (raw === "0") return false;
  return null;
}

function parseCategory(raw: string | null): string | null {
  return raw !== null && CATEGORY_IDS.includes(raw) ? raw : null;
}

function parseSort(raw: string | null): SubmissionSort {
  return raw !== null && Object.hasOwn(SORT_VALUES, raw) ? (raw as SubmissionSort) : DEFAULT_SORT;
}

/** Zamienia surowe parametry adresu na zwalidowany stan filtrów. Nigdy nie rzuca wyjątku. */
export function parseSubmissionFilters(params: URLSearchParams): SubmissionFilters {
  return {
    status: parseStatus(params.get(STATUS_PARAM)),
    urgent: parseUrgent(params.get(URGENT_PARAM)),
    category: parseCategory(params.get(CATEGORY_PARAM)),
    sort: parseSort(params.get(SORT_PARAM)),
  };
}

/**
 * Czy cokolwiek zawęża listę. `sort` celowo się **nie liczy**: zmiana kolejności
 * niczego nie ukrywa, więc pusta lista przy samym `sort=oldest` to nadal
 * „nie ma jeszcze żadnych zgłoszeń", a nie „nic nie pasuje do filtrów".
 */
export function hasActiveSubmissionFilters(filters: SubmissionFilters): boolean {
  return filters.status !== null || filters.urgent !== null || filters.category !== null;
}

/**
 * Kanoniczny query string dla danego stanu filtrów — bez wiodącego `?`, pusty gdy
 * nic nie jest ustawione. Domyślna kolejność jest pomijana, żeby czysty panel miał
 * czysty adres. Korzysta z tego formularz „oznacz jako obsłużone", który przenosi
 * filtry przez przekierowanie (`src/pages/api/submissions/handle.ts`).
 */
export function buildSubmissionFilterQuery(filters: SubmissionFilters): string {
  const params = new URLSearchParams();
  if (filters.status !== null) params.set(STATUS_PARAM, filters.status);
  if (filters.urgent !== null) params.set(URGENT_PARAM, filters.urgent ? "1" : "0");
  if (filters.category !== null) params.set(CATEGORY_PARAM, filters.category);
  if (filters.sort !== DEFAULT_SORT) params.set(SORT_PARAM, filters.sort);
  return params.toString();
}
