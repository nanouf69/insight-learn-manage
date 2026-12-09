const SANS_EXAMEN_THEORIQUE = new Set([
  'pratique-vtc', 'pratique-taxi', 'continue-vtc', 'continue-taxi',
  'repassage-pratique', 'passage-pratique', 'demande-carte-vtc-equivalence',
]);

export function proposeExamenTheorique(...formations: Array<string | null | undefined>): boolean {
  const choix = formations.flatMap(value => (value ?? '').split(' + '))
    .map(value => value.trim().toLowerCase()).filter(Boolean);
  return choix.some(value => !SANS_EXAMEN_THEORIQUE.has(value));
}

/** Omettre le champ masqué conserve la date historique à la modification. */
export function champDateExamenTheorique(date: string | null | undefined, ...formations: Array<string | null | undefined>): { date_examen_theorique?: string | null } {
  return proposeExamenTheorique(...formations)
    ? { date_examen_theorique: date || null }
    : {};
}