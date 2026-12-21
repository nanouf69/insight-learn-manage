// Changement d'adresse e-mail d'un élève : logique unique, pure (aucun import Deno),
// testée par src/test/changement-email-apprenant.test.ts.
// Règle : le compte de connexion existant (même UUID, mot de passe intact) et la fiche
// changent ensemble ou pas du tout. Aucune donnée pédagogique n'est lue ni écrite ici.
import { estEmailValide } from "./email-valide.ts";

export type FicheEmail = {
  id: string; email: string | null; auth_user_id: string | null; deleted_at: string | null;
  emails_bloques?: boolean | null; prenom?: string | null;
};
export type CompteEmail = { id: string; email: string | null };
export type StatutJournal = "en_cours" | "applique" | "inchange" | "refuse" | "annule" | "incoherent";
export type StatutNotif = "envoye" | "non_envoye" | "bloque" | "inconnu";

export interface DepsChangementEmail {
  lireFiche(id: string): Promise<FicheEmail | null>;
  /** null = compte introuvable ; une erreur de lecture doit lever. */
  lireCompte(uid: string): Promise<CompteEmail | null>;
  compteParEmail(email: string): Promise<{ id: string } | null>;
  /** Autres fiches actives portant cette adresse (comparaison insensible à la casse). */
  autresFiches(email: string, saufId: string): Promise<{ id: string; auth_user_id: string | null }[]>;
  /** Réserve l'opération (une seule en cours par fiche) ; null = une autre est en cours. */
  reserver(l: { apprenant_id: string; auth_user_id: string | null; ancienne_fiche: string | null; ancienne_connexion: string | null; nouvelle: string; origine: string; acteur: string | null }): Promise<string | null>;
  cloturer(id: string, v: { statut: StatutJournal; erreur?: string | null; notif_ancienne?: StatutNotif | null; notif_nouvelle?: StatutNotif | null }): Promise<void>;
  /** Change l'adresse du compte existant, sans le recréer ni toucher au mot de passe. Lève en cas de refus. */
  majCompte(uid: string, email: string): Promise<void>;
  /** Fiche + profil dans une seule transaction ; false = la fiche a changé entre-temps. */
  majBase(apprenantId: string, attendu: string | null, nouveau: string): Promise<boolean>;
  alerter(titre: string, message: string): Promise<void>;
  /** Envoi d'un avis ; renvoie false si l'envoi est bloqué (élève ne recevant plus de mails). */
  envoyer?(to: string, sujet: string, html: string): Promise<boolean>;
}

export type DemandeChangement = {
  apprenantId: string; email: unknown; origine: string; acteur: string | null;
  /** Parcours élève sans connexion : jamais de changement d'identifiant, toute autre fiche active bloque. */
  parcoursEleve?: boolean;
  /** L'adresse cible reçoit déjà un autre mail dans la foulée (renvoi des accès). */
  sansAvisNouvelle?: boolean;
};
export type ResultatChangement =
  | { ok: true; statut: "applique" | "inchange"; email: string; ancienne: string; ancienne_connexion: string | null; compte: boolean; avertissements: string[]; notif_ancienne: StatutNotif | null; notif_nouvelle: StatutNotif | null }
  | { ok: false; code: string; http: number; message: string };

export function normaliserEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const e = v.normalize("NFKC").trim().toLowerCase();
  if (!e || e.length > 254 || !estEmailValide(e) || /[^\x21-\x7e]/.test(e)) return null;
  return e;
}

