import { assertAllowedTarget, assertNoSchemaDrift, projectRefOf, resolveTestEnv } from "./guards";

/**
 * Kontrola celu i kontrola dryfu schematu.
 *
 * `assertAllowedTarget` biegnie tu po raz drugi — pierwszy raz w
 * `playwright.config.ts`, zanim wystartuje serwer. Powtorzenie jest tanie,
 * a chroni przed przebiegiem, w ktorym ktos uruchomi testy z gotowym serwerem
 * i inna konfiguracja (`reuseExistingServer`).
 *
 * `assertNoSchemaDrift` dotyczy wylacznie zdalnej bazy testowej. Na hoscie
 * lokalnym stos stosuje migracje przy starcie, wiec dryf jest niemozliwy.
 */
export default function globalSetup(): void {
  const repoRoot = process.cwd();
  const env = resolveTestEnv(repoRoot);

  assertAllowedTarget(env);
  assertNoSchemaDrift(repoRoot, env);

  const ref = projectRefOf(env.SUPABASE_URL);
  // Jedyna linia wyjscia. console.error, bo eslint.config.js dopuszcza wylacznie je.
  console.error(`E2E: cel = ${ref ?? "stos lokalny"}`);
}
