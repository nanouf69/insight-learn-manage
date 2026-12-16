import { describe, expect, it } from "vitest";
import { cpfEnAttentePaiement, type FactureAttente, type LigneReleveAttente } from "@/lib/comptabilite/cpfEnAttentePaiement";

const f = (id: string, numero: string, date: string, o: Partial<FactureAttente> = {}): FactureAttente => ({
  id, numero, date_emission: date, client_nom: "Caisse des Dépôts et Consignations", type_financement: "professionnel",
  statut: "en_attente", montant_ht: 1000, montant_ttc: 1000, ...o,
});
const l = (numero: string, statut: string, o: Partial<LigneReleveAttente> = {}): LigneReleveAttente => ({
  dossier: "391000000001", numero, type: "FACTURE", date: "2026-10-05", montantReglement: 1000, statut, dateReglement: null, ...o,
});
const corbeille = (factureId: string) => ({
  id: `s-${factureId}`, facture_id: factureId, numero: "x", client_nom: "Caisse des Dépôts", montant_ttc: 1000, date_emission: "2026-10-01",
  deleted_at: "2026-12-16T10:00:00Z", deleted_by_email: null, motif: "Doublon", snapshot: { _corbeille: { version: 1, action: "supprimer" } },
});

describe("CPF en attente de paiement", () => {
  const releves = [
    { created_at: "2026-11-01T10:00:00Z", lignes: [l("F-ATT", "En attente"), l("F-PAYEE", "En attente"), l("F-VIEUX", "Versé", { date: "2026-09-01" })] },
    { created_at: "2026-12-04T10:00:00Z", lignes: [
      l("F-ATT", "En attente", { dateReglement: "2026-12-20" }), l("F-PAYEE", "Versé", { dateReglement: "2026-11-20" }),
      l("F-REJ", "Rejeté"), l("F-CORB", "En attente"), l("F-INCONNUE", "En attente", { montantReglement: 300 }),
      l("acompte-391000000002", "En attente", { type: "AVANCE", dossier: "391000000002", montantReglement: 274.75, date: "2026-11-20" }),
      l("acompte-391000000003", "Rejeté", { type: "AVANCE", dossier: "391000000003", montantReglement: 249.75 }),
      l("acompte-391000000004", "Versé", { type: "AVANCE", dossier: "391000000004", montantReglement: 274.75 }),
    ] },
  ];
  const factures = [
    f("a", " f-att ", "2026-10-05", { apprenant_id: "ap1", date_echeance: "2026-11-05" }),
    f("b", "F-PAYEE", "2026-10-05"),
    f("c", "F-REJ", "2026-10-05"),
    f("d", "F-CORB", "2026-10-05"),
    f("e", "F-NOUVELLE", "2026-11-12", { montant_ttc: 1499 }),
    f("g", "F-ABSENTE-AVANT", "2026-09-15"),
    f("h", "BR-1", "2026-11-15", { statut: "brouillon" }),
    f("i", "F-HORS", "2026-11-15", { client_nom: "Client fictif", type_financement: "particulier" }),
    f("j", "F-AVOIR", "2026-11-20", { montant_ttc: -499 }),
  ];
  const s = cpfEnAttentePaiement({
    factures, traces: [corbeille("d")], releves: [...releves].reverse(),
    apprenants: [{ id: "ap1", nom: "FICTIF", prenom: "Élève" }, { id: "ap2", nom: "AUTRE", prenom: "Rattaché" }],
    rattachements: [{ facture_id: "a", apprenant_id: "ap2", nom_apprenant: null }, { facture_id: "e", apprenant_id: null, nom_apprenant: "NOM Saisi" }],
    dossiers: [{ numero_dossier: "391000000002", nom: "TITULAIRE", prenom: "Dossier" }],
  });

  it("retient l'état du relevé le plus récent : en attente, et plus en attente une fois versée", () => {
    expect(s.enAttenteReleve.map(x => x.numero.trim())).toEqual(["f-att"]);
    expect(s.enAttenteReleve[0]).toMatchObject({ apprenant: "FICTIF Élève · AUTRE Rattaché", montant: 100000, datePrevue: "2026-12-20", echeance: "2026-11-05", statutCrm: "en_attente" });
  });

  it("« pas encore dans le relevé » : émise après la dernière émission des relevés et absente de tous ; brouillon, corbeille et hors CPF exclus", () => {
    expect(s.derniereEmissionReleve).toBe("2026-10-05");
    expect(s.pasEncoreReleve.map(x => x.numero)).toEqual(["F-NOUVELLE", "F-AVOIR"]);
    expect(s.pasEncoreReleve[0]).toMatchObject({ apprenant: "NOM Saisi", statut: "Pas encore dans le relevé", datePrevue: null });
  });

  it("avances en attente et rejetées à part, factures rejetées encore actives en alerte", () => {
    expect(s.avancesEnAttente).toEqual([{ dossier: "391000000002", numero: "acompte-391000000002", dateEmission: "2026-11-20", montant: 27475, statut: "En attente", datePrevue: null, eleve: "TITULAIRE Dossier" }]);
    expect(s.avancesRejetees.map(a => [a.numero, a.montant, a.eleve])).toEqual([["acompte-391000000003", 24975, "—"]]);
    expect(s.rejeteesActives.map(x => x.numero)).toEqual(["F-REJ"]);
    expect(s.enAttenteSansFactureActive).toEqual({ nb: 2, montant: 130000 }); // F-CORB (corbeille) et F-INCONNUE
  });

  it("totaux par catégorie et total général (avances rejetées non comprises, avoir déduit)", () => {
    expect(s.totaux).toEqual({
      enAttenteReleve: { nb: 1, montant: 100000 }, pasEncoreReleve: { nb: 2, montant: 100000 },
      avancesEnAttente: { nb: 1, montant: 27475 }, avancesRejetees: { nb: 1, montant: 24975 },
      general: { nb: 4, montant: 227475 },
    });
  });

  it("sans aucun relevé importé, rien n'est déclaré en attente", () => {
    const vide = cpfEnAttentePaiement({ factures, traces: [], releves: [] });
    expect([vide.derniereEmissionReleve, vide.pasEncoreReleve.length, vide.totaux.general.nb]).toEqual([null, 0, 0]);
  });
});
