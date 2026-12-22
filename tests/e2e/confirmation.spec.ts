import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readConfirmationCode, setCodeExpiry } from "./db-client";
import { TEST_CATEGORY_ID, testMessage, uniqueEmail } from "./fixtures";
import { resolveTestEnv } from "./guards";

/**
 * risk: #2 z context/foundation/test-plan.md — cztery gałęzie decyzji funkcji
 * `confirm_submission` (20261217160000_confirmation_code.sql:31-45), która
 * rozstrzyga w kolejności: not_found → already_confirmed → expired → invalid_code.
 *
 * Obserwowalną wartością jest **status**, nie nieobecność w panelu księdza.
 * Panel pokazuje niepotwierdzone zgłoszenia z pełną treścią
 * (src/pages/dashboard.astro:49-52) — asercja na nieobecności byłaby czerwona
 * od pierwszego uruchomienia i nie z powodu wady. Korekta z badania 2026-12-22;
 * sama wada jest zapisana jako F-02 w roadmapie.
 *
 * Status czytamy przez publiczną stronę statusu, która opiera się na
 * `submission_status(uuid)` — funkcji `security definer` nadanej roli `anon`,
 * zwracającej status BEZ treści wiadomości (20261217121000:19-32). Test nie
 * obchodzi więc bariery prywatności, której broni.
 */

// Ścieżka parafianina jest anonimowa.
test.use({ storageState: { cookies: [], origins: [] } });

const PENDING = /czeka na potwierdzenie/i;
const AT_PRIEST = /u ksi[eę]dza/i;

/** Składa zgłoszenie i zwraca jego token dostępowy. */
async function submitAndGetToken(page: Page, scenario: string): Promise<string> {
  const email = uniqueEmail("confirm");
  test.info().annotations.push({ type: "test-data", description: email });

  await page.goto("/zgloszenie");
  await page.getByLabel(/adres e-mail/i).fill(email);
  await page.getByLabel(/rodzaj sprawy/i).selectOption(TEST_CATEGORY_ID);
  await page.getByLabel(/tre[sś][cć] zg[lł]oszenia/i).fill(testMessage(scenario));
  await page.getByRole("button", { name: /wy[sś]lij zg[lł]oszenie/i }).click();

  await page.waitForURL(/\/zgloszenie\/wyslane/, { timeout: 20_000 });
  const token = new URL(page.url()).searchParams.get("token");
  if (token === null || token.length === 0) {
    throw new Error("E2E: zapis zgloszenia sie nie powiodl — przekierowanie nie niesie tokenu.");
  }
  return token;
}

/** Wpisuje kod w formularzu potwierdzenia i zwraca cel przekierowania. */
async function confirm(request: APIRequestContext, baseURL: string, token: string, code: string): Promise<string> {
  const response = await request.post(`${baseURL}/api/submissions/confirm`, {
    form: { token, code },
    maxRedirects: 0,
  });
  return response.headers().location;
}

/** Odczytuje widoczną etykietę statusu ze strony publicznej. */
async function statusLabel(page: Page, token: string): Promise<string> {
  await page.goto(`/zgloszenie/status/${token}`);
  return (await page.locator("body").innerText()).toLowerCase();
}

test("bledny kod nie rusza statusu, takze po trzech probach", async ({ page, request, baseURL }) => {
  const token = await submitAndGetToken(page, "bledny kod");

  // Trzy nieudane próby pod rząd. Badanie ustaliło, że licznika prób ani blokady
  // NIE MA (żadnego trafienia na rate limit / attempt / lockout w src/ i supabase/).
  // Test utrwala obecne zachowanie; nie udaje, że bronimy przed zgadywaniem.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const location = await confirm(request, baseURL ?? "", token, "000000");
    expect(location, `proba ${attempt}: endpoint nie odrzucil blednego kodu`).toContain("error=invalid_code");
  }

  expect(await statusLabel(page, token), "bledny kod zmienil status").toMatch(PENDING);
});

test("wygasly kod zostaje odrzucony, takze gdy data wygasniecia jest pusta", async ({ page, request, baseURL }) => {
  const env = resolveTestEnv(process.cwd());
  const token = await submitAndGetToken(page, "wygasly kod");
  const code = await readConfirmationCode(env, token);

  // Wariant 1: data w przeszłości. TTL to 30 minut, więc wygaśnięcia nie da się
  // doczekać — przesuwamy dane, nie czas.
  await setCodeExpiry(env, token, new Date(Date.now() - 60_000));
  expect(await confirm(request, baseURL ?? "", token, code), "kod po terminie zostal przyjety").toContain(
    "error=expired",
  );
  expect(await statusLabel(page, token), "wygasly kod zmienil status").toMatch(PENDING);

  // Wariant 2: brak daty. To asercja na zachowanie fail-closed — kolumna nie ma
  // domyślnej wartości w bazie, więc każda ścieżka zapisu, która zapomni ją
  // ustawić, daje NULL. Funkcja musi traktować to jak wygaśnięcie, a nie jak
  // „kod nigdy nie wygasa" (20261217160000_confirmation_code.sql:39-41).
  await setCodeExpiry(env, token, null);
  expect(await confirm(request, baseURL ?? "", token, code), "kod bez daty waznosci zostal przyjety").toContain(
    "error=expired",
  );
  expect(await statusLabel(page, token), "kod bez daty waznosci zmienil status").toMatch(PENDING);
});

test("poprawny kod przestawia status, a uzyty ponownie juz nie", async ({ page, request, baseURL }) => {
  const env = resolveTestEnv(process.cwd());
  const token = await submitAndGetToken(page, "poprawny kod");
  const code = await readConfirmationCode(env, token);

  expect(await statusLabel(page, token), "status przed potwierdzeniem").toMatch(PENDING);

  const first = await confirm(request, baseURL ?? "", token, code);
  expect(first, "poprawny kod nie przeszedl").toContain("potwierdzone=1");
  expect(await statusLabel(page, token), "poprawny kod nie przestawil statusu").toMatch(AT_PRIEST);

  // Jednorazowość kodu blokują dwa niezależne mechanizmy: straż na statusie
  // (`<> 'pending_confirmation'` zwraca already_confirmed, zanim kod zostanie
  // porównany) oraz wyzerowanie kolumny po udanym potwierdzeniu. Osobna asercja,
  // nie wariant — test ma paść, gdy padnie którykolwiek z nich.
  const second = await confirm(request, baseURL ?? "", token, code);
  expect(second, "ten sam kod zadzialal drugi raz").toContain("error=already_confirmed");
  expect(await statusLabel(page, token), "ponowne uzycie kodu zmienilo status").toMatch(AT_PRIEST);
});
