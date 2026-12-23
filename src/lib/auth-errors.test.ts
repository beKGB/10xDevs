import { AuthApiError, AuthError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { czyAwariaDostawcy, kodBleduDostawcy } from "./auth-errors";

describe("odmowa poświadczeń nie jest awarią", () => {
  it("400 — nieprawidłowe dane logowania", () => {
    expect(czyAwariaDostawcy(new AuthApiError("Invalid login credentials", 400, "invalid_credentials"))).toBe(false);
  });

  it("401 — brak autoryzacji", () => {
    expect(czyAwariaDostawcy(new AuthApiError("Unauthorized", 401, undefined))).toBe(false);
  });

  it("błąd bez statusu, który nie jest siecią, zostaje przy odmowie (fail closed)", () => {
    expect(czyAwariaDostawcy(new AuthError("cokolwiek"))).toBe(false);
  });
});

describe("awaria dostawcy jest rozpoznawana", () => {
  it("błąd sieciowy ponawialny — nie ma statusu, więc łapie go predykat SDK", () => {
    // Ten przypadek jest powodem, dla którego sam próg liczbowy nie wystarcza:
    // brak odpowiedzi od dostawcy nie niesie żadnego kodu HTTP.
    expect(czyAwariaDostawcy(new AuthRetryableFetchError("fetch failed", 0))).toBe(true);
  });

  it.each([500, 502, 503, 504])("status %i — dostawca odpowiedział własną awarią", (status) => {
    expect(czyAwariaDostawcy(new AuthApiError("upstream", status, undefined))).toBe(true);
  });

  it("429 — limit zapytań u dostawcy to dla księdza niedostępność, nie zły login", () => {
    expect(czyAwariaDostawcy(new AuthApiError("Too many requests", 429, "over_request_rate_limit"))).toBe(true);
  });
});

describe("własne kody błędów aplikacji nie są logowane jako błąd dostawcy", () => {
  // Regresja na F1 z przeglądu implementacji 2026-12-23. Każdy kod z form-errors.ts
  // wraca do przeglądarki w `?error=`, a następny GET przechodzi przez middleware.
  // Pierwsza wersja warunku logowała je wszystkie jako `console.error` — zły
  // obszar, zły poziom i zero treści, bo jedyne pole było zredagowane.
  it.each([
    "http://x/?error=submission_daily_limit",
    "http://x/zgloszenie?error=profanity_detected",
    "http://x/dashboard?error=handle_status_failed",
    "http://x/auth/reset-password?error=reset_link_invalid",
  ])("%s nie daje wpisu", (adres) => {
    expect(kodBleduDostawcy(new URL(adres))).toBeNull();
  });

  it("anonimowy gość nie wyprodukuje wpisu dowolnym parametrem", () => {
    expect(kodBleduDostawcy(new URL("http://x/?error_code=cokolwiek"))).toBeNull();
    expect(kodBleduDostawcy(new URL("http://x/zgloszenie?error_code=cokolwiek"))).toBeNull();
  });
});

describe("prawdziwy callback dostawcy jest logowany", () => {
  it("error_code na ścieżce auth daje kod", () => {
    expect(kodBleduDostawcy(new URL("http://x/auth/signin?error_code=otp_expired"))).toBe("otp_expired");
  });

  it("pusta wartość to brak błędu", () => {
    expect(kodBleduDostawcy(new URL("http://x/auth/signin?error_code="))).toBeNull();
  });

  it("brak parametru to brak bledu", () => {
    expect(kodBleduDostawcy(new URL("http://x/auth/signin"))).toBeNull();
  });

  it("wartość jest przycinana do 60 znaków", () => {
    const dlugi = "a".repeat(200);
    expect(kodBleduDostawcy(new URL(`http://x/auth/signin?error_code=${dlugi}`))).toHaveLength(60);
  });
});
