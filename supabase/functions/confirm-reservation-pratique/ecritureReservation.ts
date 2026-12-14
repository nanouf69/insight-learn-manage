/** An active booking must never be overwritten by a repeated first confirmation. */
export function choisirEcritureReservation(existing: { liberee_le: string | null } | null, modification: boolean): 'inserer' | 'modifier' | 'reprendre' {
  if (!existing) return 'inserer';
  if (existing.liberee_le) return 'reprendre';
  if (modification) return 'modifier';
  throw new Error('Une réservation est déjà active. Rechargez pour modifier votre choix.');
}
