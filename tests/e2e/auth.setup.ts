import { expect, test as setup } from "@playwright/test";
import { E2E_ACCOUNT_PASSWORD, STORAGE_STATE, uniqueEmail } from "./fixtures";
import { fillHydrated } from "./helpers";
import { resolveTestEnv } from "./guards";

/**
 * Loguje sie raz i zapisuje sesje do pliku, ktorego uzywaja testy wymagajace
 * zalogowanego uzytkownika.
 *
 * Konto zakladane jest przez API administracyjne z `email_confirm: true`, a nie
 * przez publiczny formularz rejestracji. Powod: lokalny stos ma potwierdzenia
 * e-mail wylaczone (supabase/config.toml:209), ale zdalny projekt testowy ich
 * wymaga — rejestracja formularzem nie dalaby tam sesji, bo konto czekaloby na
 * klikniecie w linku. Droga administracyjna daje ten sam wynik w obu srodowiskach
 * i nie zalezy od ustawien projektu w panelu.
 *
 * Samo LOGOWANIE idzie juz przez formularz, bo to ta sciezka ma dzialac
 * naprawde — a `scripts/smoke.mjs` sprawdza ja niezaleznie.
 *
 * To konto NIE jest ksiedzem. Migracja 20261217113000 promuje do administratorow
 * tylko przy dokladnie jednym uzytkowniku i wykonala sie przy pustej bazie. Dla
 * ryzyka #1 to bez znaczenia: liczy sie sama obecnosc sesji, bo to ona zmienia
 * role bazodanowa z `anon` na `authenticated`.
 */
setup("zaloz konto i zapisz sesje", async ({ page, request }) => {
  const env = resolveTestEnv(process.cwd());
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error(
      "E2E: brak SUPABASE_SERVICE_ROLE_KEY — bez niego nie da sie zalozyc konta z potwierdzonym adresem.",
    );
  }

  const email = uniqueEmail("auth");

  const created = await request.post(`${env.SUPABASE_URL}/auth/v1/admin/users`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
    data: { email, password: E2E_ACCOUNT_PASSWORD, email_confirm: true },
  });
  expect(created.ok(), `nie udalo sie zalozyc konta testowego: ${created.status()}`).toBeTruthy();

  await page.goto("/auth/signin");
  // fillHydrated, nie fill: formularz logowania to wyspa React i wartosc wpisana
  // przed hydratacja przepada. Zob. komentarz w helpers.ts.
  await fillHydrated(page.getByLabel("Email", { exact: true }), email);
  await fillHydrated(page.getByLabel("Password", { exact: true }), E2E_ACCOUNT_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();

  // Czekamy na stan, nie na czas — waitForTimeout jest zakazane konwencja projektu.
  await page.waitForURL((url) => !url.pathname.startsWith("/auth/signin"), { timeout: 20_000 });

  // Dowod, ze sesja istnieje: trasa chroniona przez middleware przestaje
  // przekierowywac. Samo przekierowanie po logowaniu by tego nie dowodzilo.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.context().storageState({ path: STORAGE_STATE });
});
