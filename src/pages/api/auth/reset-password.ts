import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { serviceUnavailable } from "@/lib/http-errors";
import { errorFields, logFailure } from "@/lib/logging";

export const prerender = false;

// S-07 (FR-013): zapis nowego hasła. Sesja pochodzi z kodu wymienionego
// w middleware po kliknięciu linku z e-maila.
const schema = z.object({
  password: z.string().min(8, { error: "Hasło musi mieć co najmniej 8 znaków" }),
});

export const POST: APIRoute = async (context) => {
  if (!context.locals.user) {
    return context.redirect("/auth/reset-password");
  }

  const form = await context.request.formData();
  const parsed = schema.safeParse({ password: form.get("password") });

  if (!parsed.success) {
    return context.redirect("/auth/reset-password?error=reset_password_too_short");
  }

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

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    // Surowy komunikat Supabase (np. o polityce hasel) zostaje w logach, nie
    // w adresie.
    //
    // To zdanie stalo tu juz wczesniej i bylo NIEPRAWDZIWE: w tej sciezce nie
    // bylo zadnego logowania, wiec komunikat ginal bezpowrotnie. Audyt
    // obserwowalnosci (2026-12-22) wytknal je jako komentarz opisujacy
    // nieistniejacy mechanizm — gorszy niz brak komentarza, bo nastepny
    // czytelnik uznaje temat za zamkniety. Teraz jest prawdziwe.
    logFailure("auth", "reset_password_failed", errorFields(error));
    return context.redirect("/auth/reset-password?error=reset_password_failed");
  }

  return context.redirect("/dashboard");
};
