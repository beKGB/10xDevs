// Punkt wejścia uruchamiany przez composite action (`action.yml` → `dist/review.js`).
//
// Kontrakt z workflow jest wąski i celowo sztywny:
//   wejście  — zmienne środowiskowe LLM_PROVIDER_API_KEY, PR_TITLE, PR_BODY, DIFF_FILE, REVIEW_MODEL
//   wyjście  — na stdout WYŁĄCZNIE JSON zgodny z REVIEW_SCHEMA
//   diagnostyka — zawsze na stderr, nigdy na stdout (krok w action.yml parsuje stdout)
//   kod wyjścia — 0 przy wystawionej recenzji, 1 przy awarii
//
// Treść PR-a nigdy nie jest interpolowana do polecenia powłoki — przychodzi przez env,
// a diff przez plik (omija limity rozmiaru i znaków nowej linii w wyjściach kroków).
import { readFile } from "node:fs/promises";

import { DEFAULT_MODEL, reviewPullRequest } from "./agent";
import { ocenPokrycieDiffu } from "./prompts";
import { ocenZakonczenie, wygladaNaUrwane, zOstrzezeniami } from "./report";
import type { Review } from "./review-schema";

const OCENY: readonly (keyof Review)[] = [
  "implementationCorrectness",
  "idiomaticity",
  "complexity",
  "testRiskCoverage",
  "documentation",
  "securitySafety",
];

function wymagane(nazwa: string): string {
  const wartosc = process.env[nazwa];
  if (wartosc === undefined || wartosc.trim() === "") {
    throw new Error(`Brak wymaganej zmiennej środowiskowej ${nazwa}.`);
  }
  return wartosc;
}

/** Oceny są w schemacie zwykłymi liczbami — Anthropic odrzuca minimum/maximum na typach
 *  całkowitych, więc zakres 1-10 niesie opis pola i prompt. Sprawdzamy go tutaj i mówimy
 *  głośno, gdy model go nie dotrzymał. Werdykt zostaje: to on jest kontraktem bramki,
 *  a cicha korekta oceny byłaby fałszowaniem wyniku recenzji. */
function ostrzezOZakresie(review: Review): void {
  const poza = OCENY.filter((pole) => {
    const wartosc = review[pole];
    return typeof wartosc !== "number" || !Number.isFinite(wartosc) || wartosc < 1 || wartosc > 10;
  });

  if (poza.length > 0) {
    console.error(
      `ostrzeżenie: oceny poza zakresem 1-10: ${poza.map((pole) => `${pole}=${String(review[pole])}`).join(", ")}`,
    );
  }
}

/** Pusty diff nie ma czego recenzować — i nie ma czego bramkować. Zwracamy poprawną
 *  recenzję bez wywołania modelu, zamiast płacić za pytanie bez treści. */
function pustaZmiana(): Review {
  return {
    implementationCorrectness: 10,
    idiomaticity: 10,
    complexity: 10,
    testRiskCoverage: 10,
    documentation: 10,
    securitySafety: 10,
    verdict: "pass",
    summary: "Diff jest pusty — brak zmian w kodzie do oceny. Recenzja pominięta.",
  };
}

async function main(): Promise<void> {
  const apiKey = wymagane("LLM_PROVIDER_API_KEY");
  const diffFile = wymagane("DIFF_FILE");
  const model = process.env.REVIEW_MODEL?.trim() || DEFAULT_MODEL;

  const diff = await readFile(diffFile, "utf8");

  if (diff.trim() === "") {
    console.error(`diff w ${diffFile} jest pusty — pomijam wywołanie modelu`);
    process.stdout.write(`${JSON.stringify(pustaZmiana(), null, 2)}\n`);
    return;
  }

  const pokrycie = ocenPokrycieDiffu(diff);
  console.error(
    `recenzja: model=${model}, diff=${diff.length} znaków, do modelu ${pokrycie.widziane} (${pokrycie.procent}%)`,
  );

  const { review, finishReason, model: uzyty, pominiete } = await reviewPullRequest(
    {
      title: process.env.PR_TITLE ?? "",
      body: process.env.PR_BODY ?? "",
      diff,
    },
    {
      apiKey,
      model,
      onFallback: (pominiety, powod) => {
        console.error(`model ${pominiety} zawiódł, schodzę niżej łańcuchem: ${powod}`);
      },
    },
  );

  // Decyzja o powodzie zakończenia jest czysta i przetestowana w src/report.ts —
  // tutaj zostaje tylko jej skutek uboczny.
  const zakonczenie = ocenZakonczenie(finishReason);
  if (zakonczenie.rodzaj === "przerwij") {
    throw new Error(zakonczenie.powod);
  }

  ostrzezOZakresie(review);

  const urwane = wygladaNaUrwane(review.summary);
  if (pokrycie.uciety) {
    console.error(`ostrzeżenie: diff ucięty — oceniono ${pokrycie.procent}% zmiany`);
  }
  if (zakonczenie.rodzaj === "oznacz") {
    console.error(`ostrzeżenie: finishReason=${finishReason} (nie "stop")`);
  }
  if (urwane) {
    console.error("ostrzeżenie: podsumowanie wygląda na urwane w pół zdania");
  }

  console.error(`werdykt: ${review.verdict} (model=${uzyty}, finishReason=${finishReason})`);
  process.stdout.write(`${JSON.stringify(zOstrzezeniami(review, { pokrycie, urwane, finishReason, model: uzyty, pominiete }), null, 2)}\n`);
}

main().catch((error: unknown) => {
  console.error(`recenzja nie powstała: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
