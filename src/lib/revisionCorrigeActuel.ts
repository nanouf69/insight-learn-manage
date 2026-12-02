/**
 * « Refaire les fausses » : provenance de la correction, question par question.
 *
 * - Copie initiale (note figée, historique) : propositions + corrigé de l'archive figée si elle existe.
 * - Révision courante : TOUJOURS la question actuelle publiée (même projection que l'admin),
 *   jamais l'ancien corrigé de l'archive ou de l'instantané.
 * - La liste des fausses = réponses initiales (inchangées) évaluées selon le corrigé actuel ;
 *   identité stable `${exoId}-${question.id}` ; une clé historique absente de la liste actuelle
 *   est conservée dans les réponses mais n'est jamais ajoutée, comptée ni dupliquée.
 * Fonctions pures : aucune écriture.
 */
import { questionAvecCleFigee, type PassageFige } from "@/components/cours-en-ligne/passagesFiges";

export type ProvenanceCorrige = "archive_figee" | "actuelle";

export function provenanceCorrige(passage: PassageFige | null | undefined, revisionOuverte: boolean): ProvenanceCorrige {
  return passage && !revisionOuverte ? "archive_figee" : "actuelle";
}

/** Question à afficher/corriger : archive pour la copie initiale, contenu actuel en révision. */
export function questionSelonProvenance<Q extends { id: number | string; choix?: any[] }>(
  q: Q, exoId: number, passage: PassageFige | null | undefined, revisionOuverte: boolean,
): Q {
  return provenanceCorrige(passage, revisionOuverte) === "archive_figee" ? questionAvecCleFigee(q, exoId, passage) : q;
}

export type QuestionQcm = { id: number | string; choix?: any[] };

/** Fausses de la copie initiale selon le corrigé actuel, ordre et identités de la liste actuelle, sans doublon. */
export function faussesSelonCorrigeActuel<Q extends QuestionQcm>(
  questionsActuelles: Q[], exoId: number | string,
  reponsesInitiales: Record<string, unknown>,
  estCorrecte: (rep: unknown, q: Q) => boolean,
): { id: number | string; cle: string; question: Q }[] {
  const vues = new Set<string>();
  const out: { id: number | string; cle: string; question: Q }[] = [];
  for (const q of questionsActuelles ?? []) {
    if (!q || !Array.isArray(q.choix) || q.choix.length === 0) continue;
    const cle = `${exoId}-${q.id}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    if (!estCorrecte(reponsesInitiales?.[cle], q)) out.push({ id: q.id, cle, question: q });
  }
  return out;
}

export const MESSAGE_CORRIGE_NON_VERIFIABLE =
  "Correction actuelle non vérifiable : la dernière lecture du contenu a échoué. Vos réponses sont conservées ; la correction affichée peut ne pas être à jour. Rechargez la page.";
