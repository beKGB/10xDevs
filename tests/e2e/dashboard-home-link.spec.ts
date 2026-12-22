import { expect, test } from "@playwright/test";

/**
 * risk: powrot-z-panelu-bez-wylogowania — ksiadz wychodzi z panelu na strone
 * glowna i traci sesje.
 *
 * Wymaganie uzytkownika brzmialo wprost: przejscie do strony glownej ma dzialac
 * „bez koniecznosci wylogowywania". W naglowku panelu stoi link z ikona kosciola
 * tuz obok przycisku „Wyloguj" — dwa sasiadujace elementy o przeciwnym skutku.
 *
 * Lapana regresja: zamiana tego linku na formularz POST (np. przez doklejenie go
 * do sasiedniego `signout`, albo przez „ujednolicenie" obu kontrolek do jednego
 * wzorca), co po cichu konczyloby sesje. Objaw jest niewidoczny przy pobieznym
 * ogladzie — strona glowna wyglada tak samo dla zalogowanego i niezalogowanego.
 * Dopiero powrot do `/dashboard` pokazuje roznice, bo middleware odsyla
 * niezalogowanych na `/auth/signin` (src/middleware.ts, PROTECTED_ROUTES).
 *
 * Dlaczego to musi byc test na poziomie przegladarki: zadna izolowana funkcja
 * nie odpowie na pytanie „czy ciasteczko sesji przezylo nawigacje". Ryzyko
 * istnieje wylacznie na styku auth, routingu i wyrenderowanego naglowka.
 *
 * Unikany antywzorzec: asercja „link jest widoczny". Link moze byc widoczny
 * i jednoczesnie wylogowywac — widocznosc nie jest tym, co chronimy.
 *
 * Sesje daje `storageState` projektu `e2e` (tests/e2e/auth.setup.ts). Konto nie
 * musi byc administratorem parafii: naglowek renderuje sie powyzej bramki
 * uprawnien, wiec promowanie konta nie dodaloby testowi nic poza krucha
 * zaleznoscia od tabeli `parish_admins`.
 *
 * Sprzatanie: brak — test nie tworzy zadnego wiersza, wylacznie nawiguje.
 */
test("powrot z panelu na strone glowna nie konczy sesji ksiedza", async ({ page, context }) => {
  // --- Przygotowanie: panel otwarty na zalogowanej sesji ---
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Panel księdza" })).toBeVisible();

  // Tozsamosc sesji przed wyjsciem. Porownanie „ten sam adres po powrocie"
  // odroznia przezyta sesje od nowej — sama obecnosc panelu by tego nie zrobila.
  // Wzorzec celuje w caly wezel o ksztalcie adresu, nie w „cokolwiek z malpa":
  // luzniejsze dopasowanie zaczeloby wskazywac inny element, gdy panel urosnie.
  const emailBefore = await page.getByText(/^\S+@\S+\.\S+$/).innerText();

  // --- Dzialanie: wyjscie na strone glowna linkiem z naglowka ---
  const homeLink = page.getByRole("link", { name: "Strona główna" });
  await expect(homeLink, "w naglowku panelu nie ma linku na strone glowna").toBeVisible();
  await homeLink.click();

  await page.waitForURL((url) => url.pathname === "/", { timeout: 20_000 });

  // --- Asercja: sesja przezyla wyjscie ---
  // Ciasteczko to warunek konieczny — bez niego middleware odeslaloby z panelu,
  // a test nie rozroznilby „wylogowano" od „panel sie zepsul".
  const cookies = await context.cookies();
  expect(
    cookies.some((cookie) => cookie.name.startsWith("sb-")),
    "wyjscie na strone glowna skasowalo ciasteczko sesji",
  ).toBe(true);

  await page.goto("/dashboard");

  // Middleware przepuscilo: gdyby sesja padla, bylibysmy na /auth/signin.
  await expect(page, "powrot do panelu konczy sie przekierowaniem na logowanie").toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Panel księdza" })).toBeVisible();

  // I to ta sama sesja, nie nowa.
  await expect(page.getByText(emailBefore), "panel otworzyl sie na innym koncie niz przed wyjsciem").toBeVisible();
});
