import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { DEFAULT_MODEL } from "../src/agent";

const katalog = fileURLToPath(new URL("..", import.meta.url));

function plik(nazwa: string): string {
  return readFileSync(`${katalog}${nazwa}`, "utf8");
}

/** Wiersze `klucz: wartosc` z konfiguracji ewaluacji, po przycieciu wciecia.
 *  Parsowanie po liniach, a nie regexem w szablonie — identyfikatory modeli niosa
 *  kropki, ukosniki i myslniki, a budowanie z nich wyrazenia regularnego juz raz
 *  rozpadlo sie na warstwach escapowania. */
function wartosciKlucza(klucz: string): string[] {
  return plik("promptfooconfig.yaml")
    .split("\n")
    .map((wiersz) => wiersz.trim())
    .filter((wiersz) => wiersz.startsWith(`${klucz}:`))
    .map((wiersz) => wiersz.slice(klucz.length + 1).trim());
}

/** Modele przechodzace przez wlasny provider — te sa MIERZONE. */
function modeleMierzone(): string[] {
  return wartosciKlucza("model");
}

/** Modele wolane przez wbudowany provider promptfoo — dzis wylacznie sedzia rubryki. */
function modeleSedziow(): string[] {
  return wartosciKlucza("provider")
    .filter((wartosc) => wartosc.startsWith("openrouter:"))
    .map((wartosc) => wartosc.slice("openrouter:".length));
}

test("domyślny model w action.yml zgadza się z DEFAULT_MODEL", () => {
  // Dwa miejsca, jedna wartość: composite action ustawia `REVIEW_MODEL`, a agent
  // używa DEFAULT_MODEL, gdy zmiennej nie ma. Rozjazd dawałby inny model w CI
  // niż lokalnie — i nikt by tego nie zauważył, bo oba by działały.
  // Zawężamy do bloku wejścia `model:` — `pr-body` też ma `default:` i stoi wyżej.
  const blokModelu = plik("action.yml").split(/^ {2}model:$/m)[1];
  assert.ok(blokModelu, "action.yml nie ma wejścia `model`");

  const dopasowanie = /^\s*default:\s*(\S+)\s*$/m.exec(blokModelu);
  assert.ok(dopasowanie, "wejście `model` w action.yml nie ma wiersza `default:`");
  assert.equal(dopasowanie[1], DEFAULT_MODEL);
});

test("konfiguracja ewaluacji używa wyłącznie modeli :free", () => {
  // Wybór użytkownika z 2026-12-22. Dopisanie płatnego modelu do porównania jest
  // decyzją, nie przypadkiem — ten test wymusza, żeby była świadoma.
  //
  // Dwa kształty naraz, bo od 2026-12-28 mierzone modele jadą przez własny provider
  // (`config.model: <id>`), a sędzia `llm-rubric` nadal przez wbudowany provider
  // promptfoo (`provider: openrouter:<id>`). Oba muszą być darmowe.
  const modele = [...modeleMierzone(), ...modeleSedziow()];

  assert.ok(modele.length >= 4, `spodziewane 3 modele + sędzia, znaleziono ${modele.length}`);
  for (const model of modele) {
    assert.ok(model.endsWith(":free"), `${model} nie jest wariantem :free`);
  }
});

test("produkcyjny model recenzenta jest wśród ocenianych w ewaluacji", () => {
  // Ewaluacja, która nie mierzy modelu używanego na produkcji, mierzy cudzy problem.
  assert.ok(
    modeleMierzone().includes(DEFAULT_MODEL),
    `promptfooconfig.yaml nie ocenia produkcyjnego modelu ${DEFAULT_MODEL}`,
  );
});

test("sędzia llm-rubric nie jest żadnym z ocenianych modeli", () => {
  // Inaczej jeden wiersz tabeli oceniałby sam siebie. Wyszło to przy przejściu
  // ewaluacji na ścieżkę produkcyjną: `intellect-4` był sędzią, a stał się jednym
  // z mierzonych, bo należy do produkcyjnego łańcucha.
  const mierzone = modeleMierzone();

  for (const sedzia of modeleSedziow()) {
    assert.ok(!mierzone.includes(sedzia), `sędzia ${sedzia} jest jednocześnie modelem ocenianym`);
  }
});
