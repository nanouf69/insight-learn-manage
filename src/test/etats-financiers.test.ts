import { describe, expect, it } from "vitest";
import { cleLibelle, construireJournal, operationsReelles, type AnalyseCredit, type SourcesEtats, type TransactionEtat } from "@/lib/comptabilite/etats/journal";
import { aDesEcritures, calculerEtats, exercicePrecedent, type Chiffre, type Etats } from "@/lib/comptabilite/etats/etats";
import { SECTIONS_RESULTAT, familleFormation, posteBilan, posteResultat } from "@/lib/comptabilite/etats/planComptable";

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
const retrouvee = (id: string, factureId: string): AnalyseCredit => ({ ids: [id], resultat: "retrouvee", motif: "Le libellé porte le n° de la facture.", factureId, emetteur: "Client fictif" });
const etats = (p: Partial<SourcesEtats>, x = X) => calculerEtats(construireJournal(sources(p)), x);
const poste = (e: Etats, cle: string) => e.resultat.sections.flatMap(s => s.lignes).find(l => l.cle === cle)!.chiffre.montant;
const bilan = (e: Etats, cle: string) => [...e.bilan.actif, ...e.bilan.passif].find(l => l.cle === cle)!.chiffre.montant;
const constat = (e: Etats, cle: string) => e.constats.find(c => c.cle === cle);
/** Tout chiffre affiché est égal à la somme de son détail, au centime. */
const tousLesChiffres = (e: Etats): Chiffre[] => [
  ...e.resultat.sections.flatMap(s => [s.total, ...s.lignes.flatMap(l => [l.chiffre, ...(l.dont ?? []).map(d => d.chiffre)])]),
  e.resultat.resultatExploitation, e.resultat.resultatFinancier, e.resultat.resultatExceptionnel, e.resultat.resultatNet,
  ...[...e.bilan.actif, ...e.bilan.passif].flatMap(l => [l.chiffre, ...l.comptes.map(c => c.chiffre)]), e.bilan.resultat, e.bilan.totalActif, e.bilan.totalPassif,
];
const coherent = (e: Etats) => {
  for (const c of tousLesChiffres(e)) expect(c.mouvements.reduce((s, m) => s + m.retenu, 0)).toBe(c.montant);
  expect(e.bilan.ecart).toBe(0);
  expect(e.bilan.resultat.montant).toBe(e.resultat.resultatNet.montant);
};

describe("États financiers — produits et encaissements", () => {
  it("une facture impayée est un produit et une créance ; son encaissement solde la créance sans second produit", () => {
    const factures = [f("1", "2026-03-01", 1000)];
    const impayee = etats({ factures });
    expect(poste(impayee, "ca_vtc")).toBe(100000);
    expect(bilan(impayee, "clients")).toBe(100000);
    const payee = etats({ factures, transactions: [t("a", "2026-03-20", 1000, "VIR F1")], analysesCredits: [retrouvee("a", "1")] });
    expect(poste(payee, "ca_vtc")).toBe(100000);
    expect(payee.resultat.resultatNet.montant).toBe(100000);
    expect(bilan(payee, "clients")).toBe(0);
    expect(bilan(payee, "disponibilites")).toBe(100000);
    coherent(impayee); coherent(payee);
  });
  it("paiement partiel : la créance résiduelle reste à l'actif ; paiement groupé : chaque virement solde sa part", () => {
    const e = etats({ factures: [f("1", "2026-03-01", 1000)], transactions: [t("a", "2026-03-20", 400, "ACOMPTE"), t("b", "2026-04-20", 250, "SOLDE PARTIEL")], analysesCredits: [retrouvee("a", "1"), retrouvee("b", "1")] });
    expect(bilan(e, "clients")).toBe(35000);
    expect(poste(e, "ca_vtc")).toBe(100000);
    coherent(e);
  });
  it("un avoir diminue le chiffre d'affaires et la créance ; brouillon, annulée et corbeille ne comptent pas", () => {
    const e = etats({
      factures: [f("1", "2026-03-01", 1000), f("2", "2026-03-05", -300), f("3", "2026-03-06", 500, { statut: "brouillon" }), f("4", "2026-03-06", 500, { statut: "annulee" }), f("5", "2026-03-07", 700)],
      traces: [{ id: "c", facture_id: "5", numero: "F5", client_nom: "x", montant_ttc: 700, date_emission: "2026-03-07", deleted_at: "2026-03-08T00:00:00Z", snapshot: { _corbeille: { version: 1, action: "supprimer" } } } as any],
    });
    expect(poste(e, "ca_vtc")).toBe(70000);
    expect(bilan(e, "clients")).toBe(70000);
    coherent(e);
  });
  it("TVA : le produit est HT, la TVA collectée est une dette ; rien n'est présumé quand la facture n'en porte pas", () => {
    const e = etats({ factures: [f("1", "2026-03-01", 1200, { montant_ht: 1000, montant_tva: 200 }), f("2", "2026-03-02", 500)] });
    expect(poste(e, "ca_vtc")).toBe(150000);
    expect(bilan(e, "dettes_fiscales_sociales")).toBe(20000);
    expect(bilan(e, "clients")).toBe(170000);
    const detail = e.resultat.sections[0].lignes.find(l => l.cle === "ca_vtc")!.chiffre.mouvements.map(m => [m.ecriture.ht, m.ecriture.tva, m.ecriture.ttc]);
    expect(detail).toEqual([[100000, 20000, 120000], [50000, 0, 50000]]);
    coherent(e);
  });
  it("CPF et hors CPF sont un détail du même poste, jamais ajoutés une seconde fois ; acompte CPF = encaissement, pas produit", () => {
    const e = etats({
      factures: [f("1", "2026-03-01", 2000, { client_nom: "Caisse des Dépôts et Consignations", type_financement: "cpf" }), f("2", "2026-03-02", 500)],
      transactions: [t("a", "2026-02-10", 500, "CPF 391000000001 acompte-391000000001")], analysesCredits: [retrouvee("a", "1")],
    });
    const ligne = e.resultat.sections[0].lignes.find(l => l.cle === "ca_vtc")!;
    expect(ligne.chiffre.montant).toBe(250000);
    expect(ligne.dont!.map(d => d.chiffre.montant)).toEqual([200000, 50000]);
    expect(e.resultat.sections[0].total.montant).toBe(250000);
    expect(bilan(e, "clients")).toBe(200000);
    coherent(e);
  });
  it("un crédit sans facture ni preuve n'est jamais un produit : il attend en orange, chiffré", () => {
    const e = etats({ transactions: [t("a", "2026-03-20", 549, "VIR INCONNU")], analysesCredits: [{ ids: ["a"], resultat: "non_retrouvee", motif: "Aucune facture désignée.", factureId: null, emetteur: "Inconnu" }] });
    expect(e.resultat.sections[0].total.montant).toBe(0);
    expect(bilan(e, "attente_passif")).toBe(54900);
    expect(constat(e, "encaissements_a_identifier")).toMatchObject({ niveau: "orange", nb: 1, montant: 54900 });
    coherent(e);
  });
  it("famille de formation lue sur la prestation ou la fiche, sinon « non identifiée »", () => {
    expect([familleFormation("Formation continue TAXI"), familleFormation(null, "passerelle-taxi"), familleFormation("", "taxi-exam"), familleFormation(null, "vtc-elearning"), familleFormation(null, "anglais-45h"), familleFormation(null, null)])
      .toEqual(["Formation continue", "Passerelles", "TAXI", "VTC", "Autres formations", "Non identifiée"]);
  });
});

describe("États financiers — banque, charges et mouvements de bilan", () => {
  it("une sortie n'est une charge que par une catégorie validée, une règle ou un classement ; sinon elle attend en rouge", () => {
    const e = etats({ transactions: [t("a", "2026-03-01", -1200, "LOYER BAILLEUR", { categorie: "loyer" }), t("b", "2026-03-02", -300, "INCONNU SARL"), t("c", "2026-03-03", -50, "X", { categorie: "CB" })] });
    expect(poste(e, "loyers")).toBe(120000);
    expect(e.resultat.sections[1].total.montant).toBe(120000);
    expect(bilan(e, "attente_actif")).toBe(35000);
    expect(constat(e, "sorties_a_classer")).toMatchObject({ niveau: "rouge", nb: 2, montant: 35000 });
    coherent(e);
  });
  it("transfert entre banques, compte courant d'associé et dividendes ne touchent pas le résultat", () => {
    const e = etats({ transactions: [
      t("a", "2026-03-01", -5000, "TRANSFERT DE BNPP VERS REVOLUT"), t("b", "2026-03-01", 5000, "Payment from Services Pro", { banque: "Revolut Pro", reference: "r1" }),
      t("c", "2026-03-05", -10000, "VIR ASSOCIE", { categorie: "compte_courant_associe" }), t("d", "2026-03-06", -2000, "DIVIDENDES", { categorie: "dividendes" }),
    ] });
    expect(e.resultat.resultatNet.montant).toBe(0);
    expect(bilan(e, "virements_internes_actif") + bilan(e, "virements_internes_passif")).toBe(0);
    expect(constat(e, "virements_internes_non_denoues")).toBeUndefined();
    expect(bilan(e, "associes_debiteurs")).toBe(1200000);
    expect(bilan(e, "decouverts")).toBe(1700000);
    coherent(e);
    const seul = etats({ transactions: [t("a", "2026-03-01", 40000, "Virement depuis BoursoBank", { banque: "Revolut Pro", reference: "r2" })] });
    expect(constat(seul, "virements_internes_non_denoues")).toMatchObject({ montant: 4000000 });
    expect(seul.resultat.resultatNet.montant).toBe(0);
  });
  it("emprunt : le capital remboursé est une dette en moins, seuls les intérêts sont une charge (ventilation validée)", () => {
    const e = etats({
      transactions: [t("a", "2026-03-01", -1000, "ECHEANCE PRET")],
      classements: [{ id: "k", transaction_id: "a", lignes: [{ compte: "164", montant: "900.00" }, { compte: "661", montant: "100.00" }], date_rattachement: null, note: "échéancier", cree_le: "2026-12-18T10:00:00Z", annule_le: null }],
      ecrituresManuelles: [
        { id: "1", piece_id: "o", type: "ouverture", date_ecriture: "2026-01-01", compte: "5121", libelle: "Banque", debit: 20000, credit: 0, piece_justificative: null, annule_le: null },
        { id: "2", piece_id: "o", type: "ouverture", date_ecriture: "2026-01-01", compte: "164", libelle: "Emprunt", debit: 0, credit: 15000, piece_justificative: null, annule_le: null },
        { id: "3", piece_id: "o", type: "ouverture", date_ecriture: "2026-01-01", compte: "101", libelle: "Capital", debit: 0, credit: 5000, piece_justificative: null, annule_le: null },
      ],
    });
    expect(poste(e, "charges_financieres")).toBe(10000);
    expect(e.resultat.resultatFinancier.montant).toBe(-10000);
    expect(bilan(e, "emprunts")).toBe(1410000);
    expect(bilan(e, "disponibilites")).toBe(1900000);
    expect(bilan(e, "capital")).toBe(500000);
    expect(e.bilan.ouvertureSaisie).toBe(true);
    expect(constat(e, "ouverture_absente")).toBeUndefined();
    coherent(e);
  });
  it("immobilisation et amortissement : brut, amortissements à déduire et dotation en charge", () => {
    const e = etats({
      transactions: [t("a", "2026-03-01", -30000, "ACHAT VEHICULE")],
      classements: [{ id: "k", transaction_id: "a", lignes: [{ compte: "2182", montant: "30000" }], date_rattachement: null, note: null, cree_le: null, annule_le: null }],
      ecrituresManuelles: [
        { id: "1", piece_id: "i", type: "inventaire", date_ecriture: "2026-12-31", compte: "6811", libelle: "Dotation", debit: 5000, credit: 0, piece_justificative: null, annule_le: null },
        { id: "2", piece_id: "i", type: "inventaire", date_ecriture: "2026-12-31", compte: "2818", libelle: "Amortissement", debit: 0, credit: 5000, piece_justificative: null, annule_le: null },
        { id: "3", piece_id: "z", type: "inventaire", date_ecriture: "2026-12-31", compte: "6811", libelle: "Annulée", debit: 999, credit: 0, piece_justificative: null, annule_le: "2026-12-18T00:00:00Z" },
        { id: "4", piece_id: "z", type: "inventaire", date_ecriture: "2026-12-31", compte: "2818", libelle: "Annulée", debit: 0, credit: 999, piece_justificative: null, annule_le: "2026-12-18T00:00:00Z" },
      ],
    });
    expect(bilan(e, "immo_brut")).toBe(3000000);
    expect(bilan(e, "immo_amort")).toBe(-500000);
    expect(poste(e, "dotations")).toBe(500000);
    expect(e.resultat.resultatNet.montant).toBe(-500000);
    expect(constat(e, "immobilisations_absentes")).toBeUndefined();
    coherent(e);
  });
  it("matériel de 500 € et plus : ni charge ni immobilisation tant que la nature n'est pas choisie", () => {
    const e = etats({ transactions: [t("a", "2026-03-01", -499, "ECRAN", { categorie: "materiel" }), t("b", "2026-03-02", -1500, "ORDINATEUR", { categorie: "materiel" })] });
    expect(poste(e, "achats")).toBe(49900);
    expect(constat(e, "materiel_a_qualifier")).toMatchObject({ nb: 1 });
    coherent(e);
  });
  it("rattachement : une charge de décembre payée en janvier appartient à l'exercice de décembre, avec la dette à la clôture", () => {
    const p: Partial<SourcesEtats> = {
      transactions: [t("a", "2027-01-10", -600, "LOYER DECEMBRE")],
      classements: [{ id: "k", transaction_id: "a", lignes: [{ compte: "6132", montant: "600" }], date_rattachement: "2026-12-31", note: null, cree_le: null, annule_le: null }],
    };
    const n = etats(p), n1 = etats(p, { debut: "2027-01-01", fin: "2027-12-31", arrete: "2027-12-31" });
    expect(poste(n, "loyers")).toBe(60000);
    expect(bilan(n, "fournisseurs")).toBe(60000);
    expect(bilan(n, "disponibilites") + bilan(n, "decouverts")).toBe(0);
    expect(poste(n1, "loyers")).toBe(0);
    expect(bilan(n1, "decouverts")).toBe(60000);
    coherent(n); coherent(n1);
  });
  it("facture fournisseur : charge par la facture, paiement retrouvé en banque = dette soldée, jamais une seconde charge", () => {
    const facturesFournisseurs = [
      { id: "ff1", fournisseur: "Prestataire fictif", montant: 5000, statut: "paye", date_facture: null, mois_annee: "2026-02", date_paiement: "2026-03-10", numero_facture: "P1" },
      { id: "ff2", fournisseur: "Prestataire fictif", montant: 800, statut: "en_attente", date_facture: "2026-11-13", mois_annee: "2026-11", date_paiement: null, numero_facture: "P2" },
      { id: "ff3", fournisseur: "Prestataire fictif", montant: 300, statut: "paye", date_facture: null, mois_annee: null, date_paiement: "2026-03-10", numero_facture: null },
    ];
    const e = etats({ facturesFournisseurs, transactions: [t("a", "2026-03-11", -5000, "VIR PRESTATIONS", { categorie: "honoraires" })] });
    expect(poste(e, "sous_traitance")).toBe(580000);
    expect(poste(e, "honoraires")).toBe(0);
    expect(bilan(e, "fournisseurs")).toBe(80000);
    expect(constat(e, "fournisseurs_sans_date")).toMatchObject({ nb: 1, montant: 30000 });
    const fevrier = calculerEtats(construireJournal(sources({ facturesFournisseurs })), { ...X, arrete: "2026-02-28" });
    expect(poste(fevrier, "sous_traitance")).toBe(500000);
    const sansBanque = etats({ facturesFournisseurs });
    expect(poste(sansBanque, "sous_traitance")).toBe(580000);
    expect(constat(sansBanque, "paiements_fournisseurs_non_retrouves")).toMatchObject({ nb: 1, montant: 500000 });
    coherent(e); coherent(sansBanque);
  });
  it("classement par analogie seulement après 3 décisions identiques sans exception ; une règle validée s'applique aux suivantes", () => {
    const base = [1, 2, 3].map(i => t(`c${i}`, `2026-03-0${i}`, -40, `TOTALENERGIES ${i}00${i}`, { categorie: "carburant" }));
    const e = etats({ transactions: [...base, t("n", "2026-04-01", -55, "TOTALENERGIES 9999")] });
    expect(poste(e, "achats")).toBe(17500);
    expect(constat(e, "classements_deduits")).toMatchObject({ nb: 1, montant: 5500 });
    const divergent = etats({ transactions: [...base, t("x", "2026-03-09", -40, "TOTALENERGIES 77", { categorie: "entretien_vehicule" }), t("n", "2026-04-01", -55, "TOTALENERGIES 9999")] });
    expect(constat(divergent, "classements_deduits")).toBeUndefined();
    expect(constat(divergent, "sorties_a_classer")).toMatchObject({ nb: 1 });
    const regle = etats({ transactions: [t("n", "2026-04-01", -55, "FOURNISSEUR NOUVEAU 123")], regles: [{ id: "r", libelle_cle: cleLibelle("FOURNISSEUR NOUVEAU 999"), sens: -1, compte: "6064", annule_le: null }] });
    expect(poste(regle, "achats")).toBe(5500);
    const annulee = etats({ transactions: [t("n", "2026-04-01", -55, "FOURNISSEUR NOUVEAU 123")], regles: [{ id: "r", libelle_cle: cleLibelle("FOURNISSEUR NOUVEAU 999"), sens: -1, compte: "6064", annule_le: "2026-12-18" }] });
    expect(poste(annulee, "achats")).toBe(0);
  });
  it("un crédit rangé dans une catégorie de charge, ou « virement interne » sans libellé de transfert, attend une confirmation", () => {
    const e = etats({ transactions: [t("a", "2026-03-01", 1577, "VIR RECU DIVERS", { categorie: "frais_postaux" }), t("b", "2026-03-02", -216, "PRLV ASSUREUR", { categorie: "virement_interne" })] });
    expect(e.resultat.resultatNet.montant).toBe(0);
    expect(constat(e, "encaissements_a_identifier")).toMatchObject({ nb: 1 });
    expect(constat(e, "sorties_a_classer")).toMatchObject({ nb: 1 });
  });
});

describe("États financiers — doublons d'import, exercices et équilibre", () => {
  it("écarte les copies d'import mais jamais deux vraies opérations identiques", () => {
    const r = operationsReelles([
      t("a", "2026-01-09", -241, "CMAR", { created_at: "2026-02-19T22:28:00Z" }), t("b", "2026-01-09", -241, "CMAR", { created_at: "2026-02-19T22:28:01Z" }),
      t("c", "2026-01-09", -241, "CMAR", { created_at: "2026-06-01T08:00:00Z" }),
      t("r1", "2026-03-13", -7, "Poulet", { banque: "Revolut Pro", reference: "ref-1" }), t("r1b", "2026-03-13", -7, "Poulet", { banque: "Revolut Pro", reference: "ref-1", categorie: "repas" }),
      t("r2", "2026-03-13", -7, "Poulet", { banque: "Revolut Pro", reference: "ref-2" }),
    ]);
    expect(r.operations.map(o => o.id).sort()).toEqual(["a", "b", "r1b", "r2"]);
    expect(r.ecartees).toBe(2);
    expect(r.copies.get("r1b")!.sort()).toEqual(["r1", "r1b"]);
  });
  it("un classement posé sur une copie s'applique à l'opération retenue", () => {
    const e = etats({
      transactions: [t("r1", "2026-03-13", -70, "Fournisseur", { banque: "Revolut Pro", reference: "ref-1" }), t("r1b", "2026-03-13", -70, "Fournisseur", { banque: "Revolut Pro", reference: "ref-1" })],
      classements: [{ id: "k", transaction_id: "r1b", lignes: [{ compte: "6064", montant: "70" }], date_rattachement: null, note: null, cree_le: null, annule_le: null }],
    });
    expect(poste(e, "achats")).toBe(7000);
    expect(e.constats.find(c => c.cle === "doublons_import")).toMatchObject({ nb: 1 });
  });
  it("opérations sur plusieurs exercices : chaque exercice ne prend que ses écritures ; N-1 proposé seulement s'il existe", () => {
    const j = construireJournal(sources({ factures: [f("1", "2025-12-15", 900), f("2", "2026-01-10", 1000)], transactions: [t("a", "2026-01-20", 900, "VIR F1")], analysesCredits: [retrouvee("a", "1")] }));
    const n = calculerEtats(j, X), precedent = exercicePrecedent(X);
    expect(precedent).toEqual({ debut: "2025-01-01", fin: "2025-12-31", arrete: "2025-12-31" });
    expect(poste(n, "ca_vtc")).toBe(100000);
    expect(poste(calculerEtats(j, precedent), "ca_vtc")).toBe(90000);
    expect(aDesEcritures(j, precedent)).toBe(true);
    expect(aDesEcritures(j, exercicePrecedent(precedent))).toBe(false);
    expect(bilan(n, "clients") - bilan(n, "clients_crediteurs")).toBe(10000);
    expect(constat(n, "encaissements_factures_anterieures")).toMatchObject({ nb: 1, montant: 90000 });
    coherent(n);
  });
  it("date d'arrêté : seules les écritures jusqu'à cette date entrent dans les deux états", () => {
    const j = construireJournal(sources({ factures: [f("1", "2026-03-01", 1000), f("2", "2026-09-01", 500)] }));
    expect(calculerEtats(j, { ...X, arrete: "2026-06-30" }).resultat.resultatNet.montant).toBe(100000);
    expect(calculerEtats(j, X).resultat.resultatNet.montant).toBe(150000);
  });
  it("ouverture inconnue : signalée en rouge, postes vides « non disponibles » et états provisoires ; aucun poste d'ajustement", () => {
    const e = etats({ factures: [f("1", "2026-03-01", 1000)] });
    expect(constat(e, "ouverture_absente")).toMatchObject({ niveau: "rouge" });
    expect(e.provisoire).toBe(true);
    expect(e.bilan.actif.find(l => l.cle === "disponibilites")!.chiffre.vide).toContain("Non disponible");
    expect([...e.bilan.actif, ...e.bilan.passif].some(l => /ajustement|écart/i.test(l.libelle))).toBe(false);
    coherent(e);
  });
  it("chaque compte de résultat et de bilan appartient à un seul poste", () => {
    for (const c of ["70610", "7088", "741", "758", "6061", "611", "6132", "6226", "6288", "651", "635", "641", "6811", "661", "671", "695", "771", "781"]) expect(posteResultat(c)).not.toBeNull();
    expect(posteResultat("6811")!.poste.cle).toBe("dotations");
    expect(posteResultat("661")!.section.cle).toBe("charges_financieres");
    expect(posteResultat("411")).toBeNull();
    expect([posteBilan("411", 100)!.cle, posteBilan("411", -100)!.cle, posteBilan("5121", -1)!.cle, posteBilan("2818", -5)!.cle, posteBilan("58", 3)!.cle]).toEqual(["clients", "clients_crediteurs", "decouverts", "immo_amort", "virements_internes_actif"]);
    expect(new Set(SECTIONS_RESULTAT.flatMap(s => s.postes.map(p => p.cle))).size).toBe(SECTIONS_RESULTAT.flatMap(s => s.postes).length);
  });
  it("jeu complet : équilibre, résultat du bilan = compte de résultat, et détail de chaque chiffre", () => {
    const e = etats({
      factures: [f("1", "2026-03-01", 1200, { montant_ht: 1000, montant_tva: 200 }), f("2", "2026-03-05", -300), f("3", "2026-04-01", 2000, { type_financement: "cpf", type_prestation: "Formation TAXI" })],
      paiementsClients: [{ id: "p", facture_id: "1", date_paiement: "2026-03-10", montant: 200, moyen_paiement: "especes" }],
      transactions: [t("a", "2026-04-20", 2000, "CPF 1 F3"), t("b", "2026-03-01", -1200, "LOYER", { categorie: "loyer" }), t("c", "2026-03-02", -300, "INCONNU"), t("d", "2026-05-01", 3386, "ASP AIDE UNIQUE APPRENTI")],
      analysesCredits: [retrouvee("a", "3"), { ids: ["d"], resultat: "non_commercial", motif: "Aide publique à l'apprentissage (subvention).", factureId: null, emetteur: "ASP" }],
      facturesFournisseurs: [{ id: "ff", fournisseur: "P", montant: 800, statut: "en_attente", date_facture: "2026-11-13", mois_annee: null, date_paiement: null, numero_facture: "P2" }],
      notesFrais: [{ id: "n", date_depense: "2026-03-12", montant: 241, description: "x", statut: "valide" }],
      releves: [{ banque: "Boursorama", mois_annee: "2026-03", nom_fichier: "r.pdf" }],
    });
    coherent(e);
    expect(poste(e, "subventions")).toBe(338600);
    expect(bilan(e, "disponibilites")).toBe(20000 + 200000 - 120000 - 30000 + 338600);
    expect(constat(e, "notes_frais_non_comptees")).toMatchObject({ nb: 1, montant: 24100 });
    expect(constat(e, "releves_non_importes")).toMatchObject({ niveau: "rouge", nb: 1 });
    expect(e.resultat.resultatNet.montant).toBe(100000 - 30000 + 200000 + 338600 - 120000 - 80000);
  });
});
