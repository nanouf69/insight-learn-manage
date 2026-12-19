/**
 * Création d'une fiche depuis le CRM : l'inscription et ses suites (session, mails) sont séparées.
 * - Clé stable d'inscription = identifiant de la fiche, choisi avant l'envoi : une nouvelle tentative
 *   (double clic, délai réseau, réouverture) retrouve la même fiche au lieu d'en créer une seconde.
 * - Clé stable de mail = « nature:identifiant de la fiche » : le serveur n'envoie qu'une fois.
 * Aucune suite ne peut transformer une inscription enregistrée en erreur.
 */
import { supabase } from "@/integrations/supabase/client";

export type StatutMail = "envoye" | "deja_envoye" | "echec" | "inconnu" | "en_cours";
export type NatureMail = "bienvenue" | "preinfo";
export interface ResultatMail { nature: NatureMail; statut: StatutMail; erreur?: string }
export interface MailPrepare { subject: string; body: string }
export interface FicheMail { id: string; prenom: string; nom: string; email: string | null; type_apprenant?: string | null; formation_choisie?: string | null; date_debut_formation?: string | null }

export const nouvelleCleInscription = () => crypto.randomUUID();
export const cleMail = (nature: NatureMail, apprenantId: string) => `${nature}:${apprenantId}`;

/** Insère la fiche sous la clé donnée ; si la clé existe déjà (tentative précédente aboutie), la retrouve. */
export async function creerApprenantIdempotent<T extends Record<string, unknown>>(formData: T, cle: string): Promise<{ apprenant: any; reprise: boolean }> {
  let erreur: any = null;
  try {
    const { data, error } = await supabase.from("apprenants").insert({ ...formData, id: cle } as never).select().single();
    if (!error && data) return { apprenant: data, reprise: false };
    erreur = error;
  } catch (e) { erreur = e; }
  // Résultat refusé ou incertain : la fiche de CETTE clé est-elle enregistrée ?
  let relue: any = null, relectureErreur: any = null;
  try {
    const r = await supabase.from("apprenants").select("*").eq("id", cle).maybeSingle();
    relue = r.data; relectureErreur = r.error;
  } catch (e) { relectureErreur = e; }
  if (relue) return { apprenant: relue, reprise: true };
  if (relectureErreur && erreur?.code !== "23505") {
    const e: any = new Error("Résultat de l'enregistrement inconnu (connexion interrompue). Cliquez de nouveau sur le bouton : aucune seconde fiche ne sera créée.");
    e.incertain = true; throw e;
  }
  throw erreur ?? new Error("Erreur lors de l'ajout de l'apprenant");
}

const LIBELLES_FORMATION: Record<string, string> = {
  'vtc': 'VTC', 'vtc-e': 'VTC (E-learning)', 'vtc-e-presentiel': 'VTC (E-learning + Présentiel)',
  'taxi': 'TAXI', 'taxi-e': 'TAXI (E-learning)', 'taxi-e-presentiel': 'TAXI (E-learning + Présentiel)',
  'ta': 'Passerelle TA (VTC→TAXI)', 'ta-e': 'Passerelle TA (E-learning)', 'ta-e-presentiel': 'Passerelle TA (E-learning + Présentiel)',
  'va': 'Passerelle VA (TAXI→VTC)', 'va-e': 'Passerelle VA (E-learning)', 'va-e-presentiel': 'Passerelle VA (E-learning + Présentiel)',
};
const ONBOARDING_URL = "https://insight-learn-manage.lovable.app/bienvenue";
const typePrincipal = (f: FicheMail) => (f.type_apprenant ?? "").split(" + ")[0];

/** Texte du mail de bienvenue, inchangé. */
export function mailBienvenue(f: FicheMail): MailPrepare {
  const type = typePrincipal(f);
  const formationLabel = LIBELLES_FORMATION[type] || type.toUpperCase();
  return {
    subject: `Bienvenue chez Ftransport - ${f.prenom} ${f.nom}`,
    body: `<p>Bonjour ${f.prenom} ${f.nom},</p>
<p>Nous avons le plaisir de vous confirmer votre inscription à la formation <strong>${formationLabel}</strong>.</p>
<p>🚨 <strong style="color: #dc2626;">IMPORTANT : Afin de valider définitivement votre inscription à l'examen, merci de cliquer sur le lien ci-dessous et de suivre les étapes. Sans cela, vous ne serez pas inscrit à l'examen.</strong></p>
<p>👉 <strong><a href="${ONBOARDING_URL}">CLIQUEZ ICI POUR COMPLÉTER VOTRE DOSSIER D'INSCRIPTION</a></strong></p>
<p>⚠️ <strong>Ce dossier est OBLIGATOIRE. Sans celui-ci complété, vous ne pourrez pas effectuer votre formation.</strong></p>
<p>Pour toute question :<br>📞 04 28 29 60 91<br>📧 contact@ftransport.fr</p>
<p>Cordialement,<br><strong>L'équipe Ftransport</strong><br>86 Route de Genas, 69003 Lyon</p>`,
  };
}

/** Type de pré-information de la fiche (vtc, taxi, ta, va) ; null sinon. */
export function typePreInfo(f: FicheMail): string | null {
  const base = typePrincipal(f).replace(/-e$/, '').replace(/-e-presentiel$/, '');
  return ['vtc', 'taxi', 'ta', 'va'].includes(base) ? base : null;
}

