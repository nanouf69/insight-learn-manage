/** Filtre d'affichage uniquement : une inscription multiple reste dans chaque type choisi. */
export function typesFormationExamen(type?: string | null): string[] {
  return (type ?? '').split('+').map(value => value.trim().toLowerCase()).filter(Boolean);
}

export function correspondTypeFormationExamen(type: string | null | undefined, filtre: string): boolean {
  if (filtre === 'all') return true;
  const types = typesFormationExamen(type);
  return filtre === 'none' ? types.length === 0 : types.includes(filtre.toLowerCase());
}