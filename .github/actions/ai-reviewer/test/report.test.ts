// Testy prezentacji recenzji. Wszystkie dotyczą jednej usterki z pierwszego
// prawdziwego przebiegu recenzenta (PR #1, 2026-12-23): komentarz nie mówił
// prawdy o sobie samym — model dostał 57% diffu, urwał podsumowanie w pół
// zdania, a check świecił na zielono.
import assert from "node:assert/strict";
import { test } from "node:test";

import { DIFF_MAX_CHARS, ocenPokrycieDiffu } from "../src/prompts";
import { czyPodsumowaniePuste, ocenZakonczenie, wygladaNaUrwane, zOstrzezeniami } from "../src/report";
import type { Review } from "../src/review-schema";

/** Normalny przebieg: recenzję wystawił model domyślny, łańcuch nie zszedł niżej. */
const BEZ_ZAPASOWEGO = { model: "z-ai/glm-5.3:free", pominiete: [] as const };

const RECENZJA: Review = {
  implementationCorrectness: 8,
  idiomaticity: 8,
  complexity: 8,
  testRiskCoverage: 7,
  documentation: 9,
  securitySafety: 9,
  verdict: "pass",
  summary: "Zmiana jest spójna i dobrze opisana.",
};

test("diff mieszczący się w limicie jest pokryty w całości", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(1000));

  assert.equal(pokrycie.uciety, false);
  assert.equal(pokrycie.widziane, 1000);
  assert.equal(pokrycie.calosc, 1000);
  assert.equal(pokrycie.procent, 100);
});

test("diff dokładnie na granicy limitu jeszcze nie jest ucinany", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(DIFF_MAX_CHARS));

  assert.equal(pokrycie.uciety, false);
  assert.equal(pokrycie.procent, 100);
});

test("diff ponad limit raportuje realny udział obejrzanej części", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(DIFF_MAX_CHARS * 2));

  assert.equal(pokrycie.uciety, true);
  assert.equal(pokrycie.widziane, DIFF_MAX_CHARS);
  assert.equal(pokrycie.calosc, DIFF_MAX_CHARS * 2);
  assert.equal(pokrycie.procent, 50);
});

test("pusty diff nie dzieli przez zero", () => {
  assert.equal(ocenPokrycieDiffu("").procent, 100);
});

test("podsumowanie zakończone zdaniem nie jest uznane za urwane", () => {
  assert.equal(wygladaNaUrwane("Wszystko w porządku."), false);
  assert.equal(wygladaNaUrwane("Czy na pewno?"), false);
  assert.equal(wygladaNaUrwane("Zobacz `src/review.ts`"), false);
  assert.equal(wygladaNaUrwane("**Uwaga**"), false);
});

test("podsumowanie urwane w pół zdania jest rozpoznane", () => {
  // Dosłowny kształt tekstu, który wyszedł na PR #1.
  assert.equal(wygladaNaUrwane("znalazłem sprzeczność: `1-shape.md` podaje „dzień później"), true);
  assert.equal(wygladaNaUrwane("Zmiana wygląda na"), true);
});

test("puste podsumowanie nie jest zgłaszane jako urwane", () => {
  assert.equal(wygladaNaUrwane("   "), false);
});

test("pełne pokrycie i całe zdanie zostawiają recenzję bez zmian", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(10));

  assert.equal(zOstrzezeniami(RECENZJA, { pokrycie, urwane: false, finishReason: "stop", ...BEZ_ZAPASOWEGO }), RECENZJA);
});

test("ucięty diff dokłada baner z liczbami, nie ruszając werdyktu ani ocen", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(DIFF_MAX_CHARS * 2));
  const wynik = zOstrzezeniami(RECENZJA, { pokrycie, urwane: false, finishReason: "stop", ...BEZ_ZAPASOWEGO });

  assert.match(wynik.summary, /Recenzja częściowa/);
  assert.match(wynik.summary, /50%/);
  assert.ok(wynik.summary.endsWith(RECENZJA.summary), "oryginalne podsumowanie musi zostać w całości");
  assert.equal(wynik.verdict, RECENZJA.verdict);
  assert.equal(wynik.implementationCorrectness, RECENZJA.implementationCorrectness);
});

test("urwane podsumowanie dokłada własny baner", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(10));
  const wynik = zOstrzezeniami(RECENZJA, { pokrycie, urwane: true, finishReason: "stop", ...BEZ_ZAPASOWEGO });

  assert.match(wynik.summary, /Podsumowanie urwane/);
  assert.doesNotMatch(wynik.summary, /Recenzja częściowa/);
});

test("obie usterki naraz dają oba banery", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(DIFF_MAX_CHARS * 2));
  const wynik = zOstrzezeniami(RECENZJA, { pokrycie, urwane: true, finishReason: "stop", ...BEZ_ZAPASOWEGO });

  assert.match(wynik.summary, /Recenzja częściowa/);
  assert.match(wynik.summary, /Podsumowanie urwane/);
});

test("baner nie mutuje recenzji wejściowej", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(DIFF_MAX_CHARS * 2));
  zOstrzezeniami(RECENZJA, { pokrycie, urwane: true, finishReason: "stop", ...BEZ_ZAPASOWEGO });

  assert.equal(RECENZJA.summary, "Zmiana jest spójna i dobrze opisana.");
});

