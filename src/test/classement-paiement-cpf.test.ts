import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CATEGORIES } from "@/lib/comptabilite/categoriesRapprochement";
import { CLASSEMENT_MANUEL, COMPTE_PAR_CATEGORIE, COMPTES_CLASSEMENT, compteDeCategorie } from "@/lib/comptabilite/etats/planComptable";
import { categorieValidee } from "@/lib/comptabilite/etats/journal";
import { avecCategorie, avecCompte, demandeClassement, erreurChoix, type ChoixRattachement, type PropositionRattachement } from "@/lib/comptabilite/etats/rattachementDirect";

// Données fictives uniquement.
const p: PropositionRattachement = {
  transactionId: "t-fictive", ecritureId: "banque:t-fictive", montant: 150000, libelle: "VIR CDC FICTIF", origine: "attente", sortie: false, compte: "", categorie: null,
  decisions: 0, datePaiement: "2026-03-01", options: [], indication: null, aChoisir: true, reserve: null, factures: [], justificatif: false, sansAmbiguite: false,
};
const vide: ChoixRattachement = { compte: "", categorie: null, date: "2026-03-01", factureId: null };

describe("Classement manuel « Paiement CPF »", () => {
  it("Amendes et pénalités préremplit 6582 sans reclassement automatique ni justificatif inventé", () => {
    const choix = avecCategorie(vide, "amendes_penalites");
    expect(choix).toMatchObject({ compte: "6582", categorie: "amendes_penalites" });
    expect(COMPTES_CLASSEMENT).toContain("6582");
    expect(CLASSEMENT_MANUEL.amendes_penalites.reserve).toContain("aucune TVA ni déductibilité fiscale");
    expect(categorieValidee("amendes_penalites")).toBeNull();
    const demande = demandeClassement({ ...p, sortie: true }, choix, "op-amende-fictive");
    expect(demande.lignes).toEqual([{ compte: "6582", montant: "1500.00" }]);
    expect(demande.note).toContain("sans justificatif");
  });
  it("Expert-comptable préremplit les honoraires 6226 et conserve le classement manuel sans justificatif inventé", () => {
    expect(CLASSEMENT_MANUEL.expert_comptable.libelle).toBe("🧾 Expert-comptable");
    const choix = avecCategorie(vide, "expert_comptable");
    expect(choix).toMatchObject({ compte: "6226", categorie: "expert_comptable" });
    const demande = demandeClassement({ ...p, sortie: true }, choix, "op-expert-fictive");
    expect(demande.lignes).toEqual([{ compte: "6226", montant: "1500.00" }]);
    expect(demande.note).toContain("sans justificatif");
    expect(categorieValidee("expert_comptable")).toBeNull();
    expect(compteDeCategorie("honoraires")?.compte).toBe("6226");
  });
  it("est proposé dans la liste de classement, sur le compte clients 411, sans doublon de catégorie", () => {
    expect(CLASSEMENT_MANUEL.cpf).toMatchObject({ compte: "411", libelle: "🎓 Paiement CPF" });
    expect(compteDeCategorie("cpf")?.compte).toBe("411");
    expect(COMPTES_CLASSEMENT).toContain("411");
    expect(CATEGORIES.filter(c => c.value === "cpf")).toHaveLength(1);
    const ecran = readFileSync("src/components/comptabilite/etats/ActionsRattachement.tsx", "utf8");
    expect(ecran).toContain("compteDeCategorie(c.value)");
  });

  it("ne reclasse d'office aucune opération déjà catégorisée CPF : le journal ne lit pas cette catégorie", () => {
    expect(COMPTE_PAR_CATEGORIE.cpf).toBeUndefined();
    expect(categorieValidee("cpf")).toBeNull();
    expect(Object.keys(CLASSEMENT_MANUEL).filter(k => COMPTE_PAR_CATEGORIE[k])).toEqual([]);
  });

  it("choisir « Paiement CPF » préremplit 411 ; changer le compte retire la catégorie ; l'enregistrement part sur 411, montant entier, sans produit", () => {
    const choix = avecCategorie(vide, "cpf");
    expect(choix).toMatchObject({ compte: "411", categorie: "cpf" });
    expect(erreurChoix(p, choix, "2026-12-21")).toBeNull();
    expect(avecCompte(choix, "70680").categorie).toBeNull();
    const demande = demandeClassement(p, choix, "op-fictive");
    expect(demande.lignes).toEqual([{ compte: "411", montant: "1500.00" }]);
    expect(demande.note).toContain("« cpf »");
    expect(demande.note).toContain("sans justificatif");
  });

  it("« Remboursement client » : proposé au classement manuel seulement, sur le compte clients 411, jamais en charge ni lu par le journal", () => {
    expect(CLASSEMENT_MANUEL.remboursement_client).toMatchObject({ compte: "411", libelle: "↩️ Remboursement client" });
    expect(CATEGORIES.some(c => c.value === "remboursement_client")).toBe(false); // rapprochement et capture des justificatifs inchangés
    expect(categorieValidee("remboursement_client")).toBeNull();
    const sortie = { ...p, sortie: true, montant: 13500 };
    const choix = avecCategorie(vide, "remboursement_client");
    expect(choix).toMatchObject({ compte: "411", categorie: "remboursement_client" });
    const demande = demandeClassement(sortie, choix, "op-fictive-2");
    expect(demande.lignes).toEqual([{ compte: "411", montant: "135.00" }]);
    expect(demande.note).toContain("« remboursement_client »");
    const ecran = readFileSync("src/components/comptabilite/etats/ActionsRattachement.tsx", "utf8");
    expect(ecran).toContain("Object.entries(CLASSEMENT_MANUEL)");
  });
});
