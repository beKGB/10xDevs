const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");

const PAKIET = path.join(__dirname, "..");
const { name: NAZWA, version: WERSJA } = require(path.join(PAKIET, "package.json"));
const BEGIN = `<!-- BEGIN ${NAZWA} -->`;
const END = `<!-- END ${NAZWA} -->`;

function nowyProjekt() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "ai-toolkit-test-"));
}

/** Zwraca stdout + stderr razem: instalator ostrzega przez `console.warn`, więc test
 *  sprawdzający ostrzeżenie musi widzieć oba strumienie. Kod wyjścia też sprawdzamy —
 *  postinstall, który wywraca `npm install`, jest defektem sam w sobie. */
function uruchom(skrypt, projectRoot) {
  const wynik = spawnSync(process.execPath, [path.join(PAKIET, skrypt)], {
    env: { ...process.env, PROJECT_ROOT: projectRoot },
    encoding: "utf8",
  });

  assert.equal(wynik.status, 0, `${skrypt} zakończył się kodem ${String(wynik.status)}`);
  return `${wynik.stdout}${wynik.stderr}`;
}

function claudeMd(projectRoot) {
  return fs.readFileSync(path.join(projectRoot, "CLAUDE.md"), "utf8");
}

function ileRazy(tekst, igla) {
  return tekst.split(igla).length - 1;
}

test("instalacja kopiuje skill i zapisuje manifest z wersją z package.json", () => {
  const projekt = nowyProjekt();
  uruchom("install.js", projekt);

  const skill = path.join(projekt, ".claude", "skills", "code-review", "SKILL.md");
  assert.ok(fs.existsSync(skill), "SKILL.md nie trafił do .claude/skills/code-review/");
  assert.match(fs.readFileSync(skill, "utf8"), /^---\nname: code-review\n/);

  const manifest = JSON.parse(
    fs.readFileSync(path.join(projekt, ".claude", ".ai-toolkit-manifest.json"), "utf8"),
  );
  assert.equal(manifest.package, NAZWA);
  // Wersja ma pochodzić z package.json, nie być wpisana na sztywno w instalatorze.
  assert.equal(manifest.version, WERSJA);
  assert.ok(manifest.files.includes("CLAUDE.md"));

  // Manifest moze zostac zacommitowany u konsumenta i odczytany na innym systemie.
  // Separator Windows w zapisanej sciezce sprawilby, ze deinstalacja nic nie usuwa.
  assert.ok(
    manifest.files.includes(".claude/skills/code-review/SKILL.md"),
    `ścieżki w manifeście nie są w formie POSIX: ${JSON.stringify(manifest.files)}`,
  );
  for (const sciezka of manifest.files) {
    assert.doesNotMatch(sciezka, /\\/, `ścieżka ${sciezka} zawiera separator Windows`);
  }
});

