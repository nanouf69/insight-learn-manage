import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { detecterReleve, importerLignesPersonnelles, lignesValides, totauxLignes } from "@/lib/comptabilite/relevesPersonnels";

describe("relevés personnels", () => {
  it("détecte la banque et le mois dans le nom du fichier, sans rien deviner", () => {
    expect(detecterReleve("Releve-compte-31-03-2026.pdf")).toEqual({ banque: "Boursorama", mois: "2026-03" });
    expect(detecterReleve("account-statement_01-Jun-2026_30-Jun-2026.pdf")).toEqual({ banque: "Revolut Bank UAB", mois: "2026-06" });
    expect(detecterReleve("RLV_CHQ_300040141800010124753_20260203 (1).pdf")).toEqual({ banque: "BNP Paribas", mois: "2026-01" });
    expect(detecterReleve("RLV_CHQ_300040141800010124753_20260105.pdf")).toEqual({ banque: "BNP Paribas", mois: "2025-12" });
    expect(detecterReleve("bnp juin 2026.pdf")).toEqual({ banque: "BNP Paribas", mois: "2026-06" });
    expect(detecterReleve("qonto_2026-02.pdf")).toEqual({ banque: "Qonto", mois: "2026-02" });
    expect(detecterReleve("Boursorama février 2026.pdf")).toEqual({ banque: "Boursorama", mois: "2026-02" });
    expect(detecterReleve("amex mars.pdf")).toEqual({ banque: "American Express", mois: null }); // mois sans année : à choisir
    expect(detecterReleve("mars 1.pdf")).toEqual({ banque: null, mois: null });
    expect(detecterReleve("document.pdf")).toEqual({ banque: null, mois: null });
  });
  it("lignes lues : tout ou rien, deux lignes identiques conservées", () => {
    const ok = lignesValides([{ date_operation: "2026-03-05", libelle: " CB FICTIVE ", montant: -12.5, solde: null }, { date_operation: "2026-03-05", libelle: "CB FICTIVE", montant: "-12.50", solde: 100 }, { date_operation: "2026-03-06", libelle: "VIR FICTIF", montant: 300 }]);
    expect(ok.refus).toBeNull();
    expect(ok.lignes).toHaveLength(3);
    expect(ok.lignes[0]).toEqual({ date_operation: "2026-03-05", libelle: "CB FICTIVE", montant: -12.5, solde: null });
    expect(totauxLignes(ok.lignes)).toEqual({ entrees: 30000, sorties: 2500 });
    expect(lignesValides([{ date_operation: "2026-03-05", montant: 1 }, { date_operation: "05/03/2026", montant: 1 }])).toEqual({ lignes: [], refus: "Ligne 2 : date illisible. Rien n'a été importé." });
    expect(lignesValides([{ date_operation: "2026-03-05", montant: null }]).refus).toContain("montant illisible");
    expect(lignesValides([]).refus).toContain("Aucune ligne");
    expect(lignesValides(undefined).refus).toContain("Aucune ligne");
  });
  it("un relevé de la société n'est jamais importé en lignes personnelles", async () => {
    await expect(importerLignesPersonnelles({ id: "x", banque: "BNP Paribas", type_compte: "societe", nom_fichier: "f.pdf" }, new Blob(["x"]))).rejects.toThrow("relevé de la société");
  });
  it("les lignes personnelles n'écrivent jamais dans les opérations de la société, et les lecteurs de la société écartent les relevés personnels", () => {
    const lib = readFileSync("src/lib/comptabilite/relevesPersonnels.ts", "utf8");
    expect(lib).not.toMatch(/from\("transactions_bancaires"/);
    for (const f of ["supabase/functions/get-comptable-factures/index.ts", "supabase/functions/fournisseur-portal-data/index.ts", "src/lib/comptabilite/etats/lecture.ts"])
      expect(readFileSync(f, "utf8"), f).toMatch(/type_compte["', ]+societe|type_compte === "societe"/);
    // Aucun lecteur de la comptabilité de la société ne lit la table des lignes personnelles.
    for (const f of ["src/components/comptabilite/RapprochementBancaire.tsx", "src/lib/comptabilite/etats/lecture.ts", "src/lib/comptabilite/tableauBordComptableLecture.ts", "supabase/functions/comptable-rapprochement/index.ts"])
      expect(readFileSync(f, "utf8"), f).not.toContain("operations_personnelles");
  });
});
