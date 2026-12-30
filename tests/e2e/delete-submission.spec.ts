import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  deleteSubmissions,
  grantParishAdmin,
  readConfirmationCode,
  readSubmissionId,
  revokeParishAdmin,
  submissionExists,
} from "./db-client";
import { E2E_ACCOUNT_PASSWORD, TEST_CATEGORY_ID, testMessage, uniqueEmail } from "./fixtures";
import { resolveTestEnv, type TestEnv } from "./guards";
import { fillHydrated } from "./helpers";
import { createConfirmedUser } from "./supabase-admin";

/**
 * risk: #3 (`test-plan.md:45`) — panel księdza otwiera się dla kogoś, kto
 * księdzem nie jest. FR-014 dokłada do panelu pierwszą akcję NIEODWRACALNĄ,
 * więc ta sama luka kosztuje tu więcej niż przy zmianie statusu: regresja
 * uprawnień nie przestawia pola, tylko kasuje cudzą sprawę bez kopii.
 *
 * Trzy rzeczy wymagają osobnego dowodu i każda ma tu swój test:
 *
 * 1. że usunięcie faktycznie wyjmuje WIERSZ z bazy, a nie tylko chowa go
 *    przed panelem — sprawdzane po `DB_URL`, z pominięciem RLS;
 * 2. że zalogowane konto spoza `parish_admins` niczego nie skasuje, nawet
 *    wysyłając żądanie wprost na endpoint, z pominięciem interfejsu;
 * 3. że przycisk kasujący nie stoi obok przycisków nieniszczących — jest za
 *    rozwijanym blokiem, więc pomyłka o jeden przycisk nie kasuje sprawy.
 *
 * Zgłoszenia zakładane przez te testy sprzątają się w `afterAll`. Sprzątanie
 * wiersza, który test właśnie skasował, jest bezpieczne: `deleteSubmissions`
 * liczy usunięte wiersze i nie przekracza liczby podanych tokenów.
 */

test.describe.configure({ mode: "serial" });

