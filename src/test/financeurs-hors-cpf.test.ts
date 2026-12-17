import { describe, expect, it } from "vitest";
import { detailHorsCpfParAnnee } from "@/lib/comptabilite/detailHorsCpf";
import { classificateurHorsCpf } from "@/lib/comptabilite/financeursHorsCpf";
import { caEncaisseParAnnee, caFactureParAnnee, type FactureTableau } from "@/lib/comptabilite/tableauBordComptable";

const f = (id: string, client_nom: string, o: Partial<FactureTableau> = {}): FactureTableau => ({
  id, numero: `N-${id}`, date_emission: "2026-02-01", client_nom, client_siret: null,
  type_financement: "particulier", statut: "en_attente", montant_ht: 100, montant_ttc: 120, ...o,
});

describe("Classement des financeurs Hors CPF", () => {
  it("reconnaît France Travail, les organismes publics et les OPCO, sans casse ni accents", () => {
    const classer = classificateurHorsCpf();
    for (const nom of ["FRANCE TRAVAIL", "Pôle Emploi"]) expect(classer(f(nom, nom))).toBe("france_travail");
    for (const nom of ["Ville de Lyon", "Mairie", "Commune", "Métropole", "Région", "Département", "Ministère", "Préfecture", "CCAS", "Mission locale", "Trésor public"])
      expect(classer(f(nom, nom)), nom).toBe("organisme_public");
    for (const nom of ["OPCO", "Opérateur de compétences", "AKTO", "FAFCEA", "AGEFICE", "Constructys", "ATLAS"])
      expect(classer(f(nom, nom)), nom).toBe("opco");
  });

  it("classe une entreprise par SIRET, forme juridique, activité ou différence avec l'apprenant", () => {
    const classer = classificateurHorsCpf({ apprenants: [{ id: "a1", nom: "DUPONT", prenom: "Jean" }] });
    expect(classer(f("siret", "Client fictif", { client_siret: "823 461 561 00016" }))).toBe("entreprise");
    for (const nom of ["SAS", "SASU", "SARL", "EURL", "SA", "SNC", "EI", "TAXI", "VTC", "Transport", "Société"])
      expect(classer(f(nom, `Nom ${nom}`)), nom).toBe("entreprise");
    expect(classer(f("autre", "MARTIN Paul", { apprenant_id: "a1" }))).toBe("entreprise");
    expect(classer(f("public-prioritaire", "Ville de Lyon SAS", { client_siret: "12345678901234" }))).toBe("organisme_public");
  });

  it("classe en particulier le client identique à l'apprenant, même avec civilité et ordre inversé", () => {
    const classer = classificateurHorsCpf({
      apprenants: [{ id: "a1", nom: "DUPONT", prenom: "Jean" }],
      rattachements: [{ facture_id: "rattache", apprenant_id: null, nom_apprenant: "Martin Sophie" }],
    });
    expect(classer(f("meme", "M. Jean Dupont", { apprenant_id: "a1" }))).toBe("particulier");
    expect(classer(f("meme-ordre", "Dupont Jean", { apprenant_id: "a1" }))).toBe("particulier");
    expect(classer(f("rattache", "Sophie Martin"))).toBe("particulier");
    expect(classer(f("personne", "Une Personne"))).toBe("particulier");
  });
});

describe("Totaux Hors CPF par catégorie", () => {
  const contexte = { apprenants: [{ id: "a1", nom: "DUPONT", prenom: "Jean" }] };
  const factures = [
    f("ft", "France Travail"), f("public", "Ville de Lyon"), f("opco", "AKTO"),
    f("entreprise", "Transport SAS"), f("particulier", "Dupont Jean", { apprenant_id: "a1" }),
    f("cpf", "Caisse des Dépôts", { montant_ttc: 999 }),
  ];

  it("additionne les cinq catégories sans changer le total Hors CPF", () => {
    const l = caFactureParAnnee(factures, [], 2026, contexte).find(x => x.annee === 2026)!;
    for (const c of ["france_travail", "organisme_public", "opco", "entreprise", "particulier"] as const)
      expect(l.horsCpfCategories[c]).toEqual({ ht: 10000, ttc: 12000, nb: 1 });
    expect(l.horsCpf).toEqual({ ht: 50000, ttc: 60000, nb: 5 });
    expect(l.total).toEqual({ ht: 60000, ttc: 159900, nb: 6 });
  });

  it("répartit aussi les encaissements dans leur année de paiement", () => {
    const paiements = factures.filter(f => f.id !== "cpf").map((f, index) => ({
      facture_id: f.id, date_paiement: index === 0 ? "2025-12-30" : "2026-03-01", montant: 10 + index,
    }));
    const s = caEncaisseParAnnee([], paiements, factures, [], 2026, [], contexte);
    const a25 = s.lignes.find(l => l.annee === 2025)!;
    const a26 = s.lignes.find(l => l.annee === 2026)!;
    expect(a25.horsCpfCategories.france_travail).toBe(1000);
    expect(a26.horsCpfCategories).toMatchObject({ france_travail: 0, organisme_public: 1100, opco: 1200, entreprise: 1300, particulier: 1400 });
    expect(a26.horsCpf).toBe(5000);
  });

  it("détaille émission et encaissement dans leur propre année, avec totaux par catégorie", () => {
    const d = detailHorsCpfParAnnee({
      factures: [f("particulier", "Dupont Jean", { apprenant_id: "a1", date_emission: "2025-11-01" })],
      paiements: [{ facture_id: "particulier", date_paiement: "2026-01-15", montant: 40 }],
      traces: [], anneeCourante: 2026, contexte,
    });
    const a25 = d.find(x => x.annee === 2025)!;
    const a26 = d.find(x => x.annee === 2026)!;
    expect(a25.lignes[0]).toMatchObject({ numero: "N-particulier", apprenant: "DUPONT Jean", categorie: "particulier", montantFacture: 12000, montantEncaisse: 0 });
    expect(a26.lignes[0]).toMatchObject({ numero: "N-particulier", montantFacture: 0, montantEncaisse: 4000 });
    expect(a26.totauxCategories.particulier).toEqual({ facture: 0, encaisse: 4000 });
    expect(a26.total).toEqual({ facture: 0, encaisse: 4000 });
  });
});
