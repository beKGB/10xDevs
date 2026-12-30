import { expect, test, type Page } from "@playwright/test";
import { grantParishAdmin, revokeParishAdmin } from "./db-client";
import { E2E_ACCOUNT_PASSWORD, uniqueEmail } from "./fixtures";
import { resolveTestEnv, type TestEnv } from "./guards";
import { fillHydrated } from "./helpers";
import { createConfirmedUser } from "./supabase-admin";

/**
 * risk: #1 (`test-plan.md:44`) — parafianin wypełnia formularz poprawnie i nie
 * dociera do niego, bo zmieniła się reguła dostępu.
 *
 * Strona główna pokazuje księdzu inne wezwanie do działania niż parafianinowi.
 * Rozstrzyga o tym `is_parish_admin()`, a NIE samo zalogowanie — i to
 * rozróżnienie jest jedyną treścią tego pliku. Rejestracja jest publiczna
 * (`/auth/signup`), a parafianin z kontem składa zgłoszenia na tych samych
 * prawach co anonimowy; naprawiła to osobna migracja (20261221170000) po
 * awarii na produkcji. Gdyby ktoś kiedyś uprościł warunek do `locals.user`,
 * tamten błąd wróciłby w nowej postaci: formularz zniknąłby zalogowanemu
 * parafianinowi, a FR-001 przestałby być spełniony dla części użytkowników.
 *
 * Trzeci przypadek jest tym, który to łapie, i tylko on. Dwa pierwsze są
 * potrzebne, żeby o trzecim dało się cokolwiek powiedzieć.
 */

const WEZWANIE_PARAFIANINA = /napisz zg[lł]oszenie do ksi[eę]dza/i;
const WEZWANIE_KSIEDZA = /przejd[zź] do panelu ksi[eę]dza/i;

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/auth/signin");
  await fillHydrated(page.getByLabel("Email", { exact: true }), email);
  await fillHydrated(page.getByLabel("Password", { exact: true }), E2E_ACCOUNT_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/signin"), { timeout: 20_000 });
}

test.describe("wezwanie do dzialania na stronie glownej", () => {
  let env: TestEnv;

  test.beforeAll(() => {
    env = resolveTestEnv(process.cwd());
  });

  // Sesja celowo pusta. Projekt `e2e` wstrzykuje zapisana sesje domyslnie
  // (playwright.config.ts:49-53), wiec bez tego "odwiedzajacy bez sesji" bylby
  // zalogowany i ten przypadek sprawdzalby to samo co 4.3. Wylapalo to dopiero
  // celowe zepsucie: po uproszczeniu warunku do `locals.user` 4.1 zaczerwienilo
  // sie razem z 4.3, zamiast zostac zielone.
  test.describe("bez sesji", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("4.1 odwiedzajacy bez sesji dostaje droge do formularza", async ({ page }) => {
      await page.goto("/");
      await expect(
        page.getByRole("link", { name: WEZWANIE_PARAFIANINA }),
        "FR-001: brak linku do formularza",
      ).toBeVisible();
      await expect(page.getByRole("link", { name: WEZWANIE_KSIEDZA })).toHaveCount(0);
    });
  });

  test("4.2 ksiadz dostaje droge do panelu, nie do formularza", async ({ browser, baseURL }) => {
    const email = uniqueEmail("f15-priest");
    const userId = await createConfirmedUser(env, email, E2E_ACCOUNT_PASSWORD);
    test.info().annotations.push({ type: "test-data", description: email });
    await grantParishAdmin(env, userId);

    const context = await browser.newContext({ baseURL });
    try {
      const priest = await context.newPage();
      await signIn(priest, email);
      await priest.goto("/");

      await expect(priest.getByRole("link", { name: WEZWANIE_KSIEDZA })).toBeVisible();
      await expect(
        priest.getByRole("link", { name: WEZWANIE_PARAFIANINA }),
        "ksiadz dostaje zaproszenie do napisania zgloszenia do samego siebie",
      ).toHaveCount(0);
    } finally {
      await revokeParishAdmin(env, userId);
      await context.close();
    }
  });

  test("4.3 zalogowany parafianin NADAL dostaje droge do formularza", async ({ browser, baseURL }) => {
    const email = uniqueEmail("f15-konto");
    await createConfirmedUser(env, email, E2E_ACCOUNT_PASSWORD);
    test.info().annotations.push({ type: "test-data", description: email });
    // Zadnego grantParishAdmin — konto jest zalogowane, ale ksiedzem nie jest.

    const context = await browser.newContext({ baseURL });
    try {
      const parafianin = await context.newPage();
      await signIn(parafianin, email);
      await parafianin.goto("/");

      await expect(
        parafianin.getByRole("link", { name: WEZWANIE_PARAFIANINA }),
        "zalogowanemu parafianinowi zniklo wezwanie z FR-001",
      ).toBeVisible();
      await expect(parafianin.getByRole("link", { name: WEZWANIE_KSIEDZA })).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
