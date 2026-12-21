// Réactivation d'un compte cours désactivé à la main (demande du 21/12/2026) : quand un administrateur
// renvoie les accès à un élève, son compte désactivé par « Désactiver le compte » est rouvert.
// Jamais rouvert : un compte fermé après l'envoi de l'attestation de fin de formation (règle du 12/11),
// ni un blocage d'origine inconnue. Aucune donnée élève n'est touchée ; l'ancienne désactivation est journalisée.

export interface DepsReactivation {
  /** true si la connexion est bloquée ; lève si le compte est illisible. */
  compteBloque(userId: string): Promise<boolean>;
  /** true si une fermeture après attestation est enregistrée ; lève si le journal est illisible. */
  fermeParAttestation(apprenantId: string): Promise<boolean>;
  /** Lève le blocage et confirme par relecture. */
  lever(userId: string): Promise<boolean>;
  journaliser(apprenantId: string, acteur: string | null, avant: { archive_at: string; archive_par: string | null }): Promise<boolean>;
  /** Retire la marque de désactivation de la fiche (après journalisation). */
  marquerActif(apprenantId: string): Promise<void>;
}

export interface DemandeReactivation {
  apprenantId: string; userId: string; acteur: string | null;
  archiveAt: string | null; archivePar: string | null; emailsBloques: boolean;
  /** true seulement pour un envoi individuel demandé depuis la fiche ; un envoi groupé ne rouvre jamais un compte désactivé. */
  autorise: boolean;
}

export type IssueReactivation =
  | { etat: "actif" }
  | { etat: "debloque" }
  | { etat: "refus"; code: string; http: number; message: string };

export async function reactiverSiDesactive(deps: DepsReactivation, d: DemandeReactivation): Promise<IssueReactivation> {
  let bloque: boolean;
  try { bloque = await deps.compteBloque(d.userId); }
  catch { return { etat: "refus", code: "compte_illisible", http: 502, message: "État du compte non vérifiable : aucun accès n'a été envoyé." }; }
  if (!bloque) return { etat: "actif" };
  let attestation: boolean;
  try { attestation = d.emailsBloques || await deps.fermeParAttestation(d.apprenantId); }
  catch { return { etat: "refus", code: "origine_illisible", http: 502, message: "Compte bloqué et origine du blocage non vérifiable : il n'est pas rouvert." }; }
  if (attestation) return { etat: "refus", code: "ferme_apres_attestation", http: 409, message: "Ce compte a été fermé après l'envoi de l'attestation de fin de formation : un renvoi d'accès ne le rouvre pas." };
  if (!d.archiveAt) return { etat: "refus", code: "blocage_inconnu", http: 409, message: "Compte bloqué sans désactivation enregistrée sur la fiche : il n'est pas rouvert automatiquement." };
  if (!d.autorise) return { etat: "refus", code: "compte_desactive", http: 409, message: "Compte désactivé : cet envoi ne le rouvre pas. Renvoyez les accès depuis la fiche de l'élève pour le réactiver." };
  if (!(await deps.lever(d.userId))) return { etat: "refus", code: "deblocage_non_confirme", http: 502, message: "Le compte n'a pas pu être réactivé : aucun accès n'a été envoyé." };
  // La marque de la fiche n'est retirée qu'une fois l'ancienne désactivation conservée dans le journal.
  if (await deps.journaliser(d.apprenantId, d.acteur, { archive_at: d.archiveAt, archive_par: d.archivePar })) {
    await deps.marquerActif(d.apprenantId);
  }
  return { etat: "debloque" };
}

export function depsReactivation(admin: any, origine = "resend-credentials"): DepsReactivation {
  const bloque = (u: any) => !!u?.banned_until && new Date(u.banned_until) > new Date();
  return {
    async compteBloque(userId) {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error || !data?.user) throw new Error("compte illisible");
      return bloque(data.user);
    },
    async fermeParAttestation(apprenantId) {
      const { count, error } = await admin.from("audit_journal").select("event_id", { count: "exact", head: true })
        .eq("apprenant_id", apprenantId).like("operation", "attestation_fin_formation.%");
      if (error) throw new Error(error.message);
      return (count ?? 0) > 0;
    },
    async lever(userId) {
      const { data, error } = await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
      return !error && !!data?.user && !bloque(data.user);
    },
    async journaliser(apprenantId, acteur, avant) {
      const { error } = await admin.from("audit_journal").insert({
        operation: "compte_cours.reactivation", cible_type: "apprenants", cible_id: apprenantId, apprenant_id: apprenantId,
        auteur: acteur, avant, apres: { compte_cours_archive_at: null }, origine,
      });
      return !error;
    },
    async marquerActif(apprenantId) {
      await admin.from("apprenants").update({ compte_cours_archive_at: null, compte_cours_archive_par: null }).eq("id", apprenantId);
    },
  };
}
