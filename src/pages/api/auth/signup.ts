import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { serviceUnavailable } from "@/lib/http-errors";
import { errorFields, logFailure } from "@/lib/logging";

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const email = form.get("email") as string;
  const password = form.get("password") as string;

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    // Brak klienta to awaria infrastruktury, nie blad uzytkownika — wiec 503,
    // tak samo jak na sciezce zgloszenia. Wczesniej te cztery endpointy auth
    // zwracaly 302 z `config_missing`, czyli przy skasowanym sekrecie logowanie
    // ksiedza bylo w metrykach Cloudflare nieodroznialne od poprawnej pracy
    // (przeglad implementacji 2026-12-23, F8). Formularz logowania, ktory nie ma
    // jak zadzialac, jest przy tym dokladnie tym interfejsem udajacym sprawnosc,
    // ktory ta zmiana miala wyeliminowac. Przyczyne loguje juz `createClient`.
    return serviceUnavailable();
  }
  const { error } = await supabase.auth.signUp({ email, password });

  if (error) {
    // Jak przy logowaniu — jeden kod w adresie zamiast komunikatu backendu,
    // pelna diagnostyka w logu.
    logFailure("auth", "signup_failed", errorFields(error));
    return context.redirect("/auth/signup?error=signup_failed");
  }

  return context.redirect("/auth/confirm-email");
};
