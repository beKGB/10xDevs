import { AuthApiError, AuthError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { czyAwariaDostawcy } from "./auth-errors";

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
