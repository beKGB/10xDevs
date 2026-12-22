import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { DEFAULT_MODEL } from "../src/agent";

const katalog = fileURLToPath(new URL("..", import.meta.url));

function plik(nazwa: string): string {
  return readFileSync(`${katalog}${nazwa}`, "utf8");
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
  const config = plik("promptfooconfig.yaml");
  const modele = [...config.matchAll(/^\s*(?:-\s*id:|provider:)\s*openrouter:(\S+)/gm)].map(
    (m) => m[1],
  );

  assert.ok(modele.length >= 4, `spodziewane 3 modele + sędzia, znaleziono ${modele.length}`);
  for (const model of modele) {
    assert.ok(model?.endsWith(":free"), `${String(model)} nie jest wariantem :free`);
  }
});

test("produkcyjny model recenzenta jest wśród ocenianych w ewaluacji", () => {
  // Ewaluacja, która nie mierzy modelu używanego na produkcji, mierzy cudzy problem.
  assert.ok(
    plik("promptfooconfig.yaml").includes(`openrouter:${DEFAULT_MODEL}`),
    `promptfooconfig.yaml nie ocenia produkcyjnego modelu ${DEFAULT_MODEL}`,
  );
});
