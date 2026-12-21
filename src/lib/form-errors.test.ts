import { describe, expect, it } from "vitest";
import { formErrorMessage, type FormErrorCode } from "./form-errors";
import { HANDLING_NOTE_MAX_LENGTH } from "./handling-note";

/**
 * Lista jest wypisana ręcznie, a nie czytana ze słownika — słownik celowo nie
 * jest eksportowany. Dzięki temu test sprawdza kontrakt widoczny z zewnątrz,
 * a literówka w kodzie wywróci kompilację na typie `FormErrorCode`.
 */
const ZNANE_KODY: FormErrorCode[] = [
  "config_missing",
  "form_invalid",
  "submission_email_invalid",
  "submission_name_too_long",
  "submission_category_invalid",
  "submission_message_too_short",
  "submission_message_too_long",
  "submission_daily_limit",
  "submission_save_failed",
  "not_found",
  "already_confirmed",
  "expired",
  "invalid_code",
  "confirm_token_invalid",
  "confirm_code_invalid",
  "confirm_failed",
  "handle_id_invalid",
  "handle_note_too_long",
  "handle_status_failed",
  "handle_note_save_failed",
  "signin_failed",
  "signup_failed",
  "forgot_email_invalid",
  "reset_password_too_short",
  "reset_password_failed",
];

describe("formErrorMessage", () => {
  it("brak parametru w adresie nie daje komunikatu", () => {
    expect(
      formErrorMessage(null),
      "URLSearchParams.get() zwraca null dla parametru nieobecnego — zwykłe wejście na stronę nie może zapalić ramki alertu",
    ).toBeNull();
  });

  it("pusty parametr nie daje komunikatu", () => {
    expect(
      formErrorMessage(""),
      "adres `?error=` bez wartości to nie błąd — pusta ramka alertu straszyłaby użytkownika bez powodu",
    ).toBeNull();
  });

  it("nieznany kod nie daje komunikatu", () => {
    expect(
      formErrorMessage("cokolwiek_wymyslonego"),
      "fail closed: kod spoza słownika ma zniknąć bez śladu, bo to jedyne, co powstrzymuje podesłanie linku z obcym tekstem",
    ).toBeNull();
  });

  it("gotowy tekst komunikatu w adresie nie przechodzi", () => {
    expect(
      formErrorMessage("Twoje konto zostało zablokowane — zadzwoń pod 500 100 200"),
      "to jest dokładnie ten atak, przed którym broni ten moduł: zdanie z query stringu nie może trafić na ekran aplikacji",
    ).toBeNull();
  });

  it("nazwa z prototypu obiektu nie jest kodem — toString", () => {
    expect(
      formErrorMessage("toString"),
      "sprawdzenie przez operator `in` przepuściłoby `toString` z prototypu i wyświetliło kod funkcji — dlatego Object.hasOwn",
    ).toBeNull();
  });

  it("nazwa z prototypu obiektu nie jest kodem — constructor", () => {
    expect(
      formErrorMessage("constructor"),
      "`constructor` to druga dziura po operatorze `in`; musi być tak samo nieznany jak każdy inny napis",
    ).toBeNull();
  });

  it("nazwa z prototypu obiektu nie jest kodem — __proto__", () => {
    expect(
      formErrorMessage("__proto__"),
      "`__proto__` nie jest własnym kluczem literału obiektowego — gdyby przeszedł, na ekranie wylądowałby zrzut obiektu",
    ).toBeNull();
  });

  it.each(ZNANE_KODY)("znany kod %s ma komunikat po polsku", (kod) => {
    const message = formErrorMessage(kod);

    expect(
      message,
      `kod ${kod} jest emitowany przez endpoint — bez wpisu w słowniku użytkownik zobaczyłby pustą stronę zamiast błędu`,
    ).toBeTruthy();
    expect(
      typeof message === "string" && message.trim().length > 0,
      `komunikat dla ${kod} nie może być pustym napisem — ramka alertu bez treści niczego nie tłumaczy`,
    ).toBe(true);
  });

  it("komunikat o za długiej notatce podaje limit ze stałej", () => {
    expect(
      formErrorMessage("handle_note_too_long"),
      "liczba w komunikacie musi pochodzić z HANDLING_NOTE_MAX_LENGTH, inaczej po zmianie limitu ksiądz czyta nieprawdę",
    ).toContain(String(HANDLING_NOTE_MAX_LENGTH));
  });
});
