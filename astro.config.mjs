// @ts-check
import { defineConfig, envField } from "astro/config";

import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import cloudflare from "@astrojs/cloudflare";

// https://astro.build/config
export default defineConfig({
  output: "server",
  integrations: [react(), sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
  adapter: cloudflare(),
  env: {
    schema: {
      SUPABASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
      SUPABASE_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      // F-02: kanał e-mail transakcyjnego. Wszystkie opcjonalne — bez nich
      // aplikacja działa, tylko nie wysyła maili (patrz src/lib/email.ts).
      BREVO_API_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      BREVO_SENDER_EMAIL: envField.string({ context: "server", access: "secret", optional: true }),
      BREVO_SENDER_NAME: envField.string({ context: "server", access: "secret", optional: true, default: "Parafia" }),
    },
  },
});