test("reguły lądują w CLAUDE.md między znacznikami, nie zjadając istniejącej treści", () => {
  const projekt = nowyProjekt();
  fs.writeFileSync(path.join(projekt, "CLAUDE.md"), "# Mój projekt\n\nWłasne reguły.\n");

  uruchom("install.js", projekt);
  const tresc = claudeMd(projekt);

  assert.match(tresc, /# Mój projekt/);
  assert.match(tresc, /Własne reguły\./);
  assert.equal(ileRazy(tresc, BEGIN), 1);
  assert.equal(ileRazy(tresc, END), 1);
});

test("druga instalacja aktualizuje blok, zamiast dokładać kolejny", () => {
  const projekt = nowyProjekt();
  uruchom("install.js", projekt);
  const poPierwszej = claudeMd(projekt);

  const wyjscie = uruchom("install.js", projekt);
  const poDrugiej = claudeMd(projekt);

  // Samo "plik się nie zmienił" to za slaba asercja: spelnia ja rowniez instalacja,
  // ktora sie wywrocila i nic nie zrobila. Dlatego osobno sprawdzamy, ze drugi
  // przebieg faktycznie przeszedl sciezka aktualizacji, a nie gałęzią ostrzeżenia.
  assert.doesNotMatch(wyjscie, /postinstall warning/, "druga instalacja ostrzegła zamiast zaktualizować");
  assert.match(wyjscie, /installed \d+ file\(s\)/);
  assert.equal(ileRazy(poDrugiej, BEGIN), 1);
  assert.equal(poDrugiej, poPierwszej, "idempotentna instalacja zmieniła plik");
});

test("ręczna edycja zarządzanego bloku jest nadpisywana, tekst wokół zostaje", () => {
  const projekt = nowyProjekt();
  fs.writeFileSync(path.join(projekt, "CLAUDE.md"), "PRZED\n");
  uruchom("install.js", projekt);

  const zepsuty = claudeMd(projekt).replace(/Reguly pracy/, "DOPISANE RECZNIE") + "\nPO\n";
  fs.writeFileSync(path.join(projekt, "CLAUDE.md"), zepsuty);

  uruchom("install.js", projekt);
  const tresc = claudeMd(projekt);

  assert.doesNotMatch(tresc, /DOPISANE RECZNIE/, "ręczna zmiana w bloku przetrwała reinstalację");
  assert.match(tresc, /PRZED/);
  assert.match(tresc, /PO/);
  assert.equal(ileRazy(tresc, BEGIN), 1);
});

test("niesparowany znacznik zatrzymuje instalację reguł zamiast dokładać drugi blok", () => {
  const projekt = nowyProjekt();
  fs.writeFileSync(path.join(projekt, "CLAUDE.md"), `${BEGIN}\nurwane\n`);

  // Instalator celowo nie wywraca calego `npm install` — ostrzega i konczy sie zerem.
  const wyjscie = uruchom("install.js", projekt);

  assert.match(wyjscie, /postinstall warning/);
  assert.equal(ileRazy(claudeMd(projekt), BEGIN), 1);
  assert.doesNotMatch(claudeMd(projekt), /Reguly pracy/);
});

test("deinstalacja usuwa pliki, blok i manifest, a resztę CLAUDE.md zostawia", () => {
  const projekt = nowyProjekt();
  fs.writeFileSync(path.join(projekt, "CLAUDE.md"), "# Zostaje\n");
  uruchom("install.js", projekt);
  uruchom("uninstall.js", projekt);

  assert.ok(!fs.existsSync(path.join(projekt, ".claude", "skills", "code-review")));
  assert.ok(!fs.existsSync(path.join(projekt, ".claude", ".ai-toolkit-manifest.json")));

  const tresc = claudeMd(projekt);
  assert.match(tresc, /# Zostaje/);
  assert.equal(ileRazy(tresc, BEGIN), 0);
  assert.equal(ileRazy(tresc, END), 0);
});

test("deinstalacja bez manifestu nie wywraca się", () => {
  const projekt = nowyProjekt();
  const wyjscie = uruchom("uninstall.js", projekt);
  assert.match(wyjscie, /nothing to uninstall/);
});

test("frontmatter skilla zgadza się z nazwą katalogu — tego pilnuje też CI", () => {
  const katalogi = fs
    .readdirSync(path.join(PAKIET, "skills"), { withFileTypes: true })
    .filter((wpis) => wpis.isDirectory())
    .map((wpis) => wpis.name);

  assert.ok(katalogi.length > 0, "pakiet nie zawiera ani jednego skilla");

  for (const katalog of katalogi) {
    const tresc = fs.readFileSync(path.join(PAKIET, "skills", katalog, "SKILL.md"), "utf8");
    const nazwa = /^---\n(?:.*\n)*?name:\s*(\S+)\s*$/m.exec(tresc);
    const opis = /^description:\s*\S/m.exec(tresc);

    assert.ok(nazwa, `${katalog}/SKILL.md nie ma pola name we frontmatterze`);
    assert.equal(nazwa[1], katalog, `name we frontmatterze nie zgadza się z katalogiem`);
    assert.ok(opis, `${katalog}/SKILL.md nie ma pola description`);
  }
});
