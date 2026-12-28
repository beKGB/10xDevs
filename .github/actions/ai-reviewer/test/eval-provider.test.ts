import assert from "node:assert/strict";
import { test } from "node:test";

import ProdukcyjnyRecenzent from "../providers/review";
import { MODELE_RECENZENTA } from "../src/agent";

test("provider bez `config.model` wywraca sie od razu", () => {
  // Bez tego kazdy wiersz tabeli cicho uzylby DEFAULT_MODEL i porownanie modeli
  // przestaloby cokolwiek porownywac — wszystkie kolumny mierzylyby to samo.
  assert.throws(() => new ProdukcyjnyRecenzent({}), /config\.model/);
  assert.throws(() => new ProdukcyjnyRecenzent({ config: {} }), /config\.model/);
});

test("identyfikator providera niesie mierzony model", () => {
  // promptfoo rozroznia wiersze po `id()`. Gdyby wszystkie zwracaly to samo,
  // wyniki roznych modeli nakladałyby sie na siebie w raporcie.
  const a = new ProdukcyjnyRecenzent({ config: { model: "a:free" } });
  const b = new ProdukcyjnyRecenzent({ config: { model: "b:free" } });

  assert.notEqual(a.id(), b.id());
  assert.match(a.id(), /a:free/);
});

test("brak klucza API jest bledem wiersza, a nie wyjatkiem", async () => {
  const poprzedni = process.env.OPENROUTER_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  try {
    const provider = new ProdukcyjnyRecenzent({ config: { model: "x:free" } });
    const wynik = await provider.callApi("prompt");
    assert.match(wynik.error ?? "", /OPENROUTER_API_KEY/);
    assert.equal(wynik.output, undefined);
  } finally {
    if (poprzedni !== undefined) process.env.OPENROUTER_API_KEY = poprzedni;
  }
});

test("ewaluacje mierza modele, ktore produkcja faktycznie moze uzyc", async () => {
  // Bramka przeciw cichemu rozjazdowi: gdyby ktos dopisal model do lancucha
  // produkcyjnego i zapomnial o ewaluacjach, ten test to pokaze.
  const { readFileSync } = await import("node:fs");
  const config = readFileSync(new URL("../promptfooconfig.yaml", import.meta.url), "utf8");

  for (const model of MODELE_RECENZENTA) {
    assert.ok(config.includes(model), `model ${model} z lancucha produkcyjnego nie jest mierzony w ewaluacjach`);
  }
});
