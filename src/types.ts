/** Wspólne typy encji i DTO. */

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
