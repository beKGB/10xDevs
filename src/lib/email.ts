import { BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME } from "astro:env/server";
import { logFailure as sharedLogFailure, logWarning } from "@/lib/logging";

/**
 * F-02: kanał e-mail transakcyjnego.
 *
 * Brevo przez HTTP API, nie SMTP — Cloudflare Workers nie nadają się do
 * trzymania połączenia SMTP, więc `nodemailer` i pokrewne odpadają.
 *
 * Moduł jest celowo bezstanowy i ma jedną funkcję publiczną. Gdyby kiedyś
 * zmienił się dostawca, podmienia się wyłącznie treść `send()`.
 *
 * F-01: moduł jest też jedynym miejscem, które zna wszystkie stany awarii
 * kanału, więc tu — a nie u wywołujących — żyje logowanie. Jedno `console.error`
 * pokrywa każdą ścieżkę, także tę, której wyniku nikt nie sprawdza.
 */

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

export type EmailResult =
  | { ok: true }
  | { ok: false; reason: "not_configured" }
  | { ok: false; reason: "send_failed"; detail: string }
  | { ok: false; reason: "network_error"; detail: string };

/** Nieudany wynik wysyłki. Każdy taki wynik przechodzi przez `logFailure()`. */
type EmailFailure = Extract<EmailResult, { ok: false }>;

/** Kody przyczyn awarii. To one jadą do adresu w parametrze `mail=`. */
export type EmailFailureReason = EmailFailure["reason"];

/**
 * Jedyne miejsce, w którym awaria kanału zostawia ślad.
 *
 * Do logu trafia **wyłącznie** kod przyczyny i szczegół techniczny od dostawcy
 * (status HTTP, fragment odpowiedzi, komunikat wyjątku). Temat ani treść
 * wiadomości nie trafiają tu nigdy — bariera prywatności z PRD obejmuje każdy
 * etap procesu, a log jest etapem.
 *
 * Składanie wpisu przeniesione do `@/lib/logging` (2026-12-22): ten wzorzec był
 * jedyną ścieżką w aplikacji zostawiającą ślad, więc został uogólniony dla
 * pozostałych obszarów. Pola `reason` i `detail` zachowane co do nazwy, żeby
 * wcześniejsze wpisy w Workers Logs pozostały porównywalne z nowymi.
 *
 * `not_configured` schodzi na poziom ostrzeżenia: to stan wyłączony świadomie
 * konfiguracją, a nie incydent. Dopóki logował się jako błąd, alert na liczbę
 * błędów nie odróżniał wyłączonego kanału od dostawcy zwracającego 401.
 */
function logFailure(failure: EmailFailure): EmailFailure {
  const detail = "detail" in failure ? failure.detail : "brak szczegółu";
  const zapisz = failure.reason === "not_configured" ? logWarning : sharedLogFailure;
  zapisz("email", "wysylka_nieudana", { reason: failure.reason, detail });
  return failure;
}

/**
 * Odczytuje ciało odpowiedzi dostawcy, nie pozwalając mu wywrócić żądania.
 *
 * **Dlaczego osobna funkcja.** `await response.text()` leżał POZA blokiem
 * `try`, który obejmował wyłącznie `fetch`. Zerwany strumień przy odczycie
 * wypuszczał wyjątek z `send()`, a w `src/pages/api/submissions.ts` nie ma
 * żadnego `catch` — parafianin dostawał stronę 500 i tracił `access_token`
 * do własnej sprawy.
 *
 * To jest dokładnie ten scenariusz, który komentarz przy `catch` powyżej
 * opisuje jako naprawiony: tamta poprawka objęła jedną z dwóch dróg wyjścia
 * z funkcji. Druga została otwarta aż do audytu z 2026-12-22.
 *
 * Nieudany odczyt degraduje `detail`, zamiast przerywać wysyłkę — zgłoszenie
 * jest już zapisane, więc utrata szczegółu technicznego jest nieporównanie
 * tańsza niż utrata dostępu do sprawy.
 */
export async function odczytajCialo(response: Pick<Response, "text">): Promise<string> {
  try {
    return await response.text();
  } catch {
    return "<nie udalo sie odczytac ciala odpowiedzi>";
  }
}

interface SendArgs {
  to: string;
  subject: string;
  /** Treść tekstowa. Celowo bez HTML — mniej powodów, żeby trafić do spamu. */
  text: string;
}

export async function send({ to, subject, text }: SendArgs): Promise<EmailResult> {
  if (!BREVO_API_KEY || !BREVO_SENDER_EMAIL) {
    return logFailure({ ok: false, reason: "not_configured" });
  }

  let response: Response;
  try {
    response = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": BREVO_API_KEY,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { email: BREVO_SENDER_EMAIL, name: BREVO_SENDER_NAME },
        to: [{ email: to }],
        subject,
        textContent: text,
      }),
    });
  } catch (error) {
    // Awaria DNS, zerwane połączenie, timeout runtime'u. Bez tego `catch`
    // wyjątek wylatywał z `send()` i zabierał ze sobą wygenerowany token —
    // parafianin dostawał stronę 500 i tracił dostęp do własnego zgłoszenia.
    const detail = error instanceof Error ? error.message : "nieznany błąd sieci";
    return logFailure({ ok: false, reason: "network_error", detail: detail.slice(0, 300) });
  }

  if (!response.ok) {
    // Treść odpowiedzi trafia wyłącznie do logu Workers (patrz `logFailure`),
    // nigdy do parafianina.
    const detail = await odczytajCialo(response);
    return logFailure({ ok: false, reason: "send_failed", detail: `${response.status}: ${detail.slice(0, 300)}` });
  }

  return { ok: true };
}

