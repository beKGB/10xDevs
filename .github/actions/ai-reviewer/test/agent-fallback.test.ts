// Testy łańcucha zapasowego. Wymuszone przez dwie awarie z 2026-12-23, obie na
// darmowym modelu i obie kończące przebieg czerwonym checkiem bez recenzji.
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_MODEL,
  MODELE_RECENZENTA,
  PustaRecenzjaError,
  czyProbowacDalej,
  lancuchModeli,
} from "../src/agent";

/** Dosłowne treści błędów zaobserwowane na PR #2 — nie parafrazy. */
const DLAWIENIE =
  "Failed after 3 attempts. Last error: AI_APICallError: [Decart] z-ai/glm-5.3:free " +
  "is temporarily rate-limited upstream. Please retry shortly, or add your own provider key";
const ZLY_JSON = "No object generated: could not parse the response.";

test("model domyślny stoi na czele łańcucha", () => {
  assert.equal(MODELE_RECENZENTA[0], DEFAULT_MODEL);
});

test("każdy model w łańcuchu jest wariantem :free", () => {
  // Wymóg użytkownika: recenzent ma nie kosztować. Model bez sufiksu wszedłby tu
  // niezauważony, bo działa tak samo — tylko płatnie.
  for (const model of MODELE_RECENZENTA) {
    assert.ok(model.endsWith(":free"), `${model} nie jest wariantem :free`);
  }
});

test("łańcuch nie powtarza modeli", () => {
  assert.equal(new Set(MODELE_RECENZENTA).size, MODELE_RECENZENTA.length);
});

test("żądany model idzie pierwszy i nie powtarza się dalej", () => {
  const lancuch = lancuchModeli("nvidia/nemotron-3.5-super-vl:free");

  assert.equal(lancuch[0], "nvidia/nemotron-3.5-super-vl:free");
  assert.equal(new Set(lancuch).size, lancuch.length);
  assert.equal(lancuch.length, MODELE_RECENZENTA.length);
});

test("model spoza listy domyślnej też dostaje zapas za sobą", () => {
  const lancuch = lancuchModeli("jakis/inny-model");

  assert.equal(lancuch[0], "jakis/inny-model");
  assert.equal(lancuch.length, MODELE_RECENZENTA.length + 1);
});

test("dławienie u dostawcy kwalifikuje się do zejścia niżej", () => {
  assert.equal(czyProbowacDalej(new Error(DLAWIENIE)), true);
});

test("brak poprawnego JSON-a też kwalifikuje się do zejścia niżej", () => {
  assert.equal(czyProbowacDalej(new Error(ZLY_JSON)), true);
});

test("awarie serwera i przekroczony czas kwalifikują się do zejścia niżej", () => {
  assert.equal(czyProbowacDalej(new Error("Provider returned 503 Service Unavailable")), true);
  assert.equal(czyProbowacDalej(new Error("request timeout after 60s")), true);
  assert.equal(czyProbowacDalej(new Error("status 429")), true);
});

test("zły klucz kończy przebieg od razu, bez schodzenia łańcuchem", () => {
  // Kolejny model zawiedzie dokładnie tak samo, tylko trzy razy wolniej — a czerwony
  // check po trzech próbach wskazuje na „modele padły" zamiast na „sekret jest zły".
  assert.equal(czyProbowacDalej(new Error("401 Unauthorized: invalid api key")), false);
  assert.equal(czyProbowacDalej(new Error("403 Forbidden: No auth credentials found")), false);
});

test("błąd nierozpoznany nie uruchamia łańcucha", () => {
  // Domyślna odpowiedź brzmi „nie": nieznana awaria powtórzona trzy razy to trzy razy
  // ten sam nieznany problem i trzykrotnie dłuższe czekanie na tę samą diagnozę.
  assert.equal(czyProbowacDalej(new Error("TypeError: x is not a function")), false);
  assert.equal(czyProbowacDalej("cos zupelnie innego"), false);
});

test("pusta recenzja uruchamia łańcuch, tak samo jak awaria dostawcy", () => {
  // Model oddał poprawny JSON, więc nie ma żadnego komunikatu błędu do dopasowania —
  // decyzja musi iść po klasie wyjątku, nie po treści napisu.
  assert.equal(czyProbowacDalej(new PustaRecenzjaError("z-ai/glm-5.3:free")), true);
});

test("błąd pustej recenzji mówi, który model zawiódł", () => {
  const blad = new PustaRecenzjaError("nvidia/nemotron-3.5-super-vl:free");

  assert.match(blad.message, /nemotron/);
  assert.equal(blad.model, "nvidia/nemotron-3.5-super-vl:free");
});
