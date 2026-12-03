import { describe, expect, it } from "vitest";
import { personneRenouvelable } from "@/components/qualiopi/renouvellementPerimetre";

describe("Renouvellements : personnes hors entreprise", () => {
  it("exclut Rim Touil, y compris l'ordre de la fiche CRM", () => {
    expect(personneRenouvelable("Rim TOUIL")).toBe(false);
    expect(personneRenouvelable("TOUIL Rim")).toBe(false);
  });
  it("exclut Rayan Ajili sans retirer les autres intervenants", () => {
    expect(personneRenouvelable("Rayan AJILI")).toBe(false);
    expect(personneRenouvelable("AJILI Rayan")).toBe(false);
    expect(personneRenouvelable("ALBERT AKONO")).toBe(true);
    expect(personneRenouvelable("NAOUFAL GUENICHI")).toBe(true);
  });
});