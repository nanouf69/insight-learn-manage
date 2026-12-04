import { normaliser, rapprocher } from "@/lib/cmaPlanningImport";

export interface ReservationLite { apprenant_id: string; date_choisie: string | null }
export interface AttenteLite { id?: string; ligne_id?: string; apprenant_id?: string; revision?: number; date_examen: string; heure: string | null; candidats_ids: string[] | null; statut_rapprochement: string | null; prenom_pdf?: string | null; nom_pdf?: string | null; filiere?: string | null }
export type CategorieAnomalie = "absent" | "anterieur" | "a_rapprocher";
export interface Anomalie {
  id: string; prenom: string; nom: string; dateEntrainement: string; dateExamen: string | null;
  categorie: CategorieAnomalie;
  /** Lignes candidates ou de nom/prénom exacts : présence au PDF, jamais preuve de rattachement. */
  aRapprocher: { date: string; heure: string; statut: string; nbCandidats: number; source: AttenteLite }[];
}
const jour = (d: unknown) => String(d ?? "").slice(0, 10);
const valide = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

/** L'entraînement pratique précède toujours l'examen : signale l'absence d'examen, un examen antérieur,
 * ou un examen présent au PDF CMA mais en attente de rapprochement (identité non certaine). */
export function anomaliesEntrainementExamen(
  reservations: ReservationLite[],
  apprenants: Array<{ id: string; prenom: string | null; nom: string | null; date_examen_pratique: string | null }>,
  cma: Array<{ apprenant_id: string; date_examen: string }>,
  attente: AttenteLite[] = [],
): Anomalie[] {
  const out: Anomalie[] = [];
  for (const a of apprenants) {
    const entr = reservations.filter((r) => r.apprenant_id === a.id && r.date_choisie).map((r) => jour(r.date_choisie)).sort();
    if (!entr.length) continue;
    const exams = [a.date_examen_pratique, ...cma.filter((c) => c.apprenant_id === a.id).map((c) => c.date_examen)]
      .map(jour).filter(valide).sort();
    const premierEntr = entr[0];
    if (exams.some((d) => d >= premierEntr)) continue;
    const aRapprocher = attente
      .filter((t) => {
        const nomExact = !!normaliser(a.nom) && !!normaliser(a.prenom)
          && normaliser(t.nom_pdf) === normaliser(a.nom)
          && normaliser(t.prenom_pdf) === normaliser(a.prenom);
        const nomProche = !!t.nom_pdf && !!t.prenom_pdf && (t.filiere === "VTC" || t.filiere === "TAXI")
          && rapprocher({ nom: t.nom_pdf, prenom: t.prenom_pdf, date: t.date_examen,
            heure: t.heure ?? "", filiere: t.filiere, jury: null, numero: 0 }, [a]).candidats.some((c) => c.id === a.id);
        return ((t.candidats_ids ?? []).includes(a.id) || nomExact || nomProche)
          && valide(jour(t.date_examen)) && jour(t.date_examen) >= premierEntr;
      })
      .map((t) => ({ date: jour(t.date_examen), heure: t.heure ?? "", statut: t.statut_rapprochement ?? "", nbCandidats: (t.candidats_ids ?? []).length, source: t }))
      .sort((x, y) => x.date.localeCompare(y.date) || x.heure.localeCompare(y.heure));
    const dateExamen = exams.at(-1) ?? null;
    out.push({ id: a.id, prenom: a.prenom ?? "", nom: a.nom ?? "", dateEntrainement: premierEntr, dateExamen,
      categorie: aRapprocher.length ? "a_rapprocher" : dateExamen ? "anterieur" : "absent", aRapprocher });
  }
  return out.sort((x, y) => x.dateEntrainement.localeCompare(y.dateEntrainement) || x.nom.localeCompare(y.nom));
}
