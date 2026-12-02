// @vitest-environment node
import { describe, expect, it } from "vitest";
import { generateDocumentIndividuelPdf } from "../lib/pdf/document-individuel";

describe("Position de la décision dans l'analyse du besoin", () => {
  it("imprime la décision juste avant les signatures, après le contenu du document", async () => {
    const document = {
      type_document: "analyse-besoin",
      titre: "Analyse du besoin",
      completed_at: "2026-10-09T13:53:00Z",
      donnees: {
        nom: "FICTIF",
        formationVTC: true,
        rempli_le: "2026-10-05",
        decision_pedagogique: "admis",
        date_decision: "2026-10-05",
      },
    };
    const before = JSON.stringify(document);
    const result = generateDocumentIndividuelPdf(
      { nom: "FICTIF", prenom: "Test", type_apprenant: "vtc" },
      document,
      { returnBlob: true },
    );
    expect(result).toBeDefined();
    if (!result) return;
    const pdf = Buffer.from(await result.blob.arrayBuffer()).toString("latin1");
    const coordonnees = pdf.indexOf("1. COORDONNEES DU STAGIAIRE");
    const decision = pdf.indexOf("Question : Date de décision");
    const signatures = pdf.indexOf("SIGNATURES");
    expect(coordonnees).toBeGreaterThan(-1);
    expect(decision).toBeGreaterThan(-1);
    expect(signatures).toBeGreaterThan(-1);
    expect(decision).toBeGreaterThan(coordonnees);
    expect(decision).toBeLessThan(signatures);
    expect(JSON.stringify(document)).toBe(before);
  });
});
