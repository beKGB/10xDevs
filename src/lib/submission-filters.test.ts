import { describe, expect, it } from "vitest";
import {
  buildSubmissionFilterQuery,
  hasActiveSubmissionFilters,
  parseSubmissionFilters,
  type SubmissionFilters,
} from "./submission-filters";

function parse(query: string): SubmissionFilters {
  return parseSubmissionFilters(new URLSearchParams(query));
}

describe("parseSubmissionFilters", () => {
  it("bez parametrów daje stan domyślny", () => {
    const filters = parse("");

    expect(filters.status, "brak parametru status nie może zawężać listy").toBeNull();
    expect(filters.urgent, "brak parametru urgent nie może zawężać listy").toBeNull();
    expect(filters.category, "brak parametru category nie może zawężać listy").toBeNull();
    expect(filters.sort, "czysty /dashboard ma wyglądać dokładnie jak przed zmianą — najnowsze na górze").toBe(
      "newest",
    );
  });

  it("przepuszcza prawidłowe wartości wszystkich czterech parametrów", () => {
    const filters = parse("status=submitted&urgent=1&category=intencje-mszalne&sort=oldest");

    expect(filters.status, "etap sprawy z adresu musi trafić do zapytania").toBe("submitted");
    expect(filters.urgent, "urgent=1 znaczy „tylko pilne”").toBe(true);
    expect(filters.category, "rodzaj sprawy z CATEGORY_IDS musi zostać przyjęty").toBe("intencje-mszalne");
    expect(filters.sort, "kolejność z adresu decyduje o sortowaniu zapytania").toBe("oldest");
  });

  it("ignoruje nieznany status zamiast wywracać parsowanie", () => {
    expect(
      parse("status=nieistnieje").status,
      "ręcznie zepsuty adres ma pokazać listę, a nie błąd walidacji",
    ).toBeNull();
  });

  it("ignoruje status pending_confirmation, bo ksiądz nie może go zobaczyć", () => {
    // F-02: polityka `admin_select_submissions` nie zwraca księdzu niepotwierdzonych
    // zgłoszeń, więc filtr po tym statusie dałby pustą listę bez wyjaśnienia.
    // Status nadal istnieje w `SubmissionStatus` i w bazie — znika wyłącznie
    // z tego, co da się wybrać, także ręcznie w adresie.
    expect(
      parse("status=pending_confirmation").status,
      "ręcznie dopisany status niepotwierdzony ma dać widok domyślny, nie pustkę",
    ).toBeNull();
  });

  it("ignoruje nieznaną kategorię zamiast wywracać parsowanie", () => {
    expect(
      parse("category=bzdura").category,
      "kategoria spoza CATEGORY_IDS trafiłaby do .eq() i dała pustą listę bez wyjaśnienia",
    ).toBeNull();
  });

  it("ignoruje nieznaną kolejność i wraca do domyślnej", () => {
    expect(parse("sort=byle-co").sort, "nieznana kolejność musi dać listę w domyślnym porządku, nie wyjątek").toBe(
      "newest",
    );
  });

  it("ignoruje nieprawidłową wartość pilności", () => {
    expect(parse("urgent=moze").urgent, "tylko 1 i 0 są kontraktem; wszystko inne znaczy „dowolna”").toBeNull();
  });

  it("nie daje się nabrać na nazwę odziedziczoną z prototypu", () => {
    expect(parse("status=toString").status, "sprawdzanie przynależności przez `in` przepuściłoby toString").toBeNull();
    expect(parse("sort=constructor").sort, "nazwa z prototypu nie jest prawidłową kolejnością").toBe("newest");
  });

  it("odróżnia urgent=0 od braku parametru", () => {
    expect(parse("urgent=0").urgent, "urgent=0 to filtr „tylko niepilne”, a nie brak filtru").toBe(false);
    expect(
      hasActiveSubmissionFilters(parse("urgent=0")),
      "pułapka z api/submissions.ts: koercja `v === „on”` skleiłaby „nieobecne” z „false”",
    ).toBe(true);
  });
});

describe("hasActiveSubmissionFilters", () => {
  it("sama zmiana kolejności nie uchodzi za filtr", () => {
    expect(
      hasActiveSubmissionFilters(parse("sort=oldest")),
      "sortowanie niczego nie ukrywa — pusta lista przy sort=oldest to „brak zgłoszeń”, nie „brak dopasowań”",
    ).toBe(false);
  });

  it("etap sprawy uchodzi za filtr", () => {
    expect(
      hasActiveSubmissionFilters(parse("status=submitted")),
      "przy aktywnym filtrze pusta lista musi dać komunikat o filtrowaniu i link czyszczący",
    ).toBe(true);
  });

  it("rodzaj sprawy uchodzi za filtr", () => {
    expect(hasActiveSubmissionFilters(parse("category=pogrzeb")), "zawężenie po kategorii ukrywa część zgłoszeń").toBe(
      true,
    );
  });
});

describe("buildSubmissionFilterQuery", () => {
  it("dla stanu domyślnego daje pusty query string", () => {
    expect(
      buildSubmissionFilterQuery(parse("")),
      "bez filtrów przekierowanie ma wracać na goły /dashboard, bez ogona parametrów",
    ).toBe("");
  });

  it("pomija domyślną kolejność", () => {
    expect(
      buildSubmissionFilterQuery(parse("status=handled&sort=newest")),
      "sort=newest jest domyślny i tylko zaśmiecałby adres",
    ).toBe("status=handled");
  });

  it("odtwarza zadany stan filtrów w obie strony", () => {
    const query = "status=submitted&urgent=1&category=spowiedz&sort=urgent";
    const roundTripped = parse(buildSubmissionFilterQuery(parse(query)));

    expect(
      roundTripped,
      "po oznaczeniu sprawy jako obsłużonej ksiądz musi wrócić na dokładnie tę samą zawężoną listę",
    ).toEqual(parse(query));
  });

  it("gubi wartości, których parser nie zaakceptował", () => {
    expect(
      buildSubmissionFilterQuery(parse("status=nieistnieje&category=bzdura&sort=byle-co")),
      "query string odbudowany ze zwalidowanego stanu jest barierą — do przekierowania nie da się wstrzyknąć nieznanej wartości",
    ).toBe("");
  });
});
