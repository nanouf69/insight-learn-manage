/**
 * Suivi pédagogique par exercice — textes et types partagés (calcul pur, aucune écriture).
 * Échec = résultat strictement inférieur à 80 % : quiz validé, ou reprise « Refaire les fausses »
 * après laquelle l'exercice reste sous le seuil. Le message automatique part au 2e échec sur le
 * même exercice ; c'est le serveur qui le décide et l'enregistre (registre en ajout seul).
 */
import { SEUIL_ECHEC_QUIZ_POURCENT } from "@/lib/remediationModules";

export const LIBELLE_MESSAGE_AUTO = "Message de suivi automatique";
export const EVENEMENT_OUVRIR_CHAT = "chat-formateur:ouvrir";
export const EVENEMENT_SUIVI_RAFRAICHIR = "suivi-pedagogique:rafraichir";

export interface MessageSuivi {
  id: string;
  exercice_id: string;
  module_id: number;
  bonnes: number | null;
  total: number | null;
  corrigees: number | null;
  fausses: number | null;
  echec_le: string | null;
  envoye_le: string;
  nb_echecs: number | null;
}
export interface LigneSuiviSemaine {
  apprenant_id: string;
  nom: string | null;
  prenom: string | null;
  exercice_id: string;
  module_id: number;
  ref: string;
  tentative: number | null;
  bonnes: number;
  total: number;
  corrigees: number | null;
  fausses: number | null;
  echec_le: string;
  nb_echecs: number;
  message_auto_le: string | null;
  nb_questions: number;
  derniere_question: string | null;
  traite_le: string | null;
  traite_par: string | null;
  resolu_automatiquement: boolean;
  resolu_le: string | null;
  resolution_ref: string | null;
  resolution_bonnes: number | null;
  resolution_total: number | null;
  resolution_corrigees: number | null;
  resolution_fausses: number | null;
}

export const pourcentScore = (bonnes: number, total: number) => Math.round((bonnes / total) * 1000) / 10;
export const texteScoreSuivi = (bonnes: number | null | undefined, total: number | null | undefined) =>
  typeof bonnes === "number" && typeof total === "number" && total > 0
    ? `${bonnes}/${total} (${String(pourcentScore(bonnes, total)).replace(".", ",")} %)`
    : "score non enregistré";

/** Texte affiché à l'apprenant sur la plateforme (jamais envoyé par e-mail). */
export function texteMessageSuivi(m: Pick<MessageSuivi, "bonnes" | "total" | "corrigees" | "fausses">, nomModule: string, titreExercice: string): string {
  const reprise = typeof m.corrigees === "number" && typeof m.fausses === "number"
    ? ` Lors de votre reprise, vous avez corrigé ${m.corrigees} question${m.corrigees > 1 ? "s" : ""} sur ${m.fausses}.` : "";
  return `${nomModule} — ${titreExercice} : votre résultat est de ${texteScoreSuivi(m.bonnes, m.total)}, sous le seuil de ${SEUIL_ECHEC_QUIZ_POURCENT} %.${reprise} `
    + "Relisez le cours puis refaites les questions fausses avec le bouton « Refaire les fausses ». Si un point reste flou, posez votre question au formateur.";
}

/** Lignes encore à traiter : une résolution automatique ne demande jamais « Vu, traité ». */
export const lignesNonTraitees = (lignes: LigneSuiviSemaine[]) => lignes.filter((l) => !l.traite_le && !l.resolu_automatiquement);
export const cleLigneSuivi = (l: Pick<LigneSuiviSemaine, "apprenant_id" | "exercice_id" | "ref">) => `${l.apprenant_id}|${l.exercice_id}|${l.ref}`;
