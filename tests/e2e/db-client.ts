import { Client } from "pg";
import { projectRefOf, type TestEnv } from "./guards";

/**
 * Dostęp do bazy dla testów — wyłącznie tam, gdzie HTTP nie wystarcza.
 *
 * Dwie rzeczy są nieosiągalne inaczej:
 * 1. odczytanie sześciocyfrowego kodu, który nie opuszcza serwera inaczej niż
 *    przez HTTP API Brevo (src/lib/email.ts:17), a w testach Brevo jest wyłączone;
 * 2. cofnięcie `code_expires_at` w przeszłość — TTL to 30 minut
 *    (src/pages/api/submissions.ts:12), więc wygaśnięcia nie da się doczekać.
 *
 * **Dlaczego nie przez rolę serwisową.** Sprawdzone 2026-12-22: `service_role`
 * dostaje `42501 permission denied` na `submissions`, bo
 * `20261217101500_grant_table_privileges.sql` nadaje uprawnienia wyłącznie rolom
 * `anon` i `authenticated`. Nadanie grantu rozwiązałoby to jedną linią, ale
 * migracja zastosowałaby się także do produkcji i zdjęła warstwę, która dziś
 * chroni treść zgłoszeń przed wyciekiem produkcyjnego klucza serwisowego.
 * Świadomie odrzucone — zob. plan.md, „What We're NOT Doing".
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/**
 * Ten sam bezpiecznik co dla adresu Supabase, zastosowany do połączenia
 * bezpośredniego. Bez niego `DB_URL` byłby obejściem listy dozwolonych celów:
 * testy pisałyby do bazy, której nigdy nie zaakceptowano.
 */
function assertAllowedDbUrl(dbUrl: string, env: TestEnv): void {
  const host = new URL(dbUrl).hostname;
  if (LOCAL_HOSTS.has(host)) return;

  const ref = projectRefOf(env.SUPABASE_URL);
  const allowed = (env.E2E_ALLOWED_PROJECT_REF ?? "")
    .split(",")
    .map((r) => r.trim())
    .filter(Boolean);

  // Pooler niesie identyfikator projektu w nazwie użytkownika, nie w hoście,
  // więc dopasowujemy po całym adresie URL.
  const matched = allowed.find((r) => dbUrl.includes(r));
  if (!matched || (ref !== null && !allowed.includes(ref))) {
    throw new Error(
      [
        `E2E PRZERWANE: DB_URL wskazuje na "${host}", a ten cel nie jest na liscie dozwolonych.`,
        "Polaczenie bezposrednie omija RLS, wiec nie moze celowac w produkcje.",
      ].join("\n"),
    );
  }
}

export function requireDbUrl(env: TestEnv): string {
  const dbUrl = env.DB_URL;
  if (!dbUrl) {
    throw new Error(
      [
        "E2E PRZERWANE: brak DB_URL.",
        "",
        "Te galezie potrzebuja odczytu kodu weryfikacyjnego i cofniecia czasu",
        "wygasniecia — HTTP tego nie udostepnia.",
        "",
        "W CI zmienna ustawia job `smoke` z `supabase status -o env`.",
        "Lokalnie dopisz do .env.test connection string session poolera",
        "(panel projektu testowego -> Connect -> Session pooler).",
      ].join("\n"),
    );
  }
  assertAllowedDbUrl(dbUrl, env);
  return dbUrl;
}

/** Otwiera połączenie, wykonuje `fn`, zamyka bezwarunkowo. */
export async function withDb<T>(env: TestEnv, fn: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({
    connectionString: requireDbUrl(env),
    // Pooler Supabase podaje certyfikat na inną nazwę niż host, pod którym go
    // adresujemy. To połączenie dotyczy wyłącznie bazy testowej, więc łagodzimy
    // weryfikację zamiast wozić łańcuch CA przez repozytorium.
    ssl: new URL(requireDbUrl(env)).hostname.includes("supabase.com") ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: 15_000,
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** Zwraca kod weryfikacyjny zgłoszenia wskazanego tokenem dostępowym. */
export async function readConfirmationCode(env: TestEnv, accessToken: string): Promise<string> {
  return withDb(env, async (client) => {
    const result = await client.query<{ confirmation_code: string | null }>(
      "select confirmation_code from public.submissions where access_token = $1",
      [accessToken],
    );
    const code = result.rows[0]?.confirmation_code;
    if (!code) {
      throw new Error(`E2E: brak kodu weryfikacyjnego dla tokenu ${accessToken} (wierszy: ${result.rowCount}).`);
    }
    return code;
  });
}

/**
 * Przestawia czas wygaśnięcia kodu. `null` sprawdza gałąź fail-closed:
 * `confirm_submission` traktuje brak daty jak wygaśnięcie
 * (20261217160000_confirmation_code.sql:39-41).
 */
export async function setCodeExpiry(env: TestEnv, accessToken: string, expiresAt: Date | null): Promise<void> {
  await withDb(env, async (client) => {
    const result = await client.query("update public.submissions set code_expires_at = $1 where access_token = $2", [
      expiresAt,
      accessToken,
    ]);
    if (result.rowCount !== 1) {
      throw new Error(`E2E: oczekiwano 1 zaktualizowanego wiersza, bylo ${result.rowCount}.`);
    }
  });
}

/** Identyfikator wiersza zgłoszenia wskazanego tokenem dostępowym. */
export async function readSubmissionId(env: TestEnv, accessToken: string): Promise<string> {
  return withDb(env, async (client) => {
    const result = await client.query<{ id: string }>("select id from public.submissions where access_token = $1", [
      accessToken,
    ]);
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error(`E2E: brak zgloszenia dla tokenu ${accessToken}.`);
    }
    return id;
  });
}

/** Status zgłoszenia odczytany wprost z bazy — niezależnie od tego, co widzi ksiądz. */
export async function readSubmissionStatus(env: TestEnv, accessToken: string): Promise<string> {
  return withDb(env, async (client) => {
    const result = await client.query<{ status: string }>(
      "select status from public.submissions where access_token = $1",
      [accessToken],
    );
    const status = result.rows[0]?.status;
    if (!status) {
      throw new Error(`E2E: brak zgloszenia dla tokenu ${accessToken}.`);
    }
    return status;
  });
}

/**
 * Promuje konto do administratorow parafii.
 *
 * Migracja 20261217113000 promuje automatycznie tylko przy dokladnie jednym
 * uzytkowniku w projekcie i wykonala sie przy pustej bazie, wiec konta zakladane
 * przez testy nigdy nie sa ksiedzem. Test, ktory sprawdza panel, musi wiec
 * nadac to prawo sam — i zabrac po sobie.
 */
export async function grantParishAdmin(env: TestEnv, userId: string): Promise<void> {
  await withDb(env, async (client) => {
    await client.query("insert into public.parish_admins (user_id) values ($1) on conflict (user_id) do nothing", [
      userId,
    ]);
  });
}

export async function revokeParishAdmin(env: TestEnv, userId: string): Promise<void> {
  await withDb(env, async (client) => {
    const result = await client.query("delete from public.parish_admins where user_id = $1", [userId]);
    if (result.rowCount !== 1) {
      throw new Error(`E2E: sprzatanie parish_admins nie usunelo wiersza dla ${userId} (usunieto ${result.rowCount}).`);
    }
  });
}
