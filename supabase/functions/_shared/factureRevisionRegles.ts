export const PRESTATIONS_FACTURE = [
  'Formation VTC', 'Formation VTC e-learning', 'Formation TAXI',
  'Formation TAXI e-learning', 'Formation TAXI passerelle',
  'Formation VTC passerelle', 'Formation continue TAXI',
  'Formation continue VTC', 'Formation mobilité TAXI',
] as const;

export function notificationFacture(avant: {numero: string}, apres: {numero: string; statut?: string | null}) {
  if (apres.statut === 'annulee') return {
    sujet: `Facture annulée — ${apres.numero}`,
    message: `La facture n° ${apres.numero} est annulée.`,
    annulation: true,
  };
  return {
    sujet: `Facture modifiée — ${apres.numero}`,
    message: `Veuillez trouver ci-joint la facture modifiée n° ${apres.numero}. Elle remplace l’ancienne facture n° ${avant.numero}.`,
    annulation: false,
  };
}

export function envoiFactureAutorise(statut: string) { return statut === 'a_envoyer'; }

/** True when a saved version differs from the previous one only by the recorded recipient address:
 *  the invoice itself is unchanged, so no "replaces the old invoice" mail must leave automatically. */
export function seulDestinataireChange(avant: unknown, apres: unknown): boolean {
  if (!avant || !apres || typeof avant !== 'object' || typeof apres !== 'object') return false;
  const a = avant as Record<string, unknown>, b = apres as Record<string, unknown>;
  const ignore = new Set(['client_email', 'updated_at']);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)].filter(k => !ignore.has(k)));
  for (const k of keys) if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) return false;
  return true;
}
