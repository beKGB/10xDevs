import { afterEach, describe, expect, it, vi } from "vitest";
import { errorFields, logFailure, logSuccess, logWarning } from "./logging";

/**
 * Test pilnuje dwóch rzeczy, bo na nich stoi sens tego modułu.
 *
 * Pierwsza: **kształt wpisu jest stabilny**. Po prefiksie filtruje się logi
 * w `wrangler tail`, więc zmiana formatu psuje wyszukiwanie wstecz.
 *
 * Druga, ważniejsza: **reguła prywatności działa nawet wtedy, gdy wywołujący
 * popełni błąd**. Bariera z PRD obejmuje log, a dwanaście miejsc wywołania nie
 * może o niej pamiętać — pamięta jedno.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

function przechwyc(poziom: "error" | "warn" | "log") {
  return vi.spyOn(console, poziom).mockImplementation(() => undefined);
}

describe("kształt wpisu", () => {
  it("prefiks obszaru i kod zdarzenia otwierają wpis", () => {
    const spy = przechwyc("error");

    logFailure("submission", "insert_failed", { error_code: "42501" });

    expect(
      spy.mock.calls[0]?.[0],
      "po prefiksie filtruje się logi w wrangler tail — zmiana kształtu psuje wyszukiwanie wstecz",
    ).toBe("[submission] insert_failed error_code=42501");
  });

  it("wpis bez kontekstu nie zostawia wiszącej spacji", () => {
    const spy = przechwyc("error");

    logFailure("config", "client_unavailable");

    expect(spy.mock.calls[0]?.[0]).toBe("[config] client_unavailable");
  });

  it("puste i nieustawione pola wypadają z wpisu", () => {
    const spy = przechwyc("error");

    logFailure("handle", "update_failed", {
      submission_id: "abc",
      error_code: undefined,
      error_name: null,
      status_code: "",
    });

    expect(spy.mock.calls[0]?.[0], "pole bez wartości zaśmieca wpis i udaje informację, której nie ma").toBe(
      "[handle] update_failed submission_id=abc",
    );
  });

  it("trzy poziomy trafiają na trzy różne kanały konsoli", () => {
    const err = przechwyc("error");
    const warn = przechwyc("warn");
    const log = przechwyc("log");

    logFailure("email", "send_failed");
    logWarning("email", "not_configured");
    logSuccess("confirm", "confirmed");

    expect(err).toHaveBeenCalledOnce();
    expect(warn, "kanał wyłączony konfiguracją nie może podbijać licznika błędów").toHaveBeenCalledOnce();
    expect(log, "zdarzenie sukcesu to linia bazowa, nie awaria").toHaveBeenCalledOnce();
  });
});

describe("reguła prywatności", () => {
  const POLA_ZAKAZANE = [
    "message",
    "email",
    "full_name",
    "handling_note",
    "password",
    "code",
    "confirmation_code",
    "treść",
    "cookie",
  ];

  it.each(POLA_ZAKAZANE)("pole %s nie trafia do wpisu, nawet przekazane wprost", (pole) => {
    const spy = przechwyc("error");

    logFailure("submission", "insert_failed", { [pole]: "sprawa rodzinna, bardzo prywatna" });

    const wpis = spy.mock.calls[0]?.[0] as string;
    expect(wpis, `wartość pola ${pole} wyciekła do logu — bariera prywatności z PRD obejmuje log`).not.toContain(
      "sprawa rodzinna",
    );
    expect(wpis, `pominięcie pola ${pole} musi być widoczne, żeby nie udawało pola nieprzekazanego`).toContain(
      "<pominieto>",
    );
  });

  it("error_message przechodzi, mimo członu message w nazwie", () => {
    const spy = przechwyc("error");

    logFailure("dashboard", "admin_check_failed", {
      error_code: "42501",
      error_message: "permission denied for function is_parish_admin",
    });

    expect(
      spy.mock.calls[0]?.[0],
      "bez komunikatu błędu wpis mówi wyłącznie, że coś padło — mniej niż nic, bo wygląda na diagnostykę",
    ).toContain("permission denied for function is_parish_admin");
  });

  it("identyfikatory wiersza przechodzą — bez nich log nie odpowiada na pierwsze pytanie", () => {
    const spy = przechwyc("error");

    logFailure("confirm", "rpc_failed", {
      access_token: "11111111-2222-3333-4444-555555555555",
      submission_id: "42",
      user_id: "ksiadz-1",
    });

    const wpis = spy.mock.calls[0]?.[0] as string;
    expect(
      wpis,
      "access_token identyfikuje wiersz, nie człowieka — bez niego nie wiadomo, czego dotyczy awaria",
    ).toContain("11111111-2222-3333-4444-555555555555");
    expect(wpis).toContain("submission_id=42");
    expect(wpis).toContain("user_id=ksiadz-1");
  });
});

describe("errorFields", () => {
  it("błąd PostgREST oddaje kod i komunikat", () => {
    expect(errorFields({ code: "42501", message: "permission denied for table submissions" })).toMatchObject({
      error_code: "42501",
      error_message: "permission denied for table submissions",
    });
  });

  it("błąd GoTrue oddaje status i nazwę", () => {
    expect(errorFields({ status: 503, name: "AuthRetryableFetchError", message: "upstream" })).toMatchObject({
      status_code: 503,
      error_name: "AuthRetryableFetchError",
    });
  });

  it("details i hint nie są przepisywane — Postgres potrafi wstawić tam fragment wiersza", () => {
    const pola = errorFields({
      code: "23514",
      message: "naruszenie ograniczenia",
      details: "Failing row contains (sprawa rodzinna, jan@example.com)",
      hint: "sprawdź dane",
    });

    expect(
      JSON.stringify(pola),
      "details z Postgresa niesie treść wiersza — przepisanie go obeszłoby regułę prywatności",
    ).not.toContain("sprawa rodzinna");
  });

  it("zwykły wyjątek i wartość nieobiektowa nie wywracają helpera", () => {
    expect(errorFields(new Error("zerwane polaczenie"))).toMatchObject({ error_message: "zerwane polaczenie" });
    expect(errorFields("cos poszlo nie tak")).toMatchObject({ error_message: "cos poszlo nie tak" });
    expect(errorFields(null)).toMatchObject({ error_code: "brak" });
  });

  it("długi komunikat jest przycinany, żeby jeden błąd nie zalał logu", () => {
    const pola = errorFields({ message: "x".repeat(1000) });
    expect((pola.error_message as string).length).toBe(300);
  });
});
