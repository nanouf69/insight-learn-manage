import { describe, expect, it } from "vitest";
import { categorieDIntitule, comptesProposesAvecIntitule } from "@/lib/comptabilite/etats/intitulesConnus";
import { construireJournal, type SourcesEtats, type TransactionEtat } from "@/lib/comptabilite/etats/journal";
import { choixParDefaut, demandeClassement, propositionRattachement } from "@/lib/comptabilite/etats/rattachementDirect";

describe("proposition d'après l'intitulé", () => {
  it("reconnaît un nom sans équivoque et rien d'autre", () => {
    expect(categorieDIntitule("PRELEVEMENT – PRLV SEPA BOUYGUES TELECOM ECH/140126 ID EMETTEUR/ FR35ZZZ418323")).toEqual({ categorie: "telephonie", nom: "BOUYGUES TELECOM" });
    expect(categorieDIntitule("PRLV SEPA FORM.DEV ECH/050126")?.categorie).toBe("abonnement_logiciel");
    expect(categorieDIntitule("PRLV SEPA AXA FRANCE IARD")?.categorie).toBe("assurance");
    expect(categorieDIntitule("PRLV SEPA EDF CLIENTS PRO")?.categorie).toBe("electricite");
    expect(categorieDIntitule("VIR SEPA INST EMIS /MOTIF REMBOURSEMENT /BEN LUKUDISA")).toBeNull();
    expect(categorieDIntitule("CARTE ORANGERIE DU PARC")).toBeNull(); // « orange » seul ou dans un autre mot ne suffit pas
    expect(categorieDIntitule("VIR AXA REMBOURSEMENT EDF")).toBeNull(); // deux natures lues : pas de proposition
    expect(categorieDIntitule(null)).toBeNull();
    // Liste « À vérifier » : même règle ; vos décisions passées (« catégorie ») gardent la priorité.
    expect(comptesProposesAvecIntitule("Diminution de la charge remboursée, ou produit selon la pièce", "VIR SEPA RECU /FRM AXA FRANCE IARD SA")).toEqual({ comptes: ["616"], nom: "AXA" });
    expect(comptesProposesAvecIntitule("« repas » (3 décisions identiques)", "CB AXA FICTIF")).toEqual({ comptes: ["6257"], nom: null });
    expect(comptesProposesAvecIntitule("Loyer (6132)", "VIR LOYER FICTIF")).toEqual({ comptes: ["6132"], nom: null });
  });

  const t = (id: string, montant: number, libelle: string, categorie: string | null = null): TransactionEtat => ({
    id, date_operation: "2026-01-14", libelle, montant, banque: "BNP Paribas", reference: null, categorie, created_at: "2026-02-01T10:00:00Z", source: "import_csv" });
  const sources = (transactions: TransactionEtat[]): SourcesEtats => ({ factures: [], traces: [], paiementsClients: [], apprenants: [], analysesCredits: [], facturesFournisseurs: [],
    paiementsFournisseurs: [], notesFrais: [], releves: [], classements: [], regles: [], ecrituresManuelles: [], transactions });
  const prop = (s: SourcesEtats, id: string) => { const j = construireJournal(s); return propositionRattachement(j.ecritures.find(e => e.id === `banque:${id}`)!, s, j.ecritures)!; };

  it("Bouygues : téléphonie (626) proposée d'office, validable en un clic, rien classé sans validation", () => {
    const s = sources([t("b", -6.99, "PRELEVEMENT – PRLV SEPA BOUYGUES TELECOM ECH/140126 ID EMETTEUR/ FR35ZZZ418323")]);
    const p = prop(s, "b");
    expect(p).toMatchObject({ origine: "attente", compte: "626", categorie: "telephonie", aChoisir: false, sansAmbiguite: true, reserve: null, justificatif: false });
    expect(p.indication).toContain("« BOUYGUES TELECOM » reconnu dans l'intitulé");
    // Le journal lui-même ne change pas : l'opération reste en compte d'attente tant que vous n'avez pas validé.
    expect(construireJournal(s).ecritures.find(e => e.id === "banque:b")!.lignes.some(l => l.compte === "4711")).toBe(true);
    const d = demandeClassement(p, choixParDefaut(p), "op-fictive");
    expect(d.lignes).toEqual([{ compte: "626", montant: "6.99" }]);
    expect(d.note).toContain("d'après l'intitulé");
    expect(d.note).toContain("sans justificatif rattaché");
  });
  it("une cotisation à réserve se valide une à une ; un encaissement et un intitulé inconnu gardent l'ancienne proposition", () => {
    const s = sources([t("u", -300, "PRLV SEPA URSSAF RHONE ALPES"), t("e", 50, "VIR RECU BOUYGUES TELECOM REMBOURSEMENT"), t("x", -135, "VIR SEPA INST EMIS /MOTIF REMBOURSEMENT /BEN LUKUDISA")]);
    expect(prop(s, "u")).toMatchObject({ compte: "645", categorie: "urssaf", sansAmbiguite: false });
    expect(prop(s, "u").reserve).toBeTruthy();
    // Encaissement venant d'un nom connu (remboursement) : même compte proposé, à valider une à une, jamais en lot.
    expect(prop(s, "e")).toMatchObject({ compte: "626", categorie: "telephonie", aChoisir: false, sansAmbiguite: false, sortie: false });
    expect(prop(s, "e").indication).toContain("remboursement reçu de « BOUYGUES TELECOM »");
    const axa = prop(sources([t("a", 681.38, "VIREMENT – VIR SEPA RECU /FRM AXA FRANCE IARD SA /EID I0000154289193 /RNF VIREMENT SEPA AXA FRANCE I")]), "a");
    expect(axa).toMatchObject({ compte: "616", categorie: "assurance", aChoisir: false, sansAmbiguite: false });
    expect(demandeClassement(axa, choixParDefaut(axa), "op-axa").lignes).toEqual([{ compte: "616", montant: "681.38" }]);
    expect(prop(s, "x").indication ?? "").not.toContain("reconnu dans l'intitulé");
  });
});
