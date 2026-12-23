// Agent recenzujący — moduł wielokrotnego użytku. CLI (`src/review.ts`) i ewaluacje
// promptfoo importują stąd, więc ten plik nie czyta zmiennych środowiskowych,
// nie pisze na stdout i nie kończy procesu. Wszystkie efekty uboczne są u wywołującego.
import { Output, ToolLoopAgent } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

import { REVIEW_SCHEMA, type Review } from "./review-schema";
import { SYSTEM_PROMPT, buildReviewPrompt, type ReviewInput } from "./prompts";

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

export interface ReviewerOptions {
  apiKey: string;
  model?: string;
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
}

/** Świadomie NIE ustawiamy `maxOutputTokens`.
 *
 *  Model produkcyjny deklaruje limit wyjścia rzędu setek tysięcy tokenów, więc nic
 *  tu nie goni budżetu, a wpisanie własnej liczby „dla bezpieczeństwa" wprowadziłoby
 *  dokładnie tę usterkę, którą `finishReason` ma wykrywać: odpowiedź uciętą przez
 *  limit, którego nikt nie zmierzył. Jeśli limit kiedyś będzie potrzebny, ma wejść
 *  razem z pomiarem, ile recenzja faktycznie zużywa. */
export async function reviewPullRequest(input: ReviewInput, options: ReviewerOptions): Promise<ReviewResult> {
  const agent = createReviewAgent(options);
  const { output, finishReason } = await agent.generate({ prompt: buildReviewPrompt(input) });
  return { review: output, finishReason };
}
