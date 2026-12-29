// @vitest-environment node
/**
 * Dowód, że hooki agenta działają — uruchamiany przez runner tego repozytorium.
 *
 * PO CO TO JEST PLIKIEM TESTOWYM, A NIE JEDNORAZOWYM SPRAWDZENIEM W TERMINALU.
 * Hooki się zmieniają. Dowód, którego nikt nie może powtórzyć, przestaje cokolwiek
 * znaczyć po pierwszej edycji skryptu. Ten plik woła PRAWDZIWE skrypty hooków
 * prawdziwymi payloadami i sprawdza kod wyjścia oraz kanał, którym idzie komunikat.
 *
 * CO JEST PODSTAWIONE, A CO PRAWDZIWE. Prawdziwe są: skrypty hooków, git, system
 * plików i jednorazowe repozytorium w katalogu tymczasowym. Podstawiony jest wyłącznie
 * linter/typechecker — przez `HOOK_LINT_CMD` i resztę zmiennych seamu. Powód jest
 * praktyczny: prawdziwy ESLint na tej maszynie idzie ~5 s na plik, a w jednorazowym
 * repozytorium w ogóle go nie ma. Testujemy logikę skryptu, nie cudzy linter.
 *
 * Testy nigdy nie dotykają drzewa dewelopera — każdy zakłada własne repozytorium w tmp.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";

const KORZEN = path.resolve(import.meta.dirname, "..", "..");
const HOOK_EDYCJI = path.join(KORZEN, ".claude", "hooks", "lint-edited-file.mjs");
const HOOK_TURY = path.join(KORZEN, ".claude", "hooks", "end-of-turn.mjs");

/** Atrapa lintera: czerwona, gdy plik zawiera ten znacznik. */
const ZNACZNIK_BLEDU = "ZEPSUTY_LINT";

let tmp: string;
let repo: string;
let obcyRepo: string;
let atrapaLintera: string;
let atrapaZielona: string;
let atrapaCzerwona: string;

function git(kat: string, ...args: string[]): void {
  execFileSync("git", ["-C", kat, ...args], { stdio: "pipe" });
}

function zalozRepo(gdzie: string): void {
  mkdirSync(gdzie, { recursive: true });
  git(gdzie, "init", "-q");
  git(gdzie, "config", "user.email", "test@smoke.test");
  git(gdzie, "config", "user.name", "Test");
  writeFileSync(path.join(gdzie, "README.md"), "# tmp\n", "utf8");
  git(gdzie, "add", "-A");
  git(gdzie, "commit", "-qm", "init");
}

interface Wynik {
  status: number;
  stdout: string;
  stderr: string;
}

/** `spawnSync` deklaruje `stdout`/`stderr` jako `string`, ale przy nieudanym starcie
 *  procesu oddaje `null`. Typy o tym nie mówią, więc zabezpieczenie idzie przez funkcję
 *  z jawnie szerszym typem parametru — inaczej `??` wygląda dla lintera na zbędne. */
function tekst(wartosc: string | null | undefined): string {
  return wartosc ?? "";
}

function odpal(skrypt: string, payload: unknown, env: Record<string, string> = {}): Wynik {
  const r = spawnSync("node", [skrypt], {
    input: typeof payload === "string" ? payload : JSON.stringify(payload),
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  return { status: r.status ?? -1, stdout: tekst(r.stdout), stderr: tekst(r.stderr) };
}

beforeAll(() => {
  tmp = mkdtempSync(path.join(os.tmpdir(), "hooki-"));
  repo = path.join(tmp, "repo");
  obcyRepo = path.join(tmp, "obcy");
  zalozRepo(repo);
  zalozRepo(obcyRepo);

  atrapaLintera = path.join(tmp, "linter.mjs");
  writeFileSync(
    atrapaLintera,
    [
      // Atrapa wypisuje NAZWĘ pliku, tak jak prawdziwy linter — bez tego nie dałoby się
      // sprawdzić, czy komunikat hooka nazywa winowajcę, a to jest jego główna wartość
      // dla agenta.
      "import { readFileSync } from 'node:fs';",
      "let zle = false;",
      "for (const f of process.argv.slice(2)) {",
      "  try {",
      "    if (readFileSync(f, 'utf8').includes('" + ZNACZNIK_BLEDU + "')) {",
      "      zle = true;",
      "      console.log(f + ': znaleziono " + ZNACZNIK_BLEDU + "');",
      "    }",
      "  } catch {}",
      "}",
      "if (zle) process.exit(1);",
    ].join("\n"),
    "utf8",
  );

  atrapaZielona = path.join(tmp, "zielona.mjs");
  writeFileSync(atrapaZielona, "process.exit(0);\n", "utf8");
  atrapaCzerwona = path.join(tmp, "czerwona.mjs");
  writeFileSync(atrapaCzerwona, "console.log('atrapa czerwona'); process.exit(1);\n", "utf8");
});

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
});

