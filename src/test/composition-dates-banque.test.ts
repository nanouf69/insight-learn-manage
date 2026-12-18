import { describe, expect, it } from "vitest";
import { avecDatesReceptionBanque, compositionFacture } from "@/lib/comptabilite/compositionMontants";
import type { TransactionTableau } from "@/lib/comptabilite/tableauBordComptable";

const factures = ["a", "b"].map((id, i) => ({ id, numero: `20260000${i + 1}`, date_emission: "2026-01-01", client_nom: "Caisse des Dépôts", type_financement: "cpf", statut: "en_attente", montant_ht: 1000, montant_ttc: 1000 }));
const c = () => compositionFacture({ factures, traces: [], anneeCourante: 2026 }, 2026, "total", "ttc", "Factures");
const t = (libelle: string, date = "2026-02-20", extra = {}): TransactionTableau => ({ libelle, date_operation: date, montant: 1000, ...extra });
const lire = (transactions: TransactionTableau[], justificatifs: { id: string; facture_id: string | null }[] = [], fs = factures) => avecDatesReceptionBanque(c(), fs, transactions, justificatifs);

describe("Date de réception bancaire — affichage seul", () => {
  it("prend la date réelle du virement au numéro exact, sans changer montants ou statut", () => {
    const original = c();
    const r = lire([t("VIR SEPA RECU CPF 391000000001 202600001")]);
    expect(r.lignes[0].datesBanque).toEqual(["2026-02-20"]);
    expect(r.total).toBe(original.total);
    expect(r.lignes.map(({ datesBanque, datesBanqueDossier, datesBanqueAutres, ...l }) => l)).toEqual(original.lignes);
  });
  it("utilise un justificatif explicitement rattaché à la facture pour le hors CPF aussi", () => {
    expect(lire([t("Virement entreprise", "2026-02-21", { justificatif_id: "j" })], [{ id: "j", facture_id: "b" }]).lignes[1].datesBanque).toEqual(["2026-02-21"]);
  });
  it("ne confond ni dossier seul, ni numéro partiel, ni montant similaire avec une facture", () => {
    expect(lire([t("CPF 391000000001"), t("CPF 391000000001 2026000019"), t("Élève a 202600001")]).lignes[0].datesBanque).toEqual([]);
  });
  it("refuse les débits, dates absentes et les numéros ambigus", () => {
    expect(lire([t("CPF 391000000001 202600001", "", {}), t("CPF 391000000001 202600001", undefined, { montant: -1000 })]).lignes[0].datesBanque).toEqual([]);
    expect(lire([t("CPF 391000000001 202600001")], [], [...factures, { ...factures[0], id: "doublon" }]).lignes[0].datesBanque).toEqual([]);
  });
  it("conserve toutes les dates distinctes, sans répéter un import identique", () => {
    const v = t("CPF 391000000001 202600001");
    expect(lire([v, v, t(v.libelle!, "2026-02-22")]).lignes[0].datesBanque).toEqual(["2026-02-20", "2026-02-22"]);
  });
  it("n'attribue pas une transaction lorsque le justificatif contredit le numéro bancaire", () => {
    const r = lire([t("CPF 391000000001 202600001", undefined, { justificatif_id: "j" })], [{ id: "j", facture_id: "b" }]);
    expect(r.lignes.map(l => l.datesBanque)).toEqual([[], []]);
  });
  it("distingue la lecture impossible d'une réception non retrouvée", () => {
    expect(avecDatesReceptionBanque(c(), factures, null, null).lignes[0].datesBanque).toBeNull();
    expect(lire([]).lignes[0].datesBanque).toEqual([]);
  });
  it("reprend l'acompte et le virement au n° de dossier seul quand le dossier désigne une seule facture", () => {
    const fs = [{ ...factures[0], numero_dossier_cpf: "391000000001" }, factures[1]];
    const r = lire([t("CPF 391000000001 acompte-391000000001", "2026-01-10"), t("VIR SEPA RECU CPF 391000000001", "2026-02-05"), t("VIR SEPA RECU CPF 391000000001", "2026-02-05")], [], fs);
    expect(r.lignes[0].datesBanqueDossier).toEqual([{ date: "2026-01-10", nature: "acompte" }, { date: "2026-02-05", nature: "dossier" }]);
    expect(r.lignes[0].datesBanque).toEqual([]);
    expect(r.lignes[1].datesBanqueDossier).toEqual([]);
  });
  it("relie le dossier par le relevé de la Caisse des Dépôts au numéro de facture exact, jamais par une avance", () => {
    const v = [t("VIR SEPA RECU CPF 391000000002", "2026-02-06")];
    expect(avecDatesReceptionBanque(c(), factures, v, [], [{ dossier: "391000000002", numero: "202600002", type: "FACTURE" }]).lignes[1].datesBanqueDossier).toEqual([{ date: "2026-02-06", nature: "dossier" }]);
    expect(avecDatesReceptionBanque(c(), factures, v, [], [{ dossier: "391000000002", numero: "202600002", type: "AVANCE" }]).lignes[1].datesBanqueDossier).toEqual([]);
  });
  it("n'attribue rien quand un même dossier correspond à deux factures", () => {
    const fs = factures.map(f => ({ ...f, numero_dossier_cpf: "391000000001" }));
    expect(lire([t("VIR SEPA RECU CPF 391000000001")], [], fs).lignes.map(l => l.datesBanqueDossier)).toEqual([[], []]);
  });
});
