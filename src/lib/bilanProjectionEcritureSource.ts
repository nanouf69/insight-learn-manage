/**
 * Écriture d'une modification faite dans un Bilan d'exercices projeté.
 *
 * Un Bilan projeté (4, 9, 27, 29, 81, 82) AFFICHE les questions du module de
 * cours (2 ou 10). Une modification saisie dans le Bilan doit donc être écrite
 * dans la question source du cours : écrite seulement dans la copie du Bilan,
 * elle était « enregistrée et relue » mais l'écran reprenait l'ancienne valeur
 * du cours. Fonctions pures : aucune lecture ni écriture ici.
 */
import { BILAN_SOMME_COURS_SOURCES, projectionSommeCoursActive } from "@/lib/bilanCoursSommeProjection";

/** Champs de contenu reportés sur la question source ; l'identité source n'est jamais touchée. */
const CHAMPS_CONTENU = ["enonce", "choix", "image", "imageSize", "explication", "reponseQRC", "reponsesAttendues"] as const;

export type EditionSource = {
  /** Clé d'intention côté Bilan : `exerciceBilan-questionBilan`. */
  cleBilan: string;
  moduleCours: number;
  sourceExerciceId: number;
  sourceQuestionId: number;
  /** Question telle que saisie à l'écran (contenu voulu). */
  question: Record<string, any>;
};

type ModuleJson = { exercices?: any[] } | null | undefined;

const entier = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

const choixComparables = (choix: unknown) =>
  (Array.isArray(choix) ? choix : []).map((c: any) => ({
    lettre: String(c?.lettre ?? ""),
    texte: String(c?.texte ?? ""),
    correct: c?.correct === true,
    explication: c?.explication ? String(c.explication) : null,
  }));

/** Contenu pédagogique comparable d'une question (hors identité et marqueurs techniques). */
export const contenuComparable = (q: any): string => JSON.stringify({
  enonce: String(q?.enonce ?? ""),
  choix: choixComparables(q?.choix),
  image: q?.image ?? null,
  imageSize: q?.imageSize ?? null,
  explication: q?.explication ? String(q.explication) : null,
  reponseQRC: q?.reponseQRC ?? null,
  reponsesAttendues: Array.isArray(q?.reponsesAttendues) ? q.reponsesAttendues : null,
});

/**
 * Modifications explicites de la session qui portent sur une question projetée.
 * Une question projetée sans référence source est refusée : on n'écrit jamais
 * au hasard dans le cours.
 */
export function editionsProjeteesVersSource(
  moduleBilanId: number,
  exercicesAffiches: any[] | null | undefined,
  modifiees: ReadonlySet<string>,
): EditionSource[] {
  const config = BILAN_SOMME_COURS_SOURCES[Number(moduleBilanId)];
  if (!config || !Array.isArray(exercicesAffiches)) return [];
  const editions: EditionSource[] = [];
  for (const exercice of exercicesAffiches) {
    const exerciceId = Number(exercice?.id);
    if (!projectionSommeCoursActive(Number(moduleBilanId), exerciceId)) continue;
    const sourcesPermises = new Set(config.correspondances[exerciceId] ?? []);
    for (const question of exercice?.questions ?? []) {
      const cleBilan = `${exerciceId}-${Number(question?.id)}`;
      if (!modifiees.has(cleBilan)) continue;
      const sourceExerciceId = entier(question?.source_exercice_id);
      const sourceQuestionId = entier(question?.source_question_id);
      if (!sourceExerciceId || !sourceQuestionId || !sourcesPermises.has(sourceExerciceId)) {
        throw new Error(`Question ${cleBilan} : question d'origine du cours introuvable. Aucune modification enregistrée ; modifiez-la depuis le module de cours.`);
      }
      editions.push({ cleBilan, moduleCours: config.moduleCours, sourceExerciceId, sourceQuestionId, question });
    }
  }
  return editions;
}

const trouverSource = (moduleCours: ModuleJson, edition: EditionSource) => {
  const exercice = (moduleCours?.exercices ?? []).find((e: any) => Number(e?.id) === edition.sourceExerciceId);
  const question = (exercice?.questions ?? []).find((q: any) => Number(q?.id) === edition.sourceQuestionId);
  return { exercice, question };
};

/** Éditions dont le contenu voulu diffère encore du module de cours relu (liste vide = tout est conservé). */
export function editionsAbsentesDuCours(moduleCours: ModuleJson, editions: readonly EditionSource[]): EditionSource[] {
  return editions.filter((edition) => {
    const { question } = trouverSource(moduleCours, edition);
    return !question || contenuComparable(question) !== contenuComparable(edition.question);
  });
}

