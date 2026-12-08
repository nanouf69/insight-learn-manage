import { describe, it, expect } from "vitest";
import { numerosPrevisionnels } from "@/lib/comptabilite/numeroFacture";

describe("numéros de facture prévus pour les brouillons", () => {
  it("suit la dernière facture, un numéro par brouillon dans l'ordre", () => {
    expect(numerosPrevisionnels("20260423101", ["a", "b", "c"])).toEqual({
      a: "20260423101", b: "20260423102", c: "20260423103",
    });
  });
  it("n'invente aucun numéro si le prochain numéro n'a pas pu être lu", () => {
    expect(numerosPrevisionnels(undefined, ["a"])).toEqual({});
    expect(numerosPrevisionnels("BR-12", ["a"])).toEqual({});
  });
});
