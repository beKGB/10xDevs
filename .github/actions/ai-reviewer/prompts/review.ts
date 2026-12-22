// Prompt dla ewaluacji promptfoo — ta sama tresc, co w produkcyjnym agencie.
//
// Celowo NIE jest to plik .txt z przepisanym promptem. Ewaluacja, ktora testuje kopie
// promptu, przestaje cokolwiek mowic o produkcji w dniu, w ktorym kopia sie rozjedzie.
// Stad import z src/: zmiana w `prompts.ts` od razu zmienia to, co mierza evale.
//
// Jedyna roznica wobec produkcji: agent wymusza ksztalt wyjscia przez `Output.object`,
// a evale pytaja surowe modele przez OpenRouter — wiec instrukcja o JSON-ie musi byc
// w prompcie. Lista pol pochodzi z REVIEW_JSON_SCHEMA, zeby i ona nie mogla sie rozjechac.
import { REVIEW_JSON_SCHEMA } from "../src/review-schema";
import { SYSTEM_PROMPT, buildReviewPrompt } from "../src/prompts";

interface JsonSchemaZPolami {
  properties: Record<string, unknown>;
}

const POLA = Object.keys((REVIEW_JSON_SCHEMA as unknown as JsonSchemaZPolami).properties);

export const INSTRUKCJA_JSON = `Odpowiedz WYŁĄCZNIE obiektem JSON — bez bloku \`\`\`, bez komentarza, bez tekstu obok.
Obiekt ma mieć dokładnie te pola: ${POLA.join(", ")}.
Sześć pierwszych to liczby całkowite 1-10, "verdict" to "pass" albo "fail",
"summary" to kilka zdań w Markdown.`;

export interface ZmienneEwaluacji {
  diff?: unknown;
  title?: unknown;
  body?: unknown;
}

function tekst(wartosc: unknown): string {
  return typeof wartosc === "string" ? wartosc : "";
}

export async function reviewPrompt({ vars }: { vars: ZmienneEwaluacji }) {
  return [
    { role: "system", content: `${SYSTEM_PROMPT}\n\n${INSTRUKCJA_JSON}` },
    {
      role: "user",
      content: buildReviewPrompt({
        title: tekst(vars.title),
        body: tekst(vars.body),
        diff: tekst(vars.diff),
      }),
    },
  ];
}

export default reviewPrompt;
