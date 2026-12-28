import { fixupPluginRules } from "@eslint/compat";
import eslint from "@eslint/js";
import { defineConfig, includeIgnoreFile } from "eslint/config";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import eslintPluginAstro from "eslint-plugin-astro";
import pluginReact from "eslint-plugin-react";
import eslintPluginReactHooks from "eslint-plugin-react-hooks";
import path from "node:path";
import tseslint from "typescript-eslint";

// eslint-plugin-react still uses context APIs removed in ESLint 10; wrap it until it ships native support.
const reactPlugin = fixupPluginRules(pluginReact);

const gitignorePath = path.resolve(import.meta.dirname, ".gitignore");

const baseConfig = defineConfig({
  extends: [eslint.configs.recommended, tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
  languageOptions: {
    parserOptions: {
      projectService: true,
      tsconfigRootDir: import.meta.dirname,
    },
  },
  rules: {
    // Zero wyjątków poza `src/lib/logging.ts` (blok `loggingModuleConfig` niżej).
    //
    // Reguła brzmiała wcześniej `["warn", { allow: ["error"] }]` — z czasów, gdy
    // `console.error` był konwencją logowania awarii (F-01, src/lib/email.ts).
    // Od powstania modułu logującego ta furtka przestała być potrzebna, a
    // zostawiała otwartą drogę powrotu do dwóch formatów wpisu: dowolny plik mógł
    // wywołać `console.error` z własnym kształtem i lint by tego nie zatrzymał.
    // Przegląd implementacji 2026-12-23 (F10).
    //
    // Potrzebujesz zalogować coś nowego? Użyj `logFailure` / `logWarning` /
    // `logSuccess` z `@/lib/logging`. Jeden format jest celem, nie skutkiem ubocznym.
    "no-console": "error",
    "no-unused-vars": "off",
    "@typescript-eslint/no-unused-vars": [
      "error",
      {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
        destructuredArrayIgnorePattern: "^_",
        ignoreRestSiblings: true,
      },
    ],
    "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
  },
});

const reactConfig = defineConfig({
  files: ["**/*.{js,jsx,ts,tsx}"],
  extends: [eslintPluginReactHooks.configs.flat["recommended-latest"]],
  plugins: { react: reactPlugin },
  languageOptions: {
    ...pluginReact.configs.flat.recommended.languageOptions,
    globals: {
      window: true,
      document: true,
    },
  },
  settings: { react: { version: "detect" } },
  rules: {
    ...pluginReact.configs.flat.recommended.rules,
    "react/react-in-jsx-scope": "off",
  },
});

const astroConfig = defineConfig({
  files: ["**/*.astro"],
  languageOptions: {
    // astro-eslint-parser does not support projectService yet and warns on every file; hand it a project path instead.
    parserOptions: { projectService: false, project: "./tsconfig.json", tsconfigRootDir: import.meta.dirname },
  },
  rules: {
    "astro/no-set-html-directive": "error",
    "astro/no-unused-css-selector": "warn",
    "astro/prefer-class-list-directive": "warn",
  },
});

const scriptsConfig = defineConfig({
  files: ["scripts/**/*.mjs"],
  extends: [tseslint.configs.disableTypeChecked],
  languageOptions: { globals: { console: true, process: true, fetch: true, URL: true, URLSearchParams: true } },
  rules: { "no-console": "off" },
});

// Moduł logujący jest jedynym miejscem, które wolno pisać na wszystkie trzy kanały
// konsoli. Reguła `no-console` ma powstrzymywać zabłąkane `console.log` z debugowania
// i dalej to robi — wyjątek jest jednoplikowy, a nie globalny.
//
// Trzy poziomy nie są kosmetyką: audyt obserwowalności (2026-12-22) wykazał, że
// `not_configured` logowane jako błąd sprawiało, iż alert na liczbę błędów nie
// odróżniał wyłączonego kanału od dostawcy zwracającego 401 od godziny.
/**
 * Narzędziom testowym wolno pisać na konsolę.
 *
 * `global-setup.ts` drukuje JEDNĄ linię: na którą bazę lecą testy e2e. To jest
 * informacja operacyjna dla człowieka patrzącego na przebieg, nie zdarzenie
 * aplikacji — nie ma więc powodu, żeby szła przez moduł logujący, który służy
 * potokowi produkcyjnemu i pilnuje bariery prywatności.
 *
 * Do 2026-12-23 ta linia udawała błąd (`console.error`) wyłącznie dlatego, że
 * reguła bazowa dopuszczała tylko `console.error` — komentarz w tamtym pliku
 * mówił to wprost. Wyjątek jest wąski: dotyczy `tests/`, nie `src/`.
 */
const testToolingConfig = {
  files: ["tests/**/*.ts"],
  rules: {
    "no-console": "off",
  },
};

const loggingModuleConfig = defineConfig({
  files: ["src/lib/logging.ts"],
  rules: { "no-console": "off" },
});

// Skille 10x CLI są wendorowane, nie pisane w tym repo, i leżą poza tsconfig.json —
// reguły typowane wywracają się na nich z "not found by the project service".
// Lintowanie cudzego narzędzia nic nie wnosi, a psułoby CI przy każdym `10x-cli sync`.
const vendoredIgnores = defineConfig({ ignores: [".claude/**"] });

// Agent recenzujący to osobny pakiet (własny package.json, lockfile i tsconfig),
// który tylko mieszka w tym repozytorium — GitHub wymaga, żeby lokalna akcja leżała
// pod .github/actions/. Nie należy do tsconfig.json aplikacji, więc reguły typowane
// wywracają się na nim tak samo jak na wendorowanych skillach. Ma własną bramkę:
// job `reviewer` w ci.yml uruchamia jego `typecheck`, `test` i sprawdza, czy
// zacommitowany bundle zgadza się ze źródłem.
//
// `dist/` jest tu wymieniony osobno, bo .gitignore go odignorowuje (bundle musi być
// w repo) — bez tego `eslint .` próbowałby zlintować 1,8 MB wygenerowanego kodu.
const reviewerPackageIgnores = defineConfig({
  ignores: [".github/actions/ai-reviewer/**", ".github/actions/ai-reviewer/dist/**"],
});

// Pakiet `@bekgb/ai-toolkit` z tego samego powodu: osobny pakiet, poza tsconfig.json
// aplikacji, do tego świadomie CommonJS (instalator musi działać jako `postinstall`
// u konsumenta, który może nie mieć `"type": "module"`). Reguły typowane i `no-undef`
// dla globali Node'a wywracają się na nim komplet. Własna bramka: job `validate`
// w publish-ai-toolkit.yml uruchamia jego `npm test`.
const toolkitPackageIgnores = defineConfig({ ignores: ["packages/ai-toolkit/**"] });
// `src/db/` to kod GENEROWANY z bazy (`npm run db:types`), nie pisany ręcznie.
// Linter musi go zostawić w spokoju z jednego konkretnego powodu: bramka w CI
// porównuje go bajt w bajt z wyjściem generatora. Gdyby `eslint --fix` z lint-staged
// przeformatował plik przy commicie, CI zobaczyłby różnicę wobec surowego wyjścia
// i bramka stałaby się nieprzechodnia — czerwona bez sposobu na zazielenienie.
// Z tego samego powodu ścieżka stoi też w `.prettierignore` (`npm run format`
// to `prettier --write .`, więc dosięga również plików `.ts`).
const generatedTypesIgnores = defineConfig({ ignores: ["src/db/**"] });

export default defineConfig(
  includeIgnoreFile(gitignorePath),
  vendoredIgnores,
  reviewerPackageIgnores,
  toolkitPackageIgnores,
  generatedTypesIgnores,
  baseConfig,
  reactConfig,
  eslintPluginAstro.configs["flat/recommended"],
  eslintPluginAstro.configs["flat/jsx-a11y-recommended"],
  astroConfig,
  scriptsConfig,
  loggingModuleConfig,
  testToolingConfig,
  eslintPluginPrettier,
);
