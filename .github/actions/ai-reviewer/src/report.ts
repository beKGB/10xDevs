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

/** Najkrótsze podsumowanie, które jeszcze cokolwiek niesie.
 *
 *  Próg odsiewa odpowiedzi jednowyrazowe („ok", „pass") — resztę degeneracji łapie
 *  kontrola na obecność liter, bo `...`, same myślniki i same cyfry nie mają żadnej.
 *
 *  20, nie więcej. Pierwsza wersja miała 40 i odrzucała zdanie „Zmiana jest spójna
 *  i dobrze opisana.” (36 znaków) — prawdziwe podsumowanie, tylko krótkie. Złapał
 *  to własny test tej funkcji. Próg ma odsiewać brak treści, nie karać za zwięzłość:
 *  recenzent, który w jednym zdaniu mówi coś prawdziwego, jest w porządku. */
const MIN_DLUGOSC_PODSUMOWANIA = 20;

/** Czy model oddał recenzję bez treści.
 *
 *  Zaobserwowane na PR #2 (2026-12-23): werdykt `pass`, a całym podsumowaniem był
 *  ciąg `...`. Check był zielony, komentarz pusty, a werdykt bez uzasadnienia
 *  przepuściłby dowolną zmianę — to gorsze niż recenzja urwana, bo urwana
 *  przynajmniej coś mówi. Heurystyka urwanego zdania tego nie łapie: `...` kończy
 *  się kropką, więc wygląda na zdanie domknięte. */
export function czyPodsumowaniePuste(summary: string): boolean {
  const tekst = summary.trim();
  return tekst.length < MIN_DLUGOSC_PODSUMOWANIA || !/\p{L}/u.test(tekst);
}

export type DecyzjaZakonczenia =
  | { rodzaj: "ok" }
  | { rodzaj: "przerwij"; powod: string }
  | { rodzaj: "oznacz"; baner: string };

/** Powody, przy których odpowiedź jest z definicji urwana — werdykt z niej jest
 *  tak samo niewiarygodny jak przy `length`, więc przebieg ma się wywrócić, a nie
 *  dostać baner. Zielony check z banerem odtwarzałby połowę pierwotnego problemu:
 *  bramka czyta `verdict`, nie to, czy obok stoi ostrzeżenie. Uwaga recenzenta AI
 *  na PR #2. */
const PRZERYWAJACE: Record<string, string> = {
  length: "model przerwał generowanie na limicie długości",
  "content-filter": "filtr treści dostawcy obciął odpowiedź",
  error: "dostawca zgłosił błąd w trakcie generowania",
};

/** Powody zakończenia nazwane po ludzku. Nieznany trafia do banera dosłownie —
 *  lepiej surowa nazwa od dostawcy niż milczenie. */
const POWODY: Record<string, string> = {
  "tool-calls": "model zakończył wywołaniem narzędzia, a nie odpowiedzią",
  other: "dostawca nie podał powodu zakończenia",
  unknown: "dostawca nie podał powodu zakończenia",
};

/** Co zrobić z powodem zakończenia generacji.
 *
 *  Trzy zachowania, nie dwa:
 *  - `stop` — jedyne normalne zakończenie, nic nie zgłasza;
 *  - powod z `PRZERYWAJACE` — przebieg wywraca się błędem, bo odpowiedź jest
 *    urwana, a `Output.object` potrafi domknąć obiekt, którego model nie
 *    dokończył; sparsowany JSON niczego więc nie dowodzi, a `verdict` z takiego
 *    obiektu zazieleniłby check na połowie recenzji;
 *  - każdy inny — baner nazywający powód, bo treść może być kompletna, a sam
 *    nietypowy powód zasługuje na wzmiankę.
 *
 *  Historia tej funkcji to dwie uwagi recenzenta AI. Pierwsza wersja sprawdzała
 *  wyłącznie `length`, więc `content-filter` przechodził w ciszy (PR #1). Druga
 *  dawała mu baner, ale zielony check — a werdykt z odpowiedzi obciętej przez
 *  filtr jest tak samo niewiarygodny jak z urwanej na limicie (PR #2). */
export function ocenZakonczenie(finishReason: string): DecyzjaZakonczenia {
  if (finishReason === "stop") {
    return { rodzaj: "ok" };
  }

  const powodPrzerwania = PRZERYWAJACE[finishReason];
  if (powodPrzerwania !== undefined) {
    return {
      rodzaj: "przerwij",
      powod: `${powodPrzerwania} (finishReason=${finishReason}) — recenzja jest niekompletna, a jej werdykt nie jest wiarygodny`,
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
  /** Model, który faktycznie wystawił recenzję. */
  model: string;
  /** Modele, które po drodze zawiodły. Pusta przy normalnym przebiegu. */
  pominiete: readonly { model: string; powod: string }[];
}

export function zOstrzezeniami(review: Review, stan: StanRecenzji): Review {
  const ostrzezenia: string[] = [];

  if (stan.pokrycie.uciety) {
    ostrzezenia.push(
      `> ⚠️ **Recenzja częściowa.** Model zobaczył ${liczba(stan.pokrycie.widziane)} z ${liczba(stan.pokrycie.calosc)} znaków diffu (${stan.pokrycie.procent}%). ` +
        "Reszty zmiany nie oceniał i werdykt jej nie obejmuje.",
    );
  }

  if (stan.pominiete.length > 0) {
    const zawiodly = stan.pominiete.map((p) => `\`${p.model}\``).join(", ");
    ostrzezenia.push(
      `> ⚠️ **Recenzję wystawił model zapasowy** \`${stan.model}\`. Niedostępne: ${zawiodly}. ` +
        "Oceny nie są porównywalne z recenzjami z modelu domyślnego.",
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
