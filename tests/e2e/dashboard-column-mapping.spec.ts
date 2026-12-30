import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  deleteSubmissions,
  grantParishAdmin,
  readConfirmationCode,
  readSubmissionId,
  revokeParishAdmin,
} from "./db-client";
import { E2E_ACCOUNT_PASSWORD, TEST_CATEGORY_ID, testMessage, uniqueEmail } from "./fixtures";
import { resolveTestEnv, type TestEnv } from "./guards";
import { fillHydrated } from "./helpers";
import { createConfirmedUser } from "./supabase-admin";

/**
 * Test wartowniczy dla refaktoryzacji D-2 (typy generowane z bazy).
 *
 * CO ZMIERZONO, ZANIM TEN TEST POWSTAL. Sprawdzilem dwa celowe zepsucia
 * `SUBMISSION_COLUMNS` w dashboard.astro:
 *
 *  1. Zamiana dwoch kolumn miejscami w liscie — test ZIELONY, i slusznie.
 *     PostgREST zwraca obiekt kluczowany nazwami, wiec kolejnosc w `select`
 *     nie niesie znaczenia. Nie ma tu czego pilnowac.
 *  2. Usuniecie `handling_note` z listy przy zachowaniu pola w typie — test
 *     CZERWONY, nazywajac kolumne. Ale `astro check` rowniez to lapie
 *     (ts(2322) przy przypisaniu `rows.data`).
 *
 * Punkt 2 obala zdanie z komentarza przy `SUBMISSION_COLUMNS`, jakoby
 * „TypeScript niczego tu nie sprawdzi za nas". Sprawdza: `SUBMISSION_COLUMNS`
 * jest literalem `const`, a supabase-js wyprowadza ZBIOR KLUCZY z tego literalu
 * nawet bez parametru `Database`. Niesprawdzone zostaja TYPY WARTOSCI — te sa
 * `any`. To zawezenie wady, nie jej zniknięcie, ale trzeba je nazwac uczciwie.
 *
 * PO CO WIEC TEN TEST. Zostaja trzy rzeczy, ktorych tamto wnioskowanie nie daje:
 *
 *  - Wnioskowanie trzyma sie wylacznie na tym, ze lista kolumn jest literalem.
 *    Gdyby ktos zlozyl ja w czasie dzialania, typ schodzi do `any` i kontrola
 *    znika po cichu. Ten test nie zalezy od ksztaltu zrodla.
 *  - `astro check` nie widzi bazy. Migracja zmieniajaca nazwe kolumny zostawia
 *    literal poprawnym, a zapytanie wywraca sie dopiero w czasie dzialania
 *    (panel oddaje 503). Tego nie zlapie zaden typ.
 *  - Faza 5 planu D-2 usuwa `SUBMISSION_COLUMNS` i wyprowadza typ z zapytania,
 *    wiec cala klasa „lista kontra typ" przestaje istniec z definicji. Wtedy
 *    jedynym pytaniem zostaje: czy po refaktoryzacji te same dziewiec wartosci
 *    nadal dociera na ekran. Na to odpowiada ten test i to jest jego wlasciwa rola.
 *
 * JAK. Jedno zgloszenie z osobna, rozpoznawalna wartoscia w kazdym polu, ktore
 * da sie ustawic, i jedna asercja na kolumne.
 */

test.describe.configure({ mode: "serial" });

