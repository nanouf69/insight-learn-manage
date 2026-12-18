import { describe, expect, it } from "vitest";
import { analyserVirements, estFactureAFaire, resumerVirements, type SourcesVirements } from "@/lib/comptabilite/virementsSansFacture";
import {
  aujourdhuiParis, deposerVirementAFacturer, doublonsPossibles, ecartAvecEncaisse, emissionAntidatee, preparerFactureDepuisVirement, reprendreVirementAFacturer,
} from "@/lib/comptabilite/factureDepuisVirement";

// Données fictives uniquement.
const f = (id: string, numero: string, client: string, ttc: number, extra = {}) => ({
  id, numero, date_emission: "2026-06-01", client_nom: client, type_financement: "particulier", statut: "en_attente", montant_ht: ttc, montant_ttc: ttc, ...extra,
});
const t = (id: string, libelle: string, montant: number, extra = {}) => ({ id, libelle, date_operation: "2026-06-10", montant, banque: "Banque test", ...extra });
const sources = (p: Partial<SourcesVirements>): SourcesVirements => ({
  factures: [], transactions: [], paiements: [], justificatifs: [], traces: [], lignesCdc: [], apprenants: [], rattachements: [], dossiersCpf: [], liens: [], ...p,
});
const lien = { id: "l1", transaction_id: "v", facture_id: "x", cree_le: "2026-12-18T10:00:00Z", annule_le: null };

describe("Facture à faire — statut rouge", () => {
  it("ne concerne que l'absence confirmée : ni l'ambigu, ni le non commercial, ni la facture retrouvée", () => {
    const lignes = analyserVirements(sources({
      factures: [f("x", "20260601001", "Client fictif A", 200)],
      transactions: [t("a", "Virement inconnu", 75), t("b", "Formation continue", 200), t("c", "Payment from Services Pro", 30000), t("d", "Règlement 20260601001", 200, { date_operation: "2026-06-11" })],
    }));
    const par = Object.fromEntries(lignes.map(l => [l.id, l]));
    expect([par.a, par.b, par.c, par.d].map(estFactureAFaire)).toEqual([true, false, false, false]);
    expect(par.b.resultat).toBe("a_verifier");
    expect(resumerVirements(lignes).non_retrouvee).toEqual({ nb: 1, montant: 7500 });
    expect(preparerFactureDepuisVirement(par.b)).toBeNull();
    expect(preparerFactureDepuisVirement(par.c)).toBeNull();
    expect(preparerFactureDepuisVirement(par.d)).toBeNull();
  });

  it("retire le rouge quand la facture associée couvre le virement, et garde « à vérifier » (orange, annulable) si elle ne le couvre qu'en partie", () => {
    const transactions = [t("v", "Virement inconnu", 300)];
    const complet = analyserVirements(sources({ transactions, factures: [f("x", "20261218001", "Client fictif A", 300)], liens: [lien] }))[0];
    expect(complet).toMatchObject({ resultat: "retrouvee", lienManuelId: "l1" });
    const partiel = analyserVirements(sources({ transactions, factures: [f("x", "20261218001", "Client fictif A", 200)], liens: [lien] }))[0];
    expect(partiel).toMatchObject({ resultat: "a_verifier", lienManuelId: "l1" });
    expect(partiel.motif).toContain("200,00 € sur 300,00 € reçus ; 100,00 € restent sans facture");
    expect(estFactureAFaire(partiel)).toBe(false);
    const acompte = analyserVirements(sources({ transactions, factures: [f("x", "20261218001", "Client fictif A", 900)], liens: [lien] }))[0];
    expect(acompte.resultat).toBe("retrouvee");
  });
});

