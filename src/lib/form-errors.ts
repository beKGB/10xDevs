/**
 * Komunikaty błędów formularzy pokazywane po przekierowaniu (`?error=<kod>`).
 *
 * Adres niesie **kod**, nigdy gotowy tekst. Wcześniej endpointy wpisywały treść
 * komunikatu wprost w query string, a strony renderowały ją prosto z adresu —
 * każdy mógł więc podesłać parafianinowi link wyświetlający dowolne zdanie
 * w ramce alertu aplikacji (XSS nie, Astro escapuje; phishing tak). Przy okazji
 * `signin`/`signup` przepuszczały surowy `error.message` z Supabase, czyli
 * angielskie komunikaty backendu.
 *
 * Reguła jest więc odwrotna: strona renderuje komunikat **wyłącznie dla kodu,
 * który tu stoi**. Kod nieznany, pusty albo brakujący nie pokazuje nic
 * (fail closed) — lepiej żadnego komunikatu niż cudzy tekst.
 *
 * Wzorzec jest w repo starszy niż ten moduł: `src/pages/api/submissions/confirm.ts`
 * od początku mapował kody z funkcji SQL (`not_found`, `expired`, …) na polski
 * tekst. Tu jest to samo, tylko mapowanie przeniosło się na drugi koniec
 * przekierowania, a kody z bazy przechodzą przez adres nietknięte.
 */

import { HANDLING_NOTE_MAX_LENGTH } from "@/lib/handling-note";

/**
 * Jedyne źródło komunikatów. Klucz trafia do adresu, wartość na ekran.
 *
 * Teksty są przeniesione dosłownie z miejsc, w których dotąd żyły (schematy zod
 * i gałęzie błędów w endpointach) — zmiana miała przestawić kanał, nie słownictwo.
 */