export function masquerEmail(e: string): string {
  const [l, d] = e.split("@");
  return `${l.slice(0, 1)}${"•".repeat(Math.max(2, Math.min(6, l.length - 1)))}@${d ?? ""}`;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const CONTACT = "contact@ftransport.fr ou 04 28 29 60 91";

export function avisAncienneAdresse(prenom: string | null | undefined, nouvelle: string) {
  return {
    sujet: "Votre adresse de connexion FTRANSPORT a été modifiée",
    html: `<p>Bonjour ${esc(prenom || "")},</p><p>L'adresse e-mail utilisée pour vous connecter à votre espace de formation FTRANSPORT vient d'être remplacée par <strong>${esc(masquerEmail(nouvelle))}</strong>.</p><p>Votre mot de passe n'a pas changé et rien n'a été modifié dans votre dossier ni dans votre progression.</p><p>Si vous n'êtes pas à l'origine de cette demande, contactez immédiatement le centre : ${CONTACT}.</p>`,
  };
}
export function avisNouvelleAdresse(prenom: string | null | undefined, nouvelle: string) {
  return {
    sujet: "Votre nouvel identifiant de connexion FTRANSPORT",
    html: `<p>Bonjour ${esc(prenom || "")},</p><p>Votre identifiant de connexion à votre espace de formation FTRANSPORT est maintenant : <strong>${esc(nouvelle)}</strong>.</p><p>Votre mot de passe reste le même. Votre dossier, votre progression et vos résultats sont inchangés.</p><p>Si vous n'êtes pas à l'origine de cette demande, contactez le centre : ${CONTACT}.</p>`,
  };
}

const refus = (code: string, http: number, message: string): ResultatChangement => ({ ok: false, code, http, message });
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

export async function changerEmail(d: DepsChangementEmail, q: DemandeChangement): Promise<ResultatChangement> {
  const cible = normaliserEmail(q.email);
  if (!cible) return refus("email_invalide", 400, "Adresse e-mail invalide. Rien n'a été modifié.");

  let fiche: FicheEmail | null; let compte: CompteEmail | null = null;
  try {
    fiche = await d.lireFiche(q.apprenantId);
    if (!fiche) return refus("dossier_introuvable", 404, "Dossier introuvable.");
    if (fiche.deleted_at) return refus("dossier_corbeille", 409, "Ce dossier est dans la corbeille : son adresse ne peut pas être modifiée.");
    if (fiche.auth_user_id) {
      compte = await d.lireCompte(fiche.auth_user_id);
      if (!compte) return refus("compte_introuvable", 409, "Le compte de connexion lié à ce dossier est introuvable. Rien n'a été modifié : contrôle manuel nécessaire.");
    }
  } catch (e) {
    return refus("lecture_impossible", 500, `Lecture du dossier ou du compte impossible. Rien n'a été modifié. (${msg(e)})`);
  }
  const ancienne = String(fiche.email ?? "");
  const connexion = compte ? String(compte.email ?? "").trim().toLowerCase() : null;
  const base = { email: cible, ancienne, ancienne_connexion: connexion, compte: !!compte, avertissements: [] as string[], notif_ancienne: null as StatutNotif | null, notif_nouvelle: null as StatutNotif | null };
  const ficheAJour = fiche.email === cible;
  const compteAJour = !compte || connexion === cible;
  if (ficheAJour && compteAJour) return { ok: true, statut: "inchange", ...base };

  if (q.parcoursEleve && compte && !compteAJour) {
    return refus("compte_existant", 409, `Cette adresse sert d'identifiant de connexion : pour la modifier, contactez le centre (${CONTACT}).`);
  }

  // Unicité : compte de connexion d'abord, puis fiches du CRM.
  try {
    if (compte && !compteAJour) {
      const autre = await d.compteParEmail(cible);
      if (autre && autre.id !== compte.id) return refus("email_compte_existant", 409, "Cette adresse est déjà l'identifiant de connexion d'un autre compte. Rien n'a été modifié.");
    }
    const autres = await d.autresFiches(cible, fiche.id);
    if (q.parcoursEleve && autres.length > 0) {
      return refus("email_conflit", 409, `Cette adresse e-mail est déjà utilisée par un autre dossier. Gardez votre adresse actuelle ou contactez le centre (${CONTACT}).`);
    }
    if (compte && autres.some((a) => a.auth_user_id && a.auth_user_id !== compte!.id)) {
      return refus("email_autre_dossier", 409, "Cette adresse est déjà celle d'un autre dossier qui possède son propre compte. Rien n'a été modifié.");
    }
    if (autres.length > 0) base.avertissements.push(`${autres.length} autre(s) dossier(s) du CRM portent déjà cette adresse (réinscription ou doublon à contrôler).`);
  } catch (e) {
    return refus("verification_impossible", 500, `Vérification de l'unicité impossible. Rien n'a été modifié. (${msg(e)})`);
  }

  let journal: string | null;
  try {
    journal = await d.reserver({ apprenant_id: fiche.id, auth_user_id: compte?.id ?? null, ancienne_fiche: fiche.email, ancienne_connexion: connexion, nouvelle: cible, origine: q.origine, acteur: q.acteur });
  } catch (e) {
    return refus("journal_impossible", 500, `Journal indisponible. Rien n'a été modifié. (${msg(e)})`);
  }
  if (!journal) return refus("operation_en_cours", 409, "Une modification de l'adresse de ce dossier est déjà en cours. Rien n'a été modifié : réessayez dans deux minutes.");
  const clore = async (v: Parameters<DepsChangementEmail["cloturer"]>[1]) => { try { await d.cloturer(journal!, v); } catch (_) { /* le journal ne change pas le résultat */ } };

  // 1. Compte de connexion (même UUID, mot de passe intact).
  let compteModifie = false;
  if (compte && !compteAJour) {
    try { await d.majCompte(compte.id, cible); compteModifie = true; } catch (e) {
      await clore({ statut: "refuse", erreur: msg(e) });
      const pris = /already|exists|registered|duplicate/i.test(msg(e));
      return refus(pris ? "email_compte_existant" : "compte_refus", pris ? 409 : 502,
        pris ? "Cette adresse est déjà l'identifiant de connexion d'un autre compte. Rien n'a été modifié."
          : `Le compte de connexion a refusé la nouvelle adresse. Rien n'a été modifié. (${msg(e)})`);
    }
  }

  // 2. Fiche + profil, en une transaction. Échec = le compte est remis à son adresse d'avant.
  let erreurBase: string | null = null; let perdu = false;
  if (!ficheAJour) {
    try { perdu = !(await d.majBase(fiche.id, fiche.email, cible)); } catch (e) { erreurBase = msg(e); }
  }
  if (erreurBase || perdu) {
    if (compteModifie) {
      try { await d.majCompte(compte!.id, connexion!); } catch (e) {
        await clore({ statut: "incoherent", erreur: `fiche: ${erreurBase ?? "modifiée entre-temps"} ; retour du compte: ${msg(e)}` });
        try { await d.alerter("Adresse de connexion à contrôler", `Dossier ${fiche.id} : le compte utilise ${cible} mais la fiche n'a pas pu être mise à jour, et le retour en arrière a échoué.`); } catch (_) { /* déjà signalé dans la réponse */ }
        return refus("etat_incoherent", 500, `ATTENTION : le compte de connexion utilise maintenant ${cible}, mais la fiche n'a pas pu être mise à jour et le retour en arrière a échoué. Contrôle manuel nécessaire.`);
      }
    }
    await clore({ statut: "annule", erreur: erreurBase ?? "fiche modifiée entre-temps" });
    return perdu
      ? refus("email_concurrent", 409, "Le dossier a été modifié pendant l'opération. Rien n'a été changé : rechargez la fiche et réessayez.")
      : refus("base_refus", 500, `La fiche n'a pas pu être mise à jour ; le compte de connexion a été remis à son adresse d'avant. Rien n'a été modifié. (${erreurBase})`);
  }

  // 3. Relecture : l'identifiant affiché est celui qui sert à la connexion.
  try {
    const f2 = await d.lireFiche(fiche.id);
    const c2 = compte ? await d.lireCompte(compte.id) : null;
    if (f2?.email !== cible || (compte && String(c2?.email ?? "").trim().toLowerCase() !== cible)) throw new Error("relecture différente");
  } catch (e) {
    await clore({ statut: "incoherent", erreur: msg(e) });
    try { await d.alerter("Adresse de connexion à contrôler", `Dossier ${fiche.id} : la relecture après changement vers ${cible} n'a pas confirmé l'enregistrement.`); } catch (_) { /* idem */ }
    return refus("relecture_impossible", 500, "Le changement n'a pas pu être confirmé à la relecture. Contrôle manuel nécessaire avant toute nouvelle tentative.");
  }

  // 4. Avis de sécurité : une seule tentative chacun, jamais rejoués.
  if (compteModifie && d.envoyer) {
    const avis = async (to: string, m: { sujet: string; html: string }): Promise<StatutNotif> => {
      if (fiche!.emails_bloques) return "bloque";
      if (!normaliserEmail(to) || /\.invalid$/.test(to)) return "non_envoye";
      try { return (await d.envoyer!(to, m.sujet, m.html)) ? "envoye" : "bloque"; } catch (_) { return "inconnu"; }
    };
    if (connexion && connexion !== cible) base.notif_ancienne = await avis(connexion, avisAncienneAdresse(fiche.prenom, cible));
    base.notif_nouvelle = q.sansAvisNouvelle ? "non_envoye" : await avis(cible, avisNouvelleAdresse(fiche.prenom, cible));
  }
  await clore({ statut: "applique", notif_ancienne: base.notif_ancienne, notif_nouvelle: base.notif_nouvelle });
  return { ok: true, statut: "applique", ...base };
}
