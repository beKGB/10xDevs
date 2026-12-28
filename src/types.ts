/** Wspólne typy encji i DTO. */

import type { Database as Wygenerowany } from "@/db/database.types";

/**
 * Schemat bazy, zwężony o to, czego generator nie jest w stanie zobaczyć.
 *
 * `submissions.status` jest w Postgresie kolumną `text` z więzem CHECK
 * (`submissions_status_check`, migracja 20261217090000), a nie typem
 * wyliczeniowym. Generator widzi więc `string` i tylko tyle może wypisać —
 * więzy CHECK nie są częścią typu kolumny. Unia `SubmissionStatus` niżej
 * jest węższa i to ona ma obowiązywać w kodzie.
 *
 * Bez tego zwężenia sparametryzowanie klienta POGORSZYŁOBY kontrolę typów
 * akurat w tym polu: `string` wchodzi wszędzie tam, gdzie dziś wolno tylko
 * trzy wartości. Przecięcie typów zawęża (`string & SubmissionStatus`
 * redukuje się do unii), więc reszta schematu zostaje nietknięta.
 *
 * Gdyby kiedyś `status` stał się prawdziwym typem wyliczeniowym w Postgresie,
 * to zwężenie przestanie być potrzebne — generator odda wtedy unię sam.
 */
export type Database = Wygenerowany & {
  public: {
    Tables: {
      submissions: {
        Row: { status: SubmissionStatus };
        Insert: { status?: SubmissionStatus };
        Update: { status?: SubmissionStatus };
      };
    };
    // `submission_status` zwraca tę samą kolumnę `status`, więc wymaga tego
    // samego zwężenia — generator opisuje ją jako `string` i tutaj też.
    Functions: {
      submission_status: { Returns: SubmissionStatusView[] };
    };
  };
};

/**
 * Cykl życia zgłoszenia:
 *   pending_confirmation — zapisane, czeka na kod weryfikacyjny (S-01)
 *   submitted            — potwierdzone kodem, widoczne dla księdza (S-03)
 *   handled              — oznaczone przez księdza jako obsłużone (S-06)
 */
export type SubmissionStatus = "pending_confirmation" | "submitted" | "handled";

/** Wiersz tabeli `public.submissions`. */
export interface Submission {
  id: string;
  created_at: string;
  email: string;
  full_name: string | null;
  category_id: string;
  message: string;
  is_urgent: boolean;
  status: SubmissionStatus;
  access_token: string;
  /** Notatka księdza przy zamykaniu sprawy (FR-012). `null` znaczy „bez notatki". */
  handling_note: string | null;
}

/** Dane zapisywane przy składaniu zgłoszenia (FR-002). */
export type NewSubmissionDto = Pick<
  Submission,
  "email" | "full_name" | "category_id" | "message" | "is_urgent" | "access_token"
>;

/**
 * Widok zwracany przez `public.submission_status(token)` — celowo bez treści,
 * adresu i imienia. Bariera prywatności z PRD: link pokazuje status, nie treść.
 */
export interface SubmissionStatusView {
  status: SubmissionStatus;
  created_at: string;
  category_id: string;
  is_urgent: boolean;
}
