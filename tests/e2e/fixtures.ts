/**
 * Dane wejsciowe dla testow e2e, w jednym miejscu.
 *
 * Trzy ograniczenia, ktore te wartosci musza spelniac — kazde wynika z czegos,
 * co istnieje w kodzie, nie z ostroznosci:
 *
 * 1. Adres e-mail musi byc unikalny na przebieg. Trigger `enforce_daily_submission_limit`
 *    (supabase/migrations/20261217122000) przerywa czwarty insert na ten sam adres
 *    w ciagu 24 h. Staly adres wywrocilby czwarte uruchomienie testow.
 *    Wzorzec przejety z scripts/smoke.mjs:5.
 *
 * 2. Tresc nie moze trafic w `containsProfanity` (src/lib/profanity.ts). Filtr zwiera
 *    obieg PRZED insertem (src/pages/api/submissions.ts:89-100), wiec wiersz w ogole
 *    by nie powstal, a test szukalby tokenu, ktorego nie ma.
 *
 * 3. Prefiks `[TEST E2E]` to wymog lessons.md L-03: dane testowe w bazie musza niesc
 *    jawny znacznik w polu, ktore interfejs faktycznie renderuje. Bezpiecznik ma te
 *    wiersze trzymac z dala od produkcji — znacznik jest druga linia obrony na wypadek,
 *    gdyby zawiodl.
 */

/** Kategoria z src/lib/categories.ts, nie wpisana z palca. */
export const TEST_CATEGORY_ID = "spowiedz";

export function uniqueEmail(prefix: string): string {
  return `e2e-${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

export function testMessage(scenario: string): string {
  return `[TEST E2E] ${scenario} — zgloszenie wygenerowane automatycznie przez testy e2e. Prosze zignorowac.`;
}

/** Konto uzywane przez auth.setup.ts do zapisania sesji. */
export const E2E_ACCOUNT_PASSWORD = "E2E-Test-Passw0rd!";
export const STORAGE_STATE = "tests/e2e/.auth/user.json";
