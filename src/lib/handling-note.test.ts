import { describe, expect, it } from "vitest";
import { HANDLING_NOTE_MAX_LENGTH, normalizeHandlingNote } from "./handling-note";

describe("normalizeHandlingNote", () => {
  it("brak pola w formularzu daje brak notatki", () => {
    expect(
      normalizeHandlingNote(null),
      "FormData.get() zwraca null dla pola nieobecnego — to ma znaczyć „bez notatki”, a nie zapisać cokolwiek",
    ).toBeNull();
  });

  it("pusty textarea daje null, nie pusty string", () => {
    expect(
      normalizeHandlingNote(""),
      "pusty textarea daje pusty string, a w bazie ma wylądować null — inaczej brak notatki jest nieodróżnialny od notatki pustej",
    ).toBeNull();
  });

  it("same białe znaki dają null", () => {
    expect(
      normalizeHandlingNote("   \n\t  "),
      "notatka ze spacji to z punktu widzenia księdza pusta notatka — zapisana zostawiłaby na liście pusty blok",
    ).toBeNull();
  });

  it("przycina białe znaki wokół treści", () => {
    expect(
      normalizeHandlingNote("  Zadzwoniłem, umówiona wizyta w czwartek.  "),
      "treść wklejona ze spacjami na brzegach ma trafić do bazy przycięta, tak jak każde inne pole tekstowe w repo",
    ).toBe("Zadzwoniłem, umówiona wizyta w czwartek.");
  });

  it("wartość niebędąca stringiem daje null", () => {
    expect(
      normalizeHandlingNote(new File([], "notatka.txt")),
      "FormData dopuszcza File — taka wartość nie jest notatką i nie może trafić do kolumny tekstowej",
    ).toBeNull();
  });

  it("tekst mieszczący się w limicie przechodzi nietknięty", () => {
    const note = "a".repeat(HANDLING_NOTE_MAX_LENGTH);

    expect(
      normalizeHandlingNote(note),
      "tekst dokładnie na granicy limitu musi przejść normalizację bez zmian — moduł nie obcina ani nie odrzuca, od limitu jest zod",
    ).toBe(note);
  });

  it("limit jest wspólną stałą, a nie literałem w kilku miejscach", () => {
    expect(
      HANDLING_NOTE_MAX_LENGTH,
      "schemat zod w endpoincie i atrybut maxlength w panelu biorą liczbę stąd — zmiana w jednym miejscu rozjechałaby walidację z formularzem",
    ).toBe(500);
  });
});
