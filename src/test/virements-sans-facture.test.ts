import { describe, expect, it } from "vitest";
import {
  analyserVirements, filtrerVirements, lignesExportVirements, resumerVirements, type SourcesVirements,
} from "@/lib/comptabilite/virementsSansFacture";

// Données fictives uniquement.
const f = (id: string, numero: string, client: string, ttc: number, extra = {}) => ({
  id, numero, date_emission: "2026-06-01", client_nom: client, type_financement: "particulier", statut: "en_attente", montant_ht: ttc, montant_ttc: ttc, ...extra,
});
const cpf = (id: string, numero: string, extra = {}) => f(id, numero, "Caisse des Dépôts et Consignations", 1000, { type_financement: "cpf", ...extra });
let n = 0;
const t = (libelle: string, date: string, montant: number, extra = {}) => ({ id: `t${++n}`, libelle, date_operation: date, montant, banque: "Banque test", ...extra });
const sources = (p: Partial<SourcesVirements>): SourcesVirements => ({
  factures: [], transactions: [], paiements: [], justificatifs: [], traces: [], lignesCdc: [], apprenants: [], rattachements: [], dossiersCpf: [], liens: [], ...p,
});
const un = (p: Partial<SourcesVirements>) => analyserVirements(sources(p))[0];

describe("Virements reçus sans facture associée — classement", () => {
  it("retrouve une facture CPF par son n° exact, par le dossier seul et par l'acompte", () => {
    const factures = [cpf("a", "202600001"), cpf("b", "202600002", { numero_dossier_cpf: "391000000002" })];
    expect(un({ factures, transactions: [t("VIR SEPA RECU CPF 391000000001 202600001", "2026-06-10", 1000)] })).toMatchObject({ resultat: "retrouvee", emetteur: "Caisse des Dépôts (CPF)" });
    expect(un({ factures, transactions: [t("CPF 391000000002", "2026-06-10", 1000)] }).candidats[0].numero).toBe("202600002");
    expect(un({ factures, transactions: [t("CPF 391000000002 acompte-391000000002", "2026-05-10", 250)] })).toMatchObject({ resultat: "retrouvee" });
  });
  it("une facture rejetée, à la corbeille ou connue seulement de la Caisse des Dépôts reste « à vérifier », jamais « non retrouvée »", () => {
    const v = [t("CPF 391000000003 202600003", "2026-06-10", 1000)];
    const rejetee = un({ transactions: v, lignesCdc: [{ dossier: "391000000003", numero: "202600003", type: "FACTURE", statut: "Rejeté" }] });
    expect(rejetee.resultat).toBe("a_verifier");
    expect(rejetee.motif).toContain("Rejeté");
    const annulee = un({ transactions: v, factures: [cpf("c", "202600003", { statut: "annulee" })] });
    expect(annulee).toMatchObject({ resultat: "a_verifier" });
    expect(annulee.candidats[0].etat).toBe("annulée");
    const acompte = un({ transactions: [t("CPF 391000000004 acompte-391000000004", "2026-06-10", 250)], lignesCdc: [{ dossier: "391000000004", numero: "acompte-391000000004", type: "AVANCE", statut: "Versé" }] });
    expect(acompte.resultat).toBe("a_verifier");
    expect(acompte.motif).toContain("Acompte connu de la Caisse des Dépôts");
  });
  it("ne déclare « non retrouvée » un virement CPF qu'en l'absence de facture, de dossier et de ligne de relevé", () => {
    const r = un({ factures: [cpf("a", "202600001")], transactions: [t("CPF 391000000009 202699999", "2026-06-10", 1000)] });
    expect(r.resultat).toBe("non_retrouvee");
    expect(r.motif).toContain("391000000009");
  });
  it("signale à vérifier un dossier CPF ou un nom qui correspondent à plusieurs factures, avec tous les candidats", () => {
    const factures = [cpf("a", "202600001", { numero_dossier_cpf: "391000000005" }), cpf("b", "202600002", { numero_dossier_cpf: "391000000005" })];
    expect(un({ factures, transactions: [t("CPF 391000000005", "2026-06-10", 1000)] })).toMatchObject({ resultat: "a_verifier", candidats: [{ numero: "202600001" }, { numero: "202600002" }] });
    const deux = [f("x", "20260601001", "Paul MARTINEAU", 200), f("y", "20260601002", "Paul MARTINEAU", 200)];
    const r = un({ factures: deux, transactions: [t("VIR DE M PAUL MARTINEAU", "2026-06-05", 50)] });
    expect(r.resultat).toBe("a_verifier");
    expect(r.candidats.map(c => c.numero).sort()).toEqual(["20260601001", "20260601002"]);
  });
  it("repère un virement groupé possible sans le rapprocher d'office", () => {
    const deux = [f("x", "20260601001", "Société MARTINEAU", 200), f("y", "20260601002", "Société MARTINEAU", 300)];
    const r = un({ factures: deux, transactions: [t("VIREMENT SOCIETE MARTINEAU", "2026-06-05", 500)] });
    expect(r.resultat).toBe("a_verifier");
    expect(r.motif).toContain("Virement groupé possible");
  });
  it("retrouve acompte et solde fractionnés par le nom d'une seule facture", () => {
    const r = analyserVirements(sources({ factures: [f("x", "20260601001", "Zoe BERTHELOT", 200)],
      transactions: [t("BERTHELOT Zoe acompte", "2026-05-20", 50), t("BERTHELOT Zoe solde", "2026-06-15", 150)] }));
    expect(r.map(v => v.resultat)).toEqual(["retrouvee", "retrouvee"]);
  });
  it("ne rapproche jamais sur le seul montant : candidats à vérifier, ou non retrouvée quand trop de factures ont ce montant", () => {
    const anonyme = [t("Formation continue", "2026-06-05", 200)];
    const peu = un({ factures: [f("x", "20260601001", "Client A", 200)], transactions: anonyme });
    expect(peu).toMatchObject({ resultat: "a_verifier", candidats: [{ raison: "même montant, date proche" }] });
    const beaucoup = un({ factures: [1, 2, 3, 4].map(i => f(`x${i}`, `2026060100${i}`, `Client ${i}`, 200)), transactions: anonyme });
    expect(beaucoup.resultat).toBe("non_retrouvee");
    expect(beaucoup.motif).toContain("4 factures de même montant");
    expect(beaucoup.candidats).toEqual([]);
  });
  it("signale l'apprenant du CRM sans facture, même avec une faute de frappe dans le libellé", () => {
    const apprenants = [{ id: "ap", nom: "DESCOALS", prenom: "Baptiste" }];
    const r = un({ apprenants, transactions: [t("M.DESCOLAS BAPTISTE", "2026-06-05", 249)] });
    expect(r.resultat).toBe("non_retrouvee");
    expect(r.motif).toContain("DESCOALS Baptiste (orthographe différente)");
    const avecFacture = un({ apprenants, factures: [cpf("a", "202600001", { apprenant_id: "ap" })], transactions: [t("M.DESCOLAS BAPTISTE", "2026-06-05", 249)] });
    expect(avecFacture).toMatchObject({ resultat: "a_verifier", candidats: [{ numero: "202600001" }] });
  });
  it("classe à part transferts internes, remboursements, assurance, aides et carte, sans chercher de facture", () => {
    const r = analyserVirements(sources({ factures: [f("x", "20260601001", "Client A", 39)], transactions: [
      t("Payment from Services Pro", "2026-06-01", 30000), t("Refund from Fournisseur test", "2026-06-02", 39),
      t("VIR SEPA RECU /FRM AXA FRANCE IARD SA /EID X", "2026-06-03", 210.21), t("AUEA MINISTERE DU TRAVAIL AIDE UNIQUE APPRENTI", "2026-06-04", 416.66),
      t("RÈGLEMENT ENREGISTRÉ - MERCI", "2026-06-05", 372.9, { banque: "American Express" }), t("Virement divers", "2026-06-06", 10, { categorie: "virement_interne" }),
    ] }));
    expect(r.every(v => v.resultat === "non_commercial" && v.candidats.length === 0)).toBe(true);
    // Un virement CPF mal catégorisé « virement interne » reste recherché comme un virement CPF.
    expect(un({ factures: [cpf("a", "202600001")], transactions: [t("VIR SEPA RECU /FRM CPF /EID 1 /RNF CPF 391000000001 202600001", "2026-06-10", 1000, { categorie: "virement_interne" })] }).resultat).toBe("retrouvee");
  });
  it("prend en compte le justificatif existant et le rapprochement manuel, y compris sur une copie importée du même virement", () => {
    const factures = [f("x", "20260601001", "Client A", 200)];
    const justifie = un({ factures, justificatifs: [{ id: "j", facture_id: "x" }], transactions: [t("Virement anonyme", "2026-06-05", 200, { justificatif_id: "j" })] });
    expect(justifie.motif).toContain("Justificatif rattaché");
    const copie1 = t("Envoyé depuis une banque", "2026-06-05", 200), copie2 = { ...copie1, id: "copie2" };
    const lien = { id: "l1", transaction_id: "copie2", facture_id: "x", cree_le: "2026-12-18T10:00:00Z", annule_le: null };
    const manuel = analyserVirements(sources({ factures, transactions: [copie1, copie2], liens: [lien] }));
    expect(manuel).toHaveLength(1);
    expect(manuel[0]).toMatchObject({ resultat: "retrouvee", lienManuelId: "l1", ids: [copie1.id, "copie2"] });
    expect(analyserVirements(sources({ factures, transactions: [copie1], liens: [{ ...lien, transaction_id: copie1.id, annule_le: "2026-12-18T11:00:00Z" }] }))[0].lienManuelId).toBeNull();
  });
  it("analyse tous les crédits de toutes les années, ignore les débits, et garde des totaux exacts par filtre", () => {
    const transactions = [
      ...Array.from({ length: 1500 }, (_, i) => t(`Virement inconnu ${i}`, i % 2 ? "2025-03-01" : "2026-03-01", 10)),
      t("Paiement carte", "2026-03-02", -50), t("Sans date", "", 10),
    ];
    const r = analyserVirements(sources({ transactions }));
    expect(r).toHaveLength(1500);
    const resume = resumerVirements(r);
    expect(resume.total).toEqual({ nb: 1500, montant: 1_500_000 });
    expect(resume.non_retrouvee.nb + resume.a_verifier.nb + resume.retrouvee.nb + resume.non_commercial.nb).toBe(1500);
    expect(filtrerVirements(r, 2025, "sans_facture")).toHaveLength(750);
    expect(filtrerVirements(r, 2026, "retrouvee")).toHaveLength(0);
    const export_ = lignesExportVirements(filtrerVirements(r, 2026, "tous"));
    expect(export_).toHaveLength(750);
    expect(export_[0]).toMatchObject({ "Montant (€)": 10, "Résultat": "Facture non retrouvée après contrôles" });
  });
  it("ne modifie aucune des données reçues", () => {
    const p = sources({ factures: [f("x", "20260601001", "Zoe BERTHELOT", 200)], transactions: [t("BERTHELOT Zoe", "2026-06-05", 200)], paiements: [{ facture_id: "x", date_paiement: "2026-06-05", montant: 200 }] });
    const avant = JSON.stringify(p);
    analyserVirements(p);
    expect(JSON.stringify(p)).toBe(avant);
  });
});
