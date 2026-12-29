#!/usr/bin/env node
// PostToolUse (Write|Edit): lintuje WYŁĄCZNIE plik, który agent właśnie zapisał.
//
// Node, nie bash, bo na tej maszynie nie ma `jq` (sprawdzone), a referencja harnessa
// mówi wprost: bez basha albo jq generuj skrypt Node.
//
// KANAŁ SYGNAŁU. Claude Code pokazuje agentowi stderr wyłącznie przy kodzie wyjścia 2.
// Kod 1 to dla niego „błąd hooka" — użytkownik widzi wpis w transkrypcie, agent nie
// widzi NIC. ESLint kończy się kodem 1 i pisze na stdout, więc surowe `npx eslint`
// jako hook nie dociera do nikogo. Stąd przepisanie na stderr i exit 2.
//
// ZAKRES. Tylko edytowany plik. Lint całego projektu przy każdej edycji byłby wolny
// i zgłaszałby stare błędy w plikach, których agent nie dotykał, jako szum.
// Przemiatanie całej tury robi end-of-turn.mjs.

import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import os from "node:os";

process.env.NO_COLOR = "1";
process.env.FORCE_COLOR = "0";

/** Rozszerzenia wyprowadzone z konfiguracji lintowania TEGO repozytorium, nie z przykładu:
 *  eslint.config.js ładuje `eslint-plugin-astro`, więc `.astro` jest objęte. */
const OBSLUGIWANE = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".astro"]);

/** Payload to niezaufany kształt wejścia: brak pola znaczy „nie ma czego sprawdzać",
 *  a nie błąd. Nigdy nie wywracamy hooka dlatego, że czegoś w nim zabrakło. */
function wczytajPayload() {
  try {
    return JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return {};
  }
}

function git(katalog, args) {
  const r = spawnSync("git", ["-C", katalog, ...args], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
}

const payload = wczytajPayload();
const cwd = typeof payload.cwd === "string" && payload.cwd ? payload.cwd : process.cwd();

const wejscie = payload.tool_input ?? {};
let plik = wejscie.file_path ?? wejscie.notebook_path ?? "";
if (typeof plik !== "string" || plik === "") process.exit(0);

// Ścieżka względna rozwiązuje się względem `cwd` z payloadu, nie względem katalogu hooka.
if (!path.isAbsolute(plik)) plik = path.resolve(cwd, plik);

if (!OBSLUGIWANE.has(path.extname(plik).toLowerCase())) process.exit(0);
if (!existsSync(plik) || !statSync(plik).isFile()) process.exit(0);

// Checkout BIERZEMY Z EDYTOWANEGO PLIKU, nie z $CLAUDE_PROJECT_DIR. Tamta zmienna wskazuje
// katalog, w którym sesja wystartowała, i po wejściu do worktree jest nieaktualna.
const root = git(path.dirname(plik), ["rev-parse", "--show-toplevel"]);
if (!root) process.exit(0);

// Pliki z INNYCH repozytoriów (np. ~/.claude, inny projekt) pomijamy; dowolny worktree
// tego repozytorium przechodzi. Porównujemy wspólny katalog .git, nie ścieżkę roota.
const repo = git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
const repoSesji = git(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
if (!repo || repo !== repoSesji) process.exit(0);

// Rejestrujemy checkout, żeby hook końca tury przemiótł go nawet wtedy, gdy nie jest
// katalogiem sesji (edycja w sąsiednim worktree).
const sid = String(payload.session_id ?? "").replace(/[^A-Za-z0-9_-]/g, "");
if (sid) {
  try {
    const katalog = path.join(process.env.TMPDIR || os.tmpdir(), "claude-hooks");
    mkdirSync(katalog, { recursive: true });
    appendFileSync(path.join(katalog, `${sid}.roots`), `${root}\n`, "utf8");
  } catch {
    // Rejestr jest wygodą, nie bramką — jego brak nie może wywrócić lintowania.
  }
}

/** Przy `shell: true` Node NIE cytuje argumentow sam — sklad je w jedna linie polecenia,
 *  wiec argument ze spacja rozpada sie na dwa. To druga warstwa tego samego bledu, ktory
 *  recenzent AI zglosil na PR #19: przekazanie tablicy zamiast napisu naprawia polowe
 *  problemu, cytowanie dla powloki druga. Powloka jest na Windowsie konieczna, bo `npx`
 *  to `npx.cmd`, a Node od czasu poprawki bezpieczenstwa nie uruchamia `.cmd` bez niej. */
const POTRZEBNA_POWLOKA = process.platform === "win32";

function dlaPowloki(argument) {
  return POTRZEBNA_POWLOKA && /\s/.test(argument) ? `"${argument}"` : argument;
}

// HOOK_LINT_CMD istnieje WYŁĄCZNIE dla `tests/hooks/agent-hooks.test.ts`, żeby test
// mógł podstawić atrapę lintera zamiast czekać 5 sekund na prawdziwy ESLint i zamiast
// wymagać go w jednorazowym repozytorium testowym. W normalnej pracy jest nieustawiony.
const polecenie = process.env.HOOK_LINT_CMD
  ? process.env.HOOK_LINT_CMD.split(" ")
  : ["npx", "--no-install", "eslint", "--quiet"];

// `--no-install`: niezainstalowany linter ma tu PAŚĆ (exit 2), a nie przejść.
// Bez tego brakujące narzędzie zamieniałoby zepsuty hook w zielony.
// Bez `--fix`: poprawianie pliku, który agent właśnie czytał, kosztuje go ponowny odczyt
// („file modified since read"). Hook raportuje, agent poprawia.
const wynik = spawnSync(polecenie[0], [...polecenie.slice(1), plik].map(dlaPowloki), {
  cwd: root,
  encoding: "utf8",
  shell: POTRZEBNA_POWLOKA,
  env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
});

if (wynik.status === 0) process.exit(0);

process.stderr.write(`ESLint zgłosił błędy w ${plik}:\n`);
process.stderr.write(`${(wynik.stdout || "") + (wynik.stderr || "")}\n`);
process.exit(2);
