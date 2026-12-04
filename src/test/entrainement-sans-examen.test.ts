import { describe, it, expect } from "vitest";
import { anomaliesEntrainementExamen } from "@/lib/entrainementSansExamen";
const r = [{ apprenant_id: "a", date_choisie: "2026-10-13" }, { apprenant_id: "b", date_choisie: "2026-10-13" }, { apprenant_id: "c", date_choisie: "2026-10-13" }];
const apps = [{ id: "a", prenom: "A", nom: "x", date_examen_pratique: null }, { id: "b", prenom: "B", nom: "y", date_examen_pratique: "2026-11-02" }, { id: "c", prenom: "C", nom: "z", date_examen_pratique: "2026-10-01" }];
describe("entraînement sans examen", () => {
  it('le lien effectif corrigé retire seulement l’alerte de la fiche destination', () => {
    const personnes = ['a', 'b'].map(id => ({ id, nom: 'DUPONT', prenom: 'Paul', date_examen_pratique: null }));
    const res = personnes.map(a => ({ apprenant_id: a.id, date_choisie: '2026-10-22' }));
    const ligne = { id: 'line', ligne_id: 'line', apprenant_id: 'b', revision: 1, date_examen: '2026-12-21', heure: '10:15', candidats_ids: [], statut_rapprochement: 'fiche_a_confirmer', nom_pdf: 'DUPONT', prenom_pdf: 'Paul' };
    const out = anomaliesEntrainementExamen(res, personnes, [ligne], [ligne]);
    expect(out.map(a => a.id)).toEqual(['a']);
    expect(out[0].aRapprocher[0].source).toMatchObject({ ligne_id: 'line', apprenant_id: 'b', revision: 1 });
  });
  it("signale sans examen et examen avant l'entraînement", () => {
    expect(anomaliesEntrainementExamen(r, apps, []).map(a => a.id)).toEqual(["a", "c"]);
  });
  it("une ligne CMA après l'entraînement suffit", () => {
    expect(anomaliesEntrainementExamen(r, apps, [{ apprenant_id: "a", date_examen: "2026-11-03" }]).map(a => a.id)).toEqual(["c"]);
  });
});
describe("date d'examen non lisible", () => {
  it("un texte libre ne vaut pas inscription à l'examen", () => {
    expect(anomaliesEntrainementExamen([{ apprenant_id: "m", date_choisie: "2026-10-17" }], [{ id: "m", prenom: "c", nom: "M", date_examen_pratique: "Du 2 au 13 novembre 2026" }], []).map(a => a.id)).toEqual(["m"]);
  });
});

describe("examen CMA en attente de rapprochement", () => {
  it("nom et prénom exacts au PDF sans candidats enregistrés = examen à rapprocher", () => {
    const result = anomaliesEntrainementExamen(
      [{ apprenant_id: "leila", date_choisie: "2026-10-22" }],
      [{ id: "leila", prenom: "leila", nom: "BENACHOUR", date_examen_pratique: null }], [],
      [{ date_examen: "2026-12-17", heure: "10:15", candidats_ids: [], statut_rapprochement: "inconnu", prenom_pdf: "Leyla", nom_pdf: "BENACHOUR", filiere: "TAXI" }],
    );
    expect(result[0].categorie).toBe("a_rapprocher");
    const exact = anomaliesEntrainementExamen(
      [{ apprenant_id: "leila", date_choisie: "2026-10-22" }],
      [{ id: "leila", prenom: "Leyla", nom: "BENACHOUR", date_examen_pratique: null }], [],
      [{ date_examen: "2026-12-17", heure: "10:15", candidats_ids: [], statut_rapprochement: "inconnu", prenom_pdf: " leyla ", nom_pdf: "Benachour" }],
    );
    expect(exact[0].categorie).toBe("a_rapprocher");
    expect(exact[0].aRapprocher[0]).toMatchObject({ date: "2026-12-17", heure: "10:15", nbCandidats: 0 });
  });
  it("nom seul avec prénom différent ne supprime pas l'absence", () => {
    const result = anomaliesEntrainementExamen(
      [{ apprenant_id: "a", date_choisie: "2026-10-22" }],
      [{ id: "a", prenom: "Nadia", nom: "BENACHOUR", date_examen_pratique: null }], [],
      [{ date_examen: "2026-12-17", heure: "10:15", candidats_ids: [], statut_rapprochement: "inconnu", prenom_pdf: "Leyla", nom_pdf: "BENACHOUR", filiere: "TAXI" }]);
    expect(result[0].categorie).toBe("absent");
  });
  it("homonymes restent à rapprocher sans choisir une fiche", () => {
    const apps = ["a", "b"].map((id) => ({ id, prenom: "José", nom: "Fictif", date_examen_pratique: null }));
    const result = anomaliesEntrainementExamen(apps.map((a) => ({ apprenant_id: a.id, date_choisie: "2026-10-22" })), apps, [],
      [{ date_examen: "2026-12-17", heure: "10:15", candidats_ids: [], statut_rapprochement: "inconnu", prenom_pdf: "Jose", nom_pdf: "FICTIF" }]);
    expect(result.map((a) => [a.id, a.categorie])).toEqual([["a", "a_rapprocher"], ["b", "a_rapprocher"]]);
  });
  const app = [{ id: "a1", prenom: "Isam", nom: "Fictif", date_examen_pratique: null }];
  const res = [{ apprenant_id: "a1", date_choisie: "2026-10-19" }];
  it("ligne PDF ambiguë après l'entraînement = à rapprocher, pas « aucun examen »", () => {
    const [x] = anomaliesEntrainementExamen(res, app, [], [{ date_examen: "2027-01-07", heure: "16:00", candidats_ids: ["a1", "a2"], statut_rapprochement: "ambigu" }]);
    expect(x.categorie).toBe("a_rapprocher");
    expect(x.aRapprocher[0]).toMatchObject({ date: "2027-01-07", nbCandidats: 2 });
  });
  it("ligne PDF antérieure à l'entraînement ou sans la fiche = reste absent", () => {
    const [x] = anomaliesEntrainementExamen(res, app, [], [{ date_examen: "2026-10-01", heure: "9:00", candidats_ids: ["a1"], statut_rapprochement: "a_verifier" }, { date_examen: "2027-01-07", heure: "9:00", candidats_ids: ["a9"], statut_rapprochement: "ambigu" }]);
    expect(x.categorie).toBe("absent");
  });
  it("examen confirmé antérieur = anterieur", () => {
    const [x] = anomaliesEntrainementExamen(res, [{ ...app[0], date_examen_pratique: "2026-10-01" }], []);
    expect(x.categorie).toBe("anterieur");
  });
});
