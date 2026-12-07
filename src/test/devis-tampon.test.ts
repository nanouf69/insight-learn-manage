import { describe, it, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: async () => ({ data: [], error: null }) } }));
// En vitest (node), « ?inline » rend un chemin de fichier : on fournit un PNG 1x1 en data URL.
vi.mock("@/assets/tampon-ftransport.png?inline", () => ({
  default: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
}));
import { buildCanonicalDevisPDF, CGV_TEXT } from "@/lib/pdf/devis-canonical";

/**
 * Règle (28/10/2026, choix utilisateur) : le tampon SERVICES PRO FTRANSPORT
 * figure sur CHAQUE devis téléchargé, dans les deux encadrés « Pour FTRANSPORT »
 * (page signature + page délai de rétractation / commencement anticipé facultatif).
 */
describe("tampon FTRANSPORT sur chaque devis", () => {
  it("insère le tampon dans les deux encadrés « Pour FTRANSPORT »", () => {
    const doc = buildCanonicalDevisPDF({
      numDevis: "DV-TEST-2026",
      dateDevis: new Date("2026-10-28"),
      dateValidite: new Date("2026-11-28"),
      client: { prenom: "Test", nom: "Client", ville: "Lyon" },
      typeFinancement: "personnel",
      formation: { designation: "Formation VTC", type: "vtc" },
      lignes: [{ designation: "Formation VTC", quantite: 1, prixUnitaire: 1099 }],
      signatureDataUrl: null,
    });
    const pdf = Buffer.from(doc.output("arraybuffer")).toString("latin1");
    const images = pdf.split("/Subtype /Image").length - 1;
    expect(images).toBeGreaterThanOrEqual(2);
  });

  const base = {
    numDevis: "DV-TEST-2026",
    dateDevis: new Date("2026-10-28"),
    dateValidite: new Date("2026-11-28"),
    client: { prenom: "Test", nom: "Client", ville: "Lyon" },
    typeFinancement: "personnel" as const,
    formation: { designation: "Formation VTC", type: "vtc" as const },
    lignes: [{ designation: "Formation VTC", quantite: 1, prixUnitaire: 1099 }],
    signatureDataUrl: null,
  };
  const texte = (extra: object) => {
    // compress:false par défaut → le texte est lisible dans le flux PDF
    const pdf = Buffer.from(buildCanonicalDevisPDF({ ...base, ...extra }).output("arraybuffer")).toString("latin1");
    return pdf.replace(/\\([()])/g, "$1");
  };

  it("aucune renonciation au délai de rétractation dans le PDF", () => {
    const pdf = texte({});
    expect(pdf).not.toMatch(/RENONCIATION/i);
    expect(pdf).not.toMatch(/je renonce/i);
    expect(pdf).not.toMatch(/assujetti/i);
    expect(pdf).toContain("TVA non applicable, art. 261-4-4");
  });

  it("la case facultative et son état figurent dans le PDF", () => {
    expect(texte({ demandeCommencementAnticipe: true })).toContain("Etat de la case : COCHEE par le client.");
    expect(texte({ demandeCommencementAnticipe: false })).toContain("Etat de la case : NON COCHEE");
    const vide = texte({});
    expect(vide).toContain("Case facultative, a cocher par le client uniquement");
    expect(vide).not.toContain("Etat de la case");
  });

  it("CGV : médiateur CM2C, juridiction du consommateur, pénalités réservées aux professionnels", () => {
    expect(CGV_TEXT).toContain("CM2C - Centre de la Mediation de la Consommation de Conciliateurs de Justice, 49 rue de Ponthieu, 75008 Paris");
    expect(CGV_TEXT).toContain("art. R. 631-3 du Code de la consommation");
    expect(CGV_TEXT).toContain("Pour les clients professionnels uniquement : toute somme non payee");
    expect(CGV_TEXT).toContain("Pour les particuliers, seuls les interets au taux legal sont dus apres mise en demeure.");
    expect(CGV_TEXT).toContain("porte a 14 jours lorsque le contrat est conclu a distance");
    expect(CGV_TEXT).not.toMatch(/Tribunaux competents de Lyon|L611-1|delai de retractation de 10 jours\.|assujetti/);
  });
});
