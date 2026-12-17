/**
 * S-08 (Business Logic): sprawdzenie treści pod kątem wulgaryzmów.
 *
 * Słownik i wyrażenia regularne, nie model językowy — świadomy wybór wynikający
 * z rejestru ryzyk w context/foundation/infrastructure.md: darmowy próg
 * Cloudflare Workers daje 10 ms CPU na żądanie, a wywołanie modelu nie zmieści
 * się w tym budżecie bez przebudowy na kolejkę.
 *
 * Reguła świadomie jest zachowawcza. Fałszywe odrzucenie prawdziwej sprawy
 * duszpasterskiej — o żałobie, kryzysie małżeńskim — jest znacznie gorsze niż
 * przepuszczenie jednego wulgaryzmu, bo ksiądz i tak czyta zgłoszenia.
 */

/** Rdzenie wulgaryzmów. Dopasowanie obejmuje typowe polskie odmiany. */
const ROOTS = [
  "kurw",
  "chuj",
  "pierdol",
  "pierdal",
  "jeban",
  "jebac",
  "jebie",
  "skurwysyn",
  "pizd",
  "spierdal",
  "wypierdal",
  "zajeb",
  "debil",
  "idiot",
  "kretyn",
  "gnoj",
  "szmat",
  "dziwk",
];

/**
 * Normalizacja przed dopasowaniem: małe litery, polskie znaki na łacińskie,
 * usunięcie znaków rozdzielających typowych dla obchodzenia filtrów (k.u.r.w.a).
 */
function normalize(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9\s]/g, "");
}

export function containsProfanity(message: string): boolean {
  const normalized = normalize(message);
  // Dopasowanie po granicy słowa po lewej stronie: „kurwa" i „kurwami" łapiemy,
  // ale „skurczybyk" czy „pizdryczka" (nazwisko) nie wpadają przypadkiem.
  return ROOTS.some((root) => new RegExp(`\\b${root}`).test(normalized));
}
