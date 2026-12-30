import { expect, test } from "@playwright/test";
import {
  grantParishAdmin,
  readConfirmationCode,
  readSubmissionId,
  readSubmissionStatus,
  revokeParishAdmin,
} from "./db-client";
import { E2E_ACCOUNT_PASSWORD, TEST_CATEGORY_ID, testMessage, uniqueEmail } from "./fixtures";
import { resolveTestEnv } from "./guards";
import { fillHydrated } from "./helpers";
import { createConfirmedUser } from "./supabase-admin";

/**
 * risk: F-02 — niepotwierdzone zgłoszenie nie dociera do księdza.
 *
 * Wada wykryta przez badanie `testing-critical-path-coverage` (2026-12-21):
 * wiersz powstawał przed potwierdzeniem kodem, a polityki admina nie rozróżniały
 * statusu. Każdy mógł wpisać cudzy adres i cudze nazwisko, a sprawa lądowała
 * u księdza podpisana tą osobą — z pełną treścią, zanim właściciel skrzynki
 * cokolwiek potwierdził.
 *
 * Test idzie przez **zalogowaną sesję księdza i realne RLS**, bo tylko tam widać
 * to, co widzi ksiądz. Sama nieobecność tekstu na stronie niczego by nie dowiodła
 * — wiersz mógłby nie istnieć z zupełnie innego powodu. Dopiero para
 * „nie ma → jest" po potwierdzeniu pokazuje, że decyduje status.
 *
 * Łapane regresje:
 * 1. cofnięcie polityki SELECT — niepotwierdzone wracają na listę;
 * 2. cofnięcie polityki UPDATE — niepotwierdzoną sprawę znów da się zamknąć;
 * 3. powrót `handle.ts` do raportowania sukcesu przy zerze zmienionych wierszy.
 *
 * Konto księdza zakładane jest w teście: migracja promująca działa wyłącznie przy
 * dokładnie jednym użytkowniku w projekcie i wykonała się przy pustej bazie, więc
 * żadne konto testowe nie jest administratorem z automatu.
 */

// Zgłoszenie składa parafianin — bez sesji. Sesję księdza test zakłada sobie sam
// w osobnym kontekście, żeby obie role były w jednym przebiegu rozróżnialne.
test.use({ storageState: { cookies: [], origins: [] } });

test("niepotwierdzone zgloszenie jest dla ksiedza niewidoczne i niezamykalne", async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  const env = resolveTestEnv(process.cwd());
  const base = baseURL ?? "";

  // --- Parafianin sklada zgloszenie, nie potwierdza go ---
  const parishionerEmail = uniqueEmail("f02-parishioner");
  const marker = `F02-${Date.now()}`;
  test.info().annotations.push({ type: "test-data", description: parishionerEmail });

  await page.goto("/zgloszenie");
  await page.getByLabel(/adres e-mail/i).fill(parishionerEmail);
  await page.getByLabel(/rodzaj sprawy/i).selectOption(TEST_CATEGORY_ID);
  await page.getByLabel(/tre[sś][cć] zg[lł]oszenia/i).fill(testMessage(`niepotwierdzone, znacznik ${marker}`));
  await page.getByRole("button", { name: /wy[sś]lij zg[lł]oszenie/i }).click();
  await page.waitForURL(/\/zgloszenie\/wyslane/, { timeout: 20_000 });

  const token = new URL(page.url()).searchParams.get("token");
  if (token === null || token.length === 0) {
    throw new Error("E2E: zapis zgloszenia sie nie powiodl — przekierowanie nie niesie tokenu.");
  }
  const submissionId = await readSubmissionId(env, token);

  // --- Ksiadz: wlasne konto, promowane na czas testu ---
  const priestEmail = uniqueEmail("f02-priest");
  const priestId = await createConfirmedUser(env, priestEmail, E2E_ACCOUNT_PASSWORD);

  await grantParishAdmin(env, priestId);

  const priestContext = await browser.newContext();
  try {
    const priestPage = await priestContext.newPage();
    await priestPage.goto("/auth/signin");
    await fillHydrated(priestPage.getByLabel("Email", { exact: true }), priestEmail);
    await fillHydrated(priestPage.getByLabel("Password", { exact: true }), E2E_ACCOUNT_PASSWORD);
    await priestPage.getByRole("button", { name: /sign in/i }).click();
    await priestPage.waitForURL((url) => !url.pathname.startsWith("/auth/signin"), { timeout: 20_000 });

    // Dowod, ze to naprawde konto ksiedza, a nie zwykly zalogowany uzytkownik:
    // panel sie otwiera i widac w nim inne, potwierdzone sprawy.
    await priestPage.goto("/dashboard");
    await expect(priestPage).toHaveURL(/\/dashboard/);

    // Opcja filtra po niepotwierdzonych znika razem z wierszami: zostawiona
    // dawalaby pusta liste bez wyjasnienia.
    await expect(
      priestPage.getByLabel(/etap sprawy/i).getByRole("option", { name: /oczekuje na potwierdzenie/i }),
      "lista filtra nadal oferuje status, ktorego ksiadz nie moze zobaczyc",
    ).toHaveCount(0);

    // --- 1. Niewidoczne przed potwierdzeniem ---
    await expect(priestPage.getByText(marker), "niepotwierdzone zgloszenie jest widoczne w panelu ksiedza").toHaveCount(
      0,
    );

    // --- 2. Niezamykalne przed potwierdzeniem ---
    // Przez zadanie, nie przez przycisk: przycisku nie ma, bo wiersza nie ma na
    // liscie. Sprawdzamy warstwe pod spodem — czy endpoint da sie zmusic.
    const handle = await priestPage.request.post(`${base}/api/submissions/handle`, {
      form: { id: submissionId, action: "handle", handling_note: "" },
      maxRedirects: 0,
    });
    const location = handle.headers().location;
    expect(location, `endpoint zamknal niepotwierdzona sprawe: ${location}`).toContain("error=handle_status_failed");
    expect(
      await readSubmissionStatus(env, token),
      "status zmienil sie mimo odmowy — polityka UPDATE nie chroni wiersza",
    ).toBe("pending_confirmation");

    // --- 3. Po potwierdzeniu widoczne ---
    const code = await readConfirmationCode(env, token);
    const confirmed = await request.post(`${base}/api/submissions/confirm`, {
      form: { token, code },
      maxRedirects: 0,
    });
    expect(confirmed.headers().location, "potwierdzenie kodem sie nie powiodlo").toContain("potwierdzone=1");

    await priestPage.reload();
    await expect(priestPage.getByText(marker), "po potwierdzeniu zgloszenie nadal nie dociera do ksiedza").toHaveCount(
      1,
    );
  } finally {
    // Sprzatanie tego, co da sie posprzatac. Wiersz w `parish_admins` jest
    // usuwalny; zgloszenie nie — jest `pending_confirmation`, a polityka
    // `admin_delete_submissions` (20261230120000) wlasnie takie wyklucza.
    // Ten wiersz kasuje retencja po dwunastu godzinach (20261223090000).
    await revokeParishAdmin(env, priestId);
    await priestContext.close();
  }
});
