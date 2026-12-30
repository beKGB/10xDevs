import { expect, test } from "@playwright/test";
import { TEST_CATEGORY_ID, testMessage, uniqueEmail } from "./fixtures";

/**
 * risk: #1 z context/foundation/test-plan.md — polowa zalogowana.
 * Polowa anonimowa jest pokryta przez submission-anonymous.spec.ts (wzorzec).
 *
 * Odtwarza regresje produkcyjna z 2026-12-21, opisana w naglowku migracji
 * supabase/migrations/20261221170000_authenticated_insert_submissions.sql:4-12:
 * ten sam publiczny formularz wyslany z aktywna sesja konczyl sie komunikatem
 * "Nie udalo sie zapisac zgloszenia", a z okna prywatnego przechodzil.
 *
 * Przyczyna: rola bazodanowa jest funkcja ciasteczka, nie trasy. `createClient`
 * przekazuje naglowek Cookie do `createServerClient` (src/lib/supabase.ts:9-14),
 * a /zgloszenie nie jest w PROTECTED_ROUTES (src/middleware.ts:4) — wiec sesja
 * dociera i PostgREST wykonuje zapytanie jako `authenticated`, nie `anon`.
 * Polityka INSERT istniala wtedy wylacznie dla `anon`.
 *
 * Lapana regresja: usuniecie polityki `authenticated_insert_submissions` albo
 * grantu INSERT dla tej roli. Test anonimowy zostalby wtedy zielony — i to jest
 * caly sens trzymania obu osobno.
 */

test("zgloszenie z aktywna sesja dociera do strony z tokenem", async ({ page, context }) => {
  // Bez tej asercji test bylby nieodrozialny od anonimowego: ten sam formularz,
  // ta sama strona docelowa. Sesja jest jedyna rzecza, ktora go rozni, wiec jej
  // obecnosc musi byc sprawdzona, a nie zalozona.
  const cookies = await context.cookies();
  const authCookie = cookies.find((c) => c.name.startsWith("sb-"));
  expect(authCookie, "brak ciasteczka sesji — test bieglby jako rola anon").toBeTruthy();

  // Adres inny niz w tescie anonimowym i inny niz konto z storageState:
  // trigger limitu dobowego liczy po adresie z formularza, nie po koncie.
  const email = uniqueEmail("authenticated");
  test.info().annotations.push({ type: "test-data", description: email });

  await page.goto("/zgloszenie");

  await page.getByLabel(/adres e-mail/i).fill(email);
  await page.getByLabel(/rodzaj sprawy/i).selectOption(TEST_CATEGORY_ID);
  await page.getByLabel(/tre[sś][cć] zg[lł]oszenia/i).fill(testMessage("zgloszenie z aktywna sesja"));

  await page.getByRole("button", { name: /wy[sś]lij zg[lł]oszenie/i }).click();

  await page.waitForURL(/\/zgloszenie\/wyslane/, { timeout: 20_000 });

  const token = new URL(page.url()).searchParams.get("token");
  expect(token, "przekierowanie nie niesie tokenu — zapis dla roli authenticated sie nie powiodl").toBeTruthy();
  expect(token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

  await expect(page.getByRole("heading", { name: /zg[lł]oszenie zapisane/i })).toBeVisible();

  // Sprzatanie: celowo nieudawane. Od FR-014 polityka DELETE istnieje
  // (20261230120000), ale przysluguje koncie ksiedza — ten test nie zaklada
  // takiego konta i nie bedzie go zakladac tylko po to, zeby po sobie posprzatac.
  // Zasiew zostaje odnajdywalny, tak jak dotad. W CI caly stos
  // jest niszczony po przebiegu, wiec wiersze nie przezywaja. Lokalnie zostaja,
  // oznaczone prefiksem [TEST E2E] w tresci (lessons.md L-03) i wypisane wyzej
  // jako adnotacja `test-data`, zeby dalo sie je odnalezc.
});
