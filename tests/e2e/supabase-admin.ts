import type { TestEnv } from "./guards";

/**
 * Zakłada konto z już potwierdzonym adresem e-mail.
 *
 * **Dlaczego nie przez formularz rejestracji.** Lokalny stos ma potwierdzenia
 * e-mail wyłączone (`supabase/config.toml:209`), ale zdalny projekt testowy ich
 * wymaga — rejestracja formularzem nie dałaby tam sesji, bo konto czekałoby na
 * kliknięcie w linku. Droga administracyjna daje ten sam wynik w obu
 * środowiskach i nie zależy od ustawień projektu w panelu.
 *
 * **Dlaczego zwykły `fetch`, a nie kontekst żądań Playwrighta.** Supabase odrzuca
 * klucz serwisowy, gdy żądanie wygląda na wysłane z przeglądarki, i zwraca
 * `401 Forbidden use of secret API key in browser`. Kontekst żądań Playwrighta
 * niesie nagłówki przeglądarkowe, więc wpada w tę kontrolę. `fetch` z Node ich
 * nie ma. To nie jest obejście zabezpieczenia — klucz i tak nigdy nie trafia do
 * przeglądarki, bo wywołanie dzieje się w procesie testu.
 */
export async function createConfirmedUser(env: TestEnv, email: string, password: string): Promise<string> {
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error(
      "E2E: brak SUPABASE_SERVICE_ROLE_KEY — bez niego nie da sie zalozyc konta z potwierdzonym adresem.",
    );
  }

  const response = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });

  if (!response.ok) {
    throw new Error(`E2E: nie udalo sie zalozyc konta ${email}: ${String(response.status)} ${await response.text()}`);
  }

  const created = (await response.json()) as { id?: string };
  if (!created.id) {
    throw new Error(`E2E: API nie zwrocilo identyfikatora konta ${email}.`);
  }
  return created.id;
}
