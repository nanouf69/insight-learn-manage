import { describe, expect, it } from "vitest";
import { titulairesDepuisTableau } from "@/lib/comptabilite/registreDossiersCpf";
import { analyserVirements, elevesFCSansFacture, type SourcesVirements } from "@/lib/comptabilite/virementsSansFacture";

// Données fictives uniquement.
const f = (id: string, numero: string, client: string, ttc: number, extra = {}) => ({
  id, numero, date_emission: "2026-11-20", client_nom: client, type_financement: "professionnel", statut: "payee", montant_ht: ttc, montant_ttc: ttc, ...extra,
});
let n = 0;
const t = (libelle: string, date: string, montant: number) => ({ id: `v${++n}`, libelle, date_operation: date, montant, banque: "Banque test" });
const sources = (p: Partial<SourcesVirements>): SourcesVirements => ({
  factures: [], transactions: [], paiements: [], justificatifs: [], traces: [], lignesCdc: [], apprenants: [], rattachements: [], dossiersCpf: [], liens: [], ...p,
});
const SESSION = "Formation Continue TAXI - 19 et 20 novembre 2026";
const fc = (apprenant_id: string) => ({ apprenant_id, session: SESSION, debut: "2026-11-19", fin: "2026-11-20" });
const apprenants = [
  { id: "a1", nom: "DURANTEL", prenom: "Hector" }, { id: "a2", nom: "DURANTEL", prenom: "Jean Cedric" },
  { id: "a3", nom: "MORVANNE", prenom: "George, Yannick" }, { id: "a4", nom: "SANSFACT", prenom: "Lucie" },
];

