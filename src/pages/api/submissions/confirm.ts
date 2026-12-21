import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import type { FormErrorCode } from "@/lib/form-errors";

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

/**
 * Kody, które funkcja `confirm_submission` zwraca zamiast `"ok"`. Każdy z nich
 * ma komunikat w `src/lib/form-errors.ts`, więc endpoint przekazuje je do adresu
 * nietknięte — tłumaczeniem zajmuje się strona.
 *
 * Lista jest tu po to, żeby wartość z bazy nie trafiała do query stringu bez
 * sprawdzenia: nowy kod dopisany w SQL, a nieznany stronie, zostałby połknięty
 * w ciszy (fail closed). Zamiast tego parafianin dostaje ogólny komunikat.
 */
const RPC_ERROR_CODES: FormErrorCode[] = ["not_found", "already_confirmed", "expired", "invalid_code"];

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const token = form.get("token");
  const parsed = schema.safeParse({ token, code: form.get("code") });

  const backTo = typeof token === "string" ? `/zgloszenie/potwierdz/${token}` : "/zgloszenie";

  if (!parsed.success) {
    const code: FormErrorCode =
      parsed.error.issues[0].path[0] === "code" ? "confirm_code_invalid" : "confirm_token_invalid";
    return context.redirect(`${backTo}?error=${code}`);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`${backTo}?error=config_missing`);
  }

  const result = (await supabase.rpc("confirm_submission", {
    token: parsed.data.token,
    code: parsed.data.code,
  })) as { data: string | null; error: unknown };

  if (result.error || !result.data) {
    return context.redirect(`${backTo}?error=confirm_failed`);
  }

  if (result.data !== "ok") {
    const code = RPC_ERROR_CODES.find((known) => known === result.data) ?? "confirm_failed";
    return context.redirect(`${backTo}?error=${code}`);
  }

  return context.redirect(`/zgloszenie/status/${parsed.data.token}?potwierdzone=1`);
};
