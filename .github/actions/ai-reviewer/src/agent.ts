// Agent recenzujący — moduł wielokrotnego użytku. CLI (`src/review.ts`) i ewaluacje
// promptfoo importują stąd, więc ten plik nie czyta zmiennych środowiskowych,
// nie pisze na stdout i nie kończy procesu. Wszystkie efekty uboczne są u wywołującego.
import { Output, ToolLoopAgent } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

import { REVIEW_SCHEMA, type Review } from "./review-schema";
import { SYSTEM_PROMPT, buildReviewPrompt, type ReviewInput } from "./prompts";

/** Domyślny model recenzenta. Ewaluacje promptfoo porównują go z innymi — to jest
 *  wartość domyślna, nie założenie wbudowane w agenta. */
export const DEFAULT_MODEL = "z-ai/glm-5.3";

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

export async function reviewPullRequest(input: ReviewInput, options: ReviewerOptions): Promise<Review> {
  const agent = createReviewAgent(options);
  const { output } = await agent.generate({ prompt: buildReviewPrompt(input) });
  return output;
}
