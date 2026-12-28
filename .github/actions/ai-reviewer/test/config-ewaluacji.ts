// Odczyt konfiguracji ewaluacji dla testow. NIE jest plikiem testowym (`npm test`
// zbiera `test/*.test.ts`), tylko wspolnym narzedziem dwoch zestawow testow.
//
// Powstal, bo pierwsza wersja bramki anty-rozjazdowej robila `config.includes(model)`
// na calej tresci pliku — razem z komentarzami. Zmierzone celowym zepsuciem
// 2026-12-28: po usunieciu `nemotron` z mierzonych modeli i zostawieniu go w jednym
// komentarzu test dalej przechodzil. Bramka byla slepa dokladnie na przypadek,
// przed ktorym miala bronic.
//
// Dlatego czytamy WYLACZNIE wartosci kluczy, z pominieciem komentarzy. Parsowanie
// po liniach, a nie regexem budowanym z identyfikatora modelu — identyfikatory niosa
// kropki, ukosniki i myslniki, a sklejanie z nich wyrazenia regularnego juz raz
// rozpadlo sie na warstwach escapowania.
import { readFileSync } from "node:fs";

function wiersze(): string[] {
  return readFileSync(new URL("../promptfooconfig.yaml", import.meta.url), "utf8")
    .split("\n")
    .map((wiersz) => wiersz.trim())
    .filter((wiersz) => !wiersz.startsWith("#"));
}

function wartosciKlucza(klucz: string): string[] {
  return wiersze()
    .filter((wiersz) => wiersz.startsWith(`${klucz}:`))
    .map((wiersz) => wiersz.slice(klucz.length + 1).trim());
}

/** Modele przechodzace przez wlasny provider — te sa MIERZONE. */
export function modeleMierzone(): string[] {
  return wartosciKlucza("model");
}

/** Modele wolane przez wbudowany provider promptfoo — dzis wylacznie sedzia rubryki. */
export function modeleSedziow(): string[] {
  return wartosciKlucza("provider")
    .filter((wartosc) => wartosc.startsWith("openrouter:"))
    .map((wartosc) => wartosc.slice("openrouter:".length));
}
