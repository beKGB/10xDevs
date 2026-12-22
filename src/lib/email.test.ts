import { describe, expect, it } from "vitest";
import { emailFailureMessage, odczytajCialo, type EmailFailureReason } from "./email";

/**
 * Kody wypisane ręcznie, a nie czytane ze słownika — słownik celowo nie jest
 * eksportowany. Test sprawdza kontrakt widoczny z zewnątrz, a literówka
 * wywróci kompilację na typie `EmailFailureReason`.
 */
const KODY_PRZYCZYN: EmailFailureReason[] = ["not_configured", "send_failed", "network_error"];

describe("emailFailureMessage", () => {
  it("brak parametru w adresie nie daje komunikatu", () => {
    expect(
      emailFailureMessage(null),
      "URLSearchParams.get() zwraca null dla parametru nieobecnego — udana wysyłka nie może zapalić ramki awarii",
    ).toBeNull();
  });

  it("pusty parametr nie daje komunikatu", () => {
    expect(
      emailFailureMessage(""),
      "adres `?mail=` bez wartości nie niesie przyczyny — pusta ramka awarii straszyłaby parafianina bez powodu",
    ).toBeNull();
  });

  it.each(KODY_PRZYCZYN)("kod %s daje niepusty komunikat po polsku", (kod) => {
    const message = emailFailureMessage(kod);

    expect(
      message,
      `kod ${kod} emituje endpoint zgłoszenia — bez komunikatu parafianin nie dowie się, że kod nie dotarł`,
    ).toBeTruthy();
    expect(
      typeof message === "string" && message.trim().length > 0,
      `komunikat dla ${kod} nie może być pustym napisem — ramka bez treści niczego nie tłumaczy`,
    ).toBe(true);
  });

  it("awaria dostawcy i awaria sieci mówią parafianinowi to samo", () => {
    expect(
      emailFailureMessage("network_error"),
      "obie awarie są chwilowe, więc instrukcja jest identyczna — rozróżnia je log, nie parafianin",
    ).toBe(emailFailureMessage("send_failed"));
  });

  it("wyłączony kanał mówi co innego niż awaria chwilowa", () => {
    expect(
      emailFailureMessage("not_configured"),
      "ponawianie przy wyłączonym kanale nigdy nie zadziała — to jest cały powód rozróżniania przyczyn na stronie",
    ).not.toBe(emailFailureMessage("send_failed"));
  });

  it("nieznany kod daje komunikat ogólny, a nie ścieżkę sukcesu", () => {
    expect(
      emailFailureMessage("0"),
      "adresy `&mail=0` z przekierowań sprzed tej zmiany niosą obecną, ale nieznaną wartość — nadal oznaczają awarię",
    ).toBeTruthy();
  });

  it("nieznany kod nie wraca na ekran jako własna treść", () => {
    expect(
      emailFailureMessage("Twoje konto zostało zablokowane — zadzwoń pod 500 100 200"),
      "zdanie z query stringu nie może trafić do ramki aplikacji — to ten sam atak, przed którym broni form-errors",
    ).not.toContain("500 100 200");
  });

  it("nazwa z prototypu obiektu nie jest kodem — toString", () => {
    expect(
      emailFailureMessage("toString"),
      "sprawdzenie przez operator `in` przepuściłoby `toString` z prototypu i wyświetliło kod funkcji — dlatego Object.hasOwn",
    ).toBe(emailFailureMessage("cokolwiek_wymyslonego"));
  });

  it("nazwa z prototypu obiektu nie jest kodem — constructor", () => {
    expect(
      emailFailureMessage("constructor"),
      "`constructor` to druga dziura po operatorze `in`; musi być tak samo nieznany jak każdy inny napis",
    ).toBe(emailFailureMessage("cokolwiek_wymyslonego"));
  });
});

/**
 * Usterka z audytu obserwowalności (2026-12-22): odczyt ciała odpowiedzi leżał
 * poza blokiem `try`, który obejmował wyłącznie `fetch`. Zerwany strumień
 * wypuszczał wyjątek z `send()`, a endpoint zgłoszenia nie ma żadnego `catch`
 * — parafianin dostawał 500 i tracił token do własnej sprawy, mimo że
 * zgłoszenie było już zapisane.
 */
describe("odczytajCialo", () => {
  it("zwraca treść, gdy odczyt się powiedzie", async () => {
    await expect(odczytajCialo({ text: () => Promise.resolve("szczegół od dostawcy") })).resolves.toBe(
      "szczegół od dostawcy",
    );
  });

  it("zerwany strumień NIE wypuszcza wyjątku — zgłoszenie jest już zapisane", async () => {
    const zerwany = { text: () => Promise.reject(new Error("stream closed")) };

    await expect(
      odczytajCialo(zerwany),
      "wyjątek stąd wychodził z send() i kończył się stroną 500 dla parafianina, który stracił access_token",
    ).resolves.toContain("nie udalo sie odczytac");
  });

  it("wyjątek synchroniczny też jest przechwycony", async () => {
    const psujacy = {
      text: () => {
        throw new Error("runtime padl");
      },
    };

    await expect(odczytajCialo(psujacy)).resolves.toContain("nie udalo sie odczytac");
  });
});
