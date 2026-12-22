import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CATEGORIES, getCat } from "@/lib/comptabilite/categoriesRapprochement";
import { CATEGORIES_JUSTIFICATIFS } from "../../supabase/functions/_shared/ocrJustificatif";
import { construireJournal, type SourcesEtats, type TransactionEtat } from "@/lib/comptabilite/etats/journal";
import { calculerEtats } from "@/lib/comptabilite/etats/etats";
import { comptesProposes, posteResultat } from "@/lib/comptabilite/etats/planComptable";

// Données fictives uniquement.
const X = { debut: "2026-01-01", fin: "2026-12-31", arrete: "2026-12-31" };
const t = (id: string, montant: number, libelle: string, categorie: string | null): TransactionEtat => ({
  id, date_operation: "2026-03-01", libelle, montant, banque: "BNP Paribas", reference: null, categorie, created_at: "2026-02-01T10:00:00Z", source: "import_csv",
});
const sources = (transactions: TransactionEtat[]): SourcesEtats => ({
  factures: [], traces: [], paiementsClients: [], apprenants: [], transactions, analysesCredits: [], facturesFournisseurs: [], paiementsFournisseurs: [],
  notesFrais: [], releves: [], classements: [], regles: [], ecrituresManuelles: [],
});
const ligne = (e: ReturnType<typeof calculerEtats>, cle: string) => e.resultat.sections.flatMap(s => s.lignes).find(l => l.cle === cle);

describe("Catégorie « Dons » du rapprochement bancaire", () => {
  it("est proposée une seule fois, à côté de Prestations de service, sans retirer ni déplacer les autres catégories", () => {
    const valeurs = CATEGORIES.map(c => c.value);
    expect(valeurs.filter(v => v === "dons")).toHaveLength(1);
    expect(new Set(valeurs).size).toBe(valeurs.length);
    expect(valeurs.indexOf("dons")).toBe(valeurs.indexOf("prestations_service") + 1);
    expect(valeurs.filter(v => !["dons", "remboursement_client", "expert_comptable", "amendes_penalites"].includes(v))).toEqual(["recette_formation", "cpf", "frais_examen_cma", "carburant", "repas", "materiel", "fournitures", "telephonie", "abonnement_logiciel",
      "attente_facture_prestataire", "prestations_service", "loyer", "assurance", "salaires_formateurs", "salaire", "transport", "honoraires", "publicite", "banque", "impots",
      "virement_interne", "dividendes", "electricite", "entretien_locaux", "entretien_vehicule", "compte_courant_associe", "frais_postaux", "urssaf", "retraite", "inconnu", "autre"]);
  });

  it("se réaffiche sous son nom (liste, filtre, export) et reste la même valeur côté capture des justificatifs", () => {
    expect(getCat("dons")).toMatchObject({ value: "dons", label: "🎁 Dons" });
    expect(CATEGORIES_JUSTIFICATIFS.map(c => c.value)).toEqual(CATEGORIES.map(c => c.value));
    // L'écran lit la liste unique pour le menu, le filtre et l'export : aucune liste recopiée à compléter.
    const ecran = readFileSync("src/components/comptabilite/RapprochementBancaire.tsx", "utf8");
    expect(ecran).toContain('from "@/lib/comptabilite/categoriesRapprochement"');
    expect(ecran).not.toMatch(/value: "carburant"/);
  });

  it("don versé : charge sur sa propre ligne, montant payé repris en entier, aucune TVA ni déduction calculée", () => {
    const journal = construireJournal(sources([t("a", -150, "VIR ASSOCIATION FICTIVE", "dons"), t("b", -90, "PUB FICTIVE", "publicite")]));
    const e = calculerEtats(journal, X);
    expect(ligne(e, "dons")!.chiffre.montant).toBe(15000);
    expect(ligne(e, "publicite")!.chiffre.montant).toBe(9000); // le don n'est pas mêlé à la publicité
    expect(posteResultat("6238")!.poste.cle).toBe("dons");
    const lignesDon = journal.ecritures.filter(x => x.justification?.includes("« dons »")).flatMap(x => x.lignes);
    expect(lignesDon.map(l => l.compte).sort()).toEqual(["5121", "6238"]);
    expect(journal.ecritures.flatMap(x => x.lignes).some(l => /^445/.test(l.compte))).toBe(false);
    const don = journal.ecritures.find(x => x.justification?.includes("« dons »"))!;
    expect(don.confiance).toBe("moyenne");
    expect(don.justification).toMatch(/caractère déductible non vérifiés/);
    expect(don.justification).toMatch(/TVA non ventilée/);
    expect(e.bilan.ecart).toBe(0);
    expect(comptesProposes("« dons » (3 décisions identiques)")).toEqual(["6238"]);
  });

  it("une entrée d'argent rangée en « Dons » n'est ni un produit ni une diminution de charge : elle attend une confirmation", () => {
    const e = calculerEtats(construireJournal(sources([t("a", 200, "VIR RECU FICTIF", "dons")])), X);
    expect(e.resultat.resultatNet.montant).toBe(0);
    expect(e.constats.find(c => c.cle === "encaissements_a_identifier")).toMatchObject({ nb: 1 });
  });

  it("aucun reclassement automatique : une ancienne opération garde sa catégorie, une opération sans catégorie n'est pas rangée en dons", () => {
    const e = calculerEtats(construireJournal(sources([t("a", -40, "DON ASSOCIATION FICTIVE", "autre"), t("b", -60, "DON CROIX FICTIVE", null)])), X);
    expect(ligne(e, "dons")?.chiffre.montant ?? 0).toBe(0);
  });
});
