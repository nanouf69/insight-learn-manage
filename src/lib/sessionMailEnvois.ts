export interface MailSessionEnvoye {
  apprenant_id: string | null;
  subject: string | null;
  sent_at: string | null;
}

/** Only dated sent-mail evidence for this dossier and this action; never infer from document creation. */
export function dernierEnvoiSession(
  mails: MailSessionEnvoye[], apprenantId: string, correspond: (subject: string) => boolean,
): string | null {
  let dernier: string | null = null;
  for (const mail of mails) {
    if (mail.apprenant_id !== apprenantId || !mail.sent_at || !Number.isFinite(Date.parse(mail.sent_at))) continue;
    if (!correspond(mail.subject ?? '')) continue;
    if (!dernier || Date.parse(mail.sent_at) > Date.parse(dernier)) dernier = mail.sent_at;
  }
  return dernier;
}