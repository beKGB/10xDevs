import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { buildSubmissionFilterQuery, parseSubmissionFilters } from "@/lib/submission-filters";
import { HANDLING_NOTE_MAX_LENGTH, normalizeHandlingNote } from "@/lib/handling-note";

export const prerender = false;

// S-06 (FR-009): ksiądz oznacza zgłoszenie jako obsłużone.
// S-02 (FR-012): przy okazji zapisuje notatkę — tą samą ścieżką poprawia ją później.
// Uprawnienie egzekwuje RLS — polityka admin_update_submissions wymaga
// is_parish_admin(). Samo zalogowanie nie wystarcza, więc ten endpoint nie
// musi (i nie powinien) powtarzać sprawdzenia w kodzie.
//
// Podział odpowiedzialności jest rozłączny: `normalizeHandlingNote` jest jedynym
// miejscem, które rozstrzyga `null` kontra `""` (L-02), a zod jedynym, które
// wartość odrzuca. Stąd `.nullable()` — do schematu trafia już wynik normalizacji,
// więc `undefined` nie jest tu możliwe.
const handleSchema = z.object({
  id: z.uuid({ error: "Nieprawidłowy identyfikator zgłoszenia" }),
  handling_note: z
    .string()
    .max(HANDLING_NOTE_MAX_LENGTH, {
      error: `Notatka jest za długa — zmieść się w ${HANDLING_NOTE_MAX_LENGTH} znakach`,
    })
    .nullable(),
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
  const parsed = handleSchema.safeParse({
    id: form.get("id"),
    handling_note: normalizeHandlingNote(form.get("handling_note")),
  });

  if (!parsed.success) {
    return context.redirect(dashboardUrl(filterQuery, parsed.error.issues[0].message));
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(dashboardUrl(filterQuery, "Supabase is not configured"));
  }

  // Jedno zapytanie przestawia status i zapisuje notatkę. `null` nadpisuje
  // istniejącą treść, czyli kasuje notatkę — jedyny sposób wycofania źle
  // napisanej. Dla wiersza już obsłużonego zapis jest idempotentny w części
  // statusu, więc ta sama ścieżka obsługuje zamknięcie sprawy i późniejszą edycję.
  const { error } = await supabase
    .from("submissions")
    .update({ status: "handled", handling_note: parsed.data.handling_note })
    .eq("id", parsed.data.id);

  if (error) {
    return context.redirect(dashboardUrl(filterQuery, "Nie udało się zmienić statusu zgłoszenia"));
  }

  return context.redirect(dashboardUrl(filterQuery));
};
