import { describe, expect, it, vi } from "vitest";

import { logFailure } from "./logging";

/**
 * Bramka na klasę błędu, nie na pojedyncze pole.
 *
 * Osłona prywatności dopasowuje klucz zakazany **podłańcuchem**, a klucz
 * dozwolony **dokładnie**. Ta asymetria sprawia, że każdy nowy klucz zawierający
 * człon zakazany (`code`, `name`, `key`, `note`, `text`…) cicho wpada w redakcję
 * i wychodzi jako `<pominieto>` — widać to dopiero w produkcyjnym logu.
 *
 * Tak przepadło `provider_code` (człon `code`), dodane w tej samej zmianie, która
 * osłonę napisała: wpis `provider_error_in_url` niósł wyłącznie ścieżkę, czyli
 * tracił jedyny powód swojego istnienia. Przegląd implementacji 2026-12-23, F2.
 *
 * Dlatego ten plik nie testuje kluczy wymyślonych na potrzeby testu — tamte
 * zawsze przejdą. Testuje **komplet kluczy faktycznie przekazywanych w `src/`**.
 * Dodajesz nowy klucz w kodzie: dopisz go tutaj. Jeśli wpadnie w redakcję,
 * dowiesz się teraz, a nie z pustego wpisu po awarii.
 *
 * Lista zebrana przeszukaniem miejsc wywołania `logFailure` / `logWarning` /
 * `logSuccess` w `src/` (2026-12-23).
 */
const KLUCZE_UZYWANE_W_KODZIE = [
  // src/lib/supabase.ts
  "missing",
  // src/lib/email.ts
  "reason",
  "detail",
  // errorFields() — wspólne dla wszystkich ścieżek błędu
  "error_code",
  "error_name",
  "error_message",
  "status_code",
  // src/middleware.ts
  "path",
  "provider_code",
  // src/pages/api/submissions.ts
  "category_id",
  "access_token",
  // src/pages/api/submissions/confirm.ts
  "rpc_result",
  // src/pages/api/submissions/handle.ts
  "submission_id",
  "user_id",
  "closing",
] as const;

function przechwycWpis(wywolaj: () => void): string {
  const szpieg = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    wywolaj();
    expect(szpieg).toHaveBeenCalledTimes(1);
    return String(szpieg.mock.calls[0]?.[0]);
  } finally {
    szpieg.mockRestore();
  }
}

describe("klucze używane w kodzie przechodzą przez osłonę prywatności", () => {
  it.each(KLUCZE_UZYWANE_W_KODZIE)("%s nie jest redagowany", (klucz) => {
    const wpis = przechwycWpis(() => {
      logFailure("auth", "probe", { [klucz]: "WARTOSC" });
    });

    expect(wpis, `klucz "${klucz}" wpadł w redakcję — wpis straci to pole w produkcji`).toBe(
      `[auth] probe ${klucz}=WARTOSC`,
    );
  });
});

describe("wpis zostaje jedną linią", () => {
  it("znak nowej linii w wartości nie rozbija wpisu na dwa", () => {
    // Wartość podrabiająca kolejne zdarzenie aplikacji. Potok traktuje linię
    // jako rekord, więc bez czyszczenia powstałyby dwa wpisy, z których drugi
    // wyglądałby na autentyczny. Przegląd implementacji 2026-12-23, F3.
    const wpis = przechwycWpis(() => {
      logFailure("email", "send_failed", {
        error_message: "400 Bad Request\n[confirm] confirmed access_token=PODROBIONY",
      });
    });

    expect(wpis).not.toContain("\n");
    expect(wpis).toBe("[email] send_failed error_message=400 Bad Request [confirm] confirmed access_token=PODROBIONY");
  });

  it("powrót karetki i tabulator też są czyszczone", () => {
    const wpis = przechwycWpis(() => {
      logFailure("email", "send_failed", { detail: "a\r\nb\tc" });
    });

    expect(wpis).toBe("[email] send_failed detail=a  b c");
  });

  it("wielolinijkowe ciało odpowiedzi dostawcy zostaje jednym wpisem", () => {
    // Realny przypadek, nie hipoteza: `detail` niesie ciało odpowiedzi Brevo,
    // a to w praktyce JSON z nowymi liniami.
    const wpis = przechwycWpis(() => {
      logFailure("email", "send_failed", { detail: '{\n  "message": "blad"\n}' });
    });

    expect(wpis.split("\n")).toHaveLength(1);
  });
});
