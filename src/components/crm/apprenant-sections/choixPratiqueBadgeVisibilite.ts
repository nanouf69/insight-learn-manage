/** Seul le résultat théorique enregistré « oui » masque l'absence de choix. */
export function afficherChoixPratiqueSansReponse(resultatTheorique: string | null | undefined): boolean {
  return String(resultatTheorique ?? "").toLowerCase() !== "oui";
}