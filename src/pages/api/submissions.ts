import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { errorFields, logFailure } from "@/lib/logging";
import { serviceUnavailable } from "@/lib/http-errors";
import { CATEGORY_IDS, findCategoryLabel } from "@/lib/categories";
import { containsProfanity } from "@/lib/profanity";
import { confirmationEmail, rejectionEmail, send } from "@/lib/email";
import type { FormErrorCode } from "@/lib/form-errors";

export const prerender = false;

/** Ważność kodu weryfikacyjnego. Odpowiada wartości opisanej w migracji. */
const CODE_TTL_MINUTES = 30;

// FR-002: e-mail wymagany, imię i nazwisko opcjonalne, rodzaj sprawy z listy,
// treść wiadomości, opcjonalne oznaczenie „pilne".
const submissionSchema = z.object({
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: "To nie wygląda na poprawny adres e-mail" })),
  // FormData.get() zwraca null dla pustego/nieobecnego pola, a .optional()
  // przyjmuje wyłącznie undefined — stąd .nullish().
  full_name: z.string().trim().max(120, { error: "Imię i nazwisko są za długie" }).nullish(),
  category_id: z.enum(CATEGORY_IDS as [string, ...string[]], { error: "Wybierz rodzaj sprawy z listy" }),
  message: z
    .string()
    .trim()
    .min(10, { error: "Opisz sprawę w co najmniej 10 znakach" })
    .max(5000, { error: "Wiadomość jest za długa — zmieść się w 5000 znakach" }),
  is_urgent: z.unknown().transform((value) => value === "on"),
});

function backToForm(context: Parameters<APIRoute>[0], code: FormErrorCode) {
  // Do adresu trafia kod, nie treść — tekst dobiera strona przez `formErrorMessage`.
  return context.redirect(`/zgloszenie?error=${code}`);
}

/**
 * Pole, które odrzucił zod, na kod komunikatu. Dla wiadomości liczy się jeszcze
 * `issue.code`: „za krótka" i „za długa" to dla parafianina dwie różne porady,
 * a jedno pole daje oba przypadki.
 */
function submissionErrorCode(issue: z.core.$ZodIssue | undefined): FormErrorCode {
  if (!issue) return "form_invalid";

  switch (issue.path[0]) {
    case "email":
      return "submission_email_invalid";
    case "full_name":
      return "submission_name_too_long";
    case "category_id":
      return "submission_category_invalid";
    case "message":
      return issue.code === "too_big" ? "submission_message_too_long" : "submission_message_too_short";
    default:
      return "form_invalid";
  }
}

