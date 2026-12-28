import assert from "node:assert/strict";
import { test } from "node:test";

import reviewPromptDomyslny, { reviewPrompt } from "../prompts/review";
import { buildReviewPrompt } from "../src/prompts";

test("eksport domyślny i nazwany to ta sama funkcja", () => {
  // promptfoo 0.128 ładuje z pliku .ts wyłącznie eksport domyślny — `file://…:nazwa`
  // kończy się "promptFunction is not a function". Oba eksporty muszą zostać.
  assert.equal(reviewPromptDomyslny, reviewPrompt);
});

test("prompt ewaluacji jest DOKŁADNIE produkcyjnym promptem użytkownika", async () => {
  // Sedno całej tej ewaluacji: żadnego dopisku, żadnej instrukcji o JSON-ie,
  // żadnej zmiany kolejności. Bajt w bajt to, co dostaje produkcja.
  const vars = { title: "tytul", body: "opis", diff: "+ x" };
  assert.equal(await reviewPrompt({ vars }), buildReviewPrompt(vars));
});

test("prompt NIE zawiera instrukcji o formacie odpowiedzi", async () => {
  // Regresja, przed którą to chroni: dawniej doklejano tu akapit proszący o JSON,
  // bo ewaluacje pytały surowe modele. Produkcja wymusza kształt schematem i takiego
  // akapitu nie wysyła — jego powrót rozjechałby ewaluację z produkcją po cichu.
  const tresc = await reviewPrompt({ vars: { diff: "+ x" } });
  assert.doesNotMatch(tresc, /JSON/iu);
});

test("diff z ewaluacji trafia do promptu w znacznikach", async () => {
  const tresc = await reviewPrompt({ vars: { diff: "- stare\n+ nowe" } });
  assert.match(tresc, /<pr-diff>\n- stare\n\+ nowe\n<\/pr-diff>/);
});

test("brak zmiennych nie wywraca funkcji — puste pola dostają zastępnik", async () => {
  const tresc = await reviewPrompt({ vars: {} });
  assert.match(tresc, /<pr-title>\n\(brak\)\n<\/pr-title>/);
});
