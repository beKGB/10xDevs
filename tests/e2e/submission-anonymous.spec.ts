import { expect, test } from "@playwright/test";
import { TEST_CATEGORY_ID, testMessage, uniqueEmail } from "./fixtures";

/**
 * Ryzyko #1 z context/foundation/test-plan.md, polowa anonimowa.
 *
 * Asertowane zachowanie: parafianin bez konta wypelnia formularz i laduje na
 * stronie ze swoim tokenem.
 *
 * Lapana regresja: zerwanie sciezki zapisu dla roli `anon` — usuniecie polityki
 * `anon_insert_submissions`, usuniecie grantu INSERT, albo zmiana domyslnej
 * wartosci kolumny `status`, ktora zlamalaby warunek `with check`. Aplikacja
 * NIE wysyla `status` przy insercie i polega na defaulcie kolumny
 * (supabase/migrations/20261217090000:61) — to sprzezenie nie ma dzis innej straży.
 *
 * Unikany antywzorzec: asercja na samym kodzie 200. Strona bledu tez zwraca 200,
 * wiec rozstrzyga cel przekierowania i obecnosc niepustego tokenu.
 */

// Sesja celowo pusta: ten test ma biec jako rola `anon`. Rola bazodanowa jest
// funkcja ciasteczka, nie trasy (src/lib/supabase.ts:9-14), wiec zalogowanie
// zmienialoby to, co test sprawdza.
test.use({ storageState: { cookies: [], origins: [] } });

test("anonimowe zgloszenie dociera do strony z tokenem", async ({ page }) => {
  await page.goto("/zgloszenie");

  await page.getByLabel(/adres e-mail/i).fill(uniqueEmail("anon"));
  await page.getByLabel(/rodzaj sprawy/i).selectOption(TEST_CATEGORY_ID);
  await page.getByLabel(/tre[sś][cć] wiadomo[sś]ci/i).fill(testMessage("anonimowe zgloszenie"));

  await page.getByRole("button", { name: /wy[sś]lij zg[lł]oszenie/i }).click();

  await page.waitForURL(/\/zgloszenie\/wyslane/, { timeout: 20_000 });

  const token = new URL(page.url()).searchParams.get("token");
  expect(token, "przekierowanie nie niesie tokenu — zapis sie nie powiodl").toBeTruthy();
  expect(token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

  // Token nie jest samym parametrem w adresie — strona musi go realnie podac
  // parafianinowi, bo to jego jedyna droga powrotu do sprawy.
  await expect(page.getByRole("heading", { name: /zg[lł]oszenie zapisane/i })).toBeVisible();
});
