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
export function zOstrzezeniami(review: Review, pokrycie: PokrycieDiffu, urwane: boolean): Review {
  const ostrzezenia: string[] = [];

  if (pokrycie.uciety) {
    ostrzezenia.push(
      `> ⚠️ **Recenzja częściowa.** Model zobaczył ${liczba(pokrycie.widziane)} z ${liczba(pokrycie.calosc)} znaków diffu (${pokrycie.procent}%). ` +
        "Reszty zmiany nie oceniał i werdykt jej nie obejmuje.",
    );
  }

  if (urwane) {
    ostrzezenia.push(
      "> ⚠️ **Podsumowanie urwane.** Tekst poniżej kończy się w pół zdania — model nie dokończył odpowiedzi.",
    );
  }

  if (ostrzezenia.length === 0) {
    return review;
  }

  return { ...review, summary: `${ostrzezenia.join("\n\n")}\n\n${review.summary}` };
}
