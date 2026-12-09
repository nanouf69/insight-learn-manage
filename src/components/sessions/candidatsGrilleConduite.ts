export interface CandidatGrilleConduite {
  id: string;
  nom: string;
  prenom: string;
}

interface InscriptionGrille {
  session_id: string;
  apprenants: (CandidatGrilleConduite & { type_apprenant?: string | null; formation_choisie?: string | null; deleted_at?: string | null }) | null;
}

/** La session porte les dates communes ; aucune inscription n'est créée ici. */
export function candidatsGrilleConduite(inscriptions: InscriptionGrille[], sessionId: string, formation: "vtc" | "taxi", origine: CandidatGrilleConduite): CandidatGrilleConduite[] {
  const candidats = new Map<string, CandidatGrilleConduite>([[origine.id, origine]]);
  for (const inscription of inscriptions) {
    const a = inscription.apprenants;
    if (inscription.session_id !== sessionId || !a || a.deleted_at) continue;
    const label = `${a.type_apprenant || ""} ${a.formation_choisie || ""}`.toLowerCase();
    const parcours = /taxi|\bta\b|\bpa\b/.test(label) ? "taxi" : /vtc|\bva\b/.test(label) ? "vtc" : null;
    if (parcours !== formation) continue;
    candidats.set(a.id, { id: a.id, nom: a.nom, prenom: a.prenom });
  }
  return [...candidats.values()].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, "fr"));
}