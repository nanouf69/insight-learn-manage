// Enregistrement d'une journée du planning : on n'écrit que ce que l'admin a réellement changé.
// Un candidat déjà affiché n'est jamais retiré parce qu'il n'a pas été « re-sélectionné ».
export type SlotJour = { apprenant_id: string; nom: string; prenom: string; heure: string };

export type PlanJour = {
  /** Candidats ajoutés ou dont l'heure a été modifiée dans la fenêtre. */
  aEcrire: SlotJour[];
  /** Candidats retirés explicitement (corbeille). */
  aRetirer: string[];
};

const hhmm = (h: string) => (h || "").slice(0, 5);

export function planEnregistrementJour(initial: SlotJour[], final: SlotJour[]): PlanJour {
  const avant = new Map(initial.filter((s) => s.apprenant_id).map((s) => [s.apprenant_id, hhmm(s.heure)]));
  const vus = new Set<string>();
  const aEcrire: SlotJour[] = [];
  for (const s of final) {
    if (!s.apprenant_id || !s.heure || vus.has(s.apprenant_id)) continue;
    vus.add(s.apprenant_id);
    if (avant.get(s.apprenant_id) !== hhmm(s.heure)) aEcrire.push(s);
  }
  const aRetirer = [...avant.keys()].filter((id) => !vus.has(id));
  return { aEcrire, aRetirer };
}
