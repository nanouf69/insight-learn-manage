/** Dependency-free dossier date/duration rules shared by the attestation circuit and the app. */
export interface ApprenantAtt {
  id: string; nom: string | null; prenom: string | null; email: string | null; type_apprenant: string | null;
  formation_choisie: string | null; modules_autorises: number[] | null; date_debut_formation: string | null;
  heures_totales: number | null; emails_bloques: boolean | null;
  date_debut_cours_en_ligne?: string | null; heures_elearning?: number | null;
  date_fin_cours_en_ligne?: string | null; date_fin_formation?: string | null;
}

/** Champs du dossier uniquement : début de formation, sinon début d'accès e-learning ; durée totale, sinon durée e-learning. */
export const debutFormation = (a: ApprenantAtt, elearning: boolean) => a.date_debut_formation || (elearning ? a.date_debut_cours_en_ligne ?? null : null);
export const finFormationCrm = (a: ApprenantAtt, elearning: boolean) =>
  elearning ? a.date_fin_cours_en_ligne || a.date_fin_formation || null : a.date_fin_formation || null;
export const dureeFormation = (a: ApprenantAtt, elearning: boolean) => {
  const t = Number(a.heures_totales); if (a.heures_totales != null && Number.isFinite(t) && t > 0) return t;
  const e = Number(a.heures_elearning); return elearning && a.heures_elearning != null && Number.isFinite(e) && e > 0 ? e : null;
};

