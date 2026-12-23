import { expect, type Locator } from "@playwright/test";

/**
 * Wypełnia pole wyspy React dopiero wtedy, gdy wyspa jest zhydratyzowana.
 *
 * Formularze logowania i rejestracji to wyspy React ładowane przez `client:load`
 * (src/pages/auth/signin.astro, signup.astro). Dopóki hydratacja się nie skończy,
 * pole jest zwykłym inputem HTML; w momencie przejęcia kontroli przez Reacta
 * komponent renderuje się ponownie ze swoim stanem początkowym — czyli pustym —
 * i wpisana wcześniej wartość **przepada bez śladu**. Formularz wraca wtedy
 * z „Email is required", choć test widział, że pole wypełnił.
 *
 * NA CO CZEKAMY. Astro renderuje wyspę jako `<astro-island ... ssr client="load">`
 * i zdejmuje atrybut `ssr`, gdy hydratacja się zakończy. Czekamy więc, aż wyspa
 * **zawierająca to konkretne pole** straci ten atrybut.
 *
 * DOWÓD, nie założenie (zmierzone 2026-12-23 na podglądzie produkcyjnym):
 *   - z zablokowanym chunkiem wyspy React nigdy się nie montuje, a `ssr` zostaje
 *     obecny bezterminowo — czyli atrybut znika WSKUTEK hydratacji, nie z innego powodu;
 *   - przy CPU zdławionym 20x `ssr` jest obecny zaraz po `commit` i znika po ~1,2 s,
 *     dokładnie po pobraniu chunku wyspy;
 *   - wartość wpisana PO zniknięciu `ssr` przeżywa kolejne 3 s pod tym samym dławieniem.
 *
 * DLACZEGO POPRZEDNIA WERSJA NIE DZIAŁAŁA. Ponawiała parę wypełnij-sprawdź przez
 * `toPass`, a jej komentarz twierdził, że „pętla kończy się dopiero wtedy, gdy wartość
 * przeżyła — a to może się stać wyłącznie po hydratacji". To było nieprawdą: `toHaveValue`
 * z sekundowym limitem przechodzi także dla wartości wpisanej tuż przed hydratacją,
 * którą React zmiata chwilę później — już po wyjściu z pętli. Helper zwężał okno
 * wyścigu zamiast je zamknąć, a jego opis obiecywał to drugie. 2026-12-23 wywróciło
 * to trzy testy w jednym przebiegu.
 *
 * Pole spoza jakiejkolwiek wyspy (np. serwerowy formularz zgłoszenia w
 * src/pages/zgloszenie.astro) daje zero pasujących wysp od razu, więc helper
 * jest dla niego zwykłym `fill` i nie szkodzi.
 */
export async function fillHydrated(locator: Locator, value: string): Promise<void> {
  // Najpierw czekamy, az pole w ogole pojawi sie w drzewie. Bez tego kolejna
  // asercja ma dwa nierozroznialne zera: „pole nie lezy w wyspie" (zamierzona
  // degradacja dla formularzy serwerowych) i „wyspy jeszcze nie ma w DOM".
  // W drugim przypadku oczekiwanie na hydratacje zostaloby pominiete i wrocilby
  // dokladnie ten wyscig, ktory ten helper zamyka (lessons.md L-05).
  await locator.waitFor({ state: "attached" });

  const niezhydratyzowana = locator.page().locator("astro-island[ssr]").filter({ has: locator });

  await expect(niezhydratyzowana, "wyspa zawierajaca to pole nie zhydratyzowala sie w zalozonym czasie").toHaveCount(
    0,
    { timeout: 15_000 },
  );

  await locator.fill(value);

  // Asercja domykajaca: po oczekiwaniu powinna przejsc natychmiast. Zostaje na
  // wypadek czegos, czego powyzsze pomiary nie objely — lepiej czerwony test
  // z jasna przyczyna niz formularz odsylajacy „Email is required".
  await expect(locator).toHaveValue(value);
}
