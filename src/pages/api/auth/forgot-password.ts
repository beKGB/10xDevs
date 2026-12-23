import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { serviceUnavailable } from "@/lib/http-errors";
import { errorFields, logFailure } from "@/lib/logging";

export const prerender = false;

// S-07 (FR-013): link do nadania nowego hasła, wysyłany na e-mail księdza.
// Korzysta z wbudowanego mailera Supabase, bo to przepływ auth — nie wymaga
// zewnętrznego dostawcy transakcyjnego (F-02).
const schema = z.object({
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: "To nie wygląda na poprawny adres e-mail" })),
});

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const parsed = schema.safeParse({ email: form.get("email") });

  if (!parsed.success) {
    return context.redirect("/auth/forgot-password?error=forgot_email_invalid");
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

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: new URL("/auth/reset-password", context.url.origin).toString(),
  });

  if (error) {
    // Wynik tego wywolania nie byl dotad w ogole odczytywany. Wylaczony mailer
    // Supabase, przekroczony limit wysylek albo `redirectTo` spoza listy
    // dozwolonych adresow projektu dawaly ekran "link jest juz w drodze"
    // i cisze. To jedyna sciezka odzyskania jedynego konta administratora.
    //
    // Adres e-mail do logu nie trafia — modul logujacy i tak by go wyciał,
    // ale nie przekazujemy go nawet do wyciecia.
    logFailure("auth", "reset_email_failed", errorFields(error));
  }

  // Zawsze ten sam wynik, niezaleznie od tego, czy konto istnieje ORAZ czy
  // wysylka sie powiodla — inaczej formularz stalby sie narzedziem do
  // sprawdzania, kto ma konto w systemie. Odpowiedz dla uzytkownika i sygnal
  // dla operatora sa tu swiadomie rozdzielone.
  return context.redirect("/auth/forgot-password?sent=1");
};
