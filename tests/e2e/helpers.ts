import { expect, type Locator } from "@playwright/test";

/**
 * Wypełnia pole i upewnia się, że wartość w nim została.
 *
 * Formularze logowania i rejestracji to wyspy React ładowane przez `client:load`
 * (src/pages/auth/signin.astro, signup.astro). Dopóki hydratacja się nie skończy,
 * pole jest zwykłym inputem HTML; w momencie przejęcia kontroli przez Reacta
 * komponent renderuje się ponownie ze swoim stanem początkowym — czyli pustym —
 * i wpisana wcześniej wartość **przepada bez śladu**. Formularz wraca wtedy
 * z „Email is required", choć test widział, że pole wypełnił.
 *
 * Objaw jest niedeterministyczny: przy ciepłym serwerze hydratacja bywa szybsza
 * niż pierwszy `fill` i test przechodzi. To czyni go gorszym niż stale czerwony.
 *
 * `toPass` ponawia parę wypełnij-sprawdź, więc pętla kończy się dopiero wtedy,
 * gdy wartość przeżyła — a to może się stać wyłącznie po hydratacji. Czekamy na
 * stan, nie na czas; `waitForTimeout` jest zakazane konwencją projektu i tutaj
 * byłoby zgadywaniem, ile trwa hydratacja na danej maszynie.
 *
 * Formularz zgłoszenia (src/pages/zgloszenie.astro) jest zwykłym serwerowym
 * HTML-em bez wyspy, więc tam ten problem nie występuje i helper jest zbędny.
 */
export async function fillHydrated(locator: Locator, value: string): Promise<void> {
  await expect(async () => {
    await locator.fill(value);
    await expect(locator).toHaveValue(value, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}
