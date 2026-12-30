import { Client } from "pg";
import { projectRefOf, type TestEnv } from "./guards";

/**
 * Dostęp do bazy dla testów — wyłącznie tam, gdzie HTTP nie wystarcza.
 *
 * Trzy rzeczy są nieosiągalne inaczej:
 * 1. odczytanie sześciocyfrowego kodu, który nie opuszcza serwera inaczej niż
 *    przez HTTP API Brevo (src/lib/email.ts:17), a w testach Brevo jest wyłączone;
 * 2. cofnięcie `code_expires_at` w przeszłość — TTL to 30 minut
 *    (src/pages/api/submissions.ts:12), więc wygaśnięcia nie da się doczekać.
 * 3. cofnięcie `created_at` w przeszłość i wywołanie
 *    `public.purge_unconfirmed_submissions()` — próg retencji to 12 godzin
 *    (20261223090000), a funkcja nie ma grantu dla żadnej roli aplikacji,
 *    więc nie da się jej wywołać przez PostgREST.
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

/**
 * Postarza wiersz, czyli cofa jego `created_at`. Dokładny odpowiednik
 * `setCodeExpiry` dla drugiego progu czasowego w tym projekcie: retencja
 * niepotwierdzonych zgłoszeń liczy dwanaście godzin od `created_at`
 * (20261223090000_purge_unconfirmed_submissions.sql), a tego nie da się doczekać
 * w teście.
 *
 * `created_at` ma `not null`, więc — inaczej niż `code_expires_at` — nie ma tu
 * wariantu `null`.
 */
export async function setSubmissionCreatedAt(env: TestEnv, accessToken: string, createdAt: Date): Promise<void> {
  await withDb(env, async (client) => {
    const result = await client.query("update public.submissions set created_at = $1 where access_token = $2", [
      createdAt,
      accessToken,
    ]);
    if (result.rowCount !== 1) {
      throw new Error(`E2E: oczekiwano 1 postarzonego wiersza, bylo ${result.rowCount}.`);
    }
  });
}

/**
 * Ustawia status wiersza wprost w bazie — warunek wstępny dla testu, który
 * sprawdza coś innego niż droga dojścia do tego statusu.
 *
 * Przejście `pending_confirmation` -> `submitted` -> `handled` ma swoje ścieżki
 * aplikacyjne (`confirm_submission` i panel księdza) i każda z nich jest
 * dowodzona osobnym testem. Tam, gdzie status jest tylko tłem scenariusza,
 * przeprowadzanie całej ścieżki UI nic nie dowodzi, a dokłada kroki, które mogą
 * paść z powodów niezwiązanych z asercją.
 *
 * Dozwolone wartości są wypisane z ręki, bo powtarzają ograniczenie
 * `submissions_status_check` (20261217090000_create_submissions.sql) — literówka
 * ma się wywalić w typach, nie dopiero na `23514` z bazy.
 */
export async function setSubmissionStatus(
  env: TestEnv,
  accessToken: string,
  status: "pending_confirmation" | "submitted" | "handled",
): Promise<void> {
  await withDb(env, async (client) => {
    const result = await client.query("update public.submissions set status = $1 where access_token = $2", [
      status,
      accessToken,
    ]);
    if (result.rowCount !== 1) {
      throw new Error(`E2E: oczekiwano 1 wiersza ze zmienionym statusem, bylo ${result.rowCount}.`);
    }
  });
}

/**
 * Wywołuje regułę retencji i zwraca liczbę skasowanych wierszy.
 *
 * UWAGA: funkcja kasuje KAŻDE niepotwierdzone zgłoszenie starsze niż 12 godzin,
 * nie tylko te założone przez bieżący test. Zdalna baza testowa nie jest
 * czyszczona między przebiegami, więc zwrócona liczba obejmuje też wiersze
 * z poprzednich uruchomień — nie da się na niej postawić asercji równościowej.
 */
export async function purgeUnconfirmedSubmissions(env: TestEnv): Promise<number> {
  return withDb(env, async (client) => {
    const result = await client.query<{ removed: number }>("select public.purge_unconfirmed_submissions() as removed");
    if (result.rowCount !== 1) {
      throw new Error(`E2E: oczekiwano 1 wiersza wyniku, bylo ${result.rowCount}.`);
    }
    const removed = result.rows[0]?.removed;
    if (typeof removed !== "number") {
      throw new Error(`E2E: funkcja czyszczaca nie zwrocila liczby (${String(removed)}).`);
    }
    return removed;
  });
}

/**
 * Kasuje zgłoszenia wskazane tokenami — sprzątanie po teście, który te wiersze
 * założył.
 *
 * **Dlaczego tą drogą, skoro od FR-014 polityka DELETE istnieje.** Polityka
 * `admin_delete_submissions` (20261230120000) daje to prawo wyłącznie koncie
 * z listy `parish_admins` i wyłącznie dla wierszy potwierdzonych — sprzątanie
 * po teście musiałoby więc najpierw nadać sobie uprawnienia księdza, a wierszy
 * `pending_confirmation` nie dosięgłoby w ogóle. To połączenie idzie wprost
 * na bazę jako `postgres` —
 * właściciel tabeli z atrybutem BYPASSRLS, a `submissions` nie ma
 * `force row level security`, więc polityki go nie dotyczą. Dokładnie z tego
 * samego powodu `purge_unconfirmed_submissions()` nie potrzebuje polityki
 * DELETE ani `security definer`. Sprawdzone na `parish-test` 2026-12-23.
 *
 * Zwraca liczbę faktycznie skasowanych wierszy. Nie wymaga, by zgadzała się
 * z liczbą tokenów: wiersz mógł już zniknąć — na przykład skasowany przez samą
 * regułę retencji, której test dowodzi. Rzuca dopiero wtedy, gdy `delete`
 * dotknął WIĘCEJ wierszy niż podano tokenów, bo to znaczyłoby, że predykat
 * trafia poza zasiew testu.
 */
export async function deleteSubmissions(env: TestEnv, accessTokens: string[]): Promise<number> {
  if (accessTokens.length === 0) return 0;

  return withDb(env, async (client) => {
    const result = await client.query("delete from public.submissions where access_token = any($1::uuid[])", [
      accessTokens,
    ]);
    const removed = result.rowCount ?? 0;
    if (removed > accessTokens.length) {
      throw new Error(`E2E: sprzatanie usunelo ${removed} wierszy przy ${accessTokens.length} tokenach.`);
    }
    return removed;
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

/**
 * Czy wiersz zgłoszenia nadal stoi w bazie.
 *
 * Osobno od `readSubmissionStatus`, bo tamta funkcja rzuca przy braku wiersza —
 * a tutaj brak wiersza jest spodziewanym wynikiem, nie awarią. Odczyt idzie
 * wprost po `DB_URL`, z pominięciem RLS: test ma rozstrzygnąć, czy dane
 * zniknęły, a nie czy przestały być widoczne dla którejś roli.
 */
export async function submissionExists(env: TestEnv, accessToken: string): Promise<boolean> {
  return withDb(env, async (client) => {
    const result = await client.query("select 1 from public.submissions where access_token = $1", [accessToken]);
    return (result.rowCount ?? 0) > 0;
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
