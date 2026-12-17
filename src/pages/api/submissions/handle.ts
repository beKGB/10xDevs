import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { buildSubmissionFilterQuery, parseSubmissionFilters } from "@/lib/submission-filters";

export const prerender = false;

// S-06 (FR-009): ksiądz oznacza zgłoszenie jako obsłużone.
// Uprawnienie egzekwuje RLS — polityka admin_update_submissions wymaga
// is_parish_admin(). Samo zalogowanie nie wystarcza, więc ten endpoint nie
// musi (i nie powinien) powtarzać sprawdzenia w kodzie.
const handleSchema = z.object({
  id: z.uuid({ error: "Nieprawidłowy identyfikator zgłoszenia" }),
});

/**
 * FR-011: wszystkie wyjścia wracają na listę z tymi samymi filtrami, z którymi
 * ksiądz kliknął „Oznacz jako obsłużone" — inaczej przerabianie zawężonej listy
 * wymagałoby ustawiania filtrów od nowa przy każdej sprawie.
 *
 * Query string jest odbudowywany ze zwalidowanego stanu, a nie przepisywany
 * surowo z pola formularza: do przekierowania nie da się wstrzyknąć niczego,
 * czego parser filtrów wcześniej nie zaakceptował.
 */
function dashboardUrl(filterQuery: string, error?: string): string {
  const params = new URLSearchParams(filterQuery);
  // Dashboard czyta `error` osobno, więc komunikat i filtry współistnieją w jednym adresie.
  if (error) params.set("error", error);
  const query = params.toString();
  return query ? `/dashboard?${query}` : "/dashboard";
}

export const POST: APIRoute = async (context) => {
  if (!context.locals.user) {
    return context.redirect("/auth/signin");
  }

  const form = await context.request.formData();
  // L-02: FormData.get() zwraca null dla pola nieobecnego lub pustego (a typ dopuszcza też File).
  const rawFilters = form.get("filters");
  const filterQuery = buildSubmissionFilterQuery(
    parseSubmissionFilters(new URLSearchParams(typeof rawFilters === "string" ? rawFilters : "")),
  );
  const parsed = handleSchema.safeParse({ id: form.get("id") });

  if (!parsed.success) {
    return context.redirect(dashboardUrl(filterQuery, parsed.error.issues[0].message));
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(dashboardUrl(filterQuery, "Supabase is not configured"));
  }

  const { error } = await supabase.from("submissions").update({ status: "handled" }).eq("id", parsed.data.id);

  if (error) {
    return context.redirect(dashboardUrl(filterQuery, "Nie udało się zmienić statusu zgłoszenia"));
  }

  return context.redirect(dashboardUrl(filterQuery));
};
