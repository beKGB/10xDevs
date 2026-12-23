// Prezentacja recenzji — czysta logika, bez I/O, żeby dała się przetestować bez
// uruchamiania `review.ts` (ten woła `main()` już przy imporcie).
//
// Odpowiada na jedno pytanie: co komentarz do PR-a musi powiedzieć o SOBIE SAMYM,
// niezależnie od tego, co napisał model. Pierwszy prawdziwy przebieg recenzenta
// (PR #1, 2026-12-23) pokazał, że to są dwie różne rzeczy: model dostał 57% diffu
// i urwał podsumowanie w pół zdania, a check i tak świecił na zielono.
import type { PokrycieDiffu } from "./prompts";
import type { Review } from "./review-schema";

/** Znaki, na których wolno skończyć zdanie: interpunkcja, domknięcia nawiasów,
 *  cudzysłowy (w tym polskie „ ”), backtick kodu i gwiazdka pogrubienia. */
const ZAKONCZENIE_ZDANIA = /[.!?…:;)\]}>»"'`*”“’]\s*$/u;

/** Czy podsumowanie wygląda na urwane w pół zdania.
 *
 *  To jest heurystyka i nie udaje czegoś więcej: tekst kończący się literą albo
 *  otwartym cudzysłowem nie jest dowodem awarii, tylko sygnałem. Wystarczy jednak
 *  na przypadek, który ją wymusił — podsumowanie kończące się na
 *  „…`.work/1-shape.md` podaje „dzień później" bez żadnego znaku kończącego.
 *
 *  Celowo NIE zmienia werdyktu: oceny mogły powstać poprawnie, a cicha zamiana
 *  `pass` na `fail` z powodu kropki byłaby gorsza od problemu. Zadaniem tej funkcji
 *  jest to, żeby człowiek czytający komentarz wiedział, że czyta urwany tekst. */
export function wygladaNaUrwane(summary: string): boolean {
  const tekst = summary.trim();
  return tekst.length > 0 && !ZAKONCZENIE_ZDANIA.test(tekst);
}

export type DecyzjaZakonczenia =
  | { rodzaj: "ok" }
  | { rodzaj: "przerwij"; powod: string }
  | { rodzaj: "oznacz"; baner: string };

/** Powody zakończenia nazwane po ludzku. Nieznany trafia do banera dosłownie —
 *  lepiej surowa nazwa od dostawcy niż milczenie. */
const POWODY: Record<string, string> = {
  "content-filter": "odpowiedź została obcięta przez filtr treści dostawcy",
  error: "dostawca zgłosił błąd w trakcie generowania",
  "tool-calls": "model zakończył wywołaniem narzędzia, a nie odpowiedzią",
  other: "dostawca nie podał powodu zakończenia",
  unknown: "dostawca nie podał powodu zakończenia",
};

/** Co zrobić z powodem zakończenia generacji.
 *
 *  `stop` to jedyne normalne zakończenie. `length` przerywa przebieg: recenzja jest
 *  wtedy urwana, a `Output.object` potrafi domknac obiekt, którego model nie
 *  dokończył — więc sparsowany JSON niczego nie dowodzi, a `verdict` z takiego
 *  obiektu zazieleniłby check na połowie recenzji.
 *
 *  KAŻDY POZOSTAŁY POWÓD DOSTAJE BANER. Pierwsza wersja tej poprawki sprawdzała
 *  wyłącznie `length`, wiec `content-filter` — odpowiedź obcięta przez filtr
 *  dostawcy — przechodził w ciszy i był nie do odróżnienia od recenzji kompletnej.
 *  Zgłosił to recenzent AI na PR #1. */
export function ocenZakonczenie(finishReason: string): DecyzjaZakonczenia {
  if (finishReason === "stop") {
    return { rodzaj: "ok" };
  }

  if (finishReason === "length") {
    return {
      rodzaj: "przerwij",
      powod:
        "model przerwał generowanie na limicie długości (finishReason=length) — " +
        "recenzja jest niekompletna, a jej werdykt nie jest wiarygodny",
    };
  }

  const opis = POWODY[finishReason] ?? `nietypowy powód zakończenia: \`${finishReason}\``;
  return {
    rodzaj: "oznacz",
    baner: `> ⚠️ **Generowanie zakończone nietypowo** (\`finishReason=${finishReason}\`) — ${opis}. Recenzja może być niepełna.`,
  };
}

function liczba(n: number): string {
  // Spacja nierozdzielająca z pl-PL psuje zawijanie w komentarzu GitHuba.
  return n.toLocaleString("pl-PL").replace(/\u00a0/gu, " ");
}

/** Dokleja do podsumowania ostrzeżenia o zasięgu samej recenzji.
 *
 *  Baner jest generowany z pomiaru, nie z prozy modelu — model może o ucięciu nie
 *  wspomnieć, wspomnieć niedokładnie albo (jak na PR #1) urwać zdanie w trakcie
 *  wspominania. Zwraca nowy obiekt; oceny i werdykt zostają nietknięte, bo to one
 *  są kontraktem bramki i ewaluacji. */
export interface StanRecenzji {
  pokrycie: PokrycieDiffu;
  urwane: boolean;
  /** Powód zakończenia prosto z SDK; interpretuje go `ocenZakonczenie`. */
  finishReason: string;
}

export function zOstrzezeniami(review: Review, stan: StanRecenzji): Review {
  const ostrzezenia: string[] = [];

  if (stan.pokrycie.uciety) {
    ostrzezenia.push(
      `> ⚠️ **Recenzja częściowa.** Model zobaczył ${liczba(stan.pokrycie.widziane)} z ${liczba(stan.pokrycie.calosc)} znaków diffu (${stan.pokrycie.procent}%). ` +
        "Reszty zmiany nie oceniał i werdykt jej nie obejmuje.",
    );
  }

  const zakonczenie = ocenZakonczenie(stan.finishReason);
  if (zakonczenie.rodzaj === "oznacz") {
    ostrzezenia.push(zakonczenie.baner);
  }

  if (stan.urwane) {
    ostrzezenia.push(
      "> ⚠️ **Podsumowanie urwane.** Tekst poniżej kończy się w pół zdania — model nie dokończył odpowiedzi.",
    );
  }

  if (ostrzezenia.length === 0) {
    return review;
  }

  return { ...review, summary: `${ostrzezenia.join("\n\n")}\n\n${review.summary}` };
}