/** Mail de pré-information depuis le modèle enregistré ; null si le modèle n'existe pas. */
export async function mailPreInfo(f: FicheMail): Promise<MailPrepare | null> {
  const type = typePreInfo(f);
  if (!type) return null;
  const { data: tpl, error } = await supabase.from('email_templates').select('subject_template, body_template').eq('id', `pre-information-${type}-sans-date`).maybeSingle();
  if (error) throw new Error(`Modèle de pré-information illisible : ${error.message}`);
  if (!tpl) return null;
  const vars: Record<string, string> = {
    '{{prenom}}': f.prenom, '{{nom}}': f.nom, '{{email}}': f.email ?? '', '{{apprenant_id}}': f.id,
    '{{formation}}': f.formation_choisie || '', '{{date_debut}}': f.date_debut_formation || '',
  };
  let subject = tpl.subject_template, body = tpl.body_template;
  for (const [k, v] of Object.entries(vars)) { subject = subject.split(k).join(v); body = body.split(k).join(v); }
  return { subject, body };
}

/** Envoi à clé stable. Ne lève jamais : le statut dit ce qui s'est passé. */
export async function envoyerMailInscription(p: { nature: NatureMail; fiche: FicheMail; mail: MailPrepare; reprise?: boolean }): Promise<ResultatMail> {
  const { nature } = p;
  if (!p.fiche.email) return { nature, statut: "echec", erreur: "Aucune adresse e-mail sur la fiche." };
  try {
    const { data, error } = await supabase.functions.invoke('sync-outlook-emails', {
      body: { action: 'send', apprenantId: p.fiche.id, userEmail: 'contact@ftransport.fr', to: p.fiche.email, subject: p.mail.subject, body: p.mail.body,
        cleNotification: cleMail(nature, p.fiche.id), reprise: p.reprise === true },
    });
    if (error) {
      const statutHttp = (error as any)?.context?.status;
      // Réponse du serveur avant tout envoi (droits, demande refusée) = échec confirmé ; sinon résultat inconnu.
      const confirme = typeof statutHttp === "number" && statutHttp >= 400 && statutHttp < 500;
      return { nature, statut: confirme ? "echec" : "inconnu", erreur: error.message || "Appel de l'envoi impossible" };
    }
    const statut = (data as any)?.statut as StatutMail | undefined;
    if ((data as any)?.success === true) return { nature, statut: (data as any)?.skipped || statut === "deja_envoye" ? "deja_envoye" : "envoye" };
    if (statut === "inconnu" || statut === "en_cours") return { nature, statut, erreur: (data as any)?.error ?? undefined };
    return { nature, statut: "echec", erreur: (data as any)?.error || "Le service d'envoi a refusé le mail." };
  } catch (e: any) {
    return { nature, statut: "inconnu", erreur: e?.message ?? String(e) };
  }
}

const NOM_MAIL: Record<NatureMail, string> = { bienvenue: "Bienvenue", preinfo: "Pré-information" };
const mailParti = (s: StatutMail) => s === "envoye" || s === "deja_envoye";

/** Phrase explicite sur les mails, et liste de ceux à reprendre. */
export function bilanMails(resultats: ResultatMail[], aUneAdresse: boolean): { texte: string; aReprendre: ResultatMail[] } {
  if (!aUneAdresse) return { texte: "Aucun mail envoyé : pas d'adresse e-mail sur la fiche.", aReprendre: [] };
  if (resultats.length === 0) return { texte: "", aReprendre: [] };
  const partis = resultats.filter(r => mailParti(r.statut)), aReprendre = resultats.filter(r => !mailParti(r.statut));
  const morceaux: string[] = [];
  if (partis.length) morceaux.push(`Mails envoyés : ${partis.map(r => NOM_MAIL[r.nature] + (r.statut === "deja_envoye" ? " (déjà envoyé)" : "")).join(" + ")} ✉️`);
  for (const r of aReprendre) morceaux.push(
    r.statut === "echec" ? `Mail ${NOM_MAIL[r.nature]} NON envoyé (échec confirmé${r.erreur ? ` : ${r.erreur}` : ""})`
    : r.statut === "en_cours" ? `Mail ${NOM_MAIL[r.nature]} : envoi encore en cours`
    : `Mail ${NOM_MAIL[r.nature]} : résultat inconnu, à vérifier avant tout renvoi`);
  return { texte: morceaux.join(" — "), aReprendre };
}

/**
 * Reprise ciblée d'un mail : le serveur vérifie d'abord son journal (mail déjà parti = rien n'est renvoyé).
 * Un résultat resté inconnu n'est renvoyé qu'après confirmation explicite.
 */
export async function reprendreMailInscription(nature: NatureMail, fiche: FicheMail, confirmer: (question: string) => boolean): Promise<ResultatMail> {
  const mail = nature === "bienvenue" ? mailBienvenue(fiche) : await mailPreInfo(fiche).catch(() => null);
  if (!mail) return { nature, statut: "echec", erreur: "Modèle du mail introuvable." };
  const premier = await envoyerMailInscription({ nature, fiche, mail });
  if (premier.statut !== "inconnu") return premier;
  if (!confirmer(`Le premier envoi du mail « ${NOM_MAIL[nature]} » à ${fiche.email} n'a laissé aucune trace : il est possible qu'il soit parti quand même.\n\nL'envoyer maintenant ?`)) return premier;
  return envoyerMailInscription({ nature, fiche, mail, reprise: true });
}
