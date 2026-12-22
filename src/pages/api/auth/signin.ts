import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { errorFields, logFailure } from "@/lib/logging";

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const email = form.get("email") as string;
  const password = form.get("password") as string;

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect("/auth/signin?error=config_missing");
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Surowy `error.message` z Supabase nie trafia do ADRESU: jest po angielsku,
    // opisuje backend, a wczesniej dalo sie go podmienic wlasnym tekstem w linku.
    //
    // Trafia natomiast do LOGU — i to jest cala roznica wprowadzona tu
    // 2026-12-22. Dotad "ksiadz pomylil haslo" i "Supabase Auth zwraca 503 /
    // rate limit / projekt zapauzowany" dawaly bajt w bajt ten sam wynik:
    // 302 na /auth/signin?error=signin_failed, bez sladu w potoku. Nie dalo
    // sie ich rozroznic ani w logach, ani w metrykach.
    //
    // Adres e-mail do logu nie trafia. Nieudane logowanie wiaze sie ze sciezka
    // i kodem bledu, nie z osoba.
    logFailure("auth", "signin_failed", errorFields(error));
    return context.redirect("/auth/signin?error=signin_failed");
  }

  return context.redirect("/");
};
