/**
 * Affichage seul des dates enregistrées dans le dossier apprenant.
 * Aucune valeur n'est inventée : une date absente ou illisible reste signalée.
 */

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-05" -> "05/12/2026" ; toute autre valeur renvoie null. */
export function dateJourFr(value: string | null | undefined): string | null {
  const iso = String(value ?? "").slice(0, 10);
  if (!ISO.test(iso)) return null;
  const [annee, mois, jour] = iso.split("-");
  return `${jour}/${mois}/${annee}`;
}

export interface ReservationPratiqueLite {
  apprenant_id: string;
  date_choisie: string | null;
}

/** Dates d'entraînement pratique réellement choisies par l'apprenant, triées et sans doublon. */
export function datesEntrainementPratique(
  reservations: readonly ReservationPratiqueLite[],
  apprenantId: string,
): string[] {
  const dates = new Set<string>();
  for (const reservation of reservations) {
    if (reservation.apprenant_id !== apprenantId) continue;
    const iso = String(reservation.date_choisie ?? "").slice(0, 10);
    if (ISO.test(iso)) dates.add(iso);
  }
  return [...dates].sort();
}

/** Regroupe les dates choisies par apprenant, en une seule passe sur les réservations. */
export function indexerDatesEntrainement(
  reservations: readonly ReservationPratiqueLite[],
): Map<string, string[]> {
  const parApprenant = new Map<string, Set<string>>();
  for (const reservation of reservations) {
    const iso = String(reservation.date_choisie ?? "").slice(0, 10);
    if (!ISO.test(iso)) continue;
    const dates = parApprenant.get(reservation.apprenant_id) ?? new Set<string>();
    dates.add(iso);
    parApprenant.set(reservation.apprenant_id, dates);
  }
  return new Map([...parApprenant].map(([id, dates]) => [id, [...dates].sort()]));
}

/** "05/12/2026" · "05/12/2026 · 12/12/2026" · "non réservée" quand aucune date n'est enregistrée. */
export function libelleEntrainementPratique(dates: readonly string[]): string {
  const libelles = dates.map(dateJourFr).filter((libelle): libelle is string => !!libelle);
  return libelles.length ? libelles.join(" · ") : "non réservée";
}

/** "du 02/11/2026 au 15/11/2026" ; une seule borne suffit ; "non renseignée" si aucune n'est lisible. */
export function libellePeriodeFormation(
  dateDebut: string | null | undefined,
  dateFin: string | null | undefined,
): string {
  const debut = dateJourFr(dateDebut);
  const fin = dateJourFr(dateFin);
  if (debut && fin) return debut === fin ? debut : `du ${debut} au ${fin}`;
  if (debut) return `à partir du ${debut}`;
  if (fin) return `jusqu'au ${fin}`;
  return "non renseignée";
}
