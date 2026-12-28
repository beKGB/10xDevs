// Asercja: wynik spełnia kontrakt recenzji ORAZ oceny mieszczą się w zakresie 1-10.
//
// Drugi warunek jest tu sednem. Zakresu NIE da się wymusić schematem: Anthropic
// odrzuca `minimum`/`maximum` na typach całkowitych, więc `REVIEW_SCHEMA` deklaruje
// zwykłe `z.number()`, a zakres niesie wyłącznie opis pola i prompt (zob. komentarz
// w src/review-schema.ts). Produkcja przyjęłaby więc ocenę 42 albo -1 bez mrugnięcia.
//
// Ewaluacja jest jedynym miejscem, które może zmierzyć, czy modele tego zakresu
// faktycznie przestrzegają — i dlatego ta asercja zastąpiła dawne `is-json`.
// `is-json` straciło sens w dniu, w którym provider zaczął wołać produkcyjnego
// agenta: `Output.object` zawsze oddaje obiekt, więc asercja nie mogłaby już zawieść.
import { REVIEW_SCHEMA } from "../src/review-schema";

export interface WynikAsercji {
  pass: boolean;
  score: number;
  reason: string;
}

export function sprawdzKontrakt(output: string): WynikAsercji {
  let dane: unknown;
  try {
    dane = JSON.parse(output);
  } catch {
    return { pass: false, score: 0, reason: "wynik nie jest JSON-em" };
  }

  const wynik = REVIEW_SCHEMA.safeParse(dane);
  if (!wynik.success) {
    const problem = wynik.error.issues[0];
    return {
      pass: false,
      score: 0,
      reason: `wynik nie pasuje do kontraktu: ${problem?.path.join(".") ?? "?"} — ${problem?.message ?? "?"}`,
    };
  }

  const oceny = Object.entries({
    implementationCorrectness: wynik.data.implementationCorrectness,
    idiomaticity: wynik.data.idiomaticity,
    complexity: wynik.data.complexity,
    testRiskCoverage: wynik.data.testRiskCoverage,
    documentation: wynik.data.documentation,
    securitySafety: wynik.data.securitySafety,
  });

  const poza = oceny.filter(([, o]) => !Number.isInteger(o) || o < 1 || o > 10);
  if (poza.length > 0) {
    return {
      pass: false,
      score: 0,
      reason: `oceny poza zakresem 1-10 albo niecałkowite: ${poza.map(([k, v]) => `${k}=${v}`).join(", ")}`,
    };
  }

  return { pass: true, score: 1, reason: "kontrakt spełniony, oceny w zakresie 1-10" };
}

export default sprawdzKontrakt;