const FORM_ERROR_MESSAGES = {
  // Wspólne
  /** Brak konfiguracji Supabase. Parafianina nie obchodzi nazwa usługi — dostaje zdanie po polsku. */
  /** Zod odrzucił pole, dla którego nie mamy osobnego kodu. Ostatnia deska ratunku każdego mapowania. */
  form_invalid: "Formularz zawiera błąd",

  // Zgłoszenie — src/pages/api/submissions.ts → /zgloszenie
  submission_email_invalid: "To nie wygląda na poprawny adres e-mail",
  submission_name_too_long: "Imię i nazwisko są za długie",
  submission_category_invalid: "Wybierz rodzaj sprawy z listy",
  submission_message_too_short: "Opisz sprawę w co najmniej 10 znakach",
  submission_message_too_long: "Wiadomość jest za długa — zmieść się w 5000 znakach",
  /**
   * FR-005: wyzwalacz submissions_daily_limit.
   *
   * NIE pisz tu „jutro". Okno wyzwalacza jest **przesuwne, 24-godzinne**
   * (`created_at >= now() - interval '1 day'`, 20261217122000:22-25), a nie
   * kalendarzowe: kto wyczerpał limit o 23:50, odzyska miejsce następnego dnia
   * o 23:50, nie o północy. Poprzednia treść obiecywała to drugie — rozbieżność
   * D-05 z destylacji domeny.
   *
   * Nie obiecujemy też krótszego terminu dla zgłoszeń niepotwierdzonych, choć
   * tym retencja kasuje wiersz już po 12 godzinach (20261223090000), więc miejsce
   * wraca wcześniej. Lepiej, żeby parafianin spróbował przed czasem i mu się
   * udało, niż żeby czekał na termin, którego nie umiemy dotrzymać.
   */
  submission_daily_limit:
    "Z tego adresu e-mail wysłano już 3 zgłoszenia w ciągu ostatniej doby. " +
    "Kolejne będzie można wysłać, gdy od najstarszego z nich minie 24 godziny.",

  // Potwierdzenie — src/pages/api/submissions/confirm.ts → /zgloszenie/potwierdz/<token>
  //
  // Cztery pierwsze kody przychodzą wprost z funkcji SQL `confirm_submission`.
  // Endpoint przekazuje je dalej zamiast tłumaczyć na tekst u siebie.
  not_found: "Nie znaleziono zgłoszenia dla tego linku.",
  already_confirmed: "To zgłoszenie zostało już potwierdzone.",
  expired: "Kod stracił ważność. Wyślij zgłoszenie jeszcze raz, a dostaniesz nowy.",
  invalid_code: "Kod się nie zgadza. Sprawdź go w wiadomości e-mail.",
  confirm_token_invalid: "Nieprawidłowy link",
  confirm_code_invalid: "Kod składa się z sześciu cyfr",
  confirm_failed: "Nie udało się potwierdzić. Spróbuj ponownie.",

  // Panel księdza — src/pages/api/submissions/handle.ts → /dashboard
  handle_id_invalid: "Nieprawidłowy identyfikator zgłoszenia",
  /** Limit z `HANDLING_NOTE_MAX_LENGTH`, nie z literału — schemat zod i atrybut `maxlength` liczą z tej samej stałej. */
  handle_note_too_long: `Notatka jest za długa — zmieść się w ${HANDLING_NOTE_MAX_LENGTH} znakach`,
  handle_status_failed: "Nie udało się zmienić statusu zgłoszenia",
  handle_note_save_failed: "Nie udało się zapisać notatki",

  // Usunięcie zgłoszenia — src/pages/api/submissions/delete.ts → /dashboard
  //
  // `delete_failed` jest jednym kodem dla dwóch przyczyn: odmowy polityki
  // i wiersza, którego już nie ma. Dla księdza to jedno zdarzenie („ta sprawa
  // się nie skasowała"), a rozróżnienie jest sygnałem operacyjnym — idzie
  // do logu, nie na ekran. Ten sam podział co przy `handle_status_failed`.
  delete_id_invalid: "Nieprawidłowy identyfikator zgłoszenia",
  delete_failed: "Nie udało się usunąć zgłoszenia",

  // Auth — src/pages/api/auth/*.ts → /auth/*
  //
  // Jeden kod na nieudaną operację Supabase. Surowy `error.message` nie ma tu
  // wstępu: jest po angielsku i opisuje backend, a nie to, co użytkownik ma zrobić.
  signin_failed: "Nie udało się zalogować. Sprawdź adres e-mail i hasło.",
  auth_unavailable: "Logowanie jest chwilowo niedostępne. To problem po naszej stronie — spróbuj za chwilę.",
  signup_failed: "Nie udało się założyć konta. Sprawdź adres e-mail i hasło, a potem spróbuj ponownie.",
  forgot_email_invalid: "To nie wygląda na poprawny adres e-mail",
  reset_password_too_short: "Hasło musi mieć co najmniej 8 znaków",
  /**
   * Wymiana kodu z e-maila na sesje nie powiodla sie.
   *
   * Osobny kod od `reset_link_expired`, bo to dwie rozne rzeczy: link zuzyty
   * przez czlowieka kontra awaria wymiany. Dotad oba konczyly sie tym samym
   * zdaniem i nie dalo sie ich rozroznic ani na ekranie, ani w logu.
   */
  reset_link_invalid:
    "Nie udało się otworzyć linku z e-maila. Jeśli klikałeś go już wcześniej, poproś o nowy; jeśli nie — spróbuj ponownie za chwilę.",
  reset_password_failed: "Nie udało się zapisać nowego hasła. Spróbuj ponownie.",
} as const;

/** Kody, które wolno wpisać do `?error=`. Każdy inny napis strona zignoruje. */
export type FormErrorCode = keyof typeof FORM_ERROR_MESSAGES;

/**
 * Zamienia surową wartość parametru `error` na komunikat do wyświetlenia.
 *
 * Funkcja jest totalna — nigdy nie rzuca i nie ma kanału błędu, tak samo jak
 * `parseSubmissionFilters` i `normalizeHandlingNote`. Zwraca `null` dla wartości
 * brakującej, pustej i nieznanej; wywołujący renderuje ramkę alertu tylko wtedy,
 * gdy dostał tekst.
 */
export function formErrorMessage(raw: string | null): string | null {
  if (raw === null || raw === "") return null;

  // Object.hasOwn, a nie operator `in` — `in` znalazłby też `toString`
  // i `constructor` z prototypu, czyli `?error=toString` wyświetliłby kod funkcji.
  // Ten sam powód co w `src/lib/submission-filters.ts`.
  return Object.hasOwn(FORM_ERROR_MESSAGES, raw) ? FORM_ERROR_MESSAGES[raw as FormErrorCode] : null;
}