describe("Facture à faire — préremplissage du formulaire", () => {
  const apprenants = [{ id: "ap1", nom: "Dupontel", prenom: "Marius" }, { id: "ap2", nom: "Dupontel", prenom: "Lucie" }];
  it("reprend montant encaissé, date de paiement, référence et l'apprenant seulement s'il est seul et nommé exactement", () => {
    const [v] = analyserVirements(sources({ apprenants, transactions: [t("v", "VIR SEPA RECU /DE MARIUS DUPONTEL /REF ABC123", 549)] }));
    expect(v.resultat).toBe("non_retrouvee");
    const p = preparerFactureDepuisVirement(v)!;
    expect(p).toMatchObject({ transactionId: "v", transactionIds: ["v"], datePaiement: "2026-06-10", montant: 54900, apprenantId: "ap1", apprenantNom: "Marius Dupontel" });
    expect(Object.keys(p).sort()).toEqual(["apprenantId", "apprenantNom", "banque", "datePaiement", "emetteur", "libelle", "montant", "reference", "transactionId", "transactionIds"]);
  });
  it("n'invente aucune identité : nom à l'orthographe approchée, deux apprenants possibles ou aucun nom", () => {
    const un = (libelle: string, liste = apprenants) => preparerFactureDepuisVirement(analyserVirements(sources({ apprenants: liste, transactions: [t("v", libelle, 100)] }))[0]);
    expect(un("VIR DE MARIUS DUPONTLE")?.apprenantId ?? null).toBeNull();
    expect(un("VIR DE MARIUS DUPONTEL", [...apprenants, { id: "ap3", nom: "Dupontel", prenom: "Marius" }])?.apprenantId ?? null).toBeNull();
    expect(un("Virement inconnu")).toMatchObject({ apprenantId: null, apprenantNom: null });
  });
  it("transmet le virement une seule fois et refuse un contenu abîmé", () => {
    const v = preparerFactureDepuisVirement(analyserVirements(sources({ transactions: [t("v", "Virement inconnu", 75)] }))[0])!;
    deposerVirementAFacturer(v);
    expect(reprendreVirementAFacturer()).toEqual(v);
    expect(reprendreVirementAFacturer()).toBeNull();
    sessionStorage.setItem("facture_depuis_virement_v1", JSON.stringify({ ...v, montant: -5 }));
    expect(reprendreVirementAFacturer()).toBeNull();
    sessionStorage.setItem("facture_depuis_virement_v1", "{");
    expect(reprendreVirementAFacturer()).toBeNull();
  });
});

describe("Facture à faire — garde-fous avant création", () => {
  const v = { transactionId: "v", transactionIds: ["v"], datePaiement: "2026-06-10", montant: 54900, banque: "B", emetteur: "E", libelle: "L", reference: "", apprenantId: "ap1", apprenantNom: "Marius Dupontel" };
  it("signale les factures de même montant à une date proche ou du même apprenant, jamais les annulées", () => {
    const d = doublonsPossibles(v, [
      { id: "1", numero: "A", client_nom: "x", montant_ttc: 549, date_emission: "2026-05-01", statut: "en_attente" },
      { id: "2", numero: "B", client_nom: "x", montant_ttc: 549, date_emission: "2025-01-01", statut: "en_attente" },
      { id: "3", numero: "C", client_nom: "x", montant_ttc: 1200, date_emission: "2024-01-01", statut: "payee", apprenant_id: "ap1" },
      { id: "4", numero: "D", client_nom: "x", montant_ttc: 549, date_emission: "2026-06-01", statut: "annulee", apprenant_id: "ap1" },
      { id: "5", numero: "BR-1", client_nom: "x", montant_ttc: 549, date_emission: "2026-06-09", statut: "brouillon", apprenant_id: "ap1" },
    ]);
    expect(d.map(x => [x.facture.id, x.raison])).toEqual([
      ["5", "même apprenant et même montant (brouillon)"], ["1", "même montant à une date proche"], ["3", "facture du même apprenant"],
    ]);
    expect(doublonsPossibles({ ...v, apprenantId: null }, [{ id: "3", numero: "C", client_nom: "x", montant_ttc: 1200, date_emission: "2024-01-01", statut: "payee", apprenant_id: "ap1" }])).toEqual([]);
  });
  it("refuse une date d'émission antérieure au jour de création (heure de Paris), accepte aujourd'hui et après", () => {
    expect(aujourdhuiParis(new Date("2026-12-18T23:30:00Z"))).toBe("2026-12-19");
    expect(emissionAntidatee("2026-06-10", "2026-12-18")).toBe(true);
    expect(emissionAntidatee("2026-12-17", "2026-12-18")).toBe(true);
    expect(emissionAntidatee("", "2026-12-18")).toBe(true);
    expect(emissionAntidatee("2026-12-18", "2026-12-18")).toBe(false);
    expect(emissionAntidatee("2026-12-20", "2026-12-18")).toBe(false);
  });
  it("mesure l'écart entre la facture et le montant encaissé en centimes", () => {
    expect(ecartAvecEncaisse(v, 549)).toBe(0);
    expect(ecartAvecEncaisse(v, 500)).toBe(-4900);
    expect(ecartAvecEncaisse(v, 549.1)).toBe(10);
  });
});
