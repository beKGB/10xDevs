import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Nazwy sekretów z `astro.config.mjs` (`env.schema`). Vitest nie przechodzi
 * przez pipeline Astro, więc wirtualny moduł `astro:env/server` tam nie
 * istnieje i import z niego wywraca cały plik testowy — a testujemy czyste
 * funkcje z modułów, które przy okazji czytają sekrety (`emailFailureMessage`
 * w `src/lib/email.ts`). Wartości są więc nieistotne: liczy się wyłącznie to,
 * żeby import się rozwiązał.
 */
const ASTRO_SERVER_ENV_NAMES = [
  "SUPABASE_URL",
  "SUPABASE_KEY",
  "BREVO_API_KEY",
  "BREVO_SENDER_EMAIL",
  "BREVO_SENDER_NAME",
];
const ASTRO_ENV_SERVER_ID = "astro:env/server";
const ASTRO_ENV_SERVER_RESOLVED = "\0astro:env/server";

export default defineConfig({
  plugins: [
    {
      name: "astro-env-server-stub",
      resolveId(id) {
        return id === ASTRO_ENV_SERVER_ID ? ASTRO_ENV_SERVER_RESOLVED : null;
      },
      load(id) {
        if (id !== ASTRO_ENV_SERVER_RESOLVED) return null;
        return ASTRO_SERVER_ENV_NAMES.map((name) => `export const ${name} = undefined;`).join("\n");
      },
    },
  ],
  // Vitest nie czyta astro.config.mjs ani tsconfig paths, więc alias `@/` trzeba
  // powtórzyć tutaj. Bez tego moduły z kolokowanymi testami musiałyby importować
  // relatywnie — a to jedyna konwencja importów w src/, używana przez resztę repo.
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    environment: "jsdom",
    // `tests/hooks/` dołożone osobno, bo testy aplikacji są kolokowane w `src/`, a dowód
    // działania hooków agenta nie jest kodem aplikacji. `tests/e2e/` zostaje poza tym
    // wzorcem celowo — to Playwright, który ma własny `testDir`.
    include: ["src/**/*.{test,spec}.{ts,tsx}", "tests/hooks/**/*.test.ts"],
  },
});