/** Awaria chwilowa — dostawca albo sieć. Za kilka minut może się udać. */
const RETRY_MESSAGE = "Spróbuj wysłać zgłoszenie ponownie za kilka minut.";

/** Kanał nie jest skonfigurowany. Ponawianie nic nie da, trzeba innego kanału. */
const DISABLED_MESSAGE = "Wysyłanie wiadomości e-mail jest wyłączone — skontaktuj się z parafią.";

/** Kod obecny, ale spoza słownika (np. `mail=0` ze starszego przekierowania). */
const UNKNOWN_FAILURE_MESSAGE = "Wiadomość nie została wysłana — skontaktuj się z parafią.";

/**
 * Jedyne źródło komunikatów o nieudanej wysyłce. Klucz trafia do adresu,
 * wartość na ekran — ten sam wzorzec co `src/lib/form-errors.ts`.
 *
 * Trzy kody, dwa komunikaty: `send_failed` i `network_error` to dla parafianina
 * ta sama instrukcja, bo obie awarie są chwilowe.
 */
const EMAIL_FAILURE_MESSAGES: Record<EmailFailureReason, string> = {
  not_configured: DISABLED_MESSAGE,
  send_failed: RETRY_MESSAGE,
  network_error: RETRY_MESSAGE,
};

/**
 * Zamienia surową wartość parametru `mail` na komunikat dla parafianina.
 *
 * Funkcja jest totalna — nigdy nie rzuca i nie ma kanału błędu. Przyjmuje
 * `string | null`, bo `URLSearchParams.get()` zwraca dla nieobecnego parametru
 * `null`, nigdy `undefined` (lekcja L-02).
 *
 * `null` oznacza ścieżkę sukcesu: parametru nie ma, więc wysyłka się udała.
 * Wartość nieznana, ale obecna, daje komunikat ogólny — nigdy własną treść,
 * żeby adresem nie dało się podstawić parafianinowi dowolnego zdania.
 */
export function emailFailureMessage(raw: string | null): string | null {
  if (raw === null || raw === "") return null;

  // Object.hasOwn, a nie operator `in` — `in` znalazłby też `toString`
  // i `constructor` z prototypu. Ten sam powód co w `src/lib/form-errors.ts`.
  return Object.hasOwn(EMAIL_FAILURE_MESSAGES, raw)
    ? EMAIL_FAILURE_MESSAGES[raw as EmailFailureReason]
    : UNKNOWN_FAILURE_MESSAGE;
}

/** FR-003: e-mail z treścią zgłoszenia i kodem weryfikacyjnym. */
export function confirmationEmail(args: {
  code: string;
  categoryLabel: string;
  message: string;
  confirmUrl: string;
  statusUrl: string;
}) {
  return {
    subject: `Potwierdź zgłoszenie — kod ${args.code}`,
    text: [
      "Dzień dobry,",
      "",
      "otrzymaliśmy Twoje zgłoszenie do księdza. Aby trafiło do niego naprawdę,",
      "potwierdź je kodem:",
      "",
      `    ${args.code}`,
      "",
      `Wpisz go na stronie: ${args.confirmUrl}`,
      "",
      "Kod jest ważny przez 30 minut. Po tym czasie trzeba wysłać zgłoszenie ponownie.",
      "",
      "— — —",
      `Rodzaj sprawy: ${args.categoryLabel}`,
      "Treść Twojej wiadomości:",
      "",
      args.message,
      "— — —",
      "",
      `Status sprawy sprawdzisz tutaj: ${args.statusUrl}`,
      "",
      "Jeśli to nie Ty wysyłałeś to zgłoszenie, zignoruj tę wiadomość —",
      "bez wpisania kodu nic nie trafi do księdza.",
    ].join("\n"),
  };
}

/**
 * Business Logic (S-08): zgłoszenie odrzucone jako obraźliwe.
 * Parafianin dostaje tę wiadomość ZAMIAST kodu weryfikacyjnego.
 */
export function rejectionEmail() {
  return {
    subject: "Twoje zgłoszenie nie zostało wysłane",
    text: [
      "Dzień dobry,",
      "",
      "Twoje zgłoszenie nie zostało przekazane księdzu, ponieważ system uznał",
      "jego treść za obraźliwą.",
      "",
      "Jeśli to pomyłka, napisz sprawę jeszcze raz innymi słowami —",
      "formularz jest cały czas dostępny.",
    ].join("\n"),
  };
}
