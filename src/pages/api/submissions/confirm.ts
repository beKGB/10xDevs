import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { errorFields, logFailure, logSuccess } from "@/lib/logging";
import { serviceUnavailable } from "@/lib/http-errors";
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
    // Brak klienta wylacza cala bramke potwierdzania. To awaria, nie blad
    // parafianina — stad 503 zamiast komunikatu w formularzu.
    return serviceUnavailable();
  }

  const result = (await supabase.rpc("confirm_submission", {
    token: parsed.data.token,
    code: parsed.data.code,
  })) as { data: string | null; error: unknown };

  // Dwa rozne zdarzenia, dotad sklejone w jeden warunek.
  if (result.error) {
    logFailure("confirm", "rpc_failed", { ...errorFields(result.error), access_token: parsed.data.token });
    return serviceUnavailable();
  }

  if (!result.data) {
    // `confirm_submission` nigdy nie zwraca NULL ani pustego napisu — kazde
    // trafienie tutaj to naruszenie kontraktu funkcji SQL, czyli osobna
    // przyczyna niz blad wykonania.
    logFailure("confirm", "rpc_contract_broken", { access_token: parsed.data.token });
    return serviceUnavailable();
  }

  if (result.data !== "ok") {
    const znany = RPC_ERROR_CODES.find((known) => known === result.data);
    if (!znany) {
      // Jedyne miejsce, w ktorym rozjazd kontraktu SQL - TS jest jeszcze
      // widoczny. Dotad nieznany kod byl po cichu podmieniany na
      // `confirm_failed`, a wartosc z bazy ginela bezpowrotnie — nie dalo sie
      // jej odtworzyc nawet po fakcie, bo nigdzie jej nie zapisywano.
      logFailure("confirm", "rpc_unknown_code", {
        rpc_result: result.data.slice(0, 60),
        access_token: parsed.data.token,
      });
    }
    return context.redirect(`${backTo}?error=${znany ?? "confirm_failed"}`);
  }

  // Puls przeplywu. Bez zdarzen sukcesu spadek do zera jest nieodrozninalny
  // od normalnego dnia bez ruchu.
  logSuccess("confirm", "confirmed", { access_token: parsed.data.token });

  return context.redirect(`/zgloszenie/status/${parsed.data.token}?potwierdzone=1`);
};
