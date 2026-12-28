// Generuje `src/db/database.types.ts` ze schematu bazy Supabase.
//
// To samo polecenie biegnie lokalnie (`npm run db:types`) i w CI (job `ci`
// w .github/workflows/ci.yml, krok "Verify generated DB types"). Ta symetria
// jest wymogiem, nie wygodą: bramka porównuje wynik bajt w bajt z plikiem
// w repozytorium, więc dwa różne generatory albo dwa różne źródła uczyniłyby
// ją nieprzechodnią — czerwoną bez sposobu na zazielenienie.
//
// ŹRÓDŁEM JEST BAZA TESTOWA (parish-test), nie produkcja i nie migracje.
// Wynika to z braku Dockera na maszynie deweloperskiej: `supabase gen types`
// ze źródła lokalnego wymaga kontenera, a wariant `--project-id` odpytuje
// API Supabase i kontenera nie potrzebuje. Konsekwencja jest jawna i trzeba
// ją znać: ta bramka pilnuje wyłącznie tego, czy zacommitowane typy nadążają
// za schematem parish-test. Zgodności parish-test z migracjami pilnuje
// `assertNoSchemaDrift` w tests/e2e/guards.ts, przed każdym przebiegiem e2e.
//
// Obie potrzebne zmienne muszą być podane JAWNIE — lokalnie w .env.test,
// w CI jako sekrety repozytorium. Celowo nie wyprowadzamy identyfikatora
// projektu z SUPABASE_URL: w lokalnym .env ten adres wskazuje na produkcję,
// a cel generowania ma być świadomą deklaracją, nie skutkiem ubocznym
// kolejności plików. Ta sama zasada co przy E2E_ALLOWED_PROJECT_REF.

import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "..");
const outFile = path.join(repoRoot, "src", "db", "database.types.ts");

/** Minimalny parser pliku env — ten sam kształt co w tests/e2e/guards.ts. */
function parseEnvFile(file) {
  const out = {};
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

const envFile = path.join(repoRoot, ".env.test");
const fromFile = existsSync(envFile) ? parseEnvFile(envFile) : {};
const env = { ...fromFile, ...process.env };

const token = env.SUPABASE_ACCESS_TOKEN;
const ref = env.SUPABASE_TEST_PROJECT_REF;

function przerwij(powod, podpowiedz) {
  console.error(`BLAD: ${powod}`);
  if (podpowiedz) console.error(podpowiedz);
  process.exit(1);
}

if (!token) {
  przerwij(
    "brak SUPABASE_ACCESS_TOKEN.",
    [
      "Lokalnie: utworz Personal Access Token na",
      "https://supabase.com/dashboard/account/tokens (prefiks sbp_)",
      "i dopisz go do .env.test jako SUPABASE_ACCESS_TOKEN=...",
      "W CI: sekret repozytorium o tej samej nazwie.",
    ].join("\n"),
  );
}
if (!ref) {
  przerwij(
    "brak SUPABASE_TEST_PROJECT_REF.",
    "To identyfikator projektu parish-test. Dopisz go do .env.test (lokalnie) lub ustaw jako sekret (CI).",
  );
}
if (!/^[a-z0-9]+$/.test(ref)) {
  przerwij(`SUPABASE_TEST_PROJECT_REF ma nieoczekiwany ksztalt: "${ref}".`);
}

/** Usuwa token z komunikatu, zanim cokolwiek trafi na wyjscie. */
function bezTokenu(text) {
  return String(text ?? "")
    .split(token)
    .join("[TOKEN]");
}

// CLI uruchamiamy przez `node <sciezka-do-bin>`, a nie przez `npx ... shell: true`.
// Trzy powody: wariant z powloka wywoluje DEP0190 (argumenty sa sklejane, nie
// escape'owane), zalezy od PATH i pozwolilby `npx` siegnac do sieci po pakiet.
// Tak wskazujemy dokladnie te kopie, ktora przypina lockfile.
const wymagaj = createRequire(import.meta.url);
const binSupabase = path.join(path.dirname(wymagaj.resolve("supabase/package.json")), "dist", "supabase.js");

let wynik;
try {
  wynik = execFileSync(
    process.execPath,
    [binSupabase, "gen", "types", "typescript", "--project-id", ref, "--schema", "public"],
    {
      cwd: repoRoot,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, SUPABASE_ACCESS_TOKEN: token },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
} catch (error) {
  console.error(bezTokenu(error.stderr) || bezTokenu(error.message));
  przerwij("supabase gen types nie powiodlo sie (szczegoly wyzej).");
}

// Generator pytany o nieistniejacy projekt albo przy zlym tokenie potrafi wyjsc
// z kodem 0 i oddac cos, co nie jest typami. Zapis bez tej kontroli nadpisalby
// dobry plik smieciem i dopiero `astro check` by to wykryl.
if (!wynik || !wynik.includes("export type Database")) {
  console.error(bezTokenu(wynik).slice(0, 500));
  przerwij("wyjscie generatora nie wyglada na typy (brak `export type Database`).");
}

const naglowek = [
  "// PLIK GENEROWANY — NIE EDYTUJ RECZNIE.",
  "//",
  "// Zrodlo: schemat `public` projektu Supabase parish-test.",
  "// Odtworzenie: `npm run db:types` (wymaga SUPABASE_ACCESS_TOKEN i",
  "// SUPABASE_TEST_PROJECT_REF w .env.test).",
  "//",
  "// Job `ci` w .github/workflows/ci.yml regeneruje ten plik i porownuje go",
  "// bajt w bajt z wersja zacommitowana, wiec recznie wprowadzona zmiana",
  "// zaczerwieni CI. Zmiana schematu = migracja + `npm run db:types` + commit.",
  "",
  "",
].join("\n");

const tresc = naglowek + wynik.replace(/\r\n/g, "\n").replace(/\s*$/, "") + "\n";

mkdirSync(path.dirname(outFile), { recursive: true });
writeFileSync(outFile, tresc, "utf8");
console.log(`zapisano ${path.relative(repoRoot, outFile)} (${tresc.split("\n").length} linii)`);
