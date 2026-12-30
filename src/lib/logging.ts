/**
 * Jedyne miejsce, które wie, jak wygląda wpis diagnostyczny w tej aplikacji.
 *
 * **Dlaczego ten moduł istnieje.** Audyt obserwowalności z 2026-12-22 wykazał,
 * że w całym `src/` były dwa wywołania `console.*`, oba w `email.ts`, a dwanaście
 * miejsc odczytywało obiekt błędu z Supabase wyłącznie po to, żeby wybrać kod
 * przekierowania, i porzucało go. Wzorzec, który tu uogólniamy, pochodzi wprost
 * z `email.ts:33-48` — to on był jedyną ścieżką zostawiającą ślad.
 *
 * **Potok to Cloudflare Workers Logs**, włączone w `wrangler.jsonc`. Łapie
 * nieobsłużone wyjątki i wywołania `console.*`. Nie ma trackera błędów i ten
 * moduł go nie zastępuje — wybór trackera to decyzja z `/10x-infra-research`.
 *
 * **Reguła prywatności żyje tutaj, nie w dyscyplinie wywołujących.** Bariera
 * z PRD („treść nie jest widoczna dla nikogo poza księdzem na żadnym etapie")
 * obejmuje także log, bo log jest etapem. Dlatego `LogContext` przyjmuje
 * wyłącznie wartości proste, a `sanitizeContext()` wycina klucze, które z nazwy
 * niosą dane osobowe albo treść. Dwanaście miejsc wywołania nie musi o tym
 * pamiętać — wystarczy, że pamięta jedno.
 */

/** Obszar aplikacji, z którego pochodzi wpis. Staje się prefiksem wyszukiwalnym w `wrangler tail`. */
export type LogArea =
  | "config"
  | "email"
  | "submission"
  | "confirm"
  | "status"
  | "dashboard"
  | "home"
  | "handle"
  // Osobny obszar od `handle`, mimo że oba obsługują panel: usunięcie jest
  // jedynym zdarzeniem w tej aplikacji, po którym wiersza już nie ma, więc wpis
  // w logu bywa jedynym śladem, że sprawa w ogóle istniała. Wspólny prefiks
  // kazałby filtrować po nazwie zdarzenia zamiast po obszarze.
  | "delete"
  | "auth";

/**
 * Kontekst wpisu: wyłącznie wartości proste.
 *
 * Typ świadomie nie dopuszcza obiektów ani tablic — zagnieżdżona struktura
 * przemyciłaby treść zgłoszenia obok pola, które wygląda niewinnie.
 */
export type LogContext = Record<string, string | number | boolean | null | undefined>;

/**
 * Klucze, które nigdy nie trafiają do logu, nawet przekazane przez pomyłkę.
 *
 * Lista celuje w **nazwy**, nie w wartości — wartości nie da się sprawdzić, a
 * nazwy pól w tym projekcie są stałe. `access_token` i `submission_id` NIE są
 * tu wymienione: identyfikują wiersz, nie człowieka, i bez nich log nie
 * odpowiada na pierwsze pytanie operacyjne — którego zgłoszenia dotyczy awaria.
 */
const ZAKAZANE_KLUCZE = [
  "message",
  "tresc",
  "treść",
  "body",
  "text",
  "email",
  "adres",
  "full_name",
  "name",
  "nazwisko",
  "handling_note",
  "notatka",
  "note",
  "password",
  "haslo",
  "hasło",
  "token",
  "code",
  "kod",
  "secret",
  "key",
  "authorization",
  "cookie",
];

/**
 * Klucze przepuszczane mimo trafienia w listę zakazaną.
 *
 * `access_token` zawiera człon `token`, `error_message` człon `message` — ale
 * oba niosą diagnostykę, nie treść parafianina. Wyjątek nie jest wygodą: bez
 * `error_message` wpis mówi wyłącznie „coś padło", a to mniej niż nic, bo
 * wygląda na diagnostykę.
 *
 * Wykryte przy weryfikacji fazy 3: odebranie uprawnienia do `is_parish_admin`
 * dawało wpis `admin_check_failed error_code=42501 error_message=<pominieto>`.
 * Kod błędu był, przyczyna zniknęła.
 *
 * **Dlaczego `error_message` jest tu bezpieczny, a `details` nadal nie.**
 * Postgres wstawia wartości wiersza do pola `detail` („Failing row contains…"),
 * nie do `message` — w `message` stoi nazwa relacji i nazwa ograniczenia.
 * Dlatego `errorFields()` przepisuje `message`, a `details` i `hint` pomija.
 */
const DOZWOLONE_MIMO_WSZYSTKO = [
  "access_token",
  "submission_id",
  "user_id",
  "error_code",
  "error_name",
  "error_message",
  "status_code",
  // `provider_code` zawiera człon `code`. Bez tego wpisu cały
  // `provider_error_in_url` schodził do `<pominieto>` i niósł samą ścieżkę.
  "provider_code",
];

const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/gu;

// Reguła `no-control-regex` łapie znaki sterujące wstawione do wzorca przez
// pomyłkę. Tutaj są całym celem wzorca, więc wyjątek jest punktowy i opisany.
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f]/gu;

function keyIsForbidden(key: string): boolean {
  const lower = key.toLowerCase();
  if (DOZWOLONE_MIMO_WSZYSTKO.includes(lower)) return false;
  return ZAKAZANE_KLUCZE.some((forbidden) => lower === forbidden || lower.includes(forbidden));
}

