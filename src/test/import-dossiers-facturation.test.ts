import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  associerColonnes, champsObligatoiresManquants, classerLignes, decoderTexte, financeurCompteFormation,
  lignesACreer, lignesDepuisTableau, lireCsv, lireDate, lireMontant, prestationDepuisIntitule, rapprocherApprenant,
  tableauDepuisFichier, type FactureExistante, type FicheApprenant,
} from "@/lib/comptabilite/importDossiersFacturation";

// Données entièrement fictives : seuls les en-têtes reprennent l'export « Dossiers à facturer ».
const ENTETES = "NUMERO_DOSSIER;CIVILITE;NOM;PRENOM;ADRESSE_POSTALE;ADRESSE_CODE_POSTAL;ADRESSE_VILLE;ADRESSE_PAYS;COURRIEL;NUMERO_TELEPHONE_PORTABLE;INTITULE_FORMATION;DATE_DEBUT_SESSION;DATE_FIN_SESSION;STATUT_DOSSIER;MONTANT_FORMATION;MONTANT_FRAIS_ANNEXES;MONTANT_FACTURABLE;MONTANT_FACTURE";
const ligne = (o: Partial<Record<string, string>>) => {
  const d: Record<string, string> = {
    NUMERO_DOSSIER: "9000000001", CIVILITE: "M.", NOM: "Fictif", PRENOM: "Éloïse", COURRIEL: "eloise@exemple.test",
    NUMERO_TELEPHONE_PORTABLE: "0600000001", INTITULE_FORMATION: "Formation VTC e-learning", DATE_DEBUT_SESSION: "05/01/2026",
    DATE_FIN_SESSION: "30/01/2026", STATUT_DOSSIER: "Service fait validé", MONTANT_FORMATION: "1 499,00", MONTANT_FRAIS_ANNEXES: "0",
    MONTANT_FACTURABLE: "1 099,50", MONTANT_FACTURE: "", ...o,
  };
  return ENTETES.split(";").map((e) => d[e] ?? "").join(";");
};
const csv = (...l: string[]) => [ENTETES, ...l].join("\r\n");
const lire = (texte: string, nom = "export.csv") => {
  const t = lireCsv(texte);
  return lignesDepuisTableau(nom, t, associerColonnes(t[0]));
};
const FICHES: FicheApprenant[] = [
  { id: "a1", nom: "FICTIF", prenom: "Eloise", email: "eloise@exemple.test", telephone: "06 00 00 00 01" },
  { id: "a2", nom: "Homonyme", prenom: "Jean", email: "jean1@exemple.test", telephone: null },
  { id: "a3", nom: "Homonyme", prenom: "Jean", email: "jean2@exemple.test", telephone: null },
];

describe("lecture des fichiers", () => {
  it("reconnaît toutes les colonnes de l'export, sans champ obligatoire manquant", () => {
    const a = associerColonnes(ENTETES.split(";"));
    expect(Object.values(a).every((i) => i !== null)).toBe(true);
    expect(champsObligatoiresManquants(a)).toEqual([]);
  });
  it("signale les colonnes obligatoires absentes", () => {
    expect(champsObligatoiresManquants(associerColonnes(["NOM", "PRENOM"]))).toEqual(["N° de dossier", "Statut du dossier", "Montant facturable", "Montant déjà facturé"]);
  });
  it("décode UTF-8 avec BOM et Windows-1252 en conservant les accents", () => {
    const utf8 = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("Éloïse")]);
    expect(decoderTexte(utf8)).toBe("Éloïse");
    expect(decoderTexte(new Uint8Array([0xc9, 0x6c, 0x6f, 0xef, 0x73, 0x65]))).toBe("Éloïse");
  });
  it("lit les guillemets, les points-virgules internes et les retours à la ligne", () => {
    expect(lireCsv('A;B\r\n"x;y";"l1\nl2"\r\n')).toEqual([["A", "B"], ["x;y", "l1\nl2"]]);
    expect(lireCsv("A,B\n1,2")).toEqual([["A", "B"], ["1", "2"]]);
  });
  it("lit les montants français et anglais et refuse les montants ambigus", () => {
    expect(lireMontant("1 099,50")).toBe(1099.5);
    expect(lireMontant("1\u202f099,50 €")).toBe(1099.5);
    expect(lireMontant("1.099,50")).toBe(1099.5);
    expect(lireMontant("1,099.50")).toBe(1099.5);
    expect(lireMontant("1099.5")).toBe(1099.5);
    expect(lireMontant(1099.5)).toBe(1099.5);
    expect(lireMontant("")).toBeNull();
    expect(lireMontant("1,499")).toBe("invalide");
    expect(lireMontant("1.499")).toBe("invalide");
    expect(lireMontant("abc")).toBe("invalide");
  });
  it("lit les dates françaises, ISO et Excel, et refuse les dates impossibles", () => {
    expect(lireDate("05/01/2026")).toBe("2026-01-05");
    expect(lireDate("05/01/2026 09:00")).toBe("2026-01-05");
    expect(lireDate("2026-01-05T00:00:00")).toBe("2026-01-05");
    expect(lireDate(46027)).toBe("2026-01-05");
    expect(lireDate("31/02/2026")).toBe("invalide");
    expect(lireDate("")).toBeNull();
  });
  it("lit un classeur Excel avec dates et montants numériques", () => {
    const feuille = XLSX.utils.aoa_to_sheet([ENTETES.split(";"), ["9000000001", "M.", "Fictif", "Éloïse", "", "", "", "", "", "", "Formation TAXI", new Date(Date.UTC(2026, 0, 5)), "30/01/2026", "Service fait validé", 1499, 0, 1099.5, ""]], { cellDates: true });
    const classeur = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(classeur, feuille, "Dossiers");
    const octets = new Uint8Array(XLSX.write(classeur, { type: "array", bookType: "xlsx" }));
    const t = tableauDepuisFichier("export.xlsx", octets);
    const [l] = lignesDepuisTableau("export.xlsx", t, associerColonnes(t[0]));
    expect(l).toMatchObject({ numeroDossier: "9000000001", prenom: "Éloïse", dateDebut: "2026-01-05", dateFin: "2026-01-30", montantFacturable: 1099.5, erreurs: [] });
  });
  it("refuse un format de fichier inconnu", () => {
    expect(() => tableauDepuisFichier("export.pdf", new Uint8Array())).toThrow(/Format non pris en charge/);
  });
});

