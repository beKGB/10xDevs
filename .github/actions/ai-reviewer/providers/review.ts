// Provider ewaluacji: uruchamia PRODUKCYJNEGO agenta, nie surowy model.
//
// PO CO TO ISTNIEJE. Do 2026-12-28 ewaluacje pytały surowe modele przez OpenRoutera
// i prosiły o JSON zdaniem w prompcie, po czym sprawdzały asercją `is-json`, czy model
// posłuchał. Produkcja nie działa tak ani trochę: `createReviewAgent` wymusza kształt
// przez `Output.object`, więc model NIE MOŻE oddać czegoś spoza schematu.
//
// Skutek tej rozbieżności był konkretny i widoczny w pierwszym przebiegu (2026-12-23):
// `nemotron` oblał `is-json`, bo zwrócił swoje rozumowanie zamiast obiektu — a tego
// samego dnia trzykrotnie wystawił sensowną recenzję na produkcji jako model zapasowy.
// Ewaluacja mierzyła „czy model umie w JSON na gołym prompcie", czyli zdolność,
// której produkcja od modelu w ogóle nie wymaga.
//
// Teraz mierzy to, co naprawdę jedzie: ten sam prompt systemowy (przez `instructions`
// agenta), ten sam prompt użytkownika (z `prompts/review.ts`), ten sam schemat.
//
// CZEGO TEN PROVIDER CELOWO NIE ROBI: nie schodzi łańcuchem modeli zapasowych.
// Produkcja po awarii sięga po kolejny model, ale ewaluacja ma przypisać wynik
// KONKRETNEMU modelowi — po zejściu łańcuchem wiersz tabeli kłamałby o tym, kto
// wystawił recenzję. Sam łańcuch ma własne testy jednostkowe (test/agent-fallback.test.ts).

import { createReviewAgent } from "../src/agent";

interface OpcjeProvidera {
  id?: string;
  config?: { model?: string };
}

interface KontekstWywolania {
  vars?: Record<string, unknown>;
}

interface OdpowiedzProvidera {
  output?: string;
  error?: string;
  tokenUsage?: { total?: number; prompt?: number; completion?: number };
}

export default class ProdukcyjnyRecenzent {
  private readonly model: string;

  constructor(options: OpcjeProvidera = {}) {
    const model = options.config?.model;
    if (!model) {
      // Bez tego provider cicho uzylby DEFAULT_MODEL dla kazdego wiersza tabeli
      // i porownanie modeli przestaloby cokolwiek porownywac.
      throw new Error("provider ewaluacji wymaga `config.model` — bez niego wiersz nie wie, co mierzy");
    }
    this.model = model;
  }

  id(): string {
    return `produkcja:${this.model}`;
  }

  async callApi(prompt: string, _context?: KontekstWywolania): Promise<OdpowiedzProvidera> {
    // Ta sama nazwa zmiennej co dotad — promptfoo czyta OPENROUTER_API_KEY,
    // a produkcyjna akcja LLM_PROVIDER_API_KEY. Ten sam klucz pod dwiema nazwami.
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) return { error: "brak OPENROUTER_API_KEY w srodowisku" };

    try {
      const agent = createReviewAgent({ apiKey, model: this.model });
      const { output, finishReason, usage } = (await agent.generate({ prompt })) as {
        output: unknown;
        finishReason: string;
        usage?: { totalTokens?: number; inputTokens?: number; outputTokens?: number };
      };

      // Ucieta odpowiedz to niewazna proba, a nie slaba recenzja. `Output.object`
      // potrafi domknac obiekt, ktorego model nie dokonczyl, wiec bez tej kontroli
      // obcieta recenzja wygladalaby w tabeli jak pelnoprawny wynik.
      if (finishReason === "length") {
        return { error: `model ${this.model} zostal ucięty w połowie odpowiedzi (finishReason=length)` };
      }

      return {
        output: JSON.stringify(output),
        tokenUsage: {
          total: usage?.totalTokens,
          prompt: usage?.inputTokens,
          completion: usage?.outputTokens,
        },
      };
    } catch (error) {
      // Awarie dostawcy (429, 5xx, timeout) maja byc BLEDEM wiersza, a nie
      // porazka asercji — inaczej dlawienie wygladaloby jak slaby recenzent.
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }
}
