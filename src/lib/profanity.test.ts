import { describe, expect, it } from "vitest";
import { containsProfanity } from "./profanity";

describe("containsProfanity", () => {
  it("przepuszcza zwykłe zgłoszenie duszpasterskie", () => {
    expect(
      containsProfanity("Prosze o msze w intencji mojej mamy, ktora zmarla w zeszlym tygodniu."),
      "typowe zgłoszenie o intencję mszalną nie może zostać odrzucone",
    ).toBe(false);
  });

  it("przepuszcza trudną treść o kryzysie, bez wulgaryzmów", () => {
    expect(
      containsProfanity("Mamy z zoną ciężki kryzys, nie potrafimy ze sobą rozmawiać i nie wiem co dalej."),
      "sprawy o kryzysie małżeńskim są rdzeniem produktu — fałszywe odrzucenie jest gorsze niż przepuszczony wulgaryzm",
    ).toBe(false);
  });

  it("wykrywa wulgaryzm w odmianie", () => {
    expect(containsProfanity("To jest jakas kurwa bezsensowna sprawa"), "odmiana wulgaryzmu musi zostać wykryta").toBe(
      true,
    );
  });

  it("wykrywa wulgaryzm rozdzielony znakami obchodzącymi filtr", () => {
    expect(
      containsProfanity("k.u.r.w.a co to ma byc"),
      "rozdzielenie kropkami to najczęstsza próba obejścia filtra",
    ).toBe(true);
  });

  it("nie łapie słowa, które jedynie zawiera rdzeń w środku", () => {
    expect(
      containsProfanity("Skurczybyk mi uciekl z ogrodu"),
      "dopasowanie po granicy słowa chroni przed fałszywym alarmem na niewinnych wyrazach",
    ).toBe(false);
  });
});