function envEdycji(): Record<string, string> {
  return { HOOK_LINT_CMD: `node ${atrapaLintera}` };
}

function envTury(extra: Record<string, string> = {}): Record<string, string> {
  return {
    HOOK_LINT_CMD: `node ${atrapaLintera}`,
    HOOK_TEST_CMD: `node ${atrapaZielona}`,
    HOOK_TYPECHECK_CMD: `node ${atrapaZielona}`,
    ...extra,
  };
}

describe("hook dla każdej edycji", () => {
  test("zepsuty plik blokuje kodem 2 i nazywa plik na stderr", () => {
    const plik = path.join(repo, "zepsuty.ts");
    writeFileSync(plik, `const x = "${ZNACZNIK_BLEDU}";\n`, "utf8");

    const w = odpal(HOOK_EDYCJI, { cwd: repo, tool_input: { file_path: plik } }, envEdycji());

    // Kod 2 to JEDYNY kod, przy którym Claude Code pokazuje agentowi stderr.
    expect(w.status).toBe(2);
    expect(w.stderr).toContain("zepsuty.ts");
    expect(w.stderr).toContain(ZNACZNIK_BLEDU);
  });

  test("czysty plik przechodzi bez blokowania", () => {
    const plik = path.join(repo, "czysty.ts");
    writeFileSync(plik, "export const ok = 1;\n", "utf8");

    const w = odpal(HOOK_EDYCJI, { cwd: repo, tool_input: { file_path: plik } }, envEdycji());

    expect(w.status).toBe(0);
    expect(w.stderr).toBe("");
  });

  test("typ pliku spoza zakresu lintera jest pomijany", () => {
    const plik = path.join(repo, "NOTATKA.md");
    writeFileSync(plik, `${ZNACZNIK_BLEDU}\n`, "utf8");

    const w = odpal(HOOK_EDYCJI, { cwd: repo, tool_input: { file_path: plik } }, envEdycji());

    expect(w.status).toBe(0);
  });

  test("nieistniejący plik nie jest błędem", () => {
    const w = odpal(
      HOOK_EDYCJI,
      { cwd: repo, tool_input: { file_path: path.join(repo, "nie-ma-mnie.ts") } },
      envEdycji(),
    );
    expect(w.status).toBe(0);
  });

  test("pusty i niepoprawny payload nie wywracają hooka", () => {
    // Payload jest niezaufanym kształtem wejścia: brak pola znaczy „nie ma czego
    // sprawdzać", a nie błąd. Hook, który pada na brakującym polu, blokuje agenta
    // przy każdym zdarzeniu, którego autor nie przewidział.
    expect(odpal(HOOK_EDYCJI, {}, envEdycji()).status).toBe(0);
    expect(odpal(HOOK_EDYCJI, "to nie jest json", envEdycji()).status).toBe(0);
    expect(odpal(HOOK_EDYCJI, { cwd: repo, tool_input: {} }, envEdycji()).status).toBe(0);
  });

  test("plik z INNEGO repozytorium jest pomijany", () => {
    // Inaczej edycja w ~/.claude albo w cudzym projekcie uruchamiałaby linter tego repo.
    const plik = path.join(obcyRepo, "obcy.ts");
    writeFileSync(plik, `const x = "${ZNACZNIK_BLEDU}";\n`, "utf8");

    const w = odpal(HOOK_EDYCJI, { cwd: repo, tool_input: { file_path: plik } }, envEdycji());

    expect(w.status).toBe(0);
  });

  test("ścieżka względna rozwiązuje się względem cwd z payloadu", () => {
    const plik = path.join(repo, "wzgledny.ts");
    writeFileSync(plik, `const x = "${ZNACZNIK_BLEDU}";\n`, "utf8");

    const w = odpal(HOOK_EDYCJI, { cwd: repo, tool_input: { file_path: "wzgledny.ts" } }, envEdycji());

    expect(w.status).toBe(2);
    expect(w.stderr).toContain("wzgledny.ts");
  });

  test("plik ze SPACJĄ w nazwie jest lintowany, nie rozpada się na dwa argumenty", () => {
    // Ta sama regresja co w hooku końca tury (PR #19), ale po stronie edycji. Przy
    // `shell: true` na Windowsie Node nie cytuje argumentów sam, więc bez `dlaPowloki`
    // linter dostawałby dwie nieistniejące ścieżki i wychodził zielony.
    const plik = path.join(repo, "edytowany ze spacja.ts");
    writeFileSync(plik, `const x = "${ZNACZNIK_BLEDU}";\n`, "utf8");

    const w = odpal(HOOK_EDYCJI, { cwd: repo, tool_input: { file_path: plik } }, envEdycji());

    expect(w.status).toBe(2);
    expect(w.stderr).toContain("edytowany ze spacja.ts");
  });

  test("BRAK CICHEGO SUKCESU: niedziałający linter daje sygnał porażki, nie zielone", () => {
    // Najgroźniejszy tryb awarii hooka. `[ -x linter ] || exit 0` zamienia zepsuty
    // hook w zielony i nikt się nie dowiaduje, że bramka przestała istnieć.
    const plik = path.join(repo, "czysty.ts");
    const w = odpal(
      HOOK_EDYCJI,
      { cwd: repo, tool_input: { file_path: plik } },
      { HOOK_LINT_CMD: `node ${path.join(tmp, "nie-ma-takiego-lintera.mjs")}` },
    );

    expect(w.status).toBe(2);
  });
});

