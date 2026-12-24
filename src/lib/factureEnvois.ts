/** Dates d'envoi des factures, lues dans l'historique des mails envoyés (objet « Votre facture <numéro> - … »). */
export interface MailFactureEnvoye { subject: string | null; sent_at: string | null }

const NUMERO = /^Votre facture\s+(\S+)\s+-\s/i;

/** Dernier envoi enregistré par numéro de facture. Un mail sans date ou sans numéro lisible est ignoré. */
export function derniersEnvoisFactures(mails: MailFactureEnvoye[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of mails) {
    const numero = String(m.subject ?? "").match(NUMERO)?.[1];
    if (!numero || !m.sent_at || Number.isNaN(Date.parse(m.sent_at))) continue;
    if (!out[numero] || Date.parse(m.sent_at) > Date.parse(out[numero])) out[numero] = m.sent_at;
  }
  return out;
}

/** « 24/12/2026 à 17:08 », heure de Paris. */
export function dateHeureEnvoi(iso: string): string {
  const d = new Date(iso);
  const jour = d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric" });
  const heure = d.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });
  return `${jour} à ${heure}`;
}
