import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { errorFields, logFailure, logSuccess } from "@/lib/logging";
import { serviceUnavailable } from "@/lib/http-errors";
import { buildSubmissionFilterQuery, parseSubmissionFilters } from "@/lib/submission-filters";
import type { FormErrorCode } from "@/lib/form-errors";

export const prerender = false;

// FR-014: ksiądz usuwa zgłoszenie z panelu.
//
// Osobny endpoint, a nie trzeci przycisk w `handle.ts`. Tamten formularz niesie
// notatkę i rozróżnia dwie akcje nieniszczące; dołożenie do niego akcji
// nieodwracalnej znaczyłoby, że pomyłka w `action` kasuje sprawę zamiast
// zapisać notatkę. Rozdzielone formularze nie mają takiej ścieżki.
//
// Uprawnienie egzekwuje RLS — polityka admin_delete_submissions wymaga
// is_parish_admin() i wyklucza wiersze `pending_confirmation`
// (20261230120000). Ten endpoint nie powtarza tego sprawdzenia w kodzie:
// dublowanie reguły w dwóch miejscach znaczy, że kiedyś rozjadą się ciche.
const deleteSchema = z.object({
  id: z.uuid({ error: "Nieprawidłowy identyfikator zgłoszenia" }),
});

/** Ten sam powrót na zawężoną listę co w `handle.ts` — filtry przeżywają akcję. */
function dashboardUrl(filterQuery: string, error?: FormErrorCode): string {
  const params = new URLSearchParams(filterQuery);
  if (error) params.set("error", error);
  const query = params.toString();
  return query ? `/dashboard?${query}` : "/dashboard";
}

export const POST: APIRoute = async (context) => {
  if (!context.locals.user) {
    return context.redirect("/auth/signin");
  }

  const form = await context.request.formData();
  const rawFilters = form.get("filters");
  const filterQuery = buildSubmissionFilterQuery(
    parseSubmissionFilters(new URLSearchParams(typeof rawFilters === "string" ? rawFilters : "")),
  );

  const parsed = deleteSchema.safeParse({ id: form.get("id") });
  if (!parsed.success) {
    return context.redirect(dashboardUrl(filterQuery, "delete_id_invalid"));
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return serviceUnavailable();
  }

  // `.select("id")` z tego samego powodu co w `handle.ts`: PostgREST odfiltrowuje
  // wiersze niewidoczne dla polityki PO CICHU — zwraca powodzenie i zero wierszy,
  // nie błąd. Bez odczytania, co faktycznie zniknęło, endpoint meldowałby
  // skasowanie sprawy, która stoi w bazie nietknięta.
  const { data, error } = await supabase.from("submissions").delete().eq("id", parsed.data.id).select("id");

  const removedNothing = !error && (!Array.isArray(data) || data.length === 0);

  if (error) {
    logFailure("delete", "delete_failed", {
      ...errorFields(error),
      submission_id: parsed.data.id,
      user_id: context.locals.user.id,
    });
    return serviceUnavailable();
  }

  if (removedNothing) {
    // Zero skasowanych wierszy przy ZALOGOWANYM administratorze to albo odmowa
    // `admin_delete_submissions`, albo wiersz, którego już nie ma — na przykład
    // dlatego, że ksiądz ma panel otwarty w dwóch kartach. Ksiądz dostaje jedno
    // zdanie, operator rozróżnienie w logu.
    logFailure("delete", "delete_removed_nothing", {
      submission_id: parsed.data.id,
      user_id: context.locals.user.id,
    });
    return context.redirect(dashboardUrl(filterQuery, "delete_failed"));
  }

  // Trzeci punkt pulsu, obok potwierdzenia i zamknięcia sprawy. W logu zostaje
  // identyfikator i kto usunął — nigdy treść, adres ani notatka: bariera
  // prywatności z PRD obejmuje też logi, a wiersza nie da się już odtworzyć,
  // więc to jedyny ślad, że sprawa istniała.
  logSuccess("delete", "deleted", { submission_id: parsed.data.id, user_id: context.locals.user.id });

  return context.redirect(dashboardUrl(filterQuery));
};
