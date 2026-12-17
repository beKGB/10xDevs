import { describe, expect, it } from "vitest";
import { CATEGORY_GROUPS, CATEGORY_IDS, findCategoryLabel } from "./categories";

describe("kategorie zgłoszeń", () => {
  it("ma cztery grupy wymagane przez FR-002", () => {
    expect(CATEGORY_GROUPS, "PRD FR-002 wymienia dokładnie cztery grupy rodzajów spraw").toHaveLength(4);
  });

  it("nie ma zduplikowanych identyfikatorów", () => {
    expect(
      new Set(CATEGORY_IDS).size,
      "identyfikator trafia do kolumny submissions.category_id i musi być unikalny",
    ).toBe(CATEGORY_IDS.length);
  });

  it("zwraca etykietę z nazwą grupy dla istniejącej kategorii", () => {
    expect(findCategoryLabel("intencje-mszalne"), "panel księdza pokazuje grupę i podkategorię razem").toBe(
      "Sprawy kancelaryjne — Intencje mszalne",
    );
  });

  it("zwraca undefined dla nieznanego identyfikatora", () => {
    expect(
      findCategoryLabel("nie-ma-takiej-kategorii"),
      "nieznany identyfikator musi dać się odróżnić od poprawnego, żeby widok pokazał wartość surową",
    ).toBeUndefined();
  });
});
