import { describe, expect, it } from "vitest";
import {
  actionsBanquePourEditions,
  appliquerEditionsAuCours,
  editionsAbsentesDuCours,
  editionsProjeteesVersSource,
} from "@/lib/bilanProjectionEcritureSource";
import { projeterBilanDepuisCours } from "@/lib/bilanCoursSommeProjection";

// Données entièrement fictives : aucune question réelle.
const q = (id: number, b: string, extra: Record<string, unknown> = {}) => ({
  id, enonce: `Question fictive ${id} ?`,
  choix: [{ lettre: "A", texte: "10 €" }, { lettre: "B", texte: b, correct: true }, { lettre: "C", texte: "30 €" }],
  _editedAt: "2026-01-01T00:00:00.000Z", ...extra,
});
const cours = () => ({ id: 2, exercices: [
  { id: 72, questions: [q(51, "Vert"), q(52, "6& € TTC", { question_id: "uuid-52" }), q(53, "Bleu")] },
  { id: 7, questions: [q(1, "Autre")] },
] });
const bilanAffiche = (b52: string) => [{ id: 106, questions: [
  { ...q(51, "Vert"), id: 72051, source_exercice_id: 72, source_question_id: 51 },
  { ...q(52, b52), id: 72052, source_exercice_id: 72, source_question_id: 52, _editedAt: "2026-12-24T14:00:00.000Z" },
] }];

describe("modification d'une question projetée dans un Bilan", () => {
  it("écrit la réponse saisie dans la question d'origine du cours, et seulement elle", () => {
    const editions = editionsProjeteesVersSource(81, bilanAffiche("60 € TTC"), new Set(["106-72052"]));
    expect(editions.map((e) => [e.moduleCours, e.sourceExerciceId, e.sourceQuestionId])).toEqual([[2, 72, 52]]);
    const avant = cours();
    const { moduleData, modifiees } = appliquerEditionsAuCours(avant, editions, "2026-12-24T14:00:01.000Z");
    expect(modifiees).toHaveLength(1);
    const [q51, q52, q53] = moduleData.exercices[0].questions as any[];
    expect(q52.choix.map((c: any) => c.texte)).toEqual(["10 €", "60 € TTC", "30 €"]);
    expect(q52.choix.map((c: any) => c.correct === true)).toEqual([false, true, false]);
    // Identité de la question d'origine conservée, aucune référence de bilan recopiée.
    expect(q52.id).toBe(52);
    expect(q52.question_id).toBe("uuid-52");
    expect(q52.source_question_id).toBeUndefined();
    // Les autres questions et exercices sont exactement ceux du serveur.
    expect(q51).toBe(avant.exercices[0].questions[0]);
    expect(q53).toBe(avant.exercices[0].questions[2]);
    expect(moduleData.exercices[1]).toBe(avant.exercices[1]);
    expect(editionsAbsentesDuCours(moduleData, editions)).toEqual([]);
    // L'écran du Bilan, recalculé sur le cours enregistré, montre la valeur saisie.
    const affiche = projeterBilanDepuisCours(81, [{ id: 106, questions: bilanAffiche("6& € TTC")[0].questions }] as any, [
      ...[1, 2, 80, 81, 82, 7].map((id) => ({ id, questions: [{ id: 1, enonce: `x${id}` }] })), moduleData.exercices[0],
    ] as any);
    expect((affiche[0].questions as any[])[1].choix[1].texte).toBe("60 € TTC");
  });

  it("détecte une valeur non conservée par la base (jamais de faux succès)", () => {
    const editions = editionsProjeteesVersSource(81, bilanAffiche("60 € TTC"), new Set(["106-72052"]));
    expect(editionsAbsentesDuCours(cours(), editions).map((e) => e.cleBilan)).toEqual(["106-72052"]);
  });

  it("n'envoie rien quand la question n'a pas été modifiée ou n'est pas projetée", () => {
    expect(editionsProjeteesVersSource(81, bilanAffiche("60 € TTC"), new Set(["106-72051x", "999-1"]))).toEqual([]);
    expect(editionsProjeteesVersSource(87, bilanAffiche("60 € TTC"), new Set(["106-72052"]))).toEqual([]);
    const identiques = editionsProjeteesVersSource(81, bilanAffiche("6& € TTC"), new Set(["106-72052"]));
    const avant = cours();
    const { moduleData, modifiees } = appliquerEditionsAuCours(avant, identiques);
    expect(modifiees).toEqual([]);
    expect(moduleData).toBe(avant);
  });

  it("refuse d'écrire sans question d'origine identifiée", () => {
    const sansSource = [{ id: 106, questions: [{ ...q(52, "60 € TTC"), id: 72052 }] }];
    expect(() => editionsProjeteesVersSource(81, sansSource, new Set(["106-72052"]))).toThrow(/introuvable/);
    const editions = editionsProjeteesVersSource(81, bilanAffiche("60 € TTC"), new Set(["106-72052"]));
    expect(() => appliquerEditionsAuCours({ exercices: [{ id: 72, questions: [q(51, "Vert")] }] }, editions)).toThrow(/absente du module de cours/);
    expect(() => appliquerEditionsAuCours(null as any, editions)).toThrow(/aucune sauvegarde envoyée/);
  });

  it("aligne la banque de questions du cours sans créer ni réactiver de ligne", () => {
    const editions = editionsProjeteesVersSource(81, bilanAffiche("60 € TTC"), new Set(["106-72052"]));
    const liaisons = [{ quiz_id: "banque-fictive", exercise_id: 72, section_id: 72 }];
    const ligne = { quiz_id: "banque-fictive", section_id: 72, legacy_question_id: 52, position: 2, enonce: "Question fictive 52 ?",
      choix: [{ lettre: "A", texte: "10 €" }, { lettre: "B", texte: "61 € TTC", correct: true }, { lettre: "C", texte: "30 €" }],
      image: null, image_size: null, explication: null, active: true, updated_at: "2026-11-05T19:49:42Z" };
    const [action] = actionsBanquePourEditions(editions, liaisons, [ligne]) as any[];
    expect(action).toMatchObject({ action: "upsert", legacy_question_id: 52, position: 2, expected_updated_at: "2026-11-05T19:49:42Z", active: true });
    expect(action.choix[1]).toMatchObject({ texte: "60 € TTC", correct: true });
    expect(actionsBanquePourEditions(editions, liaisons, [{ ...ligne, choix: action.choix }])).toEqual([]);
    expect(actionsBanquePourEditions(editions, liaisons, [{ ...ligne, active: false }])).toEqual([]);
    expect(actionsBanquePourEditions(editions, liaisons, [])).toEqual([]);
  });
});
