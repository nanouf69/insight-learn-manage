import { describe, expect, it } from "vitest";
import {
  chercherFicheExistante,
  estExportCpf,
  lignesCpfDepuisTableau,
  nouvelleFicheCpf,
  parcoursDepuisIntitule,
  parseCsv,
  sessionPourParcours,
} from "@/lib/importExportCpf";

const CSV =
  "NUMERO_DOSSIER;CIVILITE;NOM;PRENOM;DATE_DE_NAISSANCE;ADRESSE_POSTALE;ADRESSE_CODE_POSTAL;COURRIEL;NUMERO_TELEPHONE_PORTABLE;INTITULE_FORMATION;DATE_DEBUT_SESSION;DATE_FIN_SESSION;STATUT_DOSSIER;MONTANT_FORMATION\n" +
  "001234;Madame;TEST;Lina;05/09/1989;1 rue A;01480;Lina@Ex.fr;0612345678;VTC chauffeur cours du soir avec frais d'examen;11/01/2027;28/02/2027;Accepté;1499.00\n";

const ligne = () => lignesCpfDepuisTableau(parseCsv(CSV))[0];

describe("import export CPF", () => {
  it("reconnaît l'export et garde les zéros", () => {
    const t = parseCsv(CSV);
    expect(estExportCpf(t[0])).toBe(true);
    expect(estExportCpf(["nom", "prenom", "email"])).toBe(false);
    const l = ligne();
    expect(l.numeroDossier).toBe("001234");
    expect(l.codePostal).toBe("01480");
    expect(l.email).toBe("lina@ex.fr");
    expect(l.dateDebut).toBe("2027-01-11");
  });

  it("déduit le parcours depuis l'intitulé CPF", () => {
    expect(parcoursDepuisIntitule("VTC chauffeur cours du soir avec frais d'examen")?.creneau_horaire).toBe("soiree");
    expect(parcoursDepuisIntitule("Formation chauffeur VTC frais d'examen compris")?.creneau_horaire).toBe("journee");
    expect(parcoursDepuisIntitule("Formation chauffeur VTC E-learning +Formation Pratique +Frais d'examen")?.type_apprenant).toBe("vtc-e");
    expect(parcoursDepuisIntitule("Formation chauffeur TAXI E-learning + Formation pratique Lyon")?.type_apprenant).toBe("taxi-e");
    expect(parcoursDepuisIntitule("Formation chauffeur TAXI avec frais d'examen inclus (3 semaines)")?.type_apprenant).toBe("taxi");
    expect(parcoursDepuisIntitule("Formation chauffeur TAXI pour chauffeurs VTC (passerelle) avec frais (1 semaine)")?.type_apprenant).toBe("ta");
    expect(parcoursDepuisIntitule("Formation chauffeur TAXI pour chauffeurs VTC (passerelle) E-learning avec pratique")?.type_apprenant).toBe("ta-e");
    expect(parcoursDepuisIntitule("Formation chauffeur VTC pOur chauffeurs TAXI (passerelle) E-learning")?.type_apprenant).toBe("va-e");
    expect(parcoursDepuisIntitule("Formation inconnue")).toBeNull();
  });

  it("ne recrée jamais une fiche existante (dossier, e-mail, téléphone, nom inversé)", () => {
    const base = { id: "x", nom: null, prenom: null, email: null, telephone: null, notes: null, deleted_at: null };
    const l = ligne();
    expect(chercherFicheExistante(l, [{ ...base, notes: "Dossier CPF n° 001234" }]).type).toBe("existante");
    expect(chercherFicheExistante(l, [{ ...base, email: "LINA@ex.fr " }]).type).toBe("existante");
    expect(chercherFicheExistante(l, [{ ...base, telephone: "+33 6 12 34 56 78" }]).type).toBe("existante");
    expect(chercherFicheExistante(l, [{ ...base, nom: "Lina", prenom: "Test" }]).type).toBe("existante");
    const corbeille = chercherFicheExistante(l, [{ ...base, email: "lina@ex.fr", deleted_at: "2026-01-01" }]);
    expect(corbeille.type === "existante" && corbeille.corbeille).toBe(true);
    expect(chercherFicheExistante(l, [{ ...base, nom: "Autre", prenom: "Lina" }]).type).toBe("aucune");
  });

  it("choisit une session seulement si elle est unique", () => {
    const p = parcoursDepuisIntitule("VTC chauffeur cours du soir")!;
    const soir = { id: "s", nom: "VTC cours du soir", date_debut: "2027-01-11", types_apprenant: ["VTC"], creneaux: ["17h-21h"], type_session: "theorique" };
    const jour = { id: "j", nom: "Session VTC et TAXI", date_debut: "2027-01-11", types_apprenant: ["VTC", "TAXI"], creneaux: [], type_session: "theorique" };
    expect(sessionPourParcours(p, "2027-01-11", [soir, jour])?.id).toBe("s");
    expect(sessionPourParcours(parcoursDepuisIntitule("Formation chauffeur VTC frais d'examen compris")!, "2027-01-11", [soir, jour])?.id).toBe("j");
    expect(sessionPourParcours(p, "2027-01-11", [soir, { ...soir, id: "s2" }])).toBeNull();
    expect(sessionPourParcours(parcoursDepuisIntitule("VTC E-learning")!, "2027-01-11", [jour])).toBeNull();
  });

  it("crée la fiche sans date d'accès et sans relance de bienvenue", () => {
    const l = ligne();
    const f = nouvelleFicheCpf(l, parcoursDepuisIntitule(l.intitule)!, [1, 2], "07/12/2026");
    expect(f).not.toHaveProperty("date_debut_cours_en_ligne");
    expect(f).not.toHaveProperty("date_debut_formation");
    expect(f.relance_dossier_bienvenue_exclu).toBe(true);
    expect(f.mode_financement).toBe("cpf");
    expect(f.civilite).toBe("Mme");
    expect(f.notes).toContain("001234");
  });
});
