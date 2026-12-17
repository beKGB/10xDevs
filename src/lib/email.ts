import { BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME } from "astro:env/server";

/**
 * F-02: kanał e-mail transakcyjnego.
 *
 * Brevo przez HTTP API, nie SMTP — Cloudflare Workers nie nadają się do
 * trzymania połączenia SMTP, więc `nodemailer` i pokrewne odpadają.
 *
 * Moduł jest celowo bezstanowy i ma jedną funkcję publiczną. Gdyby kiedyś
 * zmienił się dostawca, podmienia się wyłącznie treść `send()`.
 */

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

export type EmailResult =
  { ok: true } | { ok: false; reason: "not_configured" } | { ok: false; reason: "send_failed"; detail: string };

/** Czy kanał e-mail jest skonfigurowany. Pozwala wywołującemu odróżnić brak konfiguracji od awarii. */
export function isEmailConfigured(): boolean {
  return Boolean(BREVO_API_KEY && BREVO_SENDER_EMAIL);
}

interface SendArgs {
  to: string;
  subject: string;
  /** Treść tekstowa. Celowo bez HTML — mniej powodów, żeby trafić do spamu. */
  text: string;
}

export async function send({ to, subject, text }: SendArgs): Promise<EmailResult> {
  if (!BREVO_API_KEY || !BREVO_SENDER_EMAIL) {
    return { ok: false, reason: "not_configured" };
  }

  const response = await fetch(BREVO_ENDPOINT, {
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

  if (!response.ok) {
    // Treść odpowiedzi trafia wyłącznie do logów serwera, nigdy do parafianina.
    const detail = await response.text();
    return { ok: false, reason: "send_failed", detail: `${response.status}: ${detail.slice(0, 300)}` };
  }

  return { ok: true };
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