/** Sześć cyfr — wygodne do przepisania z telefonu, wystarczająco dużo kombinacji przy 30-minutowym oknie. */
function generateCode(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
}

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();

  const parsed = submissionSchema.safeParse({
    email: form.get("email"),
    full_name: form.get("full_name"),
    category_id: form.get("category_id"),
    message: form.get("message"),
    is_urgent: form.get("is_urgent"),
  });

  if (!parsed.success) {
    return backToForm(context, submissionErrorCode(parsed.error.issues[0]));
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    // Brak sekretu to awaria infrastruktury, nie blad parafianina. Dotad
    // wracal komunikat "Sprobuj ponownie za chwile" — obietnica, ktora przy
    // skasowanym sekrecie nigdy sie nie spelni. `createClient` juz zalogowal
    // przyczyne; tu zostaje kod odpowiedzi, ktory widac w metrykach.
    return serviceUnavailable();
  }

  const email = parsed.data.email.toLowerCase();

  // S-08 (Business Logic): treść obraźliwa nie dostaje kodu weryfikacyjnego.
  // Zgłoszenie nie trafia do bazy w ogóle — ksiądz nie ma powodu tego oglądać.
  if (containsProfanity(parsed.data.message)) {
    // Bez strażnika `isEmailConfigured()`: `send()` ma identyczny warunek
    // wewnątrz, a tylko on zostawia wpis w logu. Strażnik połykał ścieżkę
    // wyłączonego kanału w całości — wysyłki nie było i śladu po niej też.
    const mail = rejectionEmail();
    const result = await send({ to: email, subject: mail.subject, text: mail.text });

    // Przyczyna jedzie do adresu, żeby strona nie obiecywała wiadomości,
    // której nie wysłano. Przy sukcesie parametru nie ma w ogóle.
    const mailParam = result.ok ? "" : `?mail=${result.reason}`;
    return context.redirect(`/zgloszenie/odrzucone${mailParam}`);
  }

  const fullName = parsed.data.full_name;

  // Token powstaje tutaj, a nie w bazie, bo rola anon nie ma prawa SELECT na
  // tabeli — nie odczytalibyśmy wartości wygenerowanej po stronie Postgresa.
  const accessToken = crypto.randomUUID();
  const confirmationCode = generateCode();

  const { error } = await supabase.from("submissions").insert({
    email,
    full_name: fullName && fullName.length > 0 ? fullName : null,
    category_id: parsed.data.category_id,
    message: parsed.data.message,
    is_urgent: parsed.data.is_urgent,
    access_token: accessToken,
    confirmation_code: confirmationCode,
    code_expires_at: new Date(Date.now() + CODE_TTL_MINUTES * 60_000).toISOString(),
  });

  if (error) {
    // Obiekt bledu byl dotad odczytywany wylacznie po to, by wybrac kod
    // przekierowania, i porzucany — razem z `code`, `message` i `details`,
    // czyli z tym, co odroznia naruszenie polityki od naruszenia ograniczenia.
    logFailure("submission", "insert_failed", {
      ...errorFields(error),
      category_id: parsed.data.category_id,
      access_token: accessToken,
    });

    // FR-005: wyzwalacz submissions_daily_limit zglasza blad z kodem P0001.
    // Rozpoznanie po SAMYM kodzie. Pierwsza wersja dokladala koniunkcje
    // `message.includes("daily_submission_limit_reached")` — czyli dokladnie to
    // dopasowanie podlancucha, ktoremu ten komentarz zaprzeczal. Przeglad
    // implementacji 2026-12-23 (F4) wykazal, ze skutek byl gorszy niz przed
    // zmiana: po zmianie formatu komunikatu po stronie PostgREST parafianin
    // z wyczerpanym limitem dostawalby strone awarii (503) zamiast informacji,
    // ile zgloszen mu zostalo.
    //
    // Sam kod wystarcza: w calych migracjach jest JEDEN `raise exception`
    // (20261217122000_daily_submission_limit.sql:27), wiec P0001 z tej tabeli
    // nie ma innego zrodla.
    const toLimitDobowy = (error as { code?: string }).code === "P0001";
    if (toLimitDobowy) {
      return backToForm(context, "submission_daily_limit");
    }

    // Awaria zapisu to infrastruktura — 503, zeby licznik Cloudflare ja widzial.
    return serviceUnavailable();
  }
  // FR-003: e-mail z treścią zgłoszenia i kodem.
  //
  // Nieudana wysyłka NIE wycofuje zapisu. Zgłoszenie zostaje w stanie
  // pending_confirmation, a parafianin widzi ekran z linkiem do wpisania kodu —
  // gorzej byłoby skasować jego pracę i kazać pisać wszystko od nowa.
  const origin = context.url.origin;
  const mail = confirmationEmail({
    code: confirmationCode,
    categoryLabel: findCategoryLabel(parsed.data.category_id) ?? parsed.data.category_id,
    message: parsed.data.message,
    confirmUrl: `${origin}/zgloszenie/potwierdz/${accessToken}`,
    statusUrl: `${origin}/zgloszenie/status/${accessToken}`,
  });
  const result = await send({ to: email, subject: mail.subject, text: mail.text });

  // Adres niesie kod przyczyny, nie jeden bit — tekst dobiera strona przez
  // `emailFailureMessage`. Udana wysyłka nie dokłada parametru.
  const mailParam = result.ok ? "" : `&mail=${result.reason}`;
  return context.redirect(`/zgloszenie/wyslane?token=${accessToken}${mailParam}`);
};
