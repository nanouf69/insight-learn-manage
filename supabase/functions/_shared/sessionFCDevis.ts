/**
 * Devis public de formation continue (fc_vtc / fc_taxi) : décide si le devis inscrit dans une session.
 * Un devis non signé reste un devis (aucune place prise). Signé, il inscrit dans LA session
 * « Formation Continue <filière> » des dates choisies : jamais dans une session prise au hasard.
 */
export const PLACES_SESSION_FC = 16;

export function filiereFCDevis(formationId: string | null | undefined): "vtc" | "taxi" | null {
  return formationId === "fc_vtc" ? "vtc" : formationId === "fc_taxi" ? "taxi" : null;
}

export interface SessionCandidate { id: string; nom: string | null }
export interface Occupant { apprenant_id: string; liste_attente?: boolean | null }

/** Sessions de formation continue de la filière parmi celles qui ont exactement les dates du devis. */
export function sessionsFCDeFiliere(sessions: SessionCandidate[], filiere: "vtc" | "taxi"): SessionCandidate[] {
  return sessions.filter(s => /^formation continue/i.test((s.nom || "").trim()) && new RegExp(`\\b${filiere}\\b`, "i").test(s.nom || ""));
}

export type DecisionSessionFC = { inscrire: SessionCandidate | null; suivi: string };

export function deciderSessionFC(p: {
  filiere: "vtc" | "taxi"; signe: boolean; datesLues: boolean; lectureImpossible?: boolean;
  sessionsAuxDates: SessionCandidate[]; occupants: (session: SessionCandidate) => Occupant[]; apprenantId: string;
}): DecisionSessionFC {
  const F = p.filiere.toUpperCase();
  if (!p.signe) return { inscrire: null, suivi: "devis non signé : aucune inscription en session" };
  if (!p.datesLues) return { inscrire: null, suivi: `aucune date de formation continue ${F} choisie : à rattacher à une session` };
  if (p.lectureImpossible) return { inscrire: null, suivi: "lecture des sessions impossible : à rattacher à une session" };
  const cibles = sessionsFCDeFiliere(p.sessionsAuxDates, p.filiere);
  if (cibles.length === 0) return { inscrire: null, suivi: `aucune session de formation continue ${F} à ces dates : à rattacher à la main` };
  if (cibles.length > 1) return { inscrire: null, suivi: `plusieurs sessions de formation continue ${F} à ces dates : à rattacher à la main` };
  const occ = p.occupants(cibles[0]);
  if (occ.some(o => o.apprenant_id === p.apprenantId)) return { inscrire: null, suivi: `déjà inscrit dans « ${cibles[0].nom} »` };
  const inscrits = occ.filter(o => o.liste_attente !== true).length;
  if (inscrits >= PLACES_SESSION_FC) return { inscrire: null, suivi: `session « ${cibles[0].nom} » complète (${inscrits}/${PLACES_SESSION_FC}) : non inscrit, à traiter` };
  return { inscrire: cibles[0], suivi: `inscrit dans « ${cibles[0].nom} »` };
}
