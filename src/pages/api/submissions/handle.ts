import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { errorFields, logFailure, logSuccess } from "@/lib/logging";
import { serviceUnavailable } from "@/lib/http-errors";
import { buildSubmissionFilterQuery, parseSubmissionFilters } from "@/lib/submission-filters";
import { HANDLING_NOTE_MAX_LENGTH, normalizeHandlingNote } from "@/lib/handling-note";
import type { FormErrorCode } from "@/lib/form-errors";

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
function dashboardUrl(filterQuery: string, error?: FormErrorCode): string {
  const params = new URLSearchParams(filterQuery);
  // Dashboard czyta `error` osobno, więc kod błędu i filtry współistnieją w jednym adresie.
  // W adresie stoi kod, nie treść — tekst dobiera strona przez `formErrorMessage`.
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
    const code: FormErrorCode =
      parsed.error.issues[0].path[0] === "handling_note" ? "handle_note_too_long" : "handle_id_invalid";
    return context.redirect(dashboardUrl(filterQuery, code));
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return serviceUnavailable();
  }

  // Dwie akcje rozróżniane wartością przycisku, którym wysłano formularz —
  // zwykłe name/value na <button type="submit">, bez JavaScriptu. Ksiądz w
  // trakcie sprawy ma co zapisać („zadzwoniłem, czekam na oddzwonienie"), więc
  // notatka nie może być sprzęgnięta z zamknięciem sprawy.
  //
  // Brak rozpoznanej akcji to zapis samej notatki: domyślna ścieżka ma być
  // nieniszcząca, a nie zamykać sprawę przez przypadek.
  const closing = form.get("action") === "handle";

  // `null` nadpisuje istniejącą treść, czyli kasuje notatkę — jedyny sposób
  // wycofania źle napisanej. Zapis statusu jest idempotentny dla wiersza już
  // obsłużonego.
  const changes = closing
    ? { status: "handled" as const, handling_note: parsed.data.handling_note }
    : { handling_note: parsed.data.handling_note };

  // `.select("id")` nie jest ozdobnikiem. Od F-02 polityka UPDATE nie pokazuje
  // ksiedzu wierszy `pending_confirmation` jako celu zmiany — a PostgREST
  // odfiltrowuje je PO CICHU: zwraca powodzenie i zero zmienionych wierszy,
  // nie blad. Bez odczytania tego, co faktycznie zmieniono, endpoint
  // raportowalby sukces, nie robiac nic.
  const { data, error } = await supabase.from("submissions").update(changes).eq("id", parsed.data.id).select("id");

  // Pusty wynik to odmowa RLS albo nieistniejacy wiersz. Z punktu widzenia
  // ksiedza jedno i drugie znaczy to samo: ta sprawa nie dala sie zmienic.
  const changedNothing = !error && (!Array.isArray(data) || data.length === 0);

  // Awaria bazy i odmowa polityki byly dotad sklejone w jeden warunek z jednym
  // kodem. To dwa rozne zdarzenia operacyjne: pierwsze to infrastruktura,
  // drugie to sygnal regresji uprawnien.
  if (error) {
    logFailure("handle", "update_failed", {
      ...errorFields(error),
      submission_id: parsed.data.id,
      user_id: context.locals.user.id,
    });
    return serviceUnavailable();
  }

  if (changedNothing) {
    // Zero zmienionych wierszy przy ZALOGOWANYM administratorze nie jest
    // normalnym wynikiem — to albo odmowa `admin_update_submissions`, albo
    // wiersz, ktorego nie ma. Jedno i drugie warto zobaczyc w logu.
    //
    // Kod w adresie zostaje bez zmian: na `handle_status_failed` stoi asercja
    // w tests/e2e/unconfirmed-stays-private.spec.ts, ktora sprawdza wlasnie
    // odmowe polityki. Rozdzielamy w logu, nie w komunikacie.
    logFailure("handle", "update_changed_nothing", {
      submission_id: parsed.data.id,
      user_id: context.locals.user.id,
      closing,
    });
    return context.redirect(dashboardUrl(filterQuery, closing ? "handle_status_failed" : "handle_note_save_failed"));
  }

  if (closing) {
    // Drugi punkt pulsu: zamkniecie sprawy przez ksiedza.
    logSuccess("handle", "handled", { submission_id: parsed.data.id, user_id: context.locals.user.id });
  }

  return context.redirect(dashboardUrl(filterQuery));
};
