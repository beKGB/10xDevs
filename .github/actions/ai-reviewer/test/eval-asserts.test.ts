import assert from "node:assert/strict";
import { test } from "node:test";

import { sprawdzKontrakt } from "../asserts/kontrakt";
import { sprawdzPodsumowanie } from "../asserts/podsumowanie";

function recenzja(nadpisz: Record<string, unknown> = {}): string {
  return JSON.stringify({
    implementationCorrectness: 7,
    idiomaticity: 8,
    complexity: 6,
    testRiskCoverage: 5,
    documentation: 7,
    securitySafety: 9,
    verdict: "pass",
    summary: "Zmiana jest poprawna, testy pokrywają ryzykowne ścieżki.",
    ...nadpisz,
  });
}

test("poprawna recenzja spełnia kontrakt", () => {
  assert.equal(sprawdzKontrakt(recenzja()).pass, true);
});

test("ocena powyżej dziesięciu jest odrzucana", () => {
  // To jest powód istnienia tej asercji. Schemat tego NIE złapie: Anthropic odrzuca
  // `minimum`/`maximum` na typach całkowitych, więc pole jest zwykłym `z.number()`.
  const wynik = sprawdzKontrakt(recenzja({ securitySafety: 42 }));
  assert.equal(wynik.pass, false);
  assert.match(wynik.reason, /securitySafety=42/);
});

test("ocena zero jest odrzucana", () => {
  assert.equal(sprawdzKontrakt(recenzja({ complexity: 0 })).pass, false);
});

test("ocena ułamkowa jest odrzucana", () => {
  assert.equal(sprawdzKontrakt(recenzja({ idiomaticity: 7.5 })).pass, false);
});

test("brak pola kontraktu jest odrzucany z nazwą pola", () => {
  const wynik = sprawdzKontrakt(recenzja({ verdict: undefined }));
  assert.equal(wynik.pass, false);
  assert.match(wynik.reason, /verdict/);
});

test("wynik, ktory nie jest JSON-em, jest odrzucany bez rzucania wyjatku", () => {
  assert.equal(sprawdzKontrakt("to nie jest json").pass, false);
});

test("podsumowanie z trescia przechodzi", () => {
  assert.equal(sprawdzPodsumowanie(recenzja()).pass, true);
});

test("podsumowanie symboliczne jest odrzucane", () => {
  // Zdarzenie zmierzone na produkcji: `pass`, ktorego calym podsumowaniem bylo `...`,
  // zazielenil bramke w CI bez niczego za soba.
  assert.equal(sprawdzPodsumowanie(recenzja({ summary: "..." })).pass, false);
});

test("puste podsumowanie jest odrzucane", () => {
  assert.equal(sprawdzPodsumowanie(recenzja({ summary: "" })).pass, false);
});
