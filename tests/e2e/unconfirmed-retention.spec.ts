import { expect, test, type Page } from "@playwright/test";
import {
  deleteSubmissions,
  purgeUnconfirmedSubmissions,
  readConfirmationCode,
  readSubmissionStatus,
  setSubmissionCreatedAt,
  setSubmissionStatus,
  withDb,
} from "./db-client";
import { TEST_CATEGORY_ID, testMessage, uniqueEmail } from "./fixtures";
import { resolveTestEnv } from "./guards";

/**
 * Retencja niepotwierdzonych zgłoszeń — reguła R-32 z destylacji domeny.
 *
 * Asertowane zachowanie: `public.purge_unconfirmed_submissions()`
 * (20261223090000) kasuje dokładnie wiersze `pending_confirmation` starsze niż
 * dwanaście godzin — i nic poza nimi.
 *
 * Łapane regresje: zniknięcie warunku statusu (zabrałoby księdzu potwierdzone
 * i obsłużone sprawy), zniknięcie warunku wieku (kasowałoby zgłoszenie
 * zaraz po wysłaniu, zanim parafianin otworzy skrzynkę), oraz przypadkowy
 * `grant` otwierający publiczną ścieżkę kasowania.
 *
 * **Zakres wywołania jest szerszy niż zasiew testu.** Funkcja nie zna pojęcia
 * „moje dane": zmiata każde niepotwierdzone zgłoszenie starsze niż 12 godzin,
 * a zdalna baza `parish-test` nie jest czyszczona między przebiegami. Zabiera
 * więc przy okazji pozostałości po poprzednich uruchomieniach — wiersze martwe
 * od pół godziny po utworzeniu, bo kod weryfikacyjny wygasa po 30 minutach.
 *
 * Konsekwencja techniczna, i to ona jest tu wiążąca: **asercje stoją wyłącznie
 * na tokenach założonych w tym przebiegu, nigdy na liczbie zwróconej przez
 * funkcję**. Licznik jest niedeterministyczny — zależy od tego, co zostawił
 * poprzedni przebieg — więc równość na nim rozsypywałaby test bez związku
 * z regułą, której dowodzi.
 */

// Zgłoszenia składa parafianin — bez sesji. Żaden krok tego pliku nie wymaga
// konta: statusy, których nie da się osiągnąć bez logowania, zakładamy wprost
// w bazie (patrz komentarz przy wierszu D).
test.use({ storageState: { cookies: [], origins: [] } });

const HOUR_MS = 60 * 60 * 1000;

function hoursAgo(hours: number): Date {
  return new Date(Date.now() - hours * HOUR_MS);
}

/**
 * Tokeny zgłoszeń założonych przez ten plik — rejestr dla sprzątania.
 * Uzupełniany w jedynym miejscu, które te wiersze tworzy.
 */
const seededTokens: string[] = [];

/**
 * Sprzątanie po teście. W `afterEach`, nie na końcu testu, bo ma wykonać się
 * także wtedy, gdy asercja padnie — inaczej czerwony przebieg zostawiałby
 * w bazie wiersze, których nikt już nie posprząta.
 *
 * Część z nich skasowała przed chwilą sama reguła retencji; `deleteSubmissions`
 * nie wymaga, żeby każdy token odpowiadał istniejącemu wierszowi.
 */
test.afterEach(async () => {
  const tokens = seededTokens.splice(0, seededTokens.length);
  await deleteSubmissions(resolveTestEnv(process.cwd()), tokens);
});

/** Składa zgłoszenie formularzem i zwraca token dostępowy. Wzorzec: submission-anonymous.spec.ts. */
async function submitThroughForm(page: Page, scenario: string): Promise<string> {
  const email = uniqueEmail(`retention-${scenario}`);
  test.info().annotations.push({ type: "test-data", description: email });

  await page.goto("/zgloszenie");
  await page.getByLabel(/adres e-mail/i).fill(email);
  await page.getByLabel(/rodzaj sprawy/i).selectOption(TEST_CATEGORY_ID);
  await page.getByLabel(/tre[sś][cć] zg[lł]oszenia/i).fill(testMessage(`retencja, wiersz ${scenario}`));
  await page.getByRole("button", { name: /wy[sś]lij zg[lł]oszenie/i }).click();
  await page.waitForURL(/\/zgloszenie\/wyslane/, { timeout: 20_000 });

  const token = new URL(page.url()).searchParams.get("token");
  if (token === null || token.length === 0) {
    throw new Error(`E2E: zasiew wiersza ${scenario} sie nie powiodl — przekierowanie nie niesie tokenu.`);
  }
  seededTokens.push(token);
  return token;
}

