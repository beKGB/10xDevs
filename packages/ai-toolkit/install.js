#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const pkg = require("./package.json");

const PACKAGE_NAME = pkg.name;
const PACKAGE_VERSION = pkg.version;
const BEGIN = `<!-- BEGIN ${PACKAGE_NAME} -->`;
const END = `<!-- END ${PACKAGE_NAME} -->`;
const MANIFEST = ".ai-toolkit-manifest.json";

function findProjectRoot() {
  if (process.env.PROJECT_ROOT) return process.env.PROJECT_ROOT;

  let dir = __dirname;
  while (dir !== path.dirname(dir)) {
    if (path.basename(dir) === "node_modules") return path.dirname(dir);
    dir = path.dirname(dir);
  }
  return process.cwd();
}

// `npm install` uruchomione W SAMYM pakiecie (praca nad toolkitem, nie konsumpcja)
// nie ma nad soba katalogu node_modules, wiec findProjectRoot zwraca cwd — czyli ten
// pakiet. Bez tej bramki postinstall zasialby `.claude/skills/` wewnatrz zrodla
// toolkitu i kazdy kolejny `npm install` dokladalby smieci do repozytorium.
function isSelfInstall(projectRoot) {
  return path.resolve(projectRoot) === path.resolve(__dirname);
}

function copyDir(source, target, installedFiles, root) {
  fs.mkdirSync(target, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const src = path.join(source, entry.name);
    const dst = path.join(target, entry.name);
    if (entry.isDirectory()) {
      copyDir(src, dst, installedFiles, root);
    } else {
      fs.copyFileSync(src, dst);
      // Manifest laduje w repozytorium konsumenta i moze zostac zacommitowany, wiec
      // sciezki zapisujemy z ukosnikami POSIX. Zapisane na Windowsie `\` czytane
      // na Linuksie daja nazwe pliku z backslashem i deinstalacja nic nie usuwa.
      installedFiles.push(path.relative(root, dst).split(path.sep).join("/"));
    }
  }
}

function installSkills(projectRoot, installedFiles) {
  const source = path.join(__dirname, "skills");
  if (!fs.existsSync(source)) return;

  const targetRoot = path.join(projectRoot, ".claude", "skills");
  fs.mkdirSync(targetRoot, { recursive: true });

  for (const skill of fs.readdirSync(source, { withFileTypes: true })) {
    if (!skill.isDirectory()) continue;
    const target = path.join(targetRoot, skill.name);
    fs.rmSync(target, { recursive: true, force: true });
    copyDir(path.join(source, skill.name), target, installedFiles, projectRoot);
  }
}

function applyRulesBlock(existing, teamRules) {
  const block = `${BEGIN}\n${teamRules.trim()}\n${END}`;
  const start = existing.indexOf(BEGIN);
  const end = existing.indexOf(END);

  if (start !== -1 && end !== -1 && end > start) {
    return existing.slice(0, start) + block + existing.slice(end + END.length);
  }

  if (start !== -1 || end !== -1) {
    // A single marker means someone edited the managed block by hand. Appending
    // a second block would duplicate rules, so leave the file for a human.
    throw new Error(`CLAUDE.md has an unpaired ${PACKAGE_NAME} marker; fix it and reinstall`);
  }

  if (!existing.trim()) return block + "\n";
  return existing.trimEnd() + "\n\n" + block + "\n";
}

function installRules(projectRoot, installedFiles) {
  const rulesFile = path.join(__dirname, "rules", "CLAUDE.md");
  if (!fs.existsSync(rulesFile)) return;

  const target = path.join(projectRoot, "CLAUDE.md");
  const existing = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
  const teamRules = fs.readFileSync(rulesFile, "utf8");
  fs.writeFileSync(target, applyRulesBlock(existing, teamRules));
  installedFiles.push("CLAUDE.md");
}

function writeManifest(projectRoot, installedFiles) {
  const manifestDir = path.join(projectRoot, ".claude");
  fs.mkdirSync(manifestDir, { recursive: true });
  fs.writeFileSync(
    path.join(manifestDir, MANIFEST),
    JSON.stringify(
      {
        package: PACKAGE_NAME,
        version: PACKAGE_VERSION,
        installedAt: new Date().toISOString(),
        files: installedFiles,
      },
      null,
      2,
    ) + "\n",
  );
}

function main() {
  const projectRoot = findProjectRoot();

  if (isSelfInstall(projectRoot)) {
    console.log(`${PACKAGE_NAME}: uruchomiony we wlasnym katalogu — nic nie instaluje`);
    return;
  }

  const installedFiles = [];

  installSkills(projectRoot, installedFiles);
  installRules(projectRoot, installedFiles);
  writeManifest(projectRoot, installedFiles);

  console.log(`${PACKAGE_NAME}: installed ${installedFiles.length} file(s)`);
}

try {
  main();
} catch (error) {
  console.warn(`${PACKAGE_NAME}: postinstall warning: ${error.message}`);
}
