import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { grantParishAdmin, readConfirmationCode, revokeParishAdmin } from "./db-client";
import { E2E_ACCOUNT_PASSWORD, TEST_CATEGORY_ID, testMessage, uniqueEmail } from "./fixtures";
import { resolveTestEnv, type TestEnv } from "./guards";
import { fillHydrated } from "./helpers";
import { createConfirmedUser } from "./supabase-admin";

/**
 * risk: S-02 (`priest-adds-handling-note`) — osiem kryteriów, które plan wycinka
 * zostawił jako ręczne. Funkcja notatek nie miała do tej pory żadnego pokrycia.
 *
 * Ksiądz ma dwa przyciski pod każdym zgłoszeniem i to rozróżnienie jest sednem
 * wycinka: „Zapisz notatkę" jest nieniszczące i zostawia sprawę otwartą,
 * „Oznacz jako obsłużone" ją zamyka. Pomylenie ich zamyka sprawę, której ksiądz
 * chciał tylko dopisać „zadzwoniłem, czekam na oddzwonienie".
 *
 * Każde zgłoszenie musi być **potwierdzone kodem**, inaczej ksiądz go nie zobaczy —
 * od F-02 polityka nie zwraca mu niepotwierdzonych wierszy.
 *
 * Testy dzielą jedno konto księdza (zakładane raz, sprzątane w `afterAll`), ale
 * każdy zakłada **własne zgłoszenie**. Konto nie jest stanem podlegającym teście;
 * zgłoszenie jest.
 */

test.describe.configure({ mode: "serial" });

