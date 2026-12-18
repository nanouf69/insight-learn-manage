import { describe, expect, it } from "vitest";
import { datesBanqueHorsCpf } from "@/lib/comptabilite/datesBanqueHorsCpf";
import { avecDatesReceptionBanque, compositionFacture } from "@/lib/comptabilite/compositionMontants";

// Données fictives uniquement.
const f = (id: string, numero: string, client: string, ttc: number, extra = {}) => ({
  id, numero, date_emission: "2026-05-29", client_nom: client, type_financement: "professionnel", statut: "payee", montant_ht: ttc, montant_ttc: ttc, ...extra,
});
const t = (libelle: string, date: string, montant: number, extra = {}) => ({ libelle, date_operation: date, montant, banque: "Banque test", ...extra });
const apprenants = [{ id: "a1", nom: "DURAND", prenom: "Paul" }, { id: "a2", nom: "DURAND", prenom: "Lea" }, { id: "a3", nom: "MARTINEAU", prenom: "Zoe" }];
const lire = (factures: any[], transactions: any[], paiements: any[] = [], justificatifs: any[] = []) =>
  datesBanqueHorsCpf(factures, transactions, justificatifs, { paiements, apprenants, rattachements: [] });

describe("Dates bancaires des factures hors CPF — affichage seul", () => {
  it("retrouve le virement de même date et même montant que le paiement enregistré (cas France Travail)", () => {
    const r = lire([f("ft", "20260527003", "FRANCE TRAVAIL DR TEST", 1999.68)], [t("FRANCE TRAVAIL TEST 69XXX", "2026-06-25", 1999.68)],
      [{ facture_id: "ft", date_paiement: "2026-06-25", montant: 1999.68 }]);
    expect(r.get("ft")).toEqual([{ date: "2026-06-25", preuve: "paiement" }]);
  });
  it("retrouve le n° exact de la facture dans le libellé, une seule fois malgré des imports répétés", () => {
    const v = t("FAC. 20260803020 DU 07/12/2026 FORMATION", "2026-12-17", 1349.1);
    expect(lire([f("x", "20260803020", "VILLE TEST", 1349.1)], [v, v, v]).get("x")).toEqual([{ date: "2026-12-17", preuve: "numero" }]);
    expect(lire([f("x", "20260803020", "VILLE TEST", 1349.1)], [t("FAC. 202608030201", "2026-12-17", 1349.1)]).get("x")).toBeUndefined();
  });
  it("retrouve acompte et solde par le nom quand il ne désigne qu'une facture et sans dépasser son montant", () => {
    const fs = [f("m", "20261118009", "Zoe MARTINEAU", 200, { apprenant_id: "a3" })];
    expect(lire(fs, [t("MARTINEAU Zoe", "2026-10-21", 50), t("MARTINEAU Zoe", "2026-11-13", 150)]).get("m"))
      .toEqual([{ date: "2026-10-21", preuve: "nom" }, { date: "2026-11-13", preuve: "nom" }]);
    expect(lire(fs, [t("MARTINEAU Zoe", "2026-10-21", 150), t("MARTINEAU Zoe", "2026-11-13", 150)]).get("m")).toBeUndefined();
    expect(lire(fs, [t("MARTINEAU Zoe", "2025-01-10", 50)]).get("m")).toBeUndefined();
  });
  it("laisse non retrouvé un nom qui désigne deux factures, sauf si le prénom tranche", () => {
    const fs = [f("p", "20260001001", "Société A", 200, { apprenant_id: "a1" }), f("l", "20260001002", "Société B", 200, { apprenant_id: "a2" })];
    expect(lire(fs, [t("VIR DURAND", "2026-06-01", 200)]).size).toBe(0);
    expect(lire(fs, [t("VIR DURAND LEA", "2026-06-01", 200)]).get("l")).toEqual([{ date: "2026-06-01", preuve: "nom" }]);
  });
  it("n'attribue pas un crédit anonyme quand plusieurs paiements ont la même date et le même montant", () => {
    const fs = [f("p", "20260001001", "Paul DURAND", 200, { apprenant_id: "a1" }), f("z", "20260001003", "Zoe MARTINEAU", 200, { apprenant_id: "a3" })];
    const paiements = fs.map(x => ({ facture_id: x.id, date_paiement: "2026-04-29", montant: 200 }));
    expect(lire(fs, [t("VIREMENT INSTANTANE", "2026-04-29", 200)], paiements).size).toBe(0);
    expect(lire(fs, [t("VIREMENT MARTINEAU", "2026-04-29", 200)], paiements).get("z")).toEqual([{ date: "2026-04-29", preuve: "paiement" }]);
  });
  it("ignore débits, virements CPF, factures CPF, brouillons et mots trop courants", () => {
    const fs = [f("c", "20260001004", "Caisse des Dépôts", 200, { type_financement: "cpf" }), f("b", "20260001005", "Zoe MARTINEAU", 200, { statut: "brouillon", apprenant_id: "a3" }),
      f("v", "20260001006", "TAXI LYON", 200)];
    const r = lire(fs, [t("MARTINEAU", "2026-06-01", -200), t("CPF 391000000001 20260001004", "2026-06-01", 200), t("MARTINEAU", "2026-06-02", 200), t("TAXI LYON FORMATION", "2026-06-03", 200)]);
    expect(r.size).toBe(0);
  });
  it("ne change ni les montants ni le total de la liste affichée", () => {
    const fs = [f("ft", "20260527003", "FRANCE TRAVAIL DR TEST", 1999.68)];
    const c = compositionFacture({ factures: fs, traces: [], anneeCourante: 2026 }, 2026, "total", "ttc", "Factures");
    const r = avecDatesReceptionBanque(c, fs, [t("FRANCE TRAVAIL", "2026-06-25", 1999.68)], [], [], { paiements: [{ facture_id: "ft", date_paiement: "2026-06-25", montant: 1999.68 }] });
    expect(r.total).toBe(c.total);
    expect(r.lignes[0].datesBanqueAutres).toEqual([{ date: "2026-06-25", preuve: "paiement" }]);
    expect(avecDatesReceptionBanque(c, fs, [], [], []).lignes[0].datesBanqueAutres).toEqual([]);
  });
});
