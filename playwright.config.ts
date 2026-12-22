import { writeFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { STORAGE_STATE } from "./tests/e2e/fixtures";
import { assertAllowedTarget, resolveTestEnv } from "./tests/e2e/guards";

const REPO_ROOT = import.meta.dirname;

// Bezpiecznik biegnie TUTAJ, przy ladowaniu konfiguracji, a nie w globalSetup.
// Powod: `webServer` startuje aplikacje zanim globalSetup zdazy cokolwiek
// sprawdzic, a aplikacja czyta baze od razu. Przerwanie musi nastapic wczesniej
// niz pierwszy proces, ktory moglby cokolwiek zapisac.
const env = resolveTestEnv(REPO_ROOT);
assertAllowedTarget(env);

// Podglad produkcyjny stoi na adapterze Cloudflare, czyli na wranglerze, a ten
// czyta `.dev.vars` — nie process.env. Job `smoke` w CI robi dokladnie to samo
// (`cp .env .dev.vars`), wiec tutaj powtarzamy ten krok dla sciezki lokalnej.
// Plik jest w .gitignore.
writeFileSync(
  path.join(REPO_ROOT, ".dev.vars"),
  `SUPABASE_URL=${env.SUPABASE_URL}\nSUPABASE_KEY=${env.SUPABASE_KEY}\n`,
  "utf8",
);

// Port odczytany ze skryptu CI (.github/workflows/ci.yml), a nie zgadniety.
const PORT = Number(process.env.E2E_PORT ?? 4321);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],

  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "e2e",
      // Sesja zapisana przez projekt `setup` jest domyslna dla tego projektu.
      // Testy sciezki anonimowej musza ja jawnie odrzucic (test.use ze pustym
      // storageState) — inaczej bieglyby jako rola `authenticated` i nie
      // sprawdzalyby tego, co deklaruja.
      use: { ...devices["Desktop Chrome"], storageState: STORAGE_STATE },
      dependencies: ["setup"],
    },
  ],

  // Testujemy zbudowany artefakt produkcyjny — ten sam, ktory sprawdza smoke
  // i ktory wdraza job deploy. Nie serwer deweloperski.
  //
  // `reuseExistingServer: true` TAKZE w CI, odwrotnie niz typowy idiom
  // `!process.env.CI`. Powod: job `smoke` sam podnosi `npm run preview` w tle
  // i czeka na niego curlem, zanim cokolwiek tu wystartuje. Startowanie drugiego
  // serwera na zajetym porcie by sie wywrocilo. To nie jest obejscie.
  webServer: {
    command: "npm run build && npm run preview -- --port " + String(PORT),
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 180_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
