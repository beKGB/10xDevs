// Agent recenzujący — moduł wielokrotnego użytku. CLI (`src/review.ts`) i ewaluacje
// promptfoo importują stąd, więc ten plik nie czyta zmiennych środowiskowych,
// nie pisze na stdout i nie kończy procesu. Wszystkie efekty uboczne są u wywołującego.
import { Output, ToolLoopAgent } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

import { REVIEW_SCHEMA, type Review } from "./review-schema";
import { SYSTEM_PROMPT, buildReviewPrompt, type ReviewInput } from "./prompts";
import { czyPodsumowaniePuste } from "./report";

/** Domyślny model recenzenta. Ewaluacje promptfoo porównują go z innymi — to jest
 *  wartość domyślna, nie założenie wbudowane w agenta.
 *
 *  Wariant `:free` wybrany świadomie (decyzja użytkownika, 2026-12-22): to ten sam
 *  model co płatny `z-ai/glm-5.3` i jedyny z darmowych, który deklaruje
 *  `structured_outputs` — a tego wymaga `Output.object` poniżej. Cena: darmowe
 *  endpointy OpenRoutera mają dzienne limity zapytań i zwykle wiążą się ze zgodą
 *  na wykorzystanie promptów przez dostawcę; prompt niesie cały diff repozytorium.
 *  Wejście do płatnego wariantu to usunięcie sufiksu — kontrakt się nie zmienia. */
export const DEFAULT_MODEL = "z-ai/glm-5.3:free";

/** Lancuch zapasowy. Darmowe endpointy OpenRoutera bywaja chwilowo dlawione przez
 *  dostawce ("temporarily rate-limited upstream") i potrafia nie wyprodukowac
 *  poprawnego JSON-a ("No object generated") — jedno i drugie wywrocilo recenzje
 *  na PR #2 w dniu, w ktorym powstala. Zamiast placic za stabilnosc, schodzimy
 *  do kolejnego darmowego modelu; wymog „recenzent ma byc darmowy" to decyzja
 *  uzytkownika z 2026-12-22, podtrzymana po tych awariach.
 *
 *  Kryteria doboru, zmierzone w https://openrouter.ai/api/v1/models 2026-12-23:
 *  wariant `:free`, zadeklarowane `structured_outputs` (wymaga tego `Output.object`)
 *  i okno kontekstowe co najmniej 1 000 000 tokenow. Swiadomie POMINIETE:
 *  `~z-ai/glm-latest:free` (alias plywajacy — model moze sie zmienic pod nami bez
 *  sladu w repo) i `liquid/lfm-3-1.7b:free` (1,7 mld parametrow to za malo na
 *  recenzje kodu).
 *
 *  Kolejnosc ma znaczenie: pierwszy jest modelem domyslnym i to jego mierza
 *  ewaluacje. Recenzja z modelu zapasowego jest oznaczona w komentarzu, zeby nikt
 *  nie porownywal jej z poprzednimi jak rownej. */
export const MODELE_RECENZENTA: readonly string[] = [
  DEFAULT_MODEL,
  "nvidia/nemotron-3.5-super-vl:free",
  "prime-intellect/intellect-4:free",
];

/** Model oddał poprawny JSON, ale bez treści recenzji.
 *
 *  Zaobserwowane 2026-12-23 na PR #2: `verdict: "pass"`, a całym podsumowaniem był
 *  ciąg `...`. Schemat przeszedł, bramka przeczytała `verdict`, check zrobił się
 *  zielony — i przepuściłby dowolną zmianę, bo za tym „pass” nie stało nic.
 *  Traktujemy to jak awarię modelu, nie jak recenzję: schodzimy niżej łańcuchem. */
export class PustaRecenzjaError extends Error {
  constructor(public readonly model: string) {
    super(`model ${model} oddał recenzję bez treści — podsumowanie jest puste albo symboliczne`);
    this.name = "PustaRecenzjaError";
  }
}

/** Czy po tym bledzie warto siegnac po kolejny model z lancucha.
 *
 *  Czysta funkcja, bo to decyzja, a nie efekt uboczny — i bo inaczej nie dalaby sie
 *  przetestowac bez wolania modelu. Przepuszczamy wylacznie awarie DOSTAWCY albo
 *  MODELU. Blad uwierzytelnienia konczy przebieg od razu: kolejny model zawiedzie
 *  dokladnie tak samo, tylko trzy razy wolniej. */
