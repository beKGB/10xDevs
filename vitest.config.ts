import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Vitest nie czyta astro.config.mjs ani tsconfig paths, więc alias `@/` trzeba
  // powtórzyć tutaj. Bez tego moduły z kolokowanymi testami musiałyby importować
  // relatywnie — a to jedyna konwencja importów w src/, używana przez resztę repo.
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
});
