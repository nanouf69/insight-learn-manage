import { describe, expect, it } from "vitest";
import { construireAnnexesCpf, facturesCdcAbsentesCpf, paiementsHorsCpf, recapitulatifTotauxCpf, totauxFacturesCpf, virementsRecusNonRattaches, type TransactionBancaireAnnexe } from "@/lib/comptabilite/toutesFacturesCpfAnnexes";
import type { EcartCpf, FactureControleCpf } from "@/lib/comptabilite/controleCpf";
import type { FactureCpfControlee } from "@/lib/comptabilite/toutesFacturesCpf";

const periodes = [{ debut: "2026-01-01", fin: "2026-11-30" }];
const facture = (o: Partial<FactureControleCpf>): FactureControleCpf => ({ id: "f", numero: "N", date_emission: "2026-03-01", montant_ttc: 100, type_financement: "personnel", statut: "payee", paiementsCrm: [], ...o });

describe("annexes du PDF de contrôle CPF", () => {
  it("additionne en centimes sans compter les montants non disponibles", () => {
    const t = totauxFacturesCpf([{ factureCrm: 1499, reglementCpf: 1349.1 }, { factureCrm: null, reglementCpf: 0.2 }, { factureCrm: 0.1, reglementCpf: null }] as unknown as FactureCpfControlee[]);
    expect(t).toEqual({ nbLignes: 3, factureCrmCentimes: 149910, nbFactureCrm: 2, reglementCpfCentimes: 134930, nbReglementCpf: 2 });
  });
  it("liste les paiements hors Caisse des Dépôts de la période, avec financeur, élève et dates", () => {
    const r = paiementsHorsCpf([
      facture({ id: "a", numero: "A1", client_nom: "Taxi Fictif", nom: "DUPONT", prenom: "Léa", paiementsCrm: [{ montant: 60, date: "2026-03-05", moyen: "virement" }, { montant: 40, date: "2026-12-05", moyen: "virement" }] }),
      facture({ id: "b", numero: "B1", client_nom: "Caisse des Dépôts et Consignations", paiementsCrm: [{ montant: 100, date: "2026-03-06" }] }),
      facture({ id: "c", numero: "C1", client_nom: "Autre", statut: "brouillon", paiementsCrm: [{ montant: 10, date: "2026-03-06" }] }),
    ], periodes);
    expect(r?.lignes).toHaveLength(1);
    expect(r?.lignes[0]).toMatchObject({ financeur: "Taxi Fictif", eleve: "Léa DUPONT", numeroFacture: "A1", dateFacture: "2026-03-01", datePaiement: "2026-03-05", paiementCentimes: 6000, moyen: "virement" });
    expect(r?.totalCentimes).toBe(6000);
  });
  it("ne conclut jamais « aucun paiement » quand les paiements n'ont pas été lus", () => {
    expect(paiementsHorsCpf([facture({ client_nom: "Autre", paiementsCrm: undefined })], periodes)).toBeNull();
  });
  it("reprend les factures absentes déjà trouvées avec le même total", () => {
    const absentes = [{ factureId: "a", numeroCrm: "A1", date: "2026-02-01", montantFacture: 1499, nomApprenant: "X", prenomApprenant: "Y", destinataire: "CDC" }, { factureId: "b", numeroCrm: "B1", date: "2026-01-01", montantFacture: 1349.1, nomApprenant: "", prenomApprenant: "", destinataire: null }] as unknown as EcartCpf[];
    const r = facturesCdcAbsentesCpf(absentes, [facture({ id: "a", paiementsCrm: [{ montant: 1499, date: "2026-02-10", moyen: "virement" }] }), facture({ id: "b" })]);
    expect(r.lignes.map((l) => l.numeroFacture)).toEqual(["B1", "A1"]);
    expect(r.totalCentimes).toBe(284810);
    expect(r.totalRegleCentimes).toBe(149900);
    expect(r.lignes[0].paiementsCrm).toBe("Aucun paiement enregistré");
  });

  const tx = (o: Partial<TransactionBancaireAnnexe>): TransactionBancaireAnnexe => ({ id: "t1", date_operation: "2026-11-13", montant: 150, banque: "Revolut Pro", libelle: "Payment from Exemple", reference: "REF-1", justificatif_id: null, ...o });

  it("ajoute les crédits reçus sans facture CRM rattachée et fusionne les copies de la même référence", () => {
    const r = virementsRecusNonRattaches([
      tx({ id: "copie-1" }), tx({ id: "copie-2" }),
      tx({ id: "t2", reference: "REF-2", montant: 274.75, libelle: "CPF 381692951427 acompte-381692951427" }),
      tx({ id: "t3", reference: "REF-3", justificatif_id: "j-lie" }),
      tx({ id: "t4", reference: "REF-4", montant: -20 }),
      tx({ id: "t5", reference: "REF-5", date_operation: "2026-12-01" }),
    ], [{ id: "j-lie", facture_id: "facture-1" }, { id: "j-sans-facture", facture_id: null }], periodes);
    expect(r?.lignes.map((l) => l.reference)).toEqual(["REF-1", "REF-2"]);
    expect(r?.totalCentimes).toBe(42475);
    expect(r?.lignes[0].rattachement).toBe("Aucun justificatif rattaché à une facture CRM");
  });

  it("conserve un crédit dont le justificatif n'est rattaché à aucune facture", () => {
    const r = virementsRecusNonRattaches([tx({ justificatif_id: "j-seul" })], [{ id: "j-seul", facture_id: null }], periodes);
    expect(r?.lignes).toHaveLength(1);
    expect(r?.lignes[0].rattachement).toBe("Justificatif présent, sans facture CRM rattachée");
  });

  it("fusionne seulement les copies exactes sans référence, jamais deux banques différentes", () => {
    const sansReference = { reference: null, libelle: "  Payment   from Exemple " };
    const r = virementsRecusNonRattaches([
      tx({ id: "a", ...sansReference }), tx({ id: "b", ...sansReference, libelle: "Payment from Exemple" }),
      tx({ id: "c", ...sansReference, banque: "BNP" }),
    ], [], periodes);
    expect(r?.lignes.map((l) => l.banque)).toEqual(["BNP", "Revolut Pro"]);
    expect(r?.totalCentimes).toBe(30000);
  });

  it("ne conclut jamais sur les virements non rattachés si une source n'a pas été lue", () => {
    expect(virementsRecusNonRattaches(null, [], periodes)).toBeNull();
    expect(virementsRecusNonRattaches([], null, periodes)).toBeNull();
  });

  it("construit le récapitulatif de tous les totaux avec leur explication sans masquer une source non lue", () => {
    const lignes = [{ factureCrm: 1499, reglementCpf: 1349.1 }, { factureCrm: null, reglementCpf: 150 }] as unknown as FactureCpfControlee[];
    const absentes = [{ factureId: "a", numeroCrm: "A1", date: "2026-02-01", montantFacture: 1499, nomApprenant: "X", prenomApprenant: "Y", destinataire: "CDC" }] as unknown as EcartCpf[];
    const annexes = construireAnnexesCpf(
      [facture({ id: "a", client_nom: "Caisse des Dépôts et Consignations", paiementsCrm: [] }), facture({ id: "b", client_nom: "Taxi Fictif", paiementsCrm: [{ montant: 200, date: "2026-03-05", moyen: "virement" }] })],
      absentes,
      periodes,
      [tx({ id: "v1", montant: 350 })],
      [],
    );
    const recap = recapitulatifTotauxCpf(lignes, annexes);
    expect(recap.map((r) => [r.nombre, r.montantCentimes])).toEqual([
      ["1 / 2", 149900],
      ["2 / 2", 149910],
      ["1 paiement", 20000],
      ["1 facture", 149900],
      ["1 facture", 0],
      ["1 virement", 35000],
    ]);
    expect(recap.every((r) => r.explication.length > 20)).toBe(true);

    const sansLecture = construireAnnexesCpf([facture({ id: "a", paiementsCrm: undefined })], absentes, periodes, null, null);
    const recapIncomplet = recapitulatifTotauxCpf(lignes, sansLecture);
    expect(recapIncomplet[2].montantCentimes).toBeNull();
    expect(recapIncomplet[4].montantCentimes).toBeNull();
    expect(recapIncomplet[5].montantCentimes).toBeNull();
  });
});