test("stop jest jedynym powodem zakonczenia, który niczego nie zgłasza", () => {
  assert.deepEqual(ocenZakonczenie("stop"), { rodzaj: "ok" });
});

test("length przerywa przebieg zamiast publikować połowę recenzji", () => {
  const decyzja = ocenZakonczenie("length");

  assert.equal(decyzja.rodzaj, "przerwij");
  assert.match(decyzja.rodzaj === "przerwij" ? decyzja.powod : "", /finishReason=length/);
});

test("content-filter przerywa przebieg, nie tylko oznacza", () => {
  // Dwie uwagi recenzenta AI, obie zapisane tutaj. PR #1: pierwsza wersja
  // sprawdzała wyłącznie `length`, więc odpowiedź obcięta przez filtr przechodziła
  // w ciszy. PR #2: baner nie wystarczy, bo bramka czyta `verdict`, a nie to, czy
  // obok stoi ostrzeżenie — werdykt z obciętej odpowiedzi jest równie niewiarygodny
  // jak z urwanej na limicie.
  const decyzja = ocenZakonczenie("content-filter");

  assert.equal(decyzja.rodzaj, "przerwij");
  assert.match(decyzja.rodzaj === "przerwij" ? decyzja.powod : "", /filtr treści/);
});

test("error też przerywa — generowanie nie doszło do końca", () => {
  assert.equal(ocenZakonczenie("error").rodzaj, "przerwij");
});

test("tool-calls dostaje baner, bo treść może być kompletna", () => {
  const decyzja = ocenZakonczenie("tool-calls");

  assert.equal(decyzja.rodzaj, "oznacz");
});

test("nieznany powód zakończenia trafia do banera dosłownie", () => {
  const decyzja = ocenZakonczenie("cos-nowego-od-dostawcy");

  assert.equal(decyzja.rodzaj, "oznacz");
  assert.match(decyzja.rodzaj === "oznacz" ? decyzja.baner : "", /cos-nowego-od-dostawcy/);
});

test("nietypowy finishReason dokleja baner do komentarza", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(10));
  const wynik = zOstrzezeniami(RECENZJA, { pokrycie, urwane: false, finishReason: "other", ...BEZ_ZAPASOWEGO });

  assert.match(wynik.summary, /Generowanie zako/);
  assert.equal(wynik.verdict, RECENZJA.verdict);
});

test("finishReason=stop nie dokleja niczego", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(10));

  assert.equal(zOstrzezeniami(RECENZJA, { pokrycie, urwane: false, finishReason: "stop", ...BEZ_ZAPASOWEGO }), RECENZJA);
});

test("diff dłuższy o jeden znak nie pokazuje 100% przy ucięciu", () => {
  // Zaokrąglanie do najbliższej dawało tu „100%" obok `uciety: true` — baner
  // zaprzeczałby sam sobie w jednej linijce. Uwaga recenzenta AI z PR #2.
  const pokrycie = ocenPokrycieDiffu("x".repeat(DIFF_MAX_CHARS + 1));

  assert.equal(pokrycie.uciety, true);
  assert.equal(pokrycie.procent, 99);
});

test("zejście na model zapasowy jest widoczne w komentarzu", () => {
  const pokrycie = ocenPokrycieDiffu("x".repeat(10));
  const wynik = zOstrzezeniami(RECENZJA, {
    pokrycie,
    urwane: false,
    finishReason: "stop",
    model: "nvidia/nemotron-3.5-super-vl:free",
    pominiete: [{ model: "z-ai/glm-5.3:free", powod: "temporarily rate-limited upstream" }],
  });

  assert.match(wynik.summary, /model zapasowy/);
  assert.match(wynik.summary, /nemotron/);
  assert.match(wynik.summary, /glm-5\.3/);
  assert.equal(wynik.verdict, RECENZJA.verdict);
});

test("trzy kropki to nie jest recenzja", () => {
  // Dosłownie to, co model oddał na PR #2: werdykt „pass", a całe uzasadnienie
  // to „...". Heurystyka urwanego zdania tego nie łapie — kropka na końcu wygląda
  // jak zdanie domknięte — więc potrzebna jest osobna kontrola.
  assert.equal(czyPodsumowaniePuste("..."), true);
  assert.equal(wygladaNaUrwane("..."), false);
});

test("pusty i sam biały znak liczą się jako brak treści", () => {
  assert.equal(czyPodsumowaniePuste(""), true);
  assert.equal(czyPodsumowaniePuste("   " + String.fromCharCode(10) + "  "), true);
});

test("sama interpunkcja albo same cyfry to brak treści", () => {
  assert.equal(czyPodsumowaniePuste("—————————————————————————————————————————"), true);
  assert.equal(czyPodsumowaniePuste("1234567890 1234567890 1234567890 1234567890"), true);
});

test("odpowiedź jednowyrazowa to też brak treści", () => {
  assert.equal(czyPodsumowaniePuste("ok"), true);
  assert.equal(czyPodsumowaniePuste("pass"), true);
});

test("prawdziwe podsumowanie przechodzi, nawet krótkie", () => {
  assert.equal(czyPodsumowaniePuste(RECENZJA.summary), false);
  assert.equal(
    czyPodsumowaniePuste("Zmiana jest poprawna, ale brakuje testu na ścieżkę błędu."),
    false,
  );
});