describe("rattachements", () => {
  it("rattache une fiche unique et refuse homonymes ou e-mail partagé sous un autre nom", () => {
    const [l] = lire(csv(ligne({})));
    expect(rapprocherApprenant(l, FICHES)).toMatchObject({ type: "unique", fiche: { id: "a1" } });
    const [h] = lire(csv(ligne({ NOM: "Homonyme", PRENOM: "Jean", COURRIEL: "", NUMERO_TELEPHONE_PORTABLE: "" })));
    expect(rapprocherApprenant(h, FICHES).type).toBe("ambigu");
    const [autre] = lire(csv(ligne({ NOM: "Autre", PRENOM: "Personne" })));
    expect(rapprocherApprenant(autre, FICHES).type).toBe("ambigu");
    const [inconnu] = lire(csv(ligne({ NOM: "Inconnu", PRENOM: "Total", COURRIEL: "x@exemple.test", NUMERO_TELEPHONE_PORTABLE: "" })));
    expect(rapprocherApprenant(inconnu, FICHES).type).toBe("aucun");
  });
  it("ignore une fiche placée dans la corbeille", () => {
    const [l] = lire(csv(ligne({})));
    expect(rapprocherApprenant(l, [{ ...FICHES[0], deleted_at: "2026-01-01" }]).type).toBe("aucun");
  });
  it("ne déduit la formation que d'un intitulé sans ambiguïté", () => {
    expect(prestationDepuisIntitule("Formation TAXI en e-learning")).toBe("Formation TAXI e-learning");
    expect(prestationDepuisIntitule("Préparation examen VTC")).toBe("Formation VTC");
    expect(prestationDepuisIntitule("Formation continue TAXI")).toBe("Formation continue TAXI");
    expect(prestationDepuisIntitule("Formation TAXI et VTC")).toBeNull();
    expect(prestationDepuisIntitule("Stage de conduite")).toBeNull();
  });
  it("n'accepte la fiche du financeur que si elle est unique", () => {
    expect(financeurCompteFormation([{ id: "o1", nom: " Caisse des Dépôts et Consignations" }, { id: "o2", nom: "OPCO" }])?.id).toBe("o1");
    expect(financeurCompteFormation([{ id: "o1", nom: "Caisse des Dépôts" }, { id: "o2", nom: "CAISSE DES DEPOTS ET CONSIGNATIONS" }])).toBeNull();
    expect(financeurCompteFormation([])).toBeNull();
  });
});

