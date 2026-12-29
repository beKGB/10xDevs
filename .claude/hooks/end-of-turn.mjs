#!/usr/bin/env node
// Stop: przemiata wszystko, co zmieniła ta tura, zanim agent odda kontrolę. Jedna próba.
//
// PO CO TO ISTNIEJE OBOK HOOKA EDYCJI. Agent przepisuje pliki także poleceniami powłoki
// (`cat > plik <<EOF`, `sed -i`, skrypt w Pythonie). Takie zapisy NIE wywołują hooka
// `Write|Edit` — nie dociera do nich żaden hook edycji. Ten skrypt bierze listę zmian
// z `git diff`, więc łapie je raz na turę. W tym repozytorium to nie teoria: większość
// edycji tekstu w tej sesji szła przez skrypty, nie przez narzędzie Edit.
//
// KANAŁ SYGNAŁU. Jak w hooku edycji: agent widzi wyłącznie stderr przy kodzie 2.
// Przy kodzie 2 na zdarzeniu Stop agent NIE kończy tury, tylko dostaje powód i pracuje dalej.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

process.env.NO_COLOR = "1";
process.env.FORCE_COLOR = "0";

const OBSLUGIWANE = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".astro"]);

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

/** Przy `shell: true` Node NIE cytuje argumentow sam — sklad je w jedna linie polecenia,
 *  wiec argument ze spacja rozpada sie na dwa. To druga warstwa tego samego bledu, ktory
 *  recenzent AI zglosil na PR #19: przekazanie tablicy zamiast napisu naprawia polowe
 *  problemu, cytowanie dla powloki druga. Powloka jest na Windowsie konieczna, bo `npx`
 *  to `npx.cmd`, a Node od czasu poprawki bezpieczenstwa nie uruchamia `.cmd` bez niej. */
const POTRZEBNA_POWLOKA = process.platform === "win32";

function dlaPowloki(argument) {
  return POTRZEBNA_POWLOKA && /\s/.test(argument) ? `"${argument}"` : argument;
}

/** Przyjmuje TABLICE argumentow, nie napis do rozbicia po spacji.
 *  Poprzednia wersja sklejala polecenie z lista plikow w jeden napis i dzielila go
 *  po spacji — kazda sciezka ze spacja (na Windowsie np. katalog uzytkownika
 *  "Jan Kowalski") rozpadala sie na dwa argumenty i linter dostawal dwie
 *  nieistniejace sciezki, czyli bramka cicho przestawala sprawdzac ten plik.
 *  Zgloszone przez recenzenta AI na PR #19. */
function uruchom(argumenty, root) {
  const r = spawnSync(argumenty[0], argumenty.slice(1).map(dlaPowloki), {
    cwd: root,
    encoding: "utf8",
    shell: POTRZEBNA_POWLOKA,
    input: "",
    env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
  });
  return { ok: r.status === 0, wyjscie: (r.stdout || "") + (r.stderr || "") };
}

const payload = wczytajPayload();

// ZABEZPIECZENIE PRZED PĘTLĄ. Jeśli ten hook już raz odesłał agenta do poprawki, drugi
// raz go nie zatrzymujemy — resztę łapie bramka commita. Bez tego tura potrafi krążyć
// aż do limitu harnessa. `loop_count` obsługuje Cursora, który importuje te hooki
// z `.claude/settings.json`.
if (payload.stop_hook_active === true || Number(payload.loop_count ?? 0) !== 0) {
  process.exit(0);
}

const cwd = typeof payload.cwd === "string" && payload.cwd ? payload.cwd : process.cwd();

// Checkouty do przemiecenia: ten z payloadu (nadąża za wejściem do worktree, w przeciwieństwie
// do $CLAUDE_PROJECT_DIR) plus każdy zarejestrowany przez hook edycji w tej sesji.
const roots = new Set();
const rootSesji = git(cwd, ["rev-parse", "--show-toplevel"]);
if (rootSesji) roots.add(rootSesji);

const sid = String(payload.session_id ?? "").replace(/[^A-Za-z0-9_-]/g, "");
if (sid) {
  const rejestr = path.join(process.env.TMPDIR || os.tmpdir(), "claude-hooks", `${sid}.roots`);
  if (existsSync(rejestr)) {
    for (const wiersz of readFileSync(rejestr, "utf8").split("\n")) {
      const r = wiersz.trim();
      if (r && existsSync(r)) roots.add(r);
    }
  }
}

if (roots.size === 0) {
  // Nie po cichu: użytkownik ma zobaczyć, dlaczego nic nie zostało sprawdzone.
  process.stdout.write(
    JSON.stringify({ systemMessage: `end-of-turn.mjs: brak checkoutu gita w ${cwd}, nic nie sprawdzono.` }),
  );
  process.exit(0);
}

// Seamy wyłącznie dla `tests/hooks/agent-hooks.test.ts`. W normalnej pracy nieustawione.
const CMD_LINT = process.env.HOOK_LINT_CMD?.split(" ") ?? ["npx", "--no-install", "eslint", "--quiet"];
const CMD_TEST = process.env.HOOK_TEST_CMD?.split(" ") ?? ["npx", "--no-install", "vitest", "run"];
const CMD_TYPY = process.env.HOOK_TYPECHECK_CMD?.split(" ") ?? ["npx", "--no-install", "astro", "check"];

const raport = [];

for (const root of roots) {
  const zmienione = [
    ...(git(root, ["diff", "--name-only", "HEAD"]) ?? "").split("\n"),
    ...(git(root, ["ls-files", "-o", "--exclude-standard"]) ?? "").split("\n"),
  ]
    .map((f) => f.trim())
    .filter(Boolean);

  // Tura bez zmian (czyste pytanie i odpowiedź) nie uruchamia żadnego sprawdzenia.
  if (zmienione.length === 0) continue;

  const doLintu = [...new Set(zmienione)].filter(
    (f) => OBSLUGIWANE.has(path.extname(f).toLowerCase()) && existsSync(path.join(root, f)),
  );

  if (doLintu.length > 0) {
    const r = uruchom([...CMD_LINT, ...doLintu], root);
    if (!r.ok) raport.push(`ESLint zgłasza błędy w zmienionych plikach (${root}):\n${r.wyjscie}`);
  }

  // CAŁY pakiet jednostkowy, nie testy powiązane. Pomiar: 6 s, czyli poniżej progu
  // 30 s z referencji. Przy tej cenie całość jest lepsza niż `vitest related`, bo łapie
  // też czerwony test w module, który ta tura tylko zaimportowała.
  const t = uruchom(CMD_TEST, root);
  if (!t.ok) raport.push(`Testy jednostkowe padają (${root}):\n${t.wyjscie}`);

  // `astro check` sam robi `astro sync`, więc nie wymaga osobnego kroku generowania
  // typów — inaczej niż samo `tsc --noEmit`, które wywraca się na modułach `astro:*`.
  const ty = uruchom(CMD_TYPY, root);
  if (!ty.ok) raport.push(`Typy nie przechodzą (${root}):\n${ty.wyjscie}`);
}

if (raport.length === 0) process.exit(0);

process.stderr.write(`${raport.join("\n")}\n`);
process.exit(2);
