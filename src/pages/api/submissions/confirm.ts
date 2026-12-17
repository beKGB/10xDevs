import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";

export const prerender = false;

// S-03 (FR-004): parafianin wpisuje kod z e-maila i dopiero wtedy zgłoszenie
// trafia do księdza.
const schema = z.object({
  token: z.uuid({ error: "Nieprawidłowy link" }),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, { error: "Kod składa się z sześciu cyfr" }),
});

/** Komunikaty dla parafianina — baza zwraca kody techniczne, nie teksty. */
const MESSAGES: Record<string, string> = {
  not_found: "Nie znaleziono zgłoszenia dla tego linku.",
  already_confirmed: "To zgłoszenie zostało już potwierdzone.",
  expired: "Kod stracił ważność. Wyślij zgłoszenie jeszcze raz, a dostaniesz nowy.",
  invalid_code: "Kod się nie zgadza. Sprawdź go w wiadomości e-mail.",
};

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const token = form.get("token");
  const parsed = schema.safeParse({ token, code: form.get("code") });

  const backTo = typeof token === "string" ? `/zgloszenie/potwierdz/${token}` : "/zgloszenie";

  if (!parsed.success) {
    return context.redirect(`${backTo}?error=${encodeURIComponent(parsed.error.issues[0].message)}`);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`${backTo}?error=${encodeURIComponent("Supabase is not configured")}`);
  }

  const result = (await supabase.rpc("confirm_submission", {
    token: parsed.data.token,
    code: parsed.data.code,
  })) as { data: string | null; error: unknown };

  if (result.error || !result.data) {
    return context.redirect(`${backTo}?error=${encodeURIComponent("Nie udało się potwierdzić. Spróbuj ponownie.")}`);
  }

  if (result.data !== "ok") {
    const message = MESSAGES[result.data] ?? "Nie udało się potwierdzić zgłoszenia.";
    return context.redirect(`${backTo}?error=${encodeURIComponent(message)}`);
  }

  return context.redirect(`/zgloszenie/status/${parsed.data.token}?potwierdzone=1`);
};
