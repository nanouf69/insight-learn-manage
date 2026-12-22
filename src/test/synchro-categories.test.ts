import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/comptabilite/categoriesRapprochement";
import { construireJournal, type ClassementEtat, type SourcesEtats, type TransactionEtat } from "@/lib/comptabilite/etats/journal";
import { calculerEtats } from "@/lib/comptabilite/etats/etats";
import { categorieDeCompte, categorieTransmise, etatCategorie } from "@/lib/comptabilite/etats/categorieCommune";
import { CLASSEMENT_MANUEL, COMPTE_PAR_CATEGORIE, compteDeCategorie } from "@/lib/comptabilite/etats/planComptable";
import { choixParDefaut, avecCategorie, avecFacture, demandeClassement, propositionRattachement } from "@/lib/comptabilite/etats/rattachementDirect";

// Données fictives uniquement : aucune lecture ni écriture réelle.
const X = { debut: "2026-01-01", fin: "2026-12-31", arrete: "2026-12-31" };
const t = (id: string, montant: number, libelle: string, categorie: string | null, justificatif_id: string | null = null): TransactionEtat => ({
  id, date_operation: "2026-03-01", libelle, montant, banque: "BNP Paribas", reference: null, categorie, justificatif_id, created_at: "2026-02-01T10:00:00Z", source: "import_csv",
});
const cl = (id: string, transaction_id: string, compte: string, montant: number, categorie: string | null, annule_le: string | null = null): ClassementEtat => ({
  id, transaction_id, lignes: [{ compte, montant }], date_rattachement: null, note: null, cree_le: "2026-04-01T10:00:00Z", annule_le, categorie, categorie_synchronisee: !!categorie,
});
const sources = (transactions: TransactionEtat[], classements: ClassementEtat[] = [], plus: Partial<SourcesEtats> = {}): SourcesEtats => ({
  factures: [], traces: [], paiementsClients: [], apprenants: [], transactions, analysesCredits: [], facturesFournisseurs: [], paiementsFournisseurs: [],
  notesFrais: [], releves: [], classements, regles: [], ecrituresManuelles: [], ...plus,
});
const etats = (s: SourcesEtats) => calculerEtats(construireJournal(s), X);
const ligne = (e: ReturnType<typeof calculerEtats>, cle: string) => e.resultat.sections.flatMap(s => s.lignes).find(l => l.cle === cle)?.chiffre.montant ?? 0;
const charges = (e: ReturnType<typeof calculerEtats>) => e.resultat.sections.filter(s => s.nature === "charge").flatMap(s => s.lignes).reduce((x, l) => x + l.chiffre.montant, 0);
const constat = (e: ReturnType<typeof calculerEtats>, cle: string) => e.constats.find(c => c.cle === cle)?.nb ?? 0;

