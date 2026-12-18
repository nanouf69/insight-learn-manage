import { describe, expect, it } from "vitest";
import { construireJournal, type AnalyseCredit, type SourcesEtats, type TransactionEtat } from "@/lib/comptabilite/etats/journal";
import { calculerEtats, restesARegler } from "@/lib/comptabilite/etats/etats";
import { ligneDetail } from "@/lib/comptabilite/etats/exportEtats";

// Données fictives uniquement.
const X = { debut: "2026-01-01", fin: "2026-12-31", arrete: "2026-12-31" };
const f = (id: string, date: string, ttc: number, extra = {}) => ({
  id, numero: `F${id}`, date_emission: date, client_nom: "Client fictif", type_financement: "particulier", statut: "en_attente",
  montant_ht: ttc, montant_tva: 0, montant_ttc: ttc, type_prestation: "Formation VTC", ...extra,
});
const t = (id: string, date: string, montant: number, libelle: string, extra: Partial<TransactionEtat> = {}): TransactionEtat => ({
  id, date_operation: date, libelle, montant, banque: "BNP Paribas", reference: null, categorie: null, created_at: "2026-02-01T10:00:00Z", source: "import_csv", ...extra,
});
const sources = (p: Partial<SourcesEtats>): SourcesEtats => ({
  factures: [], traces: [], paiementsClients: [], apprenants: [], transactions: [], analysesCredits: [], facturesFournisseurs: [], paiementsFournisseurs: [],
  notesFrais: [], releves: [], classements: [], regles: [], ecrituresManuelles: [], ...p,
});
const retrouvee = (id: string, factureId: string): AnalyseCredit => ({ ids: [id], resultat: "retrouvee", motif: "n° de facture.", factureId, emetteur: "Client fictif" });
const ff = (id: string, montant: number, extra = {}) => ({ id, fournisseur: "Formateur fictif", montant, statut: "en_attente", date_facture: "2026-02-28", mois_annee: "2026-02", date_paiement: null, numero_facture: `FF${id}`, ...extra });

