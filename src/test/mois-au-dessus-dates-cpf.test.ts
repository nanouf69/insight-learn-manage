import { describe, it, expect } from "vitest";
import { avecMoisAuDessus, moisDesDates } from "@/lib/comptabilite/toutesFacturesCpfPdf";

describe("mois au-dessus des dates du contrôle CPF", () => {
  it("lit le mois des deux formats de date", () => {
    expect(moisDesDates("2026-01-07")).toBe("Janvier");
    expect(moisDesDates("Versé sur le compte le 06/02/2026 (virement au n° de dossier)")).toBe("Février");
    expect(moisDesDates("Non disponible")).toBe("");
  });
  it("place le mois au-dessus de chaque ligne datée, sans toucher aux autres", () => {
    expect(avecMoisAuDessus("CPF : 2026-07-03\nCRM : Non disponible / multiple")).toBe("Juillet\nCPF : 2026-07-03\nCRM : Non disponible / multiple");
  });
});