describe("classement des dossiers", () => {
  const facture = (o: Partial<FactureExistante>): FactureExistante => ({ id: "f", numero: "2026001", statut: "en_attente", type_financement: "professionnel", client_nom: "Caisse des Dépôts et Consignations", montant_ttc: 1099.5, apprenant_id: null, ...o });
  const classer = (texte: string, factures: FactureExistante[] = [], corrections = {}) => classerLignes(lire(texte), FICHES, factures, corrections);

  it("un dossier complet est prêt, au montant facturable exact", () => {
    const [c] = classer(csv(ligne({})));
    expect(c).toMatchObject({ categorie: "pret", apprenantId: "a1", prestation: "Formation VTC e-learning" });
    expect(lignesACreer([c], new Set([c.ligne.cle]))).toEqual([{ numero_dossier: "9000000001", montant: 1099.5, apprenant_id: "a1", type_prestation: "Formation VTC e-learning", intitule: "Formation VTC e-learning", date_debut: "2026-01-05", date_fin: "2026-01-30" }]);
  });
  it("montant facturable absent ou nul : non facturable, jamais créé même coché", () => {
    const cs = classer(csv(ligne({ MONTANT_FACTURABLE: "" }), ligne({ NUMERO_DOSSIER: "9000000002", MONTANT_FACTURABLE: "0,00" })));
    expect(cs.map((c) => c.categorie)).toEqual(["non_facturable", "non_facturable"]);
    expect(lignesACreer(cs, new Set(cs.map((c) => c.ligne.cle)))).toEqual([]);
  });
  it("ne remplace jamais un montant facturable absent par le montant de la formation", () => {
    const [c] = classer(csv(ligne({ MONTANT_FACTURABLE: "", MONTANT_FORMATION: "1 499,00" })));
    expect(c.ligne.montantFacturable).toBeNull();
    expect(c.categorie).toBe("non_facturable");
  });
  it("dossier déjà facturé (montant facturé ou statut) : signalé à part, jamais créé", () => {
    const cs = classer(csv(ligne({ MONTANT_FACTURE: "1 099,50" }), ligne({ NUMERO_DOSSIER: "9000000002", STATUT_DOSSIER: "Facturé" })));
    expect(cs.map((c) => c.categorie)).toEqual(["deja_facture", "deja_facture"]);
    expect(lignesACreer(cs, new Set(cs.map((c) => c.ligne.cle)))).toEqual([]);
  });
  it("doublon par numéro de dossier : facture existante (brouillon compris) ou ligne répétée", () => {
    expect(classer(csv(ligne({})), [facture({ numero_dossier_cpf: "9000000001", statut: "brouillon", numero: "BR-1" })])[0].categorie).toBe("doublon");
    expect(classer(csv(ligne({}), ligne({}))).map((c) => c.categorie)).toEqual(["pret", "doublon"]);
    expect(classer(csv(ligne({})), [facture({ numero_dossier_cpf: "9000000001", statut: "annulee" })])[0].categorie).toBe("pret");
  });
  it("même apprenant, même financeur, même montant : doublon probable, ignoré tant qu'il n'est pas coché", () => {
    const [c] = classer(csv(ligne({})), [facture({ apprenant_id: "a1" })]);
    expect(c.categorie).toBe("doublon_probable");
    expect(lignesACreer([c], new Set())).toEqual([]);
    const [autreMontant] = classer(csv(ligne({})), [facture({ apprenant_id: "a1", montant_ttc: 500 })]);
    expect(autreMontant.categorie).toBe("pret");
    expect(autreMontant.avertissements).toHaveLength(1);
    const [rattache] = classer(csv(ligne({})), [facture({ apprenantsRattaches: ["a1"] })]);
    expect(rattache.categorie).toBe("doublon_probable");
  });
  it("apprenant ambigu ou formation inconnue : à corriger, puis prêt après correction manuelle", () => {
    const texte = csv(ligne({ NOM: "Homonyme", PRENOM: "Jean", COURRIEL: "", NUMERO_TELEPHONE_PORTABLE: "", INTITULE_FORMATION: "Stage" }));
    const [c] = classer(texte);
    expect(c.categorie).toBe("a_corriger");
    expect(c.motifs).toHaveLength(2);
    const [corrige] = classer(texte, [], { [c.ligne.cle]: { apprenantId: "a2", prestation: "Formation TAXI" } });
    expect(corrige).toMatchObject({ categorie: "pret", apprenantId: "a2", prestation: "Formation TAXI" });
  });
  it("ligne invalide (montant ou date illisible, dossier manquant) : à corriger, jamais créée", () => {
    const cs = classer(csv(ligne({ MONTANT_FACTURABLE: "1,499" }), ligne({ NUMERO_DOSSIER: "" }), ligne({ NUMERO_DOSSIER: "9000000003", DATE_DEBUT_SESSION: "31/02/2026" })));
    expect(cs.map((c) => c.categorie)).toEqual(["a_corriger", "a_corriger", "a_corriger"]);
    expect(lignesACreer(cs, new Set(cs.map((c) => c.ligne.cle)))).toEqual([]);
  });
});