describe("États financiers — date de paiement ou d'encaissement", () => {
  it("produits : date de réception selon la preuve, facture non encaissée signalée et toujours comptée", () => {
    const s = sources({
      factures: [f("1", "2026-03-01", 1000), f("2", "2026-03-02", 500), f("3", "2026-03-03", 300), f("4", "2026-03-04", 200), f("5", "2026-03-05", 800), f("6", "2026-03-06", 100, { statut: "payee" }), f("7", "2026-03-07", -50)],
      transactions: [t("a", "2026-03-20", 1000, "VIR F1"), t("b", "2026-04-02", 300, "ACOMPTE F5")],
      analysesCredits: [retrouvee("a", "1"), retrouvee("b", "5")],
      reglementsCdc: [{ numero: " f3 ", date: "2026-04-10", montant: 30000 }],
      paiementsClients: [{ id: "p", facture_id: "4", date_paiement: "2026-04-15", montant: 200, moyen_paiement: "virement" }],
    });
    const j = construireJournal(s);
    const r = (id: string) => j.ecritures.find(e => e.id === `facture:${id}`)!.reglement!;
    expect(r("1")).toMatchObject({ etat: "regle", dates: ["2026-03-20"], reste: 0 });
    expect(r("1").texte).toBe("Encaissée le 20/03/2026 (retrouvé en banque)");
    expect(r("2")).toMatchObject({ etat: "non_regle", dates: [], reste: 50000 });
    expect(r("2").texte).toContain("NON ENCAISSÉE");
    expect(r("3")).toMatchObject({ etat: "declare", dates: ["2026-04-10"] });
    expect(r("3").texte).toContain("Caisse des Dépôts");
    expect(r("4")).toMatchObject({ etat: "declare", dates: ["2026-04-15"] });
    expect(r("4").texte).toContain("non retrouvé en banque");
    expect(r("5")).toMatchObject({ etat: "partiel", dates: ["2026-04-02"], reste: 50000 });
    expect(r("6").etat).toBe("sans_date");
    expect(r("7").etat).toBe("sans_objet");
    // La facture non encaissée reste un produit ; le reste à encaisser ne s'ajoute pas au résultat.
    const e = calculerEtats(j, X), restes = restesARegler(j, X);
    expect(e.resultat.resultatNet.montant).toBe(285000);
    expect(restes.produits.montant).toBe(100000);
    expect(restes.produits.mouvements.map(m => m.ecriture.piece).sort()).toEqual(["F2", "F5"]);
    expect(restes.produits.mouvements.reduce((x, m) => x + m.retenu, 0)).toBe(restes.produits.montant);
    expect(restesARegler(j, { debut: "2025-01-01", fin: "2025-12-31", arrete: "2025-12-31" }).produits.montant).toBe(0);
  });
  it("charges : date de paiement de la facture fournisseur, non payée signalée ; sortie bancaire datée du relevé", () => {
    const s = sources({
      facturesFournisseurs: [ff("1", 600, { statut: "paye", date_paiement: "2026-03-05" }), ff("2", 400), ff("3", 250, { statut: "paye", date_paiement: "2026-03-09" }), ff("4", 90, { statut: "paye" })],
      transactions: [t("a", "2026-03-06", -600, "VIR FORMATEUR"), t("b", "2026-03-12", -45, "ASSURANCE X", { categorie: "assurance" })],
    });
    const j = construireJournal(s);
    const r = (id: string) => j.ecritures.find(e => e.id === id)!.reglement!;
    expect(r("fournisseur:1")).toMatchObject({ etat: "regle", dates: ["2026-03-06"], reste: 0 });
    expect(r("fournisseur:1").texte).toBe("Payée le 06/03/2026 (sortie retrouvée en banque)");
    expect(r("fournisseur:2")).toMatchObject({ etat: "non_regle", reste: 40000 });
    expect(r("fournisseur:2").texte).toContain("NON PAYÉE");
    expect(r("fournisseur:3")).toMatchObject({ etat: "declare", dates: ["2026-03-09"] });
    expect(r("fournisseur:3").texte).toContain("non retrouvé en banque");
    expect(r("fournisseur:4").etat).toBe("sans_date");
    expect(r("banque:b")).toMatchObject({ nature: "paiement", etat: "regle", dates: ["2026-03-12"] });
    const restes = restesARegler(j, X);
    expect(restes.charges.montant).toBe(40000);
    // Chaque ligne du détail des charges porte sa mention, exportée telle quelle.
    const e = calculerEtats(j, X);
    const mouvements = e.resultat.sections.find(x => x.cle === "charges_exploitation")!.total.mouvements;
    expect(mouvements.length).toBe(5);
    for (const m of mouvements) expect(m.ecriture.reglement?.texte).toBeTruthy();
    const ligne = ligneDetail(mouvements.find(m => m.ecriture.id === "fournisseur:2")!);
    expect(ligne["Paiement / encaissement"]).toBe("NON PAYÉE à ce jour");
    expect(ligne["Reste à payer ou à encaisser (€)"]).toBe(400);
  });
});

describe("File « À vérifier » — proposition validable", () => {
  it("comptes proposés lus dans la proposition, jamais devinés", async () => {
    const { comptesProposes } = await import("@/lib/comptabilite/etats/planComptable");
    expect(comptesProposes("Cotisations sociales (645)")).toEqual(["645"]);
    expect(comptesProposes("Sous-traitance ou règlement d'une facture fournisseur (611 / 401)")).toEqual(["611", "401"]);
    expect(comptesProposes("Impôts et taxes (635) ou impôt sur les bénéfices (444) selon l'avis")).toEqual(["635", "444"]);
    expect(comptesProposes("« urssaf » (2 décision(s) sur 3 pour ce libellé)")).toEqual(["645"]);
    expect(comptesProposes("Rapprocher à la facture dans « Virements reçus sans facture associée »")).toEqual([]);
    expect(comptesProposes(null)).toEqual([]);
  });
  it("une sortie en attente porte sa date de paiement et sa proposition", () => {
    const j = construireJournal(sources({ transactions: [t("u", "2026-06-05", -120, "PRLV URSSAF RHONE")] }));
    const e = j.ecritures.find(x => x.id === "banque:u")!;
    expect(e.reglement).toMatchObject({ nature: "paiement", dates: ["2026-06-05"] });
    expect(e.proposition).toBe("Cotisations sociales (645)");
  });
});
