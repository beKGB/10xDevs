<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs — moduł 5, lekcja 5 (agenci asynchroniczni i zdalni)

Deleguj ograniczoną, zaplanowaną zmianę i wróć, aby ją przejrzeć. Kontrola nie znika; przenosi się do kontraktu zadania, konfiguracji sandboxa i końcowego przeglądu.

```
/10x-plan -> /goal + /10x-goal-implement (interactive or claude -p) -> review the commits and the manual checklist
```

### Router zadań — od czego zacząć

| Umiejętność                       | Użyj jej, gdy                                                                                                                                                                                              |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/10x-goal-implement <change-id>` | Zatwierdzony `context/changes/<id>/plan.md` powinien zostać wykonany bez nadzoru. Połącz go z `/goal <condition>`; zapisuje commit po każdej zielonej fazie i kończy się oczekującymi ręcznymi kontrolami. |
| `/10x-implement`                  | Chcesz samodzielnie kierować każdą fazą.                                                                                                                                                                   |

### Twarde zasady

- **Deleguj wyłącznie zaplanowaną pracę.** Brak zatwierdzonego `plan.md` oznacza brak działania bez nadzoru.
- **Ogranicz każde uruchomienie.** Warunek `/goal` określa stan końcowy i limit tur.
- **Zielone uruchomienie nie oznacza ukończonej zmiany.** Przejrzyj commity i wykonaj ręczną checklistę przed mergowaniem.
- **Przyznaj sandboxowi tylko te sekrety i dostęp do sieci, których zadanie potrzebuje.**
- **Monitoruj równoległe i zdalne uruchomienia w jednym miejscu.** Uruchamiaj każdą sesję bez nadzoru w osobnym obszarze roboczym herdr, aby widzieć, którzy agenci pracują, są zablokowani lub skończyli, oraz interweniować z przeglądarki (konfiguracja w M2L6 Deep Dive).

<!-- END @przeprogramowani/10x-cli -->

## Pull requests

Branch first, never commit straight to `main`: a push to `main` deploys to production
(`deploy` job in `ci.yml`) and bypasses the AI reviewer entirely (`review.yml` triggers on
`pull_request` only). One PR carries one topic — docs, app code and the tooling packages
travel separately. The full rules, including the verification discipline (deliberate-break
checks, and why silence in a log is not evidence), live in `CONTRIBUTING.md`.

## Project stack conventions (10x Astro Starter)

This section describes the scaffolded application in this repository (Astro + React + Supabase + Cloudflare). It is separate from the course-chain rules above and is not managed by `10x-cli sync`.

### Commands

- `npm run dev` — start dev server (Cloudflare workerd runtime)
- `npm run build` — production build (SSR via `@astrojs/cloudflare`)
- `npm run preview` — preview production build
- `npm run lint` — ESLint with type-checked rules
- `npm run lint:fix` — auto-fix lint issues
- `npm run format` — Prettier (includes prettier-plugin-astro + prettier-plugin-tailwindcss)
- `npm run test` — Vitest unit tests (single run)
- `npm run test:watch` — Vitest in watch mode
- `npm run smoke` — dependency-free auth-flow smoke test (`scripts/smoke.mjs`) against a running server, `BASE_URL` env (default `http://localhost:4321`). Run after dependency upgrades; CI runs it against the production preview with a local Supabase.
  **Two modes, chosen automatically from the host, not by a flag.** A local host runs all eight steps. A remote host runs only the steps that write nothing — the only remote target this project has is production, and the script does not clean up after itself, so a forgotten flag would leave a real row in production `auth.users` forever (owner's decision, 2026-12-28). The `deploy` job uses the remote mode to answer what the preview cannot: whether the _deployed_ app works, including Worker secrets and bindings.

Pre-commit hooks: husky + lint-staged runs `eslint --fix` on `*.{ts,tsx,astro}` and `prettier --write` on `*.{json,css,md}`.

### Agent hooks (`.claude/settings.json` + `.claude/hooks/`)

Two hooks run while an agent works here, configured 2026-12-29 from the `post-edit hook` row of `test-plan.md` (status `optional` there — it is now wired):

- **`PostToolUse` on `Write|Edit`** → `lint-edited-file.mjs` lints **only the file just written**, in that file's own checkout. Files belonging to another repository are skipped.
- **`Stop`** → `end-of-turn.mjs` sweeps the whole turn: ESLint on every changed file, the **full** unit suite (6s, so cheaper than wiring related-test selection) and `astro check`. Baseline on a healthy tree: exit 0 in ~23s.

Three things to know before touching them:

- **Node, not bash.** There is no `jq` on this machine; the harness reference says generate Node in that case.
- **Exit 2 + stderr is the only combination the agent sees.** Exit 1 is a "hook error" the user sees in the transcript and the agent does not. A linter piped straight into a hook reaches nobody — that is why both scripts rewrite output to stderr and exit 2.
- **The `Stop` hook exists because of shell writes.** `cat > file`, `sed -i` and scripts never fire a `Write|Edit` hook, and agents use them constantly in this repo. Its file list comes from `git diff`, so those edits are still checked once per turn.

`HOOK_LINT_CMD`, `HOOK_TEST_CMD` and `HOOK_TYPECHECK_CMD` exist **only** for `tests/hooks/agent-hooks.test.ts` and must stay unset in normal use. That test is the proof the hooks work; it is in the normal `npm test` run, and it was verified by deliberately deleting the retry guard and watching exactly one case go red.

The scripts sit under `.claude/`, which ESLint ignores, so their gate is that test and nothing else.

### Architecture

**Astro 7 SSR app** with React 19 islands, Tailwind 4, Supabase auth, and shadcn/ui components. Deployed to Cloudflare Workers.

#### Rendering mode

Full server-side rendering (`output: "server"` in astro.config.mjs). All pages are server-rendered by default. API routes must export `const prerender = false`.

#### Auth flow

- `src/lib/supabase.ts` — creates a Supabase SSR client using `@supabase/ssr` with cookie-based sessions. Uses `astro:env/server` for `SUPABASE_URL` and `SUPABASE_KEY` (server-only secrets declared in astro.config.mjs `env.schema`).
- `src/middleware.ts` — runs on every request, resolves the current user, attaches to `context.locals.user`. Redirects unauthenticated users away from routes listed in `PROTECTED_ROUTES`.
- API endpoints: `src/pages/api/auth/{signin,signup,signout}.ts`
- Auth pages: `src/pages/auth/{signin,signup,confirm-email}.astro`
- Protected page example: `src/pages/dashboard.astro`

#### Key conventions

- **Path alias**: `@/*` maps to `./src/*` (tsconfig paths).
- **Astro components** for static content/layout; **React components** only when interactivity is needed.
- **JavaScript is assumed available in the browser.** Do not design or constrain the UI around the possibility that it is off, and do not add "works with JS disabled" as an acceptance criterion. Server-rendered forms are still the default — they are simpler and cheaper here — but that is a choice per feature, not a standing limitation. Decided 2026-12-21, replacing an assumption that had never been a product requirement (the PRD asks only that the site work on a phone).
- **The app is dark-only.** `:root` declares `color-scheme: dark` in `src/styles/global.css`. Without it the browser renders the controls CSS cannot reach — the open `<select>` list, scrollbars, autofill, date pickers — in the light system theme. Keep the declaration if you touch the palette.
- **Tailwind class merging**: use the `cn()` helper from `@/lib/utils` (clsx + tailwind-merge) for conditional/merged class names. Do not concatenate class strings manually.
- **shadcn/ui**: components live in `src/components/ui/`, "new-york" style variant. Install new ones with `npx shadcn@latest add [name]`.
- **API routes**: use uppercase `GET`, `POST` exports; validate input with zod.
- **Supabase migrations**: `supabase/migrations/` using naming format `YYYYMMDDHHmmss_short_description.sql`. Always enable RLS on new tables with granular per-operation, per-role policies.
- **React**: no Next.js directives ("use client" etc.). Extract hooks to `src/components/hooks/`.
- **Services/helpers** go in `src/lib/` (or `src/lib/services/` for extracted business logic).
- **Shared types** (entities, DTOs) go in `src/types.ts`.
- **Unit tests**: Vitest, colocated as `*.test.ts` next to the source file (see `src/lib/utils.test.ts`). `jsdom` environment is configured in `vitest.config.ts`.

#### Do not remove: `@emnapi/core` and `@emnapi/runtime`

These two sit in `dependencies` even though no source file imports them. They are transitive deps of `@img/sharp-wasm32` and `@tailwindcss/oxide-wasm32-wasi`, and npm records such optional transitives in the lockfile **according to the platform that generated it** ([npm/cli#4828](https://github.com/npm/cli/issues/4828)). A lockfile written on Windows omitted them; Linux CI then failed every `npm ci` with `EUSAGE — Missing: @emnapi/runtime from lock file`. Declaring them directly forces npm to lock them on every platform.

`optionalDependencies` does **not** work here — npm still platform-filters it and silently skips them. It has to be `dependencies`. Background and the failed alternatives: `context/foundation/lessons.md` L-01.

#### Dependency overrides: `css-select`, `css-what`, `domutils`

`package.json` forces these three transitive packages above the versions `svgo@4.1.0` declares (`css-select: ^6`, `css-what: ^7`). Reason: as of 2026-12-23, `domutils <= 4.0.2` and `css-what <= 8.0.0` carry **high**-severity advisories, and `npm audit --audit-level=high` in CI blocks the deploy job on them. The chain is `@astrojs/cloudflare → astro → svgo → css-select → domutils`. No upstream fix exists — `astro@7.5.3` and `svgo@4.1.0` are the latest releases, and npm's own suggestion (`npm audit fix --force`) proposes **downgrading** to `astro@5.15.9`.

**Know the limit of the verification.** The build, unit tests, lint and `astro check` all pass with the overrides — but this repository contains **zero `.svg` files and no SVG imports**, so `svgo` never actually runs. The overrides are safe because that code path is dead here, _not_ because `svgo@4.1.0` was shown to work with `css-select@7`.

**If you add an SVG asset**, that changes: `svgo` will then run against a major version of `css-select` it does not declare support for. Check the build output and the rendered SVG, and drop the overrides if `svgo` has shipped a release that depends on `css-select@^7` by then.

#### Environment

- Node.js v22.14.0 (see `.nvmrc`)
- Env vars: `SUPABASE_URL`, `SUPABASE_KEY` (copy `.env.example` to `.env` for Node, or `.dev.vars` for Cloudflare local dev)
- Optional email channel: `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` — without them the app runs but sends no email, and a config banner says so
- Local Supabase: `npx supabase start` (requires Docker)
- Cloudflare local dev: secrets go in `.dev.vars` (gitignored)
- Deploy: `npx wrangler deploy` (requires Cloudflare account + `wrangler` auth)

### CI

GitHub Actions workflow (`.github/workflows/ci.yml`) runs `npm audit` (high+), lint, type-check, and build on every push and PR to master, plus a separate smoke job against a local Supabase + production preview. Requires `SUPABASE_URL` and `SUPABASE_KEY` repository secrets for the build step.

#### Second package in this repo: `.github/actions/ai-reviewer/`

The AI code reviewer is a **separate npm package** with its own `package.json`, lockfile, `tsconfig.json` and tests. The root `npm ci`, `npm run lint` and `npx astro check` do not touch it — ESLint ignores the directory, and the `reviewer` job in `ci.yml` is its gate (`npm run typecheck`, `npm test`, plus a rebuild that fails if the committed bundle drifted from `src/`).

It lives under `.github/actions/` because GitHub requires a local action to; moving it to a dedicated repository is a directory move, not a rewrite.

- **`dist/review.js` is committed on purpose.** GitHub runs a local action straight from the tree — no install step, no build step before `runs.steps`. `.gitignore` carries an explicit exception for it. **After changing anything under `src/`, run `npm run build` in that directory and commit the result**, or CI fails and PRs keep reviewing with stale code.
- **`src/review-schema.ts` is the only output contract.** The CI gate reads `verdict`, the PR comment reads `summary`, the promptfoo evals read the six scores. Change it and all three move together.
- **Secret:** `LLM_PROVIDER_API_KEY` (OpenRouter). `.github/workflows/review.yml` reviews every PR to `main` and fails the check on a `fail` verdict.
- **Every model is a `:free` variant** — deliberate (2026-12-22), so the reviewer costs nothing and is subject to OpenRouter's daily request limits instead. `DEFAULT_MODEL` in `src/agent.ts` and the `model` input default in `action.yml` must stay equal; `test/model-config.test.ts` enforces that. Never write an OpenRouter model id from memory — fetch `https://openrouter.ai/api/v1/models` and check `pricing` and `supported_parameters`.
- **The reviewer falls back down a chain of free models instead of paying for stability.** `MODELE_RECENZENTA` in `src/agent.ts` lists them in order; a provider-side failure (rate limit, 5xx, timeout, or a response that is not parseable JSON) drops to the next one, and so does a review with no substance — a `pass` whose entire summary was `...` once turned the check green with nothing behind it (`czyPodsumowaniePuste` in `src/report.ts`). An auth failure does not: the next model fails identically, three times slower. Free endpoints are throttled upstream without warning — that is the accepted cost of the 2026-12-22 "the reviewer must be free" decision, and the chain is what makes it survivable. Every entry must end in `:free` (`test/agent-fallback.test.ts` enforces it) and must declare `structured_outputs`, which `Output.object` requires. A review written by a fallback model is labelled as such in the PR comment; do not compare its scores with earlier ones.
- **`DIFF_MAX_CHARS` is derived from a measurement, not a guess.** The binding constraint is the _smallest_ model in `promptfooconfig.yaml` (they all get the same prompt), not the production one. Re-derive it from `https://openrouter.ai/api/v1/models` whenever the model set changes, and never lower it to a round number that feels safe — the previous guessed value silently cut 43% of a real PR. A review that saw only part of the diff must say so from the measurement (`src/report.ts`), never by asking the model to mention it.
- **The promptfoo evals run only on demand, from `.github/workflows/eval-reviewer.yml` (`workflow_dispatch`).** One full run costs ~15 OpenRouter requests, and the free tier is a **shared daily pool** — 50 requests per UTC day below 10 purchased credits, 1000 above, plus a flat 20 per minute. The PR reviewer draws on that same pool, so wiring the evals to `pull_request` would starve the thing they measure. Run them deliberately, not on every push, and prefer early in the UTC day. A red run means a model failed to name a flaw the fixture planted on purpose — that is the measurement working, not the workflow breaking. The job is capped at `timeout-minutes: 45`; the default would be six hours.
- **The evals exercise the production path, not a parallel one (since 2026-12-28).** `providers/review.ts` is a promptfoo custom provider that calls `createReviewAgent` — the same code that reviews pull requests — so every row goes through the same system prompt, the same user prompt and the same `Output.object` enforcement. Before that they asked raw models for JSON in the prompt and asserted `is-json`, which measured an ability production never needs: `nemotron` failed that assertion on the day it wrote three sound reviews in production as the fallback model. Three consequences to keep in mind when touching this: `is-json` is gone (under `Output.object` it cannot fail, and an assertion that cannot fail is not a measurement) and is replaced by `asserts/kontrakt.ts`, which also checks the **1-10 score range that the schema itself cannot enforce**; the provider deliberately does **not** walk the fallback chain, so each row is attributable to one model; and the measured models must stay equal to `MODELE_RECENZENTA`, which `test/eval-provider.test.ts` enforces. The `llm-rubric` judge must stay outside that set or one row grades itself.
- Working inside that package: `cd .github/actions/ai-reviewer` first — it has its own `npm test` (node:test + tsx, no network) and `npm run review` for a local run against a diff file.

#### Third package: `packages/ai-toolkit/`

`@bekgb/ai-toolkit` — the team's AI artifacts (the `code-review` skill and shared rules) published to GitHub Packages. Also a separate package, also outside the root `tsconfig.json`, also ESLint-ignored; its gate is the `validate` job in `.github/workflows/publish-ai-toolkit.yml`, which runs `npm test` and `npm pack --dry-run`.

- **Deliberately CommonJS.** `install.js` runs as a consumer's `postinstall`, and the consumer may not have `"type": "module"`.
- **The package has no dependencies and no lockfile** — `npm ci` has nothing to do there; use `npm test` and `npm pack --dry-run`.
- **To release:** change `skills/` or `rules/`, bump `version` in `package.json`, push to `main`. Publishing with an unchanged version is skipped, not an error.
- **Never hand-edit the managed block in a consumer's `CLAUDE.md`** (between `<!-- BEGIN @bekgb/ai-toolkit -->` markers) — change `rules/CLAUDE.md` here and publish instead.
- Scope `@bekgb` must equal the GitHub owner; GitHub Packages rejects any other scope.
