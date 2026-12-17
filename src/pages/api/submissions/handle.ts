import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";

export const prerender = false;

// S-06 (FR-009): ksiądz oznacza zgłoszenie jako obsłużone.
// Uprawnienie egzekwuje RLS — polityka admin_update_submissions wymaga
// is_parish_admin(). Samo zalogowanie nie wystarcza, więc ten endpoint nie
// musi (i nie powinien) powtarzać sprawdzenia w kodzie.
const handleSchema = z.object({
  id: z.uuid({ error: "Nieprawidłowy identyfikator zgłoszenia" }),
});

export const POST: APIRoute = async (context) => {
  if (!context.locals.user) {
    return context.redirect("/auth/signin");
  }

  const form = await context.request.formData();
  const parsed = handleSchema.safeParse({ id: form.get("id") });

  if (!parsed.success) {
    return context.redirect(`/dashboard?error=${encodeURIComponent(parsed.error.issues[0].message)}`);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/dashboard?error=${encodeURIComponent("Supabase is not configured")}`);
  }

  const { error } = await supabase.from("submissions").update({ status: "handled" }).eq("id", parsed.data.id);

  if (error) {
    return context.redirect(`/dashboard?error=${encodeURIComponent("Nie udało się zmienić statusu zgłoszenia")}`);
  }

  return context.redirect("/dashboard");
};
