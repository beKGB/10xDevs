import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { CATEGORY_IDS, findCategoryLabel } from "@/lib/categories";
import { containsProfanity } from "@/lib/profanity";
import { confirmationEmail, isEmailConfigured, rejectionEmail, send } from "@/lib/email";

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

function backToForm(context: Parameters<APIRoute>[0], message: string) {
  return context.redirect(`/zgloszenie?error=${encodeURIComponent(message)}`);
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
    return backToForm(context, parsed.error.issues[0]?.message ?? "Formularz zawiera błąd");
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return backToForm(context, "Supabase is not configured");
  }

  const email = parsed.data.email.toLowerCase();

  // S-08 (Business Logic): treść obraźliwa nie dostaje kodu weryfikacyjnego.
  // Zgłoszenie nie trafia do bazy w ogóle — ksiądz nie ma powodu tego oglądać.
  if (containsProfanity(parsed.data.message)) {
    if (isEmailConfigured()) {
      const mail = rejectionEmail();
      await send({ to: email, subject: mail.subject, text: mail.text });
    }
    return context.redirect("/zgloszenie/odrzucone");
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
    // FR-005: wyzwalacz submissions_daily_limit zgłasza ten komunikat.
    if (error.message.includes("daily_submission_limit_reached")) {
      return backToForm(
        context,
        "Z tego adresu e-mail wysłano już dziś 3 zgłoszenia. Kolejne będzie można wysłać jutro.",
      );
    }
    return backToForm(context, "Nie udało się zapisać zgłoszenia. Spróbuj ponownie za chwilę.");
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

  const mailFlag = result.ok ? "" : "&mail=0";
  return context.redirect(`/zgloszenie/wyslane?token=${accessToken}${mailFlag}`);
};
