/**
 * Lecture du résultat d'un envoi de mail par le serveur.
 * Un mail identique déjà parti au même destinataire depuis moins de 24 h n'est PAS renvoyé :
 * le serveur répond « réussi » mais « ignoré ». L'écran ne doit jamais l'annoncer comme envoyé.
 */
export type ResultatEnvoiMail = "envoye" | "doublon" | "echec";

export function resultatEnvoiMail(
  data: { success?: boolean; skipped?: boolean } | null | undefined,
  error?: unknown,
): ResultatEnvoiMail {
  if (error || !data || data.success !== true) return "echec";
  return data.skipped ? "doublon" : "envoye";
}

/** Phrase de bilan : seuls les mails réellement partis sont annoncés comme envoyés. */
export function bilanEnvoiMails(envoyes: number, doublons: number, echecs: number): string {
  const parties = [`${envoyes} envoyé(s)`];
  if (doublons > 0) parties.push(`${doublons} non renvoyé(s) car déjà envoyé(s) depuis moins de 24 h`);
  if (echecs > 0) parties.push(`${echecs} échec(s)`);
  return `${parties.join(", ")}.`;
}
