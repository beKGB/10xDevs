import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { CATEGORY_IDS } from "@/lib/categories";
import type { NewSubmissionDto } from "@/types";

export const prerender = false;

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

  const fullName = parsed.data.full_name;

  // Normalizacja adresu jest kontraktem dla FR-005: limit dzienny liczy się
  // po tej samej, znormalizowanej postaci e-maila (S-05).
  const payload: NewSubmissionDto = {
    email: parsed.data.email.toLowerCase(),
    full_name: fullName && fullName.length > 0 ? fullName : null,
    category_id: parsed.data.category_id,
    message: parsed.data.message,
    is_urgent: parsed.data.is_urgent,
  };

  const { error } = await supabase.from("submissions").insert(payload);

  if (error) {
    return backToForm(context, "Nie udało się zapisać zgłoszenia. Spróbuj ponownie za chwilę.");
  }

  return context.redirect("/zgloszenie/wyslane");
};
