// @vitest-environment node
import { describe, expect, it } from "vitest";
import { generateDocumentIndividuelPdf } from "@/lib/pdf/document-individuel";
import { formaterReponse, reponseRenseignee, sectionsProjetProfessionnel } from "@/lib/pdf/libellesFormulairesPedagogiques";

async function texte(type: string, donnees: Record<string, unknown>) {
  const r = generateDocumentIndividuelPdf({ nom: "FICTIF", prenom: "Test", civilite: "M." }, { type_document: type, titre: type, completed_at: "2026-12-11T16:43:00Z", donnees }, { returnBlob: true });
  if (!r) throw new Error("PDF non généré");
  return Buffer.from(await r.blob.arrayBuffer()).toString("latin1");
}

describe("Rédaction des PDF des formulaires pédagogiques", () => {
  it("affiche les cases cochées en clair, jamais « [object Object] »", () => {
    expect(formaterReponse({ Uber: true, Bolt: true, Heetch: false, Autre: false })).toBe("Uber, Bolt");
    expect(formaterReponse({ Uber: false })).toBe("Aucun choix coché");
    expect(formaterReponse(["A", "B"])).toBe("A, B");
    expect(formaterReponse(true)).toBe("Oui");
    expect(formaterReponse("2026-12-09")).toBe("09/12/2026");
    expect(reponseRenseignee({})).toBe(false);
  });

  it("reprend les questions complètes du formulaire, avec le bon code selon la filière", () => {
    const q = (type: string) => sectionsProjetProfessionnel(type).flatMap(s => s.questions);
    expect(q("VTC").find(x => x.cle === "permis3ans")?.question).toBe("Permis de conduire depuis plus de 3 ans ?");
    expect(q("VTC").find(x => x.cle === "saitExamen")?.question).toBe("Savez-vous ce qu'implique l'examen RS5637 ?");
    expect(q("TAXI").find(x => x.cle === "saitExamen")?.question).toBe("Savez-vous ce qu'implique l'examen RS5635 ?");
    expect(q("TAXI").find(x => x.cle === "motivations")?.question).toBe("Pourquoi souhaitez-vous devenir conducteur taxi ?");
  });

  it("imprime le projet professionnel sans abréviation, avec accents, heure « à » et noms des signataires", async () => {
    const pdf = await texte("projet-professionnel", { formType: "VTC", permis3ans: "Oui", plateformes: { Uber: true, Bolt: true, Heetch: false }, commentConnu: "Bouche à oreille", conseiller: "Naoufal Guenichi" });
    expect(pdf).toContain("Question : Permis de conduire depuis plus de 3 ans ?");
    expect(pdf).toContain("Réponse : Uber, Bolt");
    expect(pdf).toContain("CONNAISSANCE DE LA FORMATION");
    expect(pdf).not.toContain("object Object");
    expect(pdf).not.toContain("Reponse :");
    expect(pdf).not.toContain("PREALABLES");
    expect(pdf).toMatch(/Document généré le \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}/);
    expect(pdf).not.toMatch(/ (AM|PM) \d{2}:\d{2}/);
    expect(pdf).toContain("Nom : M. Test FICTIF");
    expect(pdf).toContain("Nom : Naoufal Guenichi");
    expect(pdf).toContain("Non signé"); // aucune signature inventée
  });
});