describe("Virements : société de l'apprenant et formation continue", () => {
  it("virement sans nom égal au reste dû des factures d'une même société : à vérifier, jamais « facture à faire »", () => {
    const r = analyserVirements(sources({
      apprenants, inscriptionsFC: [fc("a1"), fc("a2")],
      factures: [f("x", "20261120001", "Sas vtc belle route", 299, { apprenant_id: "a1" }), f("y", "20261120002", "VTC BELLE ROUTE SAS", 299, { apprenant_id: "a2" })],
      transactions: [
        t("Acompte 50,00 formation continue Taxi Mr DURANTEL HECTOR", "2026-10-28", 50),
        t("Acompte de 50,00 pour la formation continue Taxi, pour Mr DURANTEL JEAN CEDRIC", "2026-10-28", 50),
        t("Formation Continue", "2026-11-20", 498),
      ],
    }));
    const groupe = r.find(v => v.montant === 49800)!;
    expect(groupe.resultat).toBe("a_verifier");
    expect(groupe.candidats.map(c => c.numero).sort()).toEqual(["20261120001", "20261120002"]);
    expect(groupe.candidats[0].raison).toContain("virement groupé possible");
    expect(r.filter(v => v.montant === 5000).map(v => v.resultat)).toEqual(["retrouvee", "retrouvee"]);
  });

  it("solde sans nom égal au reste dû d'une facture d'un élève de la session : à vérifier", () => {
    const r = analyserVirements(sources({
      apprenants, inscriptionsFC: [fc("a1")], factures: [f("x", "20261118001", "Hector DURANTEL", 200, { apprenant_id: "a1" })],
      transactions: [t("DURANTEL Hector", "2026-10-08", 50), t("SOLDE FORMATION VTC", "2026-11-17", 150)],
    })).find(v => v.montant === 15000)!;
    expect(r.resultat).toBe("a_verifier");
    expect(r.candidats[0].raison).toContain("reste dû 150,00 €");
  });

  it("prénom seul dans le libellé : la facture de l'élève de formation continue est proposée, sans rapprochement", () => {
    const r = analyserVirements(sources({
      apprenants, inscriptionsFC: [fc("a3"), fc("a1")], factures: [f("z", "20261118010", "George, Yannick MORVANNE", 200, { apprenant_id: "a3" })],
      transactions: [t("Yann", "2026-11-17", 150)],
    }))[0];
    expect(r.resultat).toBe("a_verifier");
    expect(r.candidats).toHaveLength(1);
    expect(r.candidats[0].raison).toContain("prénom ou nom proche");
  });

  it("apprenant nommé dont la facture est au nom de sa société (raison sociale ou SIRET) : candidate, plus de « facture à faire »", () => {
    const base = { apprenants, transactions: [t("VIR DE M LUCIE SANSFACT", "2026-11-17", 120)] };
    const parNom = analyserVirements(sources({ ...base, societes: [{ apprenant_id: "a4", raison_sociale: "Gîtes du Lac" }], factures: [f("g", "20261118005", "GITES DU LAC", 200)] }))[0];
    expect(parNom.resultat).toBe("a_verifier");
    expect(parNom.candidats[0].raison).toBe("facture au nom de sa société (Gîtes du Lac)");
    const parSiret = analyserVirements(sources({ ...base, societes: [{ apprenant_id: "a4", raison_sociale: "Ei", siret: "123 456 789 00012" }], factures: [f("g", "20261118005", "Autre nom", 200, { client_siret: "12345678900012" })] }))[0];
    expect(parSiret.resultat).toBe("a_verifier");
    const sans = analyserVirements(sources({ ...base, societes: [{ apprenant_id: "a4", raison_sociale: "Gîtes du Lac" }] }))[0];
    expect(sans.resultat).toBe("non_retrouvee");
    expect(sans.motif).toContain("ni à celui de sa société");
  });

  it("société d'un apprenant nommée dans le libellé alors que la facture est au nom de l'apprenant : candidate", () => {
    const r = analyserVirements(sources({
      apprenants, societes: [{ apprenant_id: "a4", raison_sociale: "Gîtes du Lac" }], factures: [f("g", "20261118005", "Mme Dupre", 200, { apprenant_id: "a4" })],
      transactions: [t("VIREMENT GITES DU LAC", "2026-11-17", 120)],
    }))[0];
    expect(r.resultat).toBe("a_verifier");
    expect(r.candidats[0].raison).toContain("société « Gîtes du Lac »");
  });

  it("reste « facture à faire » quand aucun élève de la période n'a de facture, et nomme ces élèves", () => {
    const r = analyserVirements(sources({ apprenants, inscriptionsFC: [fc("a4")], transactions: [t("Acompte formation continue", "2026-11-10", 50)] }))[0];
    expect(r.resultat).toBe("non_retrouvee");
    expect(r.motif).toContain("SANSFACT Lucie");
    const nomme = analyserVirements(sources({
      apprenants, inscriptionsFC: [fc("a1"), fc("a4")], factures: [f("x", "20261118001", "Hector DURANTEL", 200, { apprenant_id: "a1" })],
      transactions: [t("Resa formation SANSFACT Lucie", "2026-11-10", 60)],
    }))[0];
    expect(nomme).toMatchObject({ resultat: "non_retrouvee", apprenant: { id: "a4" } });
    const loin = analyserVirements(sources({ apprenants, inscriptionsFC: [fc("a1")], factures: [f("x", "20261118001", "Hector DURANTEL", 200, { apprenant_id: "a1" })], transactions: [t("Formation", "2026-03-01", 200)] }))[0];
    expect(loin.resultat).toBe("non_retrouvee");
  });

  it("virement CPF sans facture reliée : retrouve le titulaire par le n° de dossier (tableur) et propose ses factures CPF", () => {
    const cdc = (id: string, numero: string, extra = {}) => f(id, numero, "Caisse des Dépôts et Consignations", 1000, { type_financement: "cpf", ...extra });
    const virement = [t("CPF 401000000001 acompte-401000000001", "2026-12-11", 274.75)];
    const lignesCdc = [{ dossier: "401000000001", numero: "acompte-401000000001", type: "AVANCE", statut: "Versé" }];
    const dossiersCpf = [{ numero_dossier: "401000000001", nom: "DURANTEL", prenom: "Hector" }];
    const avec = analyserVirements(sources({ apprenants, transactions: virement, lignesCdc, dossiersCpf, factures: [cdc("c", "20261203001", { apprenant_id: "a1" }), f("p", "20261118001", "Hector DURANTEL", 200, { apprenant_id: "a1" })] }))[0];
    expect(avec.resultat).toBe("a_verifier");
    expect(avec.candidats.map(c => c.numero)).toEqual(["20261203001"]);
    expect(avec.eleve).toEqual({ nom: "DURANTEL Hector", source: "titulaire du dossier CPF (tableur des dossiers)" });
    const sansFacture = analyserVirements(sources({ apprenants, transactions: virement, lignesCdc, dossiersCpf }))[0];
    expect(sansFacture).toMatchObject({ resultat: "a_verifier", candidats: [] });
    expect(sansFacture.motif).toContain("DURANTEL Hector (fiche trouvée dans le CRM, sans facture CPF)");
    const inconnu = analyserVirements(sources({ apprenants, transactions: virement, lignesCdc }))[0];
    expect(inconnu.eleve).toBeNull();
    expect(inconnu.motif).toContain("n'est pas dans le tableur des dossiers chargé");
    const direct = analyserVirements(sources({ apprenants, transactions: [t("CPF 401000000002 20261203009", "2026-12-11", 1000)], factures: [cdc("d", "20261203009", { apprenant_id: "a2" })] }))[0];
    expect(direct).toMatchObject({ resultat: "retrouvee", eleve: { nom: "DURANTEL Jean Cedric", source: "fiche liée à la facture" } });
  });
  it("lit les titulaires d'un tableur des dossiers sans deviner un dossier aux noms contradictoires", () => {
    const r = titulairesDepuisTableau([
      ["NUMERO_DOSSIER", "NOM", "PRENOM", "STATUT_DOSSIER"],
      ["401000000001", "DURANTEL", "Hector", "x"], ["401000000001", "durantel", "hector", "y"],
      ["401000000002", "MORVANNE", "Lou", "x"], ["401000000002", "AUTRE", "Lou", "x"], ["abc", "X", "Y", "x"], [null, null, null, null],
    ]);
    expect(r).toEqual({ titulaires: [{ numero_dossier: "401000000001", nom: "DURANTEL", prenom: "Hector" }], ecartees: 2 });
    expect(() => titulairesDepuisTableau([["A", "B"], ["1", "2"]])).toThrow("NUMERO_DOSSIER");
  });
  it("liste les élèves de formation continue sans facture, en comptant la facture de leur société", () => {
    const liste = elevesFCSansFacture(sources({
      apprenants, inscriptionsFC: [fc("a1"), fc("a2"), fc("a3"), fc("a4")],
      societes: [{ apprenant_id: "a2", raison_sociale: "VTC BELLE ROUTE SAS" }],
      factures: [f("x", "1", "x", 200, { apprenant_id: "a1" }), f("y", "2", "Sas vtc belle route", 299), f("b", "3", "x", 200, { apprenant_id: "a3", statut: "brouillon" })],
    }));
    expect(liste.map(e => e.nom)).toEqual(["MORVANNE George, Yannick", "SANSFACT Lucie"]);
    expect(liste[0].autres).toBe("3 (brouillon)");
    expect(liste[1]).toMatchObject({ sessions: [SESSION], autres: null });
  });
});
