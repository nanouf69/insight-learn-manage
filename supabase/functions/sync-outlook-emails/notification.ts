/**
 * Mail d'inscription à clé stable : une clé = un seul mail, quels que soient double clic, nouvelle tentative ou
 * délai réseau. Résultat incertain : on réconcilie avec le journal des envois avant toute reprise.
 * Cœur sans dépendance (dépôt et transport injectés) pour être essayé avec un transport simulé.
 */
export type StatutNotification = "en_cours" | "envoye" | "echec" | "inconnu";
export interface LigneNotification {
  cle: string; apprenant_id: string | null; nature: string; destinataire: string; sujet: string;
  statut: StatutNotification; tentatives: number; erreur: string | null; cree_le: string; maj_le: string;
}
export interface DepotNotifications {
  /** Insère la réservation ; null si la clé existe déjà (unicité garantie par la base). */
  reserver(l: Pick<LigneNotification, "cle" | "apprenant_id" | "nature" | "destinataire" | "sujet">): Promise<LigneNotification | null>;
  lire(cle: string): Promise<LigneNotification | null>;
  /** Bascule conditionnelle : n'aboutit que si statut et nombre de tentatives sont ceux attendus. */
  basculer(cle: string, attendu: { statut: StatutNotification; tentatives: number }, vers: Partial<LigneNotification>): Promise<boolean>;
  /** Journal des envois (accusés) pour ce destinataire et cet objet depuis la réservation. */
  traceEnvoi(destinataire: string, sujet: string, depuisIso: string): Promise<"envoye" | "echec" | "aucune">;
}
export type ResultatNotification =
  | { statut: "envoye" | "deja_envoye"; accuseId?: string | null }
  | { statut: "echec" | "inconnu" | "en_cours"; erreur: string };

/** Délai pendant lequel un envoi « en cours » est considéré comme encore actif. */
export const DELAI_EN_COURS_MS = 2 * 60 * 1000;
const INCERTAIN = /timeout|timed out|network|aborted|fetch failed|connection|socket|ECONN|sending request/i;
export const cleValide = (c: unknown): c is string => typeof c === "string" && /^[a-z][a-z0-9_-]{1,40}:[0-9a-f-]{36}$/.test(c);

export async function envoyerAvecCle(
  p: { cle: string; apprenantId: string | null; destinataire: string; sujet: string; reprise?: boolean },
  depot: DepotNotifications,
  envoyer: () => Promise<string | null>,
  maintenant: () => number = Date.now,
): Promise<ResultatNotification> {
  const nature = p.cle.split(":")[0];
  let ligne = await depot.reserver({ cle: p.cle, apprenant_id: p.apprenantId, nature, destinataire: p.destinataire, sujet: p.sujet });
  if (!ligne) {
    const existante = await depot.lire(p.cle);
    if (!existante) return { statut: "inconnu", erreur: "Journal des mails illisible : aucun envoi tenté." };
    if (existante.statut === "envoye") return { statut: "deja_envoye" };
    let statut = existante.statut;
    if (statut === "en_cours" || statut === "inconnu") {
      // Réconciliation avant toute reprise : le mail est-il déjà parti ?
      const trace = await depot.traceEnvoi(existante.destinataire, existante.sujet, existante.cree_le);
      if (trace === "envoye") {
        await depot.basculer(p.cle, { statut, tentatives: existante.tentatives }, { statut: "envoye", erreur: null });
        return { statut: "deja_envoye" };
      }
      if (statut === "en_cours" && maintenant() - Date.parse(existante.maj_le) < DELAI_EN_COURS_MS)
        return { statut: "en_cours", erreur: "Un envoi de ce mail est déjà en cours." };
      if (trace === "echec") statut = "echec";
      else if (!p.reprise) {
        if (existante.statut === "en_cours") await depot.basculer(p.cle, { statut: "en_cours", tentatives: existante.tentatives }, { statut: "inconnu", erreur: "Envoi interrompu : résultat inconnu." });
        return { statut: "inconnu", erreur: "Résultat du premier envoi inconnu et aucune trace dans le journal des envois : reprise à confirmer." };
      }
    }
    // Échec confirmé, ou reprise explicitement demandée après réconciliation sans trace.
    const pris = await depot.basculer(p.cle, { statut: existante.statut, tentatives: existante.tentatives },
      { statut: "en_cours", tentatives: existante.tentatives + 1, destinataire: p.destinataire, sujet: p.sujet, erreur: null });
    if (!pris) return { statut: "en_cours", erreur: "Un envoi de ce mail est déjà en cours." };
    ligne = { ...existante, statut: "en_cours", tentatives: existante.tentatives + 1 };
  }
  const attendu = { statut: "en_cours" as const, tentatives: ligne.tentatives };
  try {
    const accuseId = await envoyer();
    await depot.basculer(p.cle, attendu, { statut: "envoye", erreur: null, email_accuse_id: accuseId } as Partial<LigneNotification>);
    return { statut: "envoye", accuseId };
  } catch (e) {
    const erreur = e instanceof Error ? e.message : String(e);
    const statut = INCERTAIN.test(erreur) ? "inconnu" : "echec";
    await depot.basculer(p.cle, attendu, { statut, erreur: erreur.slice(0, 500) }).catch(() => false);
    return { statut, erreur };
  }
}