test.describe("panel pokazuje wszystkie kolumny zgłoszenia", () => {
  let env: TestEnv;
  let priestId: string;
  let priestContext: BrowserContext;
  let priest: Page;
  const tokensDoSprzatniecia: string[] = [];

  test.beforeAll(async ({ browser, baseURL }) => {
    env = resolveTestEnv(process.cwd());
    const priestEmail = uniqueEmail("d2-priest");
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

  // Sprzatanie bezwarunkowe: `afterAll` biegnie takze po nieudanej asercji.
  // Bez tego kazdy czerwony przebieg zostawialby wiersz w bazie testowej.
  test.afterAll(async () => {
    await revokeParishAdmin(env, priestId);
    if (tokensDoSprzatniecia.length > 0) await deleteSubmissions(env, tokensDoSprzatniecia);
    await priestContext.close();
  });

  test("D-2 każda pobierana kolumna dociera na ekran", async ({ page, baseURL }) => {
    // Wartownicy musza byc rozlaczni takze jako PODCIAGI, i to bez wzgledu na
    // wielkosc liter: `getByText` dopasowuje fragment tekstu bez rozrozniania
    // wielkosci. Pierwsza wersja tego testu uzywala znacznika `D2-MAPOWANIE-<czas>`
    // przy adresie `e2e-d2-mapowanie-<czas>-...@example.com` i asercja o tresci
    // trafiala rowniez w akapit z adresem. Stad osobne, niepodobne prefiksy.
    const stempel = Date.now();
    const znacznik = `D2TRESC-${stempel}`;
    const imie = `D2IMIE-${stempel}`;
    const notatka = `D2NOTATKA-${stempel}`;
    const email = uniqueEmail("d2map");
    test.info().annotations.push({ type: "test-data", description: email });

    // --- zgloszenie z osobna wartoscia w kazdym polu, ktore da sie ustawic ---
    await page.goto("/zgloszenie");
    await page.getByLabel(/adres e-mail/i).fill(email);
    await page.getByLabel(/imi[eę] i nazwisko/i).fill(imie);
    await page.getByLabel(/rodzaj sprawy/i).selectOption(TEST_CATEGORY_ID);
    await page.getByLabel(/tre[sś][cć] zg[lł]oszenia/i).fill(testMessage(`znacznik ${znacznik}`));
    await page.getByLabel(/sprawa jest pilna/i).check();
    await page.getByRole("button", { name: /wy[sś]lij zg[lł]oszenie/i }).click();
    await page.waitForURL(/\/zgloszenie\/wyslane/, { timeout: 20_000 });

    const token = new URL(page.url()).searchParams.get("token");
    if (token === null || token.length === 0) throw new Error("E2E: zapis zgloszenia sie nie powiodl.");
    tokensDoSprzatniecia.push(token);

    const code = await readConfirmationCode(env, token);
    const confirmed = await page.request.post(`${baseURL ?? ""}/api/submissions/confirm`, {
      form: { token, code },
      maxRedirects: 0,
    });
    expect(confirmed.headers().location, "potwierdzenie kodem sie nie powiodlo").toContain("potwierdzone=1");

    const identyfikator = await readSubmissionId(env, token);

    // --- notatka, zeby `handling_note` bylo niepuste i mialo co pokazywac ---
    await priest.goto("/dashboard");
    const kafelek = () => priest.getByRole("listitem").filter({ hasText: znacznik });
    await kafelek()
      .getByLabel(/notatka/i)
      .fill(notatka);
    await kafelek()
      .getByRole("button", { name: /zapisz notatk[eę]/i })
      .click();
    await priest.waitForURL(/\/dashboard/);

    // --- jedna asercja na kolumne ---
    const karta = kafelek();
    await expect(karta, "zgloszenia nie ma na liscie ksiedza").toHaveCount(1);

    // message
    await expect(karta.getByText(znacznik), "kolumna `message` nie dotarla na ekran").toBeVisible();
    // full_name — tekst zastepczy jest dowodem, ze kolumny zabraklo
    await expect(karta.getByText(imie), "kolumna `full_name` nie dotarla na ekran").toBeVisible();
    await expect(karta.getByText("bez podanego imienia"), "panel pokazal zastepnik zamiast imienia").toHaveCount(0);
    // email
    await expect(karta.getByText(email), "kolumna `email` nie dotarla na ekran").toBeVisible();
    // category_id — na ekranie jest etykieta kategorii, nie samo id
    await expect(karta.getByText("Spowiedź święta"), "kolumna `category_id` nie dotarla na ekran").toBeVisible();
    // is_urgent — plakietka renderuje sie wylacznie dla spraw pilnych
    await expect(karta.getByText("Pilne", { exact: true }), "kolumna `is_urgent` nie dotarla na ekran").toBeVisible();
    // status — zapis notatki zostawia sprawe otwarta, wiec etap to „Nowe"
    await expect(karta.getByText("Nowe", { exact: true }), "kolumna `status` nie dotarla na ekran").toBeVisible();
    // handling_note
    await expect(karta.getByLabel(/notatka/i), "kolumna `handling_note` nie dotarla na ekran").toHaveValue(notatka);
    // id — jedzie w ukrytych polach formularzy akcji i musi byc identyfikatorem
    // z bazy. Od FR-014 formularze sa dwa (notatka i usuniecie), wiec sprawdzamy
    // WSZYSTKIE wystapienia, nie pierwsze z brzegu: gdyby ktorekolwiek niosło
    // cudzy identyfikator, przycisk z tej karty dzialalby na innym zgloszeniu —
    // przy usuwaniu nieodwracalnie.
    const identyfikatoryNaEkranie = await karta
      .locator('input[name="id"]')
      .evaluateAll((pola) => pola.map((pole) => (pole as HTMLInputElement).value));
    expect(identyfikatoryNaEkranie.length, "kolumna `id` nie dotarla na ekran").toBeGreaterThan(0);
    expect(
      [...new Set(identyfikatoryNaEkranie)],
      "formularze na karcie wskazuja rozne wiersze albo zly wiersz",
    ).toEqual([identyfikator]);
    // created_at — data musi sie sformatowac. Gdy kolumny braknie, `new Date(undefined)`
    // wywraca `Intl.DateTimeFormat.format` i panel zwraca 500, wiec ta asercja
    // w praktyce nie zdazy wypasc — ale zostaje, zeby nazwac sprawdzana kolumne.
    await expect(
      karta.getByText(/\d{1,2}\s+\p{L}+\s+\d{4}/u),
      "kolumna `created_at` nie dotarla na ekran",
    ).toBeVisible();
  });
});