test.describe("ksiadz usuwa zgloszenie", () => {
  let env: TestEnv;
  let priestId: string;
  let priestContext: BrowserContext;
  let priest: Page;
  const tokensToClean: string[] = [];

  async function signIn(page: Page, email: string): Promise<void> {
    await page.goto("/auth/signin");
    await fillHydrated(page.getByLabel("Email", { exact: true }), email);
    await fillHydrated(page.getByLabel("Password", { exact: true }), E2E_ACCOUNT_PASSWORD);
    await page.getByRole("button", { name: /sign in/i }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/auth/signin"), { timeout: 20_000 });
  }

  test.beforeAll(async ({ browser, baseURL }) => {
    env = resolveTestEnv(process.cwd());
    const priestEmail = uniqueEmail("f14-priest");
    priestId = await createConfirmedUser(env, priestEmail, E2E_ACCOUNT_PASSWORD);
    await grantParishAdmin(env, priestId);

    priestContext = await browser.newContext({ baseURL });
    priest = await priestContext.newPage();
    await signIn(priest, priestEmail);
  });

  test.afterAll(async () => {
    await revokeParishAdmin(env, priestId);
    await deleteSubmissions(env, tokensToClean);
    await priestContext.close();
  });

  /** Składa zgłoszenie jako parafianin i potwierdza je kodem; zwraca znacznik i token. */
  async function confirmedSubmission(
    page: Page,
    baseURL: string,
    scenario: string,
  ): Promise<{ marker: string; token: string }> {
    const marker = `F14-${scenario}-${Date.now()}`;
    const email = uniqueEmail(`f14-${scenario}`);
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
    tokensToClean.push(token);

    const code = await readConfirmationCode(env, token);
    const confirmed = await page.request.post(`${baseURL}/api/submissions/confirm`, {
      form: { token, code },
      maxRedirects: 0,
    });
    expect(confirmed.headers().location, "potwierdzenie kodem sie nie powiodlo").toContain("potwierdzone=1");

    return { marker, token };
  }

  function card(marker: string) {
    return priest.getByRole("listitem").filter({ hasText: marker });
  }

  test("3.1 usuniecie wyjmuje wiersz z bazy, nie tylko z listy", async ({ page, baseURL }) => {
    const { marker, token } = await confirmedSubmission(page, baseURL ?? "", "happy");
    await priest.goto("/dashboard");

    const item = card(marker);
    await expect(item, "zgloszenie nie dotarlo do panelu").toBeVisible();
    await item.getByText(/usu[nń] zg[lł]oszenie/i).click();
    await item.getByRole("button", { name: /tak, usu[nń] trwale/i }).click();
    await priest.waitForURL(/\/dashboard/);

    await expect(card(marker), "zgloszenie dalej stoi na liscie ksiedza").toHaveCount(0);
    // Sedno testu. Zniknięcie z panelu dowodzi tylko tego, że panel go nie
    // pokazuje — od F-02 wiersz potrafi być niewidoczny i wciąż istnieć.
    expect(await submissionExists(env, token), "wiersz zostal w bazie mimo usuniecia").toBe(false);
  });

  test("3.2 zalogowane konto spoza parish_admins nie skasuje zgloszenia", async ({ page, baseURL, browser }) => {
    const { token } = await confirmedSubmission(page, baseURL ?? "", "intruder");

    const intruderEmail = uniqueEmail("f14-intruder");
    await createConfirmedUser(env, intruderEmail, E2E_ACCOUNT_PASSWORD);
    test.info().annotations.push({ type: "test-data", description: intruderEmail });
    // Zadnego grantParishAdmin — to jest cala tresc tego testu.

    const intruderContext = await browser.newContext({ baseURL });
    try {
      const intruder = await intruderContext.newPage();
      await signIn(intruder, intruderEmail);

      // Identyfikatora wiersza intruz nie zobaczy w panelu, bo RLS nie pokaze
      // mu zadnego zgloszenia. Bierzemy go wiec z bazy i wysylamy zadanie wprost
      // na endpoint: test ma sprawdzic polityke, a nie to, czy interfejs ukrywa
      // przycisk. Gdyby bramka siedziala tylko w widoku, ta sciezka by ja minela.
      const id = await readSubmissionId(env, token);

      const response = await intruder.request.post(`${baseURL}/api/submissions/delete`, {
        form: { id, filters: "" },
        maxRedirects: 0,
      });

      expect(response.headers().location, "endpoint nie odrzucil zadania intruza").toContain("error=delete_failed");
      expect(await submissionExists(env, token), "konto bez uprawnien skasowalo zgloszenie").toBe(true);
    } finally {
      await intruderContext.close();
    }
  });

  test("3.3 przycisk kasujacy nie stoi obok przyciskow nieniszczacych", async ({ page, baseURL }) => {
    const { marker } = await confirmedSubmission(page, baseURL ?? "", "guarded");
    await priest.goto("/dashboard");

    const item = card(marker);
    // Oba przyciski nieniszczace sa widoczne od razu...
    await expect(item.getByRole("button", { name: /zapisz notatk[eę]/i })).toBeVisible();
    await expect(item.getByRole("button", { name: /oznacz jako obs[lł]u[zż]one/i })).toBeVisible();
    // ...a kasujacy nie. Zeby do niego dojsc, trzeba rozwinac blok z ostrzezeniem.
    await expect(
      item.getByRole("button", { name: /tak, usu[nń] trwale/i }),
      "przycisk kasujacy jest dostepny jednym kliknieciem",
    ).toBeHidden();

    await item.getByText(/usu[nń] zg[lł]oszenie/i).click();
    await expect(item.getByText(/nie da si[eę] cofn[aą][cć]/i), "brak ostrzezenia o nieodwracalnosci").toBeVisible();
    await expect(item.getByRole("button", { name: /tak, usu[nń] trwale/i })).toBeVisible();
  });
});
