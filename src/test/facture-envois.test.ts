import { describe, it, expect } from "vitest";
import { dateHeureEnvoi, derniersEnvoisFactures } from "@/lib/factureEnvois";

describe("date d'envoi des factures", () => {
  it("garde le dernier envoi de chaque numéro, sans confondre deux numéros proches", () => {
    const r = derniersEnvoisFactures([
      { subject: "Votre facture 20261224002 - Formation continue — FC VTC", sent_at: "2026-12-24T16:08:08.683Z" },
      { subject: "Votre facture 20261224002 - Formation continue — FC VTC", sent_at: "2026-12-24T10:00:00Z" },
      { subject: "Votre facture 202612240021 - Autre", sent_at: "2026-12-20T09:00:00Z" },
      { subject: "Votre attestation de formation continue VTC", sent_at: "2026-12-24T12:00:00Z" },
      { subject: "Votre facture 20261224003 - X", sent_at: null },
    ]);
    expect(r).toEqual({ "20261224002": "2026-12-24T16:08:08.683Z", "202612240021": "2026-12-20T09:00:00Z" });
  });
  it("aucun mail = aucune date (jamais de date inventée)", () => {
    expect(derniersEnvoisFactures([])).toEqual({});
  });
  it("affiche la date et l'heure de Paris", () => {
    expect(dateHeureEnvoi("2026-12-24T16:08:08.683Z")).toBe("24/12/2026 à 17:08");
    expect(dateHeureEnvoi("2026-07-01T22:30:00Z")).toBe("02/07/2026 à 00:30");
  });
});
