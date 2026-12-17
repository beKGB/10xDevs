import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";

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
    return context.redirect(`/auth/forgot-password?error=${encodeURIComponent(parsed.error.issues[0].message)}`);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/auth/forgot-password?error=${encodeURIComponent("Supabase is not configured")}`);
  }

  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: new URL("/auth/reset-password", context.url.origin).toString(),
  });

  // Zawsze ten sam wynik, niezależnie od tego, czy konto istnieje — inaczej
  // formularz stałby się narzędziem do sprawdzania, kto ma konto w systemie.
  return context.redirect("/auth/forgot-password?sent=1");
};