describe("hook końca tury", () => {
  // Hook końca tury czyta `git diff` i pliki nieśledzone, więc KAŻDY przypadek musi
  // startować z czystego drzewa. Bez tego pliki zostawione przez wcześniejsze testy
  // udają zmiany tej tury — pierwsza wersja tego pliku dokładnie tak się wywróciła.
  beforeEach(() => {
    git(repo, "clean", "-fdq");
    git(repo, "checkout", "--", ".");
  });

  test("plik zapisany z pominięciem hooka edycji zostaje złapany i nazwany", () => {
    // Sedno tego hooka: `cat > plik`, `sed -i` i skrypty nie wywołują zdarzenia
    // Write|Edit, więc hook edycji ich nie widzi. Lista zmian z gita widzi.
    const plik = path.join(repo, "przez-powloke.ts");
    writeFileSync(plik, `const x = "${ZNACZNIK_BLEDU}";\n`, "utf8");

    const w = odpal(HOOK_TURY, { cwd: repo, session_id: "test-sesja" }, envTury());

    expect(w.status).toBe(2);
    expect(w.stderr).toContain("przez-powloke.ts");

    rmSync(plik, { force: true });
  });

  test("plik ze SPACJĄ w nazwie jest sprawdzany, nie rozpada się na dwa argumenty", () => {
    // Regresja zgłoszona przez recenzenta AI na PR #19. Poprzednia wersja sklejała
    // polecenie z listą plików w jeden napis i dzieliła go po spacji, więc taka ścieżka
    // trafiała do lintera jako dwa nieistniejące pliki — bramka CICHO przestawała
    // sprawdzać ten plik, zamiast zgłosić błąd.
    const plik = path.join(repo, "nazwa ze spacja.ts");
    writeFileSync(plik, `const x = "${ZNACZNIK_BLEDU}";\n`, "utf8");

    const w = odpal(HOOK_TURY, { cwd: repo, session_id: "ze-spacja" }, envTury());

    expect(w.status).toBe(2);
    expect(w.stderr).toContain("nazwa ze spacja.ts");

    rmSync(plik, { force: true });
  });

  test("zabezpieczenie przed pętlą: przy ustawionej fladze przechodzi mimo błędu", () => {
    const plik = path.join(repo, "nadal-zepsuty.ts");
    writeFileSync(plik, `const x = "${ZNACZNIK_BLEDU}";\n`, "utf8");

    const w = odpal(HOOK_TURY, { cwd: repo, session_id: "test-sesja", stop_hook_active: true }, envTury());

    // Agent dostał już jedną szansę na poprawkę. Drugie zatrzymanie potrafi krążyć
    // aż do limitu harnessa; resztę łapie bramka commita.
    expect(w.status).toBe(0);

    rmSync(plik, { force: true });
  });

  test("tura bez zmian nie uruchamia żadnego sprawdzenia", () => {
    // Zdarzenie Stop leci po KAŻDEJ odpowiedzi, także po czystym pytaniu.
    const w = odpal(
      HOOK_TURY,
      { cwd: repo, session_id: "pusta" },
      envTury({ HOOK_TEST_CMD: `node ${atrapaCzerwona}` }),
    );

    // Czerwona atrapa testów nie zostałaby nawet wywołana, bo nie ma zmienionych plików.
    expect(w.status).toBe(0);
  });

  test("padające testy jednostkowe blokują turę", () => {
    const plik = path.join(repo, "cokolwiek.ts");
    writeFileSync(plik, "export const ok = 1;\n", "utf8");

    const w = odpal(
      HOOK_TURY,
      { cwd: repo, session_id: "test-sesja" },
      envTury({ HOOK_TEST_CMD: `node ${atrapaCzerwona}` }),
    );

    expect(w.status).toBe(2);
    expect(w.stderr).toContain("Testy jednostkowe padają");

    rmSync(plik, { force: true });
  });

  test("brak checkoutu gita jest zgłaszany użytkownikowi, nie przemilczany", () => {
    const pustyKatalog = path.join(tmp, "bez-gita");
    mkdirSync(pustyKatalog, { recursive: true });

    const w = odpal(HOOK_TURY, { cwd: pustyKatalog, session_id: "bez-gita" }, envTury());

    expect(w.status).toBe(0);
    expect(w.stdout).toContain("systemMessage");
  });
});