describe("Synchronisation des catégories : rapprochement ⇄ Compte de résultat et bilan", () => {
  it("une seule liste de catégories : chaque catégorie classante du classement manuel existe dans le rapprochement", () => {
    const valeurs = new Set(CATEGORIES.map(c => c.value));
    for (const v of Object.keys(CLASSEMENT_MANUEL)) expect(valeurs.has(v), v).toBe(true);
    expect(new Set(CATEGORIES.map(c => c.value)).size).toBe(CATEGORIES.length);
    expect(compteDeCategorie("repas")!.compte).toBe("6257");
    expect(compteDeCategorie("virement_interne")!.compte).toBe("58");
  });

  it("rapprochement → états : poser, changer puis retirer une catégorie déplace le montant, sans autre saisie", () => {
    const op = (categorie: string | null) => etats(sources([t("a", -80, "CB FICTIF RESTO", categorie)]));
    const pose = op("repas"), change = op("fournitures"), retire = op(null);
    expect(ligne(pose, "deplacements")).toBe(8000);
    expect(ligne(change, "deplacements")).toBe(0);
    expect(ligne(change, "achats")).toBe(8000);
    expect(charges(retire)).toBe(0);
    expect(constat(retire, "sorties_a_classer")).toBe(1);
    for (const e of [pose, change, retire]) expect(e.bilan.ecart).toBe(0);
  });

  it("états → rapprochement : la catégorie transmise avec le classement est celle de la liste commune, jamais devinée", () => {
    expect(categorieTransmise("repas", "6257")).toBe("repas");
    expect(categorieTransmise(null, "6257")).toBe("repas"); // une seule catégorie mène à ce compte
    expect(categorieTransmise(null, "626")).toBeNull(); // téléphonie ou frais postaux : pas de choix d'office
    expect(categorieTransmise(null, "411")).toBeNull();
    expect(categorieTransmise("repas", "2183")).toBeNull(); // compte choisi à la main : la catégorie ne le décrit pas
    expect(categorieTransmise("commissions", "627")).toBe("banque"); // valeur hors liste commune : jamais envoyée telle quelle
    expect(categorieDeCompte("58")).toBe("virement_interne");
    expect(categorieDeCompte("6238")).toBe("dons");
    for (const v of Object.keys(COMPTE_PAR_CATEGORIE)) { const c = categorieDeCompte(COMPTE_PAR_CATEGORIE[v].compte); if (c) expect(CATEGORIES.some(k => k.value === c)).toBe(true); }
  });

  it("classement validé puis même catégorie sur l'opération : un seul montant, au même poste, aucun écart signalé", () => {
    const e = etats(sources([t("a", -80, "CB FICTIF RESTO", "repas")], [cl("c1", "a", "6257", 80, "repas")]));
    expect(ligne(e, "deplacements")).toBe(8000);
    expect(charges(e)).toBe(8000);
    expect(constat(e, "categories_en_ecart")).toBe(0);
    expect(etatCategorie("repas", cl("c1", "a", "6257", 80, "repas"))).toMatchObject({ categorie: "repas", comptes: ["6257"], ecart: null });
  });

  it("classement annulé : l'état relit la catégorie de l'opération (rendue par le serveur), sans double comptage", () => {
    const e = etats(sources([t("a", -80, "CB FICTIF RESTO", "fournitures")], [cl("c1", "a", "6257", 80, "repas", "2026-05-01T10:00:00Z")]));
    expect(ligne(e, "deplacements")).toBe(0);
    expect(ligne(e, "achats")).toBe(8000);
    expect(charges(e)).toBe(8000);
  });

  it("écart non tranché : le classement validé est compté, l'écart est signalé pour revue dans les deux écrans", () => {
    const s = sources([t("a", -80, "CB FICTIF RESTO", "transport"), t("b", -500, "VIR FICTIF", "prestations_service")], [cl("c1", "a", "6257", 80, "repas"), cl("c2", "b", "2183", 500, null)]);
    const e = etats(s);
    expect(ligne(e, "deplacements")).toBe(8000); // 6257 du classement, pas le transport (6251 serait au même poste : on vérifie le compte ci-dessous)
    expect(construireJournal(s).ecritures.filter(x => x.id.startsWith("banque:a")).flatMap(x => x.lignes).map(l => l.compte).sort()).toEqual(["5121", "6257"]);
    expect(ligne(e, "sous_traitance")).toBe(0); // classé en immobilisation : pas une charge
    expect(constat(e, "categories_en_ecart")).toBe(2);
    expect(etatCategorie("transport", s.classements[0]).ecart).toMatch(/classée « repas »/);
    expect(etatCategorie("prestations_service", s.classements[1]).ecart).toMatch(/classée au compte 2183/);
    expect(etatCategorie(null, s.classements[1]).ecart).toBeNull(); // pas de catégorie : rien à opposer au classement
    expect(etatCategorie("honoraires", cl("c3", "x", "6226", 10, null)).ecart).toBeNull(); // même compte : cohérent
  });

  it("facture fournisseur et son règlement : la charge n'est comptée qu'une fois, même si l'opération porte une catégorie", () => {
    const ff = { id: "f1", fournisseur: "FORMATEUR FICTIF", montant: 300, statut: "en_attente", date_facture: "2026-02-20", mois_annee: null, date_paiement: null, numero_facture: "FF-1" };
    const s = sources([t("a", -300, "VIR FORMATEUR FICTIF", "prestations_service")], [cl("c1", "a", "401", 300, null)], { facturesFournisseurs: [ff] });
    const e = etats(s);
    expect(ligne(e, "sous_traitance")).toBe(30000);
    expect(charges(e)).toBe(30000);
    // Le rattachement à la facture n'envoie aucune catégorie : le serveur ne remplacera jamais ce règlement par une charge.
    const journal = construireJournal(sources([t("a", -300, "VIR FORMATEUR FICTIF", null)], [], { facturesFournisseurs: [ff] }));
    const ecriture = journal.ecritures.find(x => x.id === "banque:a")!;
    const p = propositionRattachement(ecriture, sources([t("a", -300, "VIR FORMATEUR FICTIF", null)], [], { facturesFournisseurs: [ff] }), journal.ecritures)!;
    expect(p.factures).toHaveLength(1);
    expect(demandeClassement(p, avecFacture(choixParDefaut(p), p.factures[0]), "op")).toMatchObject({ lignes: [{ compte: "401", montant: "300.00" }], categorie: null });
  });

  it("virement interne : ni produit ni charge, qu'il soit classé (58) ou seulement catégorisé dans le rapprochement", () => {
    const classe = etats(sources([t("a", -1000, "VIR SEPA FICTIF", "virement_interne")], [cl("c1", "a", "58", 1000, "virement_interne")]));
    const categorise = etats(sources([t("a", -1000, "VIR SEPA FICTIF", "virement_interne"), t("b", 700, "VIR RECU FICTIF", "virement_interne")]));
    for (const e of [classe, categorise]) { expect(charges(e)).toBe(0); expect(e.resultat.resultatNet.montant).toBe(0); expect(e.bilan.ecart).toBe(0); }
    expect(constat(classe, "sorties_a_classer")).toBe(0);
    expect(constat(categorise, "sorties_a_classer")).toBe(1); // posé dans le rapprochement seulement : reste à confirmer, jamais une charge
  });

  it("catégories communes sans compte de charge automatique, posées dans le rapprochement : lues avec leur réserve", () => {
    const j = construireJournal(sources([t("a", -90, "AMENDE FICTIVE", "amendes_penalites"), t("b", -50, "REMB CLIENT FICTIF", "remboursement_client"), t("c", -240, "CABINET FICTIF", "expert_comptable"), t("d", 60, "REMB FICTIF", "remboursement_client")]));
    const e = calculerEtats(j, X);
    const comptes = (id: string) => j.ecritures.filter(x => x.id.startsWith(`banque:${id}`)).flatMap(x => x.lignes).map(l => l.compte).sort();
    expect(comptes("a")).toEqual(["5121", "6582"]);
    expect(comptes("b")).toEqual(["411", "5121"]); // diminue la créance : pas une charge
    expect(comptes("c")).toEqual(["5121", "6226"]);
    expect(comptes("d")).toEqual(["4712", "5121"]); // encaissement : jamais un produit d'office
    expect(charges(e)).toBe(9000 + 24000);
    expect(j.ecritures.find(x => x.id === "banque:a")!.confiance).toBe("moyenne");
    expect(j.ecritures.flatMap(x => x.lignes).some(l => /^445/.test(l.compte))).toBe(false); // aucune TVA inventée
  });

  it("opération catégorisée ou classée sans justificatif : comptée dans l'état provisoire et toujours signalée « sans justificatif »", () => {
    const j = construireJournal(sources([t("a", -80, "CB FICTIF RESTO", "repas"), t("b", -40, "CB FICTIF PAPIER", "fournitures", "j1"), t("c", -20, "CB FICTIF", "repas")], [cl("c1", "c", "6257", 20, "repas")]));
    const statut = (id: string) => j.ecritures.find(x => x.id === `banque:${id}`)!.statut;
    expect(statut("a")).toBe("Sans justificatif rattaché");
    expect(statut("b")).toBe("Justificatif rattaché");
    expect(statut("c")).toMatch(/sans justificatif rattaché/);
    expect(charges(calculerEtats(j, X))).toBe(14000);
  });

  it("anciennes opérations : une catégorie déjà posée reste lue telle quelle, une opération sans catégorie n'est pas classée d'office", () => {
    const e = etats(sources([t("a", -30, "ANCIEN FICTIF", "carburant"), t("b", -45, "ANCIEN AUTRE", "autre"), t("c", -55, "ANCIEN VIDE", null), t("d", -65, "ANCIEN TECHNIQUE", "Virement émis")]));
    expect(ligne(e, "achats")).toBe(3000);
    expect(charges(e)).toBe(3000);
    expect(constat(e, "sorties_a_classer")).toBe(3);
  });

  it("choisir une catégorie dans la colonne Actions transmet cette même catégorie avec le compte", () => {
    const s = sources([t("a", -80, "CB FICTIF INCONNU", null)]);
    const j = construireJournal(s), p = propositionRattachement(j.ecritures.find(x => x.id === "banque:a")!, s, j.ecritures)!;
    expect(demandeClassement(p, avecCategorie(choixParDefaut(p), "dons"), "op")).toMatchObject({ lignes: [{ compte: "6238", montant: "80.00" }], categorie: "dons" });
    expect(demandeClassement(p, avecCategorie(choixParDefaut(p), "virement_interne"), "op")).toMatchObject({ lignes: [{ compte: "58", montant: "80.00" }], categorie: "virement_interne" });
  });
});
