import { describe, expect, it } from "vitest";
import { exporterPaiementsPersonnels, filtrerPaiementsPersonnels, projeterPaiementsPersonnels, totauxPaiementsPersonnels, type FacturePaiementPersonnel, type FiltresPaiements, type PaiementDeclare, type RecuPaiement, type TransactionPaiement } from "@/lib/comptabilite/paiementsPersonnels";
const personne = { id: "a", nom: "TEST", prenom: "Alice", formation_choisie: "VTC" };
const f = (extra: Partial<FacturePaiementPersonnel> = {}): FacturePaiementPersonnel => ({ id: "f", numero: "0001", client_nom: "Alice TEST", type_financement: "particulier", apprenant_id: "a", date_emission: "2026-01-10", montant_ttc: 500, statut: "payee", ...extra });
const recu = (extra: Partial<RecuPaiement> = {}): RecuPaiement => ({ id: "r", facture_id: "f", date_operation: "2026-02-01", montant_ttc: 100, categorie: "recette_formation", statut: "justifie", url: "https://example.test/recu", nom_fichier: "recu.pdf", ...extra });
const tx = (extra: Partial<TransactionPaiement> = {}): TransactionPaiement => ({ id: "t", date_operation: "2026-02-01", montant: 100, apprenant_id: "a", justificatif_id: "r", categorie: "recette_formation", statut: "justifie", reference: "bank-1", banque: "TEST", libelle: "Virement Alice TEST", ...extra });
const declare = (extra: Partial<PaiementDeclare> = {}): PaiementDeclare => ({ id: "p", facture_id: "f", montant: 100, date_paiement: "2026-02-01", moyen_paiement: "Espèces", notes: null, ...extra });
const proj = (fs = [f()], ts: TransactionPaiement[] = [], rs: RecuPaiement[] = [], ds: PaiementDeclare[] = []) => projeterPaiementsPersonnels(fs, [personne], ts, rs, ds);
const filtres: FiltresPaiements = { anneeFacturation: "toutes", anneeEncaissement: "toutes", formation: "toutes", financement: "tous", apprenant: "tous", statut: "tous", debut: "", fin: "", axeDates: "facturation" };
describe("paiements personnels en lecture seule", () => {
  it("conserve le client facturé distinct de l’apprenant sans changer les soldes", () => {
    const rows = proj([f({ client_nom: "Entreprise TEST", type_financement: "professionnel" })]);
    expect(rows[0]).toMatchObject({ clientFacture: "Entreprise TEST", nom: "TEST", prenom: "Alice", du: 500, encaisse: 0, reste: 500, statut: "Impayé" });
    expect(totauxPaiementsPersonnels(rows, "toutes")).toEqual(totauxPaiementsPersonnels(proj(), "toutes"));
    expect(exporterPaiementsPersonnels(rows).split("\r\n")[1].split(";").at(-1)).toBe('"Entreprise TEST"');
  });
  it("ne déduit pas un financeur du nom apprenant quand le client de la facture manque", () => {
    expect(proj([f({ client_nom: null })])[0].clientFacture).toBeNull();
    expect(proj([f({ client_nom: "   " })])[0].clientFacture).toBeNull();
  });
  it("ne prête pas le client d’une facture à une transaction dossier non affectée", () => {
    const rows = proj([f({ client_nom: "Entreprise TEST" })], [tx({ justificatif_id: null })]);
    expect(rows[0].clientFacture).toBe("Entreprise TEST");
    expect(rows[1].clientFacture).toBeNull();
    expect(rows[1]).toMatchObject({ factureId: null, du: null, reste: null, encaisse: 100 });
  });
  it("facture marquée payée sans preuve reste impayée", () => expect(proj()[0]).toMatchObject({ encaisse: 0, reste: 500, statut: "Impayé" }));
  it("transaction réelle explicitement liée à la facture prouve le paiement partiel", () => expect(proj([f()], [tx()], [recu()])[0]).toMatchObject({ encaisse: 100, reste: 400, statut: "Partiel" }));
  it("fractionnement et échéances multi-années n’effacent pas les premiers paiements", () => {
    const rows = proj([f()], [tx(), tx({ id: "t2", reference: "bank-2", date_operation: "2027-01-01", montant: 400 })], [recu()]);
    expect(rows[0]).toMatchObject({ encaisse: 500, reste: 0, statut: "Payé" }); expect(totauxPaiementsPersonnels(rows, "2026").encaisse).toBe(100); expect(totauxPaiementsPersonnels(rows, "2027").encaisse).toBe(400);
  });
  it("remboursement bancaire réduit le net sans masquer les encaissements", () => {
    expect(proj([f()], [tx({ montant: 500 }), tx({ id: "t2", reference: "refund", montant: -80 })], [recu()])[0]).toMatchObject({ encaisse: 500, rembourse: 80, net: 420, reste: 80, statut: "Partiel" });
  });
  it("trop-perçu distinct du reste, à vérifier", () => expect(proj([f()], [tx({ montant: 600 })], [recu()])[0]).toMatchObject({ reste: 0, tropPercu: 100, statut: "À vérifier" }));
  it("arrondit au centime sans faux reste flottant", () => expect(proj([f({ montant_ttc: .3 })], [tx({ montant: .1 + .2 })], [recu()])[0].reste).toBe(0));
  it("CDC reste hors vue même avec financement professionnel", () => expect(proj([f({ client_nom: "Caisse des Dépôts et Consignations", type_financement: "professionnel" })], [tx()], [recu()])).toHaveLength(0));
  it("mixte CPF/personnel sans ventilation reste non quantifié", () => expect(proj([f({ type_financement: "CPF + personnel" })])[0]).toMatchObject({ du: null, reste: null, statut: "À vérifier" }));
  it("une facture personnelle distincte de la facture CDC reste comptée sans compensation", () => {
    const rows = proj([f(), f({ id: "cpf", numero: "002", client_nom: "CAISSE DES DÉPÔTS ET CONSIGNATIONS", montant_ttc: 1000 })]); expect(rows).toHaveLength(1); expect(rows[0].du).toBe(500);
  });
  it("avoir non lié ne compense jamais une facture arbitraire", () => expect(proj([f({ montant_ttc: -100 })])[0]).toMatchObject({ du: null, reste: null, statut: "À vérifier" }));
  it("transaction par nom seul non attribuée, malgré nom identique", () => expect(proj([f()], [tx({ apprenant_id: null, justificatif_id: null })])[0].encaisse).toBe(0));
  it("transaction dossier sans facture reste séparée, sans diminuer le dû", () => {
    const rows = proj([f()], [tx({ justificatif_id: null })]); expect(rows).toHaveLength(2); expect(rows[0].reste).toBe(500); expect(rows[1]).toMatchObject({ encaisse: 100, du: null, reste: null, statut: "À vérifier" });
  });
  it("miroir apprenant d’une transaction bancaire jamais compté deux fois", () => {
    const rows = projeterPaiementsPersonnels([f()], [personne], [tx()], [recu()], [], [{ id: "p", apprenant_id: "a", montant: 100, date_paiement: "2026-02-01", moyen_paiement: "Virement", formation: "VTC", transaction_bancaire_id: "t" }]); expect(rows).toHaveLength(1); expect(rows[0].encaisse).toBe(100);
  });
  it("déclaration dossier sans transaction ni facture reste visible non vérifiée", () => {
    const rows = projeterPaiementsPersonnels([], [personne], [], [], [], [{ id: "p", apprenant_id: "a", montant: 100, date_paiement: "2026-02-01", moyen_paiement: "Espèces", formation: "VTC", transaction_bancaire_id: null }]); expect(rows[0]).toMatchObject({ encaisse: 0, du: null, statut: "À vérifier" });
  });
  it("totaux d’encaissement respectent la période sans changer le solde global", () => {
    const rows = proj([f()], [tx(), tx({ id: "t2", reference: "2", date_operation: "2026-03-01", montant: 200 })], [recu()]); const total = totauxPaiementsPersonnels(rows, "2026", "2026-02-01", "2026-02-28"); expect(total.encaisse).toBe(100); expect(total.reste).toBe(200);
  });
  it("conflit d’identité bancaire non compté", () => expect(proj([f()], [tx({ apprenant_id: "other" })], [recu()])[0]).toMatchObject({ encaisse: 0, statut: "À vérifier" }));
  it("transaction CPF ne devient pas un paiement personnel", () => expect(proj([f()], [tx({ categorie: "cpf" })], [recu()])[0].encaisse).toBe(0));
  it("doublon du même ID bancaire compté une seule fois", () => expect(proj([f()], [tx(), tx()], [recu()])[0].encaisse).toBe(100));
  it("deux IDs de même référence bancaire restent ambigus, non comptés", () => expect(proj([f()], [tx(), tx({ id: "t2" })], [recu()])[0]).toMatchObject({ encaisse: 0, statut: "À vérifier" }));
  it("deux imports sans référence de même date/montant/libellé ne sont pas cumulés", () => expect(proj([f()], [tx({ reference: null }), tx({ id: "t2", reference: null })], [recu()])[0].encaisse).toBe(0));
  it("une catégorie de dépense ne devient pas un paiement formation", () => expect(proj([f()], [tx({ categorie: "frais_examen_cma" })], [recu()])[0].encaisse).toBe(0));
  it("ID bancaire contradictoire non compté", () => expect(proj([f()], [tx(), tx({ montant: 200 })], [recu()])[0].encaisse).toBe(0));
  it("transaction non justifiée jamais comptée", () => expect(proj([f()], [tx({ statut: "non_justifie" })], [recu()])[0].encaisse).toBe(0));
  it("date bancaire invalide non comptée", () => expect(proj([f()], [tx({ date_operation: "2026-02-31" })], [recu()])[0].encaisse).toBe(0));
  it("espèces sans reçu ne suffisent pas", () => expect(proj([f()], [], [], [declare()])[0]).toMatchObject({ encaisse: 0, statut: "À vérifier" }));
  it("espèces avec reçu de paiement exact lié et justifié comptées", () => expect(proj([f()], [], [recu({ categorie: "recu_paiement" })], [declare()])[0]).toMatchObject({ encaisse: 100, statut: "Partiel" }));
  it("un PDF facture/justificatif de dépense ne prouve pas des espèces", () => expect(proj([f()], [], [recu()], [declare()])[0].encaisse).toBe(0));
  it("reçu sans lien exact vers facture ne prouve pas les espèces", () => expect(proj([f()], [], [recu({ categorie: "recu_paiement", facture_id: "autre" })], [declare()])[0].encaisse).toBe(0));
  it("doublons des déclarations espèces ne réutilisent pas un seul reçu", () => expect(proj([f()], [], [recu({ categorie: "recu_paiement" })], [declare(), declare({ id: "p2" })])[0].encaisse).toBe(0));
  it("reçu déjà utilisé par la banque ne compte pas une deuxième déclaration", () => expect(proj([f()], [tx()], [recu({ categorie: "recu_paiement" })], [declare()])[0].encaisse).toBe(100));
  it("collectif sans ventilation personnelle signalé", () => expect(proj([f({ apprenant_id: null, lignes_apprenants: [{ id: "a" }, { id: "b" }] })])[0].statut).toBe("À vérifier"));
  it("brouillons/annulations exclus, paiements liés non réattribués", () => expect(proj([f({ statut: "annulee" })], [tx()], [recu()])).toHaveLength(0));
  it("numéros dupliqués signalés sans supprimer la facture", () => { const rows = proj([f(), f({ id: "f2" })]); expect(rows).toHaveLength(2); expect(rows.every((r) => r.statut === "À vérifier")).toBe(true); });
  it("année facture et année paiement filtrables indépendamment", () => {
    const rows = proj([f()], [tx({ date_operation: "2027-01-01" })], [recu()]); expect(filtrerPaiementsPersonnels(rows, { ...filtres, anneeFacturation: "2026", anneeEncaissement: "2027" })).toHaveLength(1); expect(filtrerPaiementsPersonnels(rows, { ...filtres, anneeFacturation: "2027" })).toHaveLength(0);
  });
  it("dates d’encaissement ne filtrent pas les dates facture", () => {
    const rows = proj([f()], [tx()], [recu()]); expect(filtrerPaiementsPersonnels(rows, { ...filtres, debut: "2026-02-01", fin: "2026-02-28", axeDates: "encaissement" })).toHaveLength(1); expect(filtrerPaiementsPersonnels(rows, { ...filtres, debut: "2026-02-01", axeDates: "facturation" })).toHaveLength(0);
  });
  it("filtres formation financement apprenant statut exacts", () => {
    const rows = proj([f()], [tx()], [recu()]); expect(filtrerPaiementsPersonnels(rows, { ...filtres, formation: "VTC", financement: "particulier", apprenant: "a", statut: "Partiel" })).toHaveLength(1); expect(filtrerPaiementsPersonnels(rows, { ...filtres, formation: "TAXI" })).toHaveLength(0);
  });
  it("CSV détaillé préserve IDs zéros, preuves et valeurs négatives", () => { const text = exporterPaiementsPersonnels(proj([f()], [tx({ montant: -10 })], [recu()])); expect(text).toContain('"0001"'); expect(text).toContain('"-10.00"'); expect(text).toContain('"OUI"'); expect(text).toContain('"t"'); });
  it("aucune mutation des factures transactions ou paiements", () => { const fs = [f()], ts = [tx()], rs = [recu()], ds = [declare()]; const original = JSON.stringify([fs, ts, rs, ds]); proj(fs, ts, rs, ds); expect(JSON.stringify([fs, ts, rs, ds])).toBe(original); });
});