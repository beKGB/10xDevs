import { expect, test } from "@playwright/test";
import { TEST_CATEGORY_ID, testMessage, uniqueEmail } from "./fixtures";

/**
 * risk: #1 z context/foundation/test-plan.md — faseta, ktorej przegladarka nie
 * potrafi wyrazic. Pozostale fasety: submission-anonymous.spec.ts (rola anon),
 * submission-authenticated.spec.ts (rola authenticated).
 *
 * Puste pole tekstowe w przegladarce wysyla **pusty ciag**, nie brak pola.
 * Zadnym kliknieciem nie da sie wyprodukowac ladunku, w ktorym klucza `full_name`
 * po prostu nie ma — a to wlasnie ten przypadek wywrocil aplikacje:
 *
 *   lessons.md L-02: `FormData.get()` zwraca `null` dla pola nieobecnego, a
 *   schemat uzywal `.optional()`, ktore przyjmuje wylacznie `undefined`.
 *   Parafianin dostawal surowy komunikat zod. Ani `astro check`, ani lint, ani
 *   testy jednostkowe tego nie zlapaly — tylko realne zadanie z pominietym polem.
 *
 * Stad poziom zadania zamiast przegladarki. To nadal Playwright i nadal ta sama
 * uruchomiona aplikacja; zmienia sie tylko warstwa, na ktorej powstaje ladunek.
 *
 * Lapana regresja: powrot do `.optional()` zamiast `.nullish()` w schemacie
 * zgloszenia, albo kazda nowa walidacja mylaca `null` z `undefined`.
 *
 * PRD l.49 oznacza imie i nazwisko jako pole nieobowiazkowe, wiec OBA warianty —
 * pominiety i pusty — musza konczyc sie sukcesem.
 */

// Sciezka parafianina jest anonimowa; sesja z projektu `setup` zmienialaby role
// bazodanowa i testowalaby co innego niz ta faseta.
test.use({ storageState: { cookies: [], origins: [] } });

/** Wysyla formularz jako zwykly POST i zwraca cel przekierowania. */
async function submitForm(
  request: import("@playwright/test").APIRequestContext,
  baseURL: string,
  form: Record<string, string>,
): Promise<{ status: number; location: string }> {
  const response = await request.post(`${baseURL}/api/submissions`, {
    form,
    // Bez tego Playwright podazylby za przekierowaniem i zgubil naglowek,
    // ktory jest tu jedynym obserwowalnym wynikiem.
    maxRedirects: 0,
  });
  return { status: response.status(), location: response.headers().location };
}

test.describe("pole opcjonalne w ladunku zgloszenia", () => {
  test("zgloszenie BEZ klucza full_name zostaje zapisane", async ({ request, baseURL }) => {
    const email = uniqueEmail("omitted");
    test.info().annotations.push({ type: "test-data", description: email });

    // Klucza `full_name` celowo nie ma w obiekcie — to jest caly sens tego testu.
    const { status, location } = await submitForm(request, baseURL ?? "", {
      email,
      category_id: TEST_CATEGORY_ID,
      message: testMessage("pole full_name pominiete w ladunku"),
    });

    expect(status, "endpoint nie przekierowal").toBe(302);
    expect(location, `zgloszenie odbilo sie na walidacji: ${location}`).toContain("/zgloszenie/wyslane");
    expect(new URL(location, baseURL).searchParams.get("token")).toBeTruthy();
  });

  test("zgloszenie z pustym full_name zostaje zapisane", async ({ request, baseURL }) => {
    const email = uniqueEmail("empty");
    test.info().annotations.push({ type: "test-data", description: email });

    // To, co faktycznie wysyla przegladarka, gdy parafianin zostawi pole puste.
    const { status, location } = await submitForm(request, baseURL ?? "", {
      email,
      full_name: "",
      category_id: TEST_CATEGORY_ID,
      message: testMessage("pole full_name puste"),
    });

    expect(status, "endpoint nie przekierowal").toBe(302);
    expect(location, `zgloszenie odbilo sie na walidacji: ${location}`).toContain("/zgloszenie/wyslane");
    expect(new URL(location, baseURL).searchParams.get("token")).toBeTruthy();
  });
});
