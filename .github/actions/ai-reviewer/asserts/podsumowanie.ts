// Asercja: recenzja ma podsumowanie z treścią.
//
// Używa DOKŁADNIE tej samej funkcji, którą produkcja traktuje jako awarię modelu
// (`czyPodsumowaniePuste` w src/report.ts). Powód jej istnienia jest zmierzony:
// `pass`, którego całym podsumowaniem było `...`, zazielenił kiedyś bramkę w CI
// bez niczego za sobą.
//
// W produkcji taki wynik powoduje zejście łańcuchem do kolejnego modelu. Provider
// ewaluacji celowo łańcuchem nie schodzi, więc tutaj to samo zdarzenie musi być
// widoczne jako PORAŻKA ASERCJI przypisana konkretnemu modelowi — inaczej ewaluacja
// nie zmierzyłaby cechy, przed którą produkcja się broni.
import { czyPodsumowaniePuste } from "../src/report";
import type { WynikAsercji } from "./kontrakt";

export function sprawdzPodsumowanie(output: string): WynikAsercji {
  let summary: unknown;
  try {
    summary = (JSON.parse(output) as { summary?: unknown }).summary;
  } catch {
    return { pass: false, score: 0, reason: "wynik nie jest JSON-em" };
  }

  if (typeof summary !== "string" || czyPodsumowaniePuste(summary)) {
    return { pass: false, score: 0, reason: "podsumowanie jest puste albo symboliczne — to nie jest recenzja" };
  }

  return { pass: true, score: 1, reason: "podsumowanie ma treść" };
}

export default sprawdzPodsumowanie;