test.describe("notatka księdza przy zgłoszeniu", () => {
  let env: TestEnv;
  let priestId: string;
  let priestContext: BrowserContext;
  let priest: Page;

  test.beforeAll(async ({ browser, baseURL }) => {
    env = resolveTestEnv(process.cwd());
    const priestEmail = uniqueEmail("s02-priest");
    priestId = await createConfirmedUser(env, priestEmail, E2E_ACCOUNT_PASSWORD);
    await grantParishAdmin(env, priestId);

    priestContext = await browser.newContext({ baseURL });
    priest = await priestContext.newPage();
    await priest.goto("/auth/signin");
    await fillHydrated(priest.getByLabel("Email", { exact: true }), priestEmail);
    await fillHydrated(priest.getByLabel("Password", { exact: true }), E2E_ACCOUNT_PASSWORD);
    await priest.getByRole("button", { name: /sign in/i }).click();
    await priest.waitForURL((url) => !url.pathname.startsWith("/auth/signin"), { timeout: 20_000 });
  });

  test.afterAll(async () => {
    // Wiersz w `parish_admins` jest usuwalny i musi zniknąć; zgłoszeń ten test
    // nie kasuje — od FR-014 ksiądz by mógł (20261230120000), ale sprzątanie
    // przez interfejs mieszałoby zasiew z tym, czego dowodzi inny test.
    await revokeParishAdmin(env, priestId);
    await priestContext.close();
  });

  /** Składa zgłoszenie jako parafianin i potwierdza je kodem — dopiero wtedy widzi je ksiądz. */
  async function confirmedSubmission(page: Page, baseURL: string, scenario: string): Promise<string> {
    const marker = `S02-${scenario}-${Date.now()}`;
    const email = uniqueEmail(`s02-${scenario}`);
    test.info().annotations.push({ type: "test-data", description: email });

    await page.goto("/zgloszenie");
    await page.getByLabel(/adres e-mail/i).fill(email);
    await page.getByLabel(/rodzaj sprawy/i).selectOption(TEST_CATEGORY_ID);
    await page.getByLabel(/tre[sś][cć] zg[lł]oszenia/i).fill(testMessage(`znacznik ${marker}`));
    await page.getByRole("button", { name: /wy[sś]lij zg[lł]oszenie/i }).click();
    await page.waitForURL(/\/zgloszenie\/wyslane/, { timeout: 20_000 });

    const token = new URL(page.url()).searchParams.get("token");
    if (token === null || token.length === 0) {
      throw new Error("E2E: zapis zgloszenia sie nie powiodl.");
    }

    const code = await readConfirmationCode(env, token);
    const confirmed = await page.request.post(`${baseURL}/api/submissions/confirm`, {
      form: { token, code },
      maxRedirects: 0,
    });
    expect(confirmed.headers().location, "potwierdzenie kodem sie nie powiodlo").toContain("potwierdzone=1");

    return marker;
  }

  /** Kafelek zgłoszenia na liście księdza, odszukany po znaczniku w treści. */
  function card(marker: string) {
    return priest.getByRole("listitem").filter({ hasText: marker });
  }

  test("1.7 zamkniecie sprawy z notatka zapisuje ja i zamyka sprawe", async ({ page, baseURL }) => {
    const marker = await confirmedSubmission(page, baseURL ?? "", "close-with-note");
    await priest.goto("/dashboard");

    const item = card(marker);
    await item.getByLabel(/notatka/i).fill("Zadzwonilem, umowilem spotkanie.");
    await item.getByRole("button", { name: /oznacz jako obs[lł]u[zż]one/i }).click();
    await priest.waitForURL(/\/dashboard/);

    // Tresc notatki pojawia sie dwa razy i tak ma byc: raz w bloku "Notatka
    // ksiedza", raz w polu edycji. Naglowek bloku renderuje sie TYLKO wtedy, gdy
    // notatka jest niepusta, wiec jego obecnosc jest dowodem zapisu i wyswietlenia.
    const after = card(marker);
    await expect(after.getByText("Notatka księdza"), "blok notatki sie nie wyrenderowal").toBeVisible();
    await expect(after.getByLabel(/notatka/i), "pole nie pokazuje zapisanej tresci").toHaveValue(
      "Zadzwonilem, umowilem spotkanie.",
    );
    await expect(after.getByText("Obsłużone", { exact: true }), "sprawa nie zostala zamknieta").toBeVisible();
  });

  test("1.8 zapis notatki zostawia sprawe otwarta", async ({ page, baseURL }) => {
    const marker = await confirmedSubmission(page, baseURL ?? "", "save-only");
    await priest.goto("/dashboard");

    const item = card(marker);
    await item.getByLabel(/notatka/i).fill("Czekam na oddzwonienie.");
    await item.getByRole("button", { name: /zapisz notatk[eę]/i }).click();
    await priest.waitForURL(/\/dashboard/);

    const after = card(marker);
    await expect(after.getByText("Notatka księdza"), "blok notatki sie nie wyrenderowal").toBeVisible();
    await expect(after.getByLabel(/notatka/i)).toHaveValue("Czekam na oddzwonienie.");
    // Sedno wycinka: zapis notatki NIE moze zamknac sprawy. Obecnosc przycisku
    // zamykajacego jest dowodem, ze etap sie nie zmienil — renderuje sie tylko
    // dla spraw nieobsluzonych.
    await expect(
      after.getByRole("button", { name: /oznacz jako obs[lł]u[zż]one/i }),
      "zapis notatki zamknal sprawe",
    ).toBeVisible();
  });

  test("1.9 zamkniecie bez notatki nie zostawia pustego bloku", async ({ page, baseURL }) => {
    const marker = await confirmedSubmission(page, baseURL ?? "", "close-empty");
    await priest.goto("/dashboard");

    await card(marker)
      .getByRole("button", { name: /oznacz jako obs[lł]u[zż]one/i })
      .click();
    await priest.waitForURL(/\/dashboard/);

    const after = card(marker);
    await expect(after.getByText("Obsłużone", { exact: true })).toBeVisible();
    await expect(after.getByText("Notatka księdza"), "pusty blok notatki zostal wyrenderowany").toHaveCount(0);
  });

  test("1.10 notatke przy sprawie obsluzonej da sie poprawic", async ({ page, baseURL }) => {
    const marker = await confirmedSubmission(page, baseURL ?? "", "edit-handled");
    await priest.goto("/dashboard");

    await card(marker)
      .getByLabel(/notatka/i)
      .fill("Pierwsza wersja.");
    await card(marker)
      .getByRole("button", { name: /oznacz jako obs[lł]u[zż]one/i })
      .click();
    await priest.waitForURL(/\/dashboard/);

    const handled = card(marker);
    // Przy sprawie zamknietej zostaje wylacznie przycisk nieniszczacy.
    await expect(handled.getByRole("button", { name: /oznacz jako obs[lł]u[zż]one/i })).toHaveCount(0);
    await expect(handled.getByRole("button", { name: /zapisz notatk[eę]/i })).toBeVisible();

    await handled.getByLabel(/notatka/i).fill("Poprawiona wersja.");
    await handled.getByRole("button", { name: /zapisz notatk[eę]/i }).click();
    await priest.waitForURL(/\/dashboard/);

    await expect(card(marker).getByLabel(/notatka/i)).toHaveValue("Poprawiona wersja.");
    await expect(card(marker).getByText("Pierwsza wersja."), "stara tresc przetrwala poprawke").toHaveCount(0);
  });

  test("1.11 pole nie przyjmuje wiecej niz 500 znakow, a etykieta podaje limit", async ({ page, baseURL }) => {
    const marker = await confirmedSubmission(page, baseURL ?? "", "limit");
    await priest.goto("/dashboard");

    const item = card(marker);
    // Limit musi byc widoczny ZANIM ksiadz zacznie pisac: `maxlength` ucina
    // wklejony tekst bez zadnego komunikatu.
    await expect(item.getByText(/notatka \(do 500 znak/i), "etykieta nie podaje limitu").toBeVisible();

    const field = item.getByLabel(/notatka/i);
    await field.fill("x".repeat(600));
    await expect(field, "pole przyjelo wiecej niz 500 znakow").toHaveValue("x".repeat(500));
  });

  test("1.12 wyczyszczenie pola usuwa notatke przy sprawie obsluzonej", async ({ page, baseURL }) => {
    const marker = await confirmedSubmission(page, baseURL ?? "", "clear");
    await priest.goto("/dashboard");

    await card(marker)
      .getByLabel(/notatka/i)
      .fill("Do usuniecia.");
    await card(marker)
      .getByRole("button", { name: /oznacz jako obs[lł]u[zż]one/i })
      .click();
    await priest.waitForURL(/\/dashboard/);
    await expect(card(marker).getByLabel(/notatka/i)).toHaveValue("Do usuniecia.");

    await card(marker)
      .getByLabel(/notatka/i)
      .fill("");
    await card(marker)
      .getByRole("button", { name: /zapisz notatk[eę]/i })
      .click();
    await priest.waitForURL(/\/dashboard/);

    await expect(card(marker).getByText("Notatka księdza"), "notatka nie zostala usunieta").toHaveCount(0);
  });

  test("1.13 zapis notatki wraca na te sama zawezona liste", async ({ page, baseURL }) => {
    const marker = await confirmedSubmission(page, baseURL ?? "", "filters");
    // Kolejnosc NIEDOMYSLNA celowo: `buildSubmissionFilterQuery` pomija `sort`,
    // gdy rowna sie domyslnej (`newest`), wiec `sort=newest` nie wrocilby w adresie
    // i test niczego by nie dowiodl. Z `oldest` powrot jest obserwowalny.
    await priest.goto("/dashboard?status=submitted&sort=oldest");

    await card(marker)
      .getByLabel(/notatka/i)
      .fill("Zapis przy filtrach.");
    await card(marker)
      .getByRole("button", { name: /zapisz notatk[eę]/i })
      .click();
    await priest.waitForURL(/\/dashboard/);

    const url = new URL(priest.url());
    expect(url.searchParams.get("status"), "filtr statusu przepadl po zapisie").toBe("submitted");
    expect(url.searchParams.get("sort"), "kolejnosc przepadla po zapisie").toBe("oldest");
    await expect(card(marker).getByLabel(/notatka/i)).toHaveValue("Zapis przy filtrach.");
  });

  test("1.14 strona statusu parafianina nie pokazuje notatki", async ({ page, baseURL }) => {
    const base = baseURL ?? "";
    const marker = `S02-status-${Date.now()}`;
    const email = uniqueEmail("s02-status");
    test.info().annotations.push({ type: "test-data", description: email });

    await page.goto("/zgloszenie");
    await page.getByLabel(/adres e-mail/i).fill(email);
    await page.getByLabel(/rodzaj sprawy/i).selectOption(TEST_CATEGORY_ID);
    await page.getByLabel(/tre[sś][cć] zg[lł]oszenia/i).fill(testMessage(`znacznik ${marker}`));
    await page.getByRole("button", { name: /wy[sś]lij zg[lł]oszenie/i }).click();
    await page.waitForURL(/\/zgloszenie\/wyslane/, { timeout: 20_000 });
    const token = new URL(page.url()).searchParams.get("token");
    if (token === null || token.length === 0) {
      throw new Error("E2E: zapis zgloszenia sie nie powiodl.");
    }
    const code = await readConfirmationCode(env, token);
    await page.request.post(`${base}/api/submissions/confirm`, { form: { token, code }, maxRedirects: 0 });

    const secret = "NOTATKA-TYLKO-DLA-KSIEDZA";
    await priest.goto("/dashboard");
    await card(marker)
      .getByLabel(/notatka/i)
      .fill(secret);
    await card(marker)
      .getByRole("button", { name: /oznacz jako obs[lł]u[zż]one/i })
      .click();
    await priest.waitForURL(/\/dashboard/);
    await expect(card(marker).getByLabel(/notatka/i), "notatka nie zapisala sie u ksiedza").toHaveValue(secret);

    // Parafianin widzi wylacznie etap sprawy. Notatka jest glosem ksiedza do
    // siebie samego i nie moze przeciec przez publiczna strone statusu.
    await page.goto(`/zgloszenie/status/${token}`);
    const body = (await page.locator("body").innerText()).toLowerCase();
    expect(body, "notatka ksiedza wyciekla na strone statusu parafianina").not.toContain(secret.toLowerCase());
    expect(body, "strona statusu nie pokazuje etapu sprawy").toContain("obsłużone");
  });
});