/**
 * Module de cours avec les seules questions sources modifiées. Toutes les autres
 * questions, tous les exercices et l'identité des questions touchées restent
 * strictement ceux du serveur.
 */
export function appliquerEditionsAuCours<T extends { exercices?: any[] }>(
  moduleCoursServeur: T | null | undefined,
  editions: readonly EditionSource[],
  maintenant: string = new Date().toISOString(),
): { moduleData: T; modifiees: EditionSource[] } {
  if (!moduleCoursServeur || !Array.isArray(moduleCoursServeur.exercices)) {
    throw new Error("Lecture complète du module de cours indisponible : aucune sauvegarde envoyée.");
  }
  const aEcrire = editionsAbsentesDuCours(moduleCoursServeur, editions);
  for (const edition of aEcrire) {
    if (!trouverSource(moduleCoursServeur, edition).question) {
      throw new Error(`Question ${edition.cleBilan} : question d'origine ${edition.sourceExerciceId}-${edition.sourceQuestionId} absente du module de cours enregistré. Aucune modification enregistrée ; modifiez-la depuis le module de cours.`);
    }
  }
  if (aEcrire.length === 0) return { moduleData: moduleCoursServeur, modifiees: [] };
  const parCle = new Map(aEcrire.map((e) => [`${e.sourceExerciceId}-${e.sourceQuestionId}`, e]));
  const exercices = moduleCoursServeur.exercices.map((exercice: any) => {
    if (!Array.isArray(exercice?.questions)) return exercice;
    let touche = false;
    const questions = exercice.questions.map((q: any) => {
      const edition = parCle.get(`${Number(exercice.id)}-${Number(q?.id)}`);
      if (!edition) return q;
      touche = true;
      const suivant: Record<string, any> = { ...q };
      for (const champ of CHAMPS_CONTENU) {
        const valeur = edition.question[champ];
        if (valeur === undefined || valeur === null || valeur === "") delete suivant[champ];
        else suivant[champ] = champ === "choix" ? JSON.parse(JSON.stringify(valeur)) : valeur;
      }
      suivant._editedAt = maintenant;
      suivant.manually_edited = true;
      return suivant;
    });
    return touche ? { ...exercice, questions } : exercice;
  });
  return { moduleData: { ...moduleCoursServeur, exercices }, modifiees: aEcrire };
}

export type LigneBanque = {
  quiz_id: string; section_id: number; legacy_question_id: number; position: number;
  enonce: string; choix: unknown; image: string | null; image_size: string | null;
  explication: string | null; active: boolean; updated_at: string;
};
export type LiaisonBanque = { quiz_id: string; exercise_id: number; section_id: number };

const contenuBanque = (enonce: unknown, choix: unknown, image: unknown, taille: unknown, explication: unknown) =>
  JSON.stringify({ enonce: String(enonce ?? ""), choix: Array.isArray(choix) ? choix : [], image: image ?? null, image_size: taille ?? null, explication: explication ?? null });

/**
 * Commandes pour la banque de questions du cours (affichée dans le module de
 * cours) : uniquement les lignes existantes, actives et réellement différentes.
 * Une ligne absente ou supprimée n'est jamais créée ni réactivée depuis un Bilan.
 */
export function actionsBanquePourEditions(
  editions: readonly EditionSource[],
  liaisons: readonly LiaisonBanque[],
  lignes: readonly LigneBanque[],
  maintenant: string = new Date().toISOString(),
) {
  const actions: Record<string, unknown>[] = [];
  for (const edition of editions) {
    for (const liaison of liaisons.filter((l) => Number(l.exercise_id) === edition.sourceExerciceId)) {
      const ligne = lignes.find((r) => r.quiz_id === liaison.quiz_id
        && Number(r.section_id) === Number(liaison.section_id)
        && Number(r.legacy_question_id) === edition.sourceQuestionId);
      if (!ligne || !ligne.active) continue;
      const q = edition.question;
      const voulu = { enonce: q.enonce, choix: q.choix ?? [], image: q.image ?? null, image_size: q.imageSize ?? null, explication: q.explication ?? null };
      if (contenuBanque(voulu.enonce, voulu.choix, voulu.image, voulu.image_size, voulu.explication)
        === contenuBanque(ligne.enonce, ligne.choix, ligne.image, ligne.image_size, ligne.explication)) continue;
      actions.push({
        action: "upsert",
        quiz_id: liaison.quiz_id,
        exercise_id: liaison.exercise_id,
        section_id: liaison.section_id,
        legacy_question_id: edition.sourceQuestionId,
        expected_updated_at: ligne.updated_at,
        local_edited_at: maintenant,
        base_choix: ligne.choix ?? null,
        position: Number(ligne.position),
        ...voulu,
        active: true,
      });
    }
  }
  return actions;
}
