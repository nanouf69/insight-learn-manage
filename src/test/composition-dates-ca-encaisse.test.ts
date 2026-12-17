import { describe, expect, it } from "vitest";
import { avecDatesCaEncaisse, compositionFacture } from "@/lib/comptabilite/compositionMontants";
import { caEncaisseParAnnee, type MouvementEncaisse } from "@/lib/comptabilite/tableauBordComptable";

const factures = [
  { id: "cpf", numero: "202500001", date_emission: "2025-12-01", client_nom: "Caisse des Dépôts", type_financement: "cpf", statut: "en_attente", montant_ht: 1000, montant_ttc: 1000 },
  { id: "perso", numero: "P-1", date_emission: "2025-12-01", client_nom: "Client fictif", type_financement: "particulier", statut: "en_attente", montant_ht: 1000, montant_ttc: 1000 },
];
const p = { factures, traces: [], anneeCourante: 2026 };
const c = () => compositionFacture(p, 2025, "total", "ttc", "Factures");
const synthese = (mouvements: MouvementEncaisse[]) => ({ ...caEncaisseParAnnee([], [], factures, [], 2026), mouvements });
const verse = (extra: Partial<MouvementEncaisse> = {}): MouvementEncaisse => ({ annee: 2026, colonne: "cpf", origine: "cdc", montant: 100000, date: "2026-01-20", numero: "202500001", type: "FACTURE", dossier: "391000000001", ...extra });

describe("Dates depuis les mouvements du CA encaissé", () => {
  it("reprend la date CDC même pour une facture émise l'année précédente, sans la qualifier de bancaire", () => {
    const r = avecDatesCaEncaisse(c(), p, synthese([verse()]));
    expect(r.lignes[0].datesEncaisse).toEqual([{ date: "2026-01-20", source: "Relevé CDC — versé" }]);
    expect(r.lignes[0].datesBanque).toBeUndefined();
    expect(r.total).toBe(c().total);
  });
  it("affiche toutes les dates de paiement hors CPF avec leur vraie source", () => {
    const r = avecDatesCaEncaisse(c(), p, synthese([verse({ origine: "paiement", colonne: "particulier", factureId: "perso", date: "2026-02-10" }), verse({ origine: "paiement", colonne: "particulier", factureId: "perso", date: "2026-03-10" })]));
    expect(r.lignes[1].datesEncaisse).toEqual([{ date: "2026-02-10", source: "Paiement enregistré" }, { date: "2026-03-10", source: "Paiement enregistré" }]);
  });
  it("ne rattache ni avance ni numéro inconnu ni facture ambiguë", () => {
    expect(avecDatesCaEncaisse(c(), p, synthese([verse({ type: "AVANCE" }), verse({ numero: "autre" })])).lignes[0].datesEncaisse).toEqual([]);
    expect(avecDatesCaEncaisse(c(), { ...p, factures: [...factures, { ...factures[0], id: "double" }] }, synthese([verse()])).lignes[0].datesEncaisse).toEqual([]);
  });
  it("ne répète pas la même date et n'invente pas de règlement quand absent du CA encaissé", () => {
    expect(avecDatesCaEncaisse(c(), p, synthese([verse(), verse()])).lignes[0].datesEncaisse).toHaveLength(1);
    expect(avecDatesCaEncaisse(c(), p, synthese([])).lignes[0].datesEncaisse).toEqual([]);
  });
});