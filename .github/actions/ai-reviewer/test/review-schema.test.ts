import assert from "node:assert/strict";
import { test } from "node:test";

import { REVIEW_JSON_SCHEMA, REVIEW_SCHEMA } from "../src/review-schema";

const POPRAWNA = {
  implementationCorrectness: 8,
  idiomaticity: 7,
  complexity: 6,
  testRiskCoverage: 4,
  documentation: 5,
  securitySafety: 9,
  verdict: "fail",
  summary: "Brakuje testu dla nowej gałęzi błędu.",
};

test("schemat przyjmuje komplet sześciu ocen, werdykt i podsumowanie", () => {
  const wynik = REVIEW_SCHEMA.parse(POPRAWNA);
  assert.equal(wynik.verdict, "fail");
  assert.equal(wynik.testRiskCoverage, 4);
});

test("werdykt spoza pass/fail jest odrzucany — bramka w CI czyta tylko to pole", () => {
  assert.throws(() => REVIEW_SCHEMA.parse({ ...POPRAWNA, verdict: "maybe" }));
});

test("brak którejkolwiek oceny jest błędem, nie wartością domyślną", () => {
  const { securitySafety: _pominiete, ...niepelna } = POPRAWNA;
  assert.throws(() => REVIEW_SCHEMA.parse(niepelna));
});

test("JSON Schema jest w draft-07 — tego oczekuje outputFormat Claude Agent SDK", () => {
  assert.equal(REVIEW_JSON_SCHEMA.$schema, "http://json-schema.org/draft-07/schema#");
});