test("czyszczenie usuwa stare niepotwierdzone zgloszenia i zostawia reszte", async ({ page, request, baseURL }) => {
  const env = resolveTestEnv(process.cwd());
  const base = baseURL ?? "";

  // Cztery wiersze różniące się tylko tym, czego po czyszczeniu oczekujemy:
  //   A — 13 h, pending_confirmation -> skasowany
  //   B —  1 h, pending_confirmation -> zostaje (próg od strony młodszej)
  //   C — 13 h, submitted            -> zostaje (warunek statusu)
  //   D — 13 h, handled              -> zostaje (warunek statusu)
  const tokenA = await submitThroughForm(page, "a-stare-niepotwierdzone");
  const tokenB = await submitThroughForm(page, "b-swieze-niepotwierdzone");
  const tokenC = await submitThroughForm(page, "c-stare-potwierdzone");
  const tokenD = await submitThroughForm(page, "d-stare-obsluzone");

  // --- C przechodzi potwierdzenie kodem ---
  // Prawdziwa ścieżka, bo jest tania (jeden POST, bez logowania) i daje testowi
  // kontakt z realną funkcją `confirm_submission`: gdyby to ona przestała
  // ustawiać `submitted`, zasiew padłby tutaj, a nie na asercji retencji.
  const codeC = await readConfirmationCode(env, tokenC);
  const confirmed = await request.post(`${base}/api/submissions/confirm`, {
    form: { token: tokenC, code: codeC },
    maxRedirects: 0,
  });
  expect(confirmed.headers().location, "potwierdzenie kodem sie nie powiodlo").toContain("potwierdzone=1");

  // --- D dostaje status `handled` wprost w bazie ---
  // Sposób, w jaki wiersz doszedł do `handled`, NIE jest przedmiotem tego testu.
  // Retencja ma dowieść, że funkcja kasująca pomija wiersze `handled` — nie że
  // panel księdza umie zamknąć sprawę; to zakres handling-note.spec.ts
  // i unconfirmed-stays-private.spec.ts. Przeprowadzanie pełnej ścieżki UI dla
  // samego warunku wstępnego dokładałoby tu trzeci w zestawie formularz
  // logowania, nic nie wnosząc w zamian.
  await setSubmissionStatus(env, tokenD, "handled");

  // Stan wyjściowy odczytany, zanim cokolwiek skasujemy. Bez tego czerwony test
  // nie odróżniłby „funkcja skasowała za dużo" od „zasiew nigdy się nie udał".
  expect(await readSubmissionStatus(env, tokenC), "wiersz C nie zostal potwierdzony").toBe("submitted");
  expect(await readSubmissionStatus(env, tokenD), "wiersz D nie zostal zamkniety").toBe("handled");

  // --- Cofnięcie czasu zamiast czekania dwunastu godzin ---
  await setSubmissionCreatedAt(env, tokenA, hoursAgo(13));
  await setSubmissionCreatedAt(env, tokenB, hoursAgo(1));
  await setSubmissionCreatedAt(env, tokenC, hoursAgo(13));
  await setSubmissionCreatedAt(env, tokenD, hoursAgo(13));

  // Wynik celowo pomijamy. Nagłówek tego pliku mówi, że asercje stoją wyłącznie
  // na tokenach — a licznik jest niedeterministyczny z dwóch niezależnych powodów:
  // obejmuje cudze wiersze z poprzednich przebiegów, a od czasu wdrożenia
  // harmonogramu (20261223091000) zadanie `0 * * * *` biegnie także na bazie
  // testowej i może uprzedzić to wywołanie, kasując wiersz A wcześniej.
  await purgeUnconfirmedSubmissions(env);

  // A: ma nie istnieć. `readSubmissionStatus` rzuca przy braku wiersza, więc
  // oczekujemy odrzucenia, a nie konkretnego statusu.
  await expect(readSubmissionStatus(env, tokenA)).rejects.toThrow(/brak zgloszenia/);

  expect(await readSubmissionStatus(env, tokenB), "swieze niepotwierdzone zgloszenie zostalo skasowane").toBe(
    "pending_confirmation",
  );
  expect(await readSubmissionStatus(env, tokenC), "potwierdzone zgloszenie zostalo skasowane").toBe("submitted");
  expect(await readSubmissionStatus(env, tokenD), "obsluzone zgloszenie zostalo skasowane").toBe("handled");
});

test("funkcja czyszczaca nie jest wywolywalna przez role aplikacji", async () => {
  const env = resolveTestEnv(process.cwd());

  // Bez tej asercji przypadkowy `grant` w przyszłej migracji otworzyłby
  // publiczną ścieżkę kasowania zgłoszeń i nikt by tego nie zauważył: funkcja
  // działałaby tak samo, a jej wywołanie byłoby nagle w zasięgu klucza, który
  // wozi ze sobą przeglądarka.
  const roles = ["anon", "authenticated", "service_role"];

  const rows = await withDb(env, async (client) => {
    const result = await client.query<{ role_name: string; can_execute: boolean }>(
      `select role_name,
              has_function_privilege(role_name::name, 'public.purge_unconfirmed_submissions()', 'execute')
                as can_execute
         from unnest($1::text[]) as t(role_name)`,
      [roles],
    );
    return result.rows;
  });

  const granted = new Map(rows.map((row) => [row.role_name, row.can_execute]));
  for (const role of roles) {
    // `undefined` zamiast `false` znaczy, ze zapytanie nie zwrocilo wiersza dla
    // tej roli — rownie zly wynik jak nadany grant, bo asercja przestalaby czegokolwiek pilnowac.
    expect(granted.get(role), `rola ${role} moze wywolac funkcje czyszczaca zgloszenia`).toBe(false);
  }
});