/**
 * Wycina klucze niosące dane osobowe lub treść i pomija puste wartości.
 *
 * Zakazany klucz nie jest po cichu usuwany — zostaje zastąpiony znacznikiem
 * `<pominieto>`. Cicha utrata pola wyglądałaby w logu jak pole, którego nigdy
 * nie przekazano, a to dwie różne informacje przy diagnozowaniu.
 */
/**
 * Zamienia znaki sterujące na spacje.
 *
 * Wpis jest JEDNĄ linią tekstu, a potok traktuje linię jako rekord. Wartość
 * z nową linią rozbija więc jeden wpis na dwa, z których drugi wygląda jak
 * autentyczne zdarzenie aplikacji. To nie jest teoria: `detail` niesie ciało
 * odpowiedzi Brevo (JSON z nowymi liniami), a `error_message` tekst od
 * dostawcy — wpisy rozpadały się przy zwykłym ruchu, nie tylko pod atakiem.
 *
 * Czyszczenie stoi TUTAJ, a nie w miejscach wywołania, z tego samego powodu
 * co reguła prywatności: wywołujący nie ma o tym pamiętać.
 */
function jednaLinia(value: string): string {
  return value.replace(CONTROL_RE, " ");
}

/**
 * Wycina adresy e-mail z WARTOŚCI.
 *
 * Osłona prywatności działa po NAZWIE klucza, a nazwa nie wystarcza, gdy wartość
 * pochodzi od zewnętrznego dostawcy. `detail` niesie ciało odpowiedzi Brevo,
 * a `error_message` tekst od GoTrue — żądanie do obu szło z adresem parafianina
 * w środku, więc nic nie gwarantuje, że nie wróci on w ich własnym komunikacie
 * (przeglad implementacji 2026-12-23, F7).
 *
 * Wzorzec jest celowo szeroki: lepiej zamienić na `<adres>` coś, co adresem nie
 * było, niż przepuścić adres. To jest ta sama logika fail-closed, co przy kluczach.
 */
function bezAdresow(value: string): string {
  return value.replace(EMAIL_RE, "<adres>");
}

function sanitizeContext(context: LogContext): string {
  return Object.entries(context)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${key}=${keyIsForbidden(key) ? "<pominieto>" : bezAdresow(jednaLinia(String(value)))}`)
    .join(" ");
}

function compose(area: LogArea, event: string, context: LogContext): string {
  const tail = sanitizeContext(context);
  return tail ? `[${area}] ${event} ${tail}` : `[${area}] ${event}`;
}

/**
 * Awaria. Ląduje w Workers Logs jako błąd, więc nadaje się pod alert.
 *
 * `event` to krótki kod zdarzenia w konwencji `rzecz_co_sie_stalo`
 * (`insert_failed`, `rpc_failed`, `session_check_failed`) — stabilny, bo po nim
 * filtruje się logi. Nie jest to zdanie dla człowieka.
 */
export function logFailure(area: LogArea, event: string, context: LogContext = {}): void {
  console.error(compose(area, event, context));
}

/**
 * Stan nienormalny, który nie jest jeszcze awarią — kanał wyłączony konfiguracją,
 * odrzucone żądanie bota.
 *
 * Osobny poziom ma konkretny powód: `email.ts` logował `not_configured` jako
 * `console.error`, przez co każdy alert na liczbę błędów nie odróżniał
 * „kanał celowo wyłączony" od „dostawca zwraca 401 od godziny".
 */
export function logWarning(area: LogArea, event: string, context: LogContext = {}): void {
  console.warn(compose(area, event, context));
}

/**
 * Zdarzenie udane. Linia bazowa, względem której cisza cokolwiek znaczy.
 *
 * Bez wpisów sukcesu spadek do zera jest nieodróżnialny od normalnego dnia bez
 * ruchu — to jest ślepota, którą audyt nazwał brakiem pulsu. Używać oszczędnie:
 * dwa zdarzenia na zgłoszenie, nie więcej.
 */
export function logSuccess(area: LogArea, event: string, context: LogContext = {}): void {
  console.log(compose(area, event, context));
}

/**
 * Sprowadza nieznany obiekt błędu do pól nadających się do logu.
 *
 * Supabase zwraca różne kształty zależnie od warstwy: PostgREST daje
 * `{ code, message, details, hint }`, GoTrue `{ status, name, message }`,
 * a wyjątek runtime'u zwykły `Error`. Wywołujący nie powinien tego rozstrzygać
 * — stąd `unknown` na wejściu.
 *
 * `details` i `hint` celowo nie są przepisywane: przy naruszeniu ograniczenia
 * Postgres potrafi wstawić tam fragment wiersza, czyli treść zgłoszenia.
 */
export function errorFields(error: unknown): LogContext {
  if (error === null || error === undefined) {
    return { error_code: "brak" };
  }
  if (typeof error === "object") {
    const e = error as Record<string, unknown>;
    return {
      error_code: typeof e.code === "string" || typeof e.code === "number" ? e.code : undefined,
      status_code: typeof e.status === "number" ? e.status : undefined,
      error_name: typeof e.name === "string" ? e.name : undefined,
      error_message: typeof e.message === "string" ? e.message.slice(0, 300) : undefined,
    };
  }
  // Tu `error` nie jest już obiektem ani `null` — zostaje wartość prosta.
  // Jawne zawężenie, bo `String(unknown)` na obiekcie dałoby „[object Object]”,
  // czyli wpis gorszy niż jego brak: wygląda jak diagnostyka, a nią nie jest.
  const prymityw = error as string | number | boolean | symbol | bigint;
  return { error_message: String(prymityw).slice(0, 300) };
}
