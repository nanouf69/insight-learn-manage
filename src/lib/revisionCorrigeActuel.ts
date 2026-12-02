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
import type { PerimetreServeur } from "@/lib/perimetreInstantaneServeur";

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

/**
 * Questions réellement présentées dans la copie initiale (clés `${exoId}-${id}`).
 * Priorité : liste de l'instantané serveur, puis clés de l'archive figée (cle_figee, blancs inclus),
 * à défaut clés des réponses initiales elles-mêmes — jamais la liste actuelle du client.
 */
export function perimetreCopieInitiale(
  exoId: number | string,
  sources: { questionIdsInstantane?: (string | number)[] | null; passage?: PassageFige | null; reponsesInitiales?: Record<string, unknown> | null },
): Set<string> {
  const p = `${exoId}-`;
  if (Array.isArray(sources.questionIdsInstantane) && sources.questionIdsInstantane.length > 0)
    return new Set(sources.questionIdsInstantane.map(id => `${p}${id}`));
  const figee = sources.passage?.cle_figee;
  if (figee && typeof figee === "object" && Object.keys(figee).length > 0)
    return new Set(Object.keys(figee).filter(k => k.startsWith(p)));
  return new Set(Object.keys(sources.reponsesInitiales ?? {}).filter(k => k.startsWith(p)));
}

export type PerimetreResolu = { cles: Set<string>; source: "instantane_serveur" | "archive_figee" | "reponses_initiales"; verifiable: boolean };

/**
 * Périmètre de la copie initiale à partir de l'état serveur lu par l'écran :
 * - ok : IDs de la génération figée à la remise (blancs prouvés inclus) ;
 * - erreur : repli sur archive/clés MAIS marqué non vérifiable (annonce à l'écran, jamais « complet ») ;
 * - absent/règle précédente : archive figée puis clés des réponses initiales.
 */
export function resoudrePerimetreCopieInitiale(
  exoId: number | string,
  sources: { serveur?: PerimetreServeur | null; passage?: PassageFige | null; reponsesInitiales?: Record<string, unknown> | null },
): PerimetreResolu {
  if (sources.serveur?.etat === "ok")
    return { cles: perimetreCopieInitiale(exoId, { questionIdsInstantane: sources.serveur.questionIds }), source: "instantane_serveur", verifiable: true };
  const figee = sources.passage?.cle_figee;
  const source = figee && typeof figee === "object" && Object.keys(figee).length > 0 ? "archive_figee" : "reponses_initiales";
  return { cles: perimetreCopieInitiale(exoId, { passage: sources.passage, reponsesInitiales: sources.reponsesInitiales }), source, verifiable: sources.serveur?.etat !== "erreur" };
}

/**
 * Fausses de la copie initiale selon le corrigé actuel : intersection liste actuelle ∩ périmètre initial,
 * ordre et identités de la liste actuelle, sans doublon. Une question ajoutée après la remise n'est jamais fausse.
 */
export function faussesSelonCorrigeActuel<Q extends QuestionQcm>(
  questionsActuelles: Q[], exoId: number | string,
  reponsesInitiales: Record<string, unknown>,
  estCorrecte: (rep: unknown, q: Q) => boolean,
  perimetre: Set<string> = perimetreCopieInitiale(exoId, { reponsesInitiales }),
): { id: number | string; cle: string; question: Q }[] {
  const vues = new Set<string>();
  const out: { id: number | string; cle: string; question: Q }[] = [];
  for (const q of questionsActuelles ?? []) {
    if (!q || !Array.isArray(q.choix) || q.choix.length === 0) continue;
    const cle = `${exoId}-${q.id}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    if (!perimetre.has(cle)) continue;
    if (!estCorrecte(reponsesInitiales?.[cle], q)) out.push({ id: q.id, cle, question: q });
  }
  return out;
}

export const MESSAGE_CORRIGE_NON_VERIFIABLE =
  "Correction actuelle non vérifiable : la dernière lecture du contenu a échoué. Vos réponses sont conservées ; la correction affichée peut ne pas être à jour. Rechargez la page.";
