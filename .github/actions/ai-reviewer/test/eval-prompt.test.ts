import assert from "node:assert/strict";
import { test } from "node:test";

import reviewPromptDomyslny, { INSTRUKCJA_JSON, reviewPrompt } from "../prompts/review";
import { SYSTEM_PROMPT } from "../src/prompts";

test("eksport domyślny i nazwany to ta sama funkcja", () => {
  // promptfoo 0.128 ładuje z pliku .ts wyłącznie eksport domyślny — `file://…:nazwa`
  // kończy się "promptFunction is not a function". Oba eksporty muszą zostać.
  assert.equal(reviewPromptDomyslny, reviewPrompt);
});

test("prompt ewaluacji niesie dokładnie ten sam prompt systemowy co produkcja", async () => {
  const wiadomosci = await reviewPrompt({ vars: { diff: "+ x" } });

  assert.equal(wiadomosci[0]?.role, "system");
  assert.ok(wiadomosci[0]?.content.startsWith(SYSTEM_PROMPT));
});

test("instrukcja o JSON-ie wymienia wszystkie pola kontraktu", () => {
  for (const pole of [
    "implementationCorrectness",
    "idiomaticity",
    "complexity",
    "testRiskCoverage",
    "documentation",
    "securitySafety",
    "verdict",
    "summary",
  ]) {
    assert.match(INSTRUKCJA_JSON, new RegExp(pole));
  }
});

test("diff z ewaluacji trafia do wiadomości użytkownika, w znacznikach", async () => {
  const wiadomosci = await reviewPrompt({ vars: { diff: "- stare\n+ nowe" } });

  assert.equal(wiadomosci[1]?.role, "user");
  assert.match(wiadomosci[1]?.content ?? "", /<pr-diff>\n- stare\n\+ nowe\n<\/pr-diff>/);
});

test("brak zmiennych nie wywraca funkcji — puste pola dostają zastępnik", async () => {
  const wiadomosci = await reviewPrompt({ vars: {} });

  assert.match(wiadomosci[1]?.content ?? "", /<pr-title>\n\(brak\)\n<\/pr-title>/);
});
