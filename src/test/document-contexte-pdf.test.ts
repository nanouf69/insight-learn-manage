// @vitest-environment node
import { describe, expect, it } from "vitest";
import { generateDocumentIndividuelPdf } from "../lib/pdf/document-individuel";

describe.each([
  ["analyse-besoin", "Analyse du besoin", "1. COORDONNÉES DU STAGIAIRE"],
  ["projet-professionnel", "Questionnaire projet professionnel", "IDENTIFICATION DU CANDIDAT"],
])("Position de la décision : %s", (type, titre, sectionContenu) => {
  it("imprime la décision juste avant les signatures, après le contenu du document", async () => {
    const document = {
      type_document: type,
      titre,
      completed_at: "2026-10-09T13:53:00Z",
      donnees: {
        nom: "FICTIF",
        conseiller: "Responsable fictif",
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
    const coordonnees = pdf.indexOf(sectionContenu);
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
