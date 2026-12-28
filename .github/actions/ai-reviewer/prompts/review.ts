// Prompt użytkownika dla ewaluacji — dokładnie ten, który jedzie na produkcję.
//
// Celowo NIE jest to plik .txt z przepisanym promptem. Ewaluacja testująca KOPIĘ
// promptu przestaje cokolwiek mówić o produkcji w dniu, w którym kopia się rozjedzie.
// Stąd import z `src/`: zmiana w `prompts.ts` od razu zmienia to, co mierzą evale.
//
// CO STĄD ZNIKNĘŁO 2026-12-28 I DLACZEGO. Była tu `INSTRUKCJA_JSON` — akapit
// proszący model o odpowiedź samym obiektem JSON, dopisywany do promptu systemowego.
// Istniał, bo ewaluacje pytały surowe modele, których nic nie ograniczało. Produkcja
// takiego akapitu NIE wysyła: kształt wymusza `Output.object`. Ten dopisek był więc
// jedyną rzeczą odróżniającą prompt ewaluacji od produkcyjnego — czyli dokładnie tym,
// czego komentarz wyżej zabrania.
//
// Prompt systemowy nie jest tu sklejany ręcznie: provider woła `createReviewAgent`,
// które podaje `SYSTEM_PROMPT` przez `instructions` agenta — tak samo jak produkcja.
import { buildReviewPrompt } from "../src/prompts";

export interface ZmienneEwaluacji {
  diff?: unknown;
  title?: unknown;
  body?: unknown;
}

function tekst(wartosc: unknown): string {
  return typeof wartosc === "string" ? wartosc : "";
}

export async function reviewPrompt({ vars }: { vars: ZmienneEwaluacji }): Promise<string> {
  return buildReviewPrompt({
    title: tekst(vars.title),
    body: tekst(vars.body),
    diff: tekst(vars.diff),
  });
}

export default reviewPrompt;