export function czyProbowacDalej(error: unknown): boolean {
  // Sprawdzane przed dopasowaniem tekstu: to NASZ błąd, nie komunikat od dostawcy,
  // więc nie ma sensu zgadywać go z napisu.
  if (error instanceof PustaRecenzjaError) {
    return true;
  }

  const tresc = error instanceof Error ? `${error.name}: ${error.message}` : String(error);

  if (/\b(401|403)\b|invalid api key|no auth credentials/iu.test(tresc)) {
    return false;
  }

  return /rate.?limit|\b(429|5\d\d)\b|timeout|overloaded|temporarily|unavailable|no object generated|could not parse/iu.test(tresc);
}

/** Lancuch prob: zadany model na czele, reszta `MODELE_RECENZENTA` za nim.
 *  Zadany model nie moze pojawic sie dwa razy, a jego brak na liscie domyslnej nie
 *  jest bledem — wejscie `model` akcji wolno ustawic na dowolny identyfikator. */
export function lancuchModeli(zadany: string): readonly string[] {
  return [zadany, ...MODELE_RECENZENTA.filter((m) => m !== zadany)];
}

export interface ReviewerOptions {
  apiKey: string;
  model?: string;
  /** Wolane, gdy lancuch schodzi do kolejnego modelu. Ten modul nie pisze na
   *  stderr — diagnostyka nalezy do wywolujacego (`src/review.ts`). */
  onFallback?: (model: string, powod: string) => void;
}

export function createReviewAgent({ apiKey, model = DEFAULT_MODEL }: ReviewerOptions) {
  const openrouter = createOpenRouter({ apiKey });

  return new ToolLoopAgent({
    model: openrouter(model),
    instructions: SYSTEM_PROMPT,
    // Schemat jest jedynym kontraktem wyjścia — bramka w CI czyta `verdict`,
    // komentarz do PR-a czyta `summary`, ewaluacje czytają oceny.
    output: Output.object({ schema: REVIEW_SCHEMA }),
  });
}

export interface ReviewResult {
  review: Review;
  /** Powód zakończenia generacji, przekazany dalej bez interpretacji.
   *
   *  `"length"` znaczy, że model został ucięty w pół odpowiedzi — recenzja jest
   *  wtedy niekompletna, nawet jeśli JSON się sparsował, bo `Output.object` potrafi
   *  domknąć obiekt, którego model nie dokończył. Wywołujący decyduje, co z tym
   *  zrobić; ten moduł nie kończy procesu ani nie pisze na stdout. */
  finishReason: string;
  /** Model, ktory faktycznie wystawil te recenzje. Rozni sie od zadanego, gdy
   *  lancuch musial zejsc nizej. */
  model: string;
  /** Modele, ktore po drodze zawiodly, w kolejnosci prob, razem z powodem.
   *  Pusta przy normalnym przebiegu. */
  pominiete: readonly { model: string; powod: string }[];
}

/** Świadomie NIE ustawiamy `maxOutputTokens`.
 *
 *  Model produkcyjny deklaruje limit wyjścia rzędu setek tysięcy tokenów, więc nic
 *  tu nie goni budżetu, a wpisanie własnej liczby „dla bezpieczeństwa" wprowadziłoby
 *  dokładnie tę usterkę, którą `finishReason` ma wykrywać: odpowiedź uciętą przez
 *  limit, którego nikt nie zmierzył. Jeśli limit kiedyś będzie potrzebny, ma wejść
 *  razem z pomiarem, ile recenzja faktycznie zużywa. */
export async function reviewPullRequest(input: ReviewInput, options: ReviewerOptions): Promise<ReviewResult> {
  const lancuch = lancuchModeli(options.model ?? DEFAULT_MODEL);
  const pominiete: { model: string; powod: string }[] = [];
  const prompt = buildReviewPrompt(input);

  for (const [i, model] of lancuch.entries()) {
    try {
      const agent = createReviewAgent({ apiKey: options.apiKey, model });
      const { output, finishReason } = await agent.generate({ prompt });

      // Recenzja bez uzasadnienia nie jest recenzją. Rzucamy, żeby `catch` niżej
      // potraktował to tak samo jak awarię dostawcy — i sięgnął po kolejny model.
      if (czyPodsumowaniePuste(output.summary)) {
        throw new PustaRecenzjaError(model);
      }

      return { review: output, finishReason, model, pominiete };
    } catch (error: unknown) {
      // Koniec lancucha albo blad niekwalifikujacy sie do ponowienia: wyrzucamy
      // oryginalny blad, nie wlasny — inaczej ginie jego klasa i stos.
      if (i === lancuch.length - 1 || !czyProbowacDalej(error)) {
        throw error;
      }

      const powod = error instanceof Error ? error.message : String(error);
      pominiete.push({ model, powod });
      options.onFallback?.(model, powod);
    }
  }

  // Nieosiagalne: petla albo zwraca, albo rzuca. Zostaje, bo TypeScript tego nie wie.
  throw new Error("lancuch modeli recenzenta jest pusty");
}
