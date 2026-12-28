import { createServerClient, parseCookieHeader } from "@supabase/ssr";
import type { Database } from "@/types";
import type { AstroCookies } from "astro";
import { SUPABASE_URL, SUPABASE_KEY } from "astro:env/server";
import { logFailure } from "@/lib/logging";

export function createClient(requestHeaders: Headers, cookies: AstroCookies) {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    // Stan, który z definicji nigdy nie powinien wystąpić na produkcji.
    //
    // Log żyje tutaj, a nie u wywołujących, bo sześć miejsc rozchodziło się
    // przy `null` każde inaczej i żadne nie zostawiało śladu: skasowany sekret
    // wyłączał całą aplikację, a w potoku wyglądało to jak poprawna praca.
    // Jedno miejsce powstawania `null` to jedno miejsce na log.
    logFailure("config", "client_unavailable", {
      missing: [!SUPABASE_URL && "SUPABASE_URL", !SUPABASE_KEY && "SUPABASE_KEY"].filter(Boolean).join(","),
    });
    return null;
  }
  return createServerClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return parseCookieHeader(requestHeaders.get("Cookie") ?? "");
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookies.set(name, value, options);
        });
      },
    },
  });
}
