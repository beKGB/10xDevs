import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Bezpieczniki uruchamiane, zanim wystartuje serwer i zanim pojedzie pierwszy test.
 *
 * Te testy ZAPISUJĄ wiersze do bazy. `context/foundation/lessons.md` L-03 opisuje,
 * co się stało, gdy dane testowe wylądowały w tabeli dzielonej z prawdziwymi
 * sprawami parafian: w panelu księdza nic ich nie odróżniało, a prawdziwa pilna
 * sprawa mogła wśród nich utonąć.
 *
 * Domyślny `.env` tego repozytorium wskazuje na PRODUKCJĘ, więc samo uruchomienie
 * `npx playwright test` bez żadnej konfiguracji celowałoby w bazę z prawdziwymi
 * zgłoszeniami. Stąd lista dozwolonych celów, a nie lista zakazanych: nowy projekt
 * produkcyjny ma być odrzucony domyślnie, nie przepuszczony przez przeoczenie.
 */

export interface TestEnv {
  SUPABASE_URL: string;
  SUPABASE_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_DB_PASSWORD?: string;
  E2E_ALLOWED_PROJECT_REF?: string;
  DB_URL?: string;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Minimalny parser pliku env — nie warto dokładać zależności dla pięciu linii. */
function parseEnvFile(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

/**
 * Rozstrzyga, przeciw czemu biegną testy.
 *
 * `.env.test` ma pierwszeństwo i jest ścieżką lokalną (osobny projekt Supabase).
 * `.env` jest ścieżką CI — job `smoke` zapisuje tam adres efemerycznego stosu,
 * który sam podnosi i niszczy. Kolejność jest celowa: lokalny `.env` wskazuje na
 * produkcję, więc nie może wygrać z plikiem testowym.
 */
export function resolveTestEnv(repoRoot: string): TestEnv {
  const testFile = path.join(repoRoot, ".env.test");
  const defaultFile = path.join(repoRoot, ".env");
  const source = existsSync(testFile) ? testFile : defaultFile;

  if (!existsSync(source)) {
    throw new Error(`E2E: brak pliku srodowiska (${testFile} ani ${defaultFile}).`);
  }

  const parsed = { ...parseEnvFile(source), ...process.env } as Record<string, string>;
  if (!parsed.SUPABASE_URL || !parsed.SUPABASE_KEY) {
    throw new Error(`E2E: ${source} nie zawiera SUPABASE_URL i SUPABASE_KEY.`);
  }

  return parsed as unknown as TestEnv;
}

/** Zwraca identyfikator projektu Supabase z adresu, albo null dla hosta lokalnego. */
export function projectRefOf(supabaseUrl: string): string | null {
  const host = new URL(supabaseUrl).hostname;
  if (LOCAL_HOSTS.has(host)) return null;
  const match = /^([a-z0-9]+)\.supabase\.(co|in)$/.exec(host);
  return match ? match[1] : host;
}

/**
 * Przerywa, gdy cel nie jest na liście dozwolonych. Lokalny host przechodzi zawsze
 * (to stos CI). Zdalny projekt przechodzi wyłącznie wtedy, gdy jego identyfikator
 * jest jawnie wypisany w `E2E_ALLOWED_PROJECT_REF` — wpis, który trzeba świadomie
 * dodać do `.env.test`, a nie coś, co powstaje samo.
 */
export function assertAllowedTarget(env: TestEnv): void {
  const ref = projectRefOf(env.SUPABASE_URL);
  if (ref === null) return;

  const allowed = (env.E2E_ALLOWED_PROJECT_REF ?? "")
    .split(",")
    .map((r) => r.trim())
    .filter(Boolean);

  if (!allowed.includes(ref)) {
    throw new Error(
      [
        `E2E PRZERWANE: cel "${ref}" nie jest na liscie dozwolonych.`,
        "",
        "Te testy zapisuja wiersze do bazy. Dopuszczone sa tylko host lokalny",
        "oraz projekty wypisane w E2E_ALLOWED_PROJECT_REF.",
        "",
        `Jesli "${ref}" to naprawde baza testowa, dopisz w .env.test:`,
        `  E2E_ALLOWED_PROJECT_REF=${ref}`,
        "",
        "Jesli to produkcja - nie dopisuj. Zobacz lessons.md L-03.",
      ].join("\n"),
    );
  }
}

/**
 * Przerywa, gdy schemat zdalnej bazy testowej nie zgadza się z `supabase/migrations/`.
 *
 * Zielone testy przeciw nieaktualnemu schematowi są gorsze niż brak testów, bo dają
 * fałszywą pewność. Kontrola nie dotyczy hosta lokalnego: tam stos stosuje migracje
 * przy starcie, więc dryf jest strukturalnie niemożliwy.
 */
export function assertNoSchemaDrift(repoRoot: string, env: TestEnv): void {
  const ref = projectRefOf(env.SUPABASE_URL);
  if (ref === null) return;

  if (!env.SUPABASE_DB_PASSWORD) {
    throw new Error(
      [
        "E2E PRZERWANE: brak SUPABASE_DB_PASSWORD w .env.test.",
        "Bez niego nie da sie sprawdzic, czy baza testowa ma aktualny schemat.",
      ].join("\n"),
    );
  }

  const local = readdirSync(path.join(repoRoot, "supabase", "migrations"))
    .filter((f) => f.endsWith(".sql"))
    .map((f) => f.slice(0, 14))
    .sort();

  let raw: string;
  try {
    raw = execFileSync("npx", ["supabase", "migration", "list", "--project-ref", ref, "-p", env.SUPABASE_DB_PASSWORD], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    });
  } catch (error) {
    throw new Error(`E2E PRZERWANE: nie udalo sie odczytac migracji z projektu ${ref}.`, { cause: error });
  }

  // CLI poprzedza JSON linia "Connecting to remote database...", wiec wycinamy
  // obiekt po znaczniku, zamiast ufac, ze stdout zaczyna sie od nawiasu.
  const start = raw.indexOf('{"migrations"');
  if (start === -1) {
    throw new Error(`E2E PRZERWANE: nieoczekiwane wyjscie 'supabase migration list'.
${raw.slice(0, 300)}`);
  }
  const parsed = JSON.parse(raw.slice(start, raw.lastIndexOf("}") + 1)) as {
    migrations: { local?: string | null; remote?: string | null }[];
  };
  const rows = parsed.migrations;
  const remote = new Set(rows.map((r) => r.remote).filter((v): v is string => Boolean(v)));
  const missing = local.filter((v) => !remote.has(v));

  if (missing.length > 0) {
    throw new Error(
      [
        `E2E PRZERWANE: baza testowa ${ref} nie ma ${missing.length} migracji.`,
        `Brakuje: ${missing.join(", ")}`,
        "",
        "Wypchnij je, zanim uruchomisz testy:",
        `  npx supabase db push --project-ref ${ref}`,
      ].join("\n"),
    );
  }
}
