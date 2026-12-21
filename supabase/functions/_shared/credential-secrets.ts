// Règles d'accès des apprenants (étape 1 — 24/09/2026) :
// - aucun mot de passe permanent n'est envoyé par e-mail ;
// - aucun secret (mot de passe, lien personnel) n'est conservé dans
//   l'historique des e-mails : il est remplacé par un marqueur ;
// - le CRM n'enregistre jamais le mot de passe plateforme.

export const SECRET_MASK = "[secret masqué]";
export const HISTORY_ACCESS_NOTE = "Identifiants d'accès envoyés – secret masqué";

/** Mot de passe aléatoire long, jamais communiqué : l'élève définit le sien via le lien. */
export function generateUnsharedPassword(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Entier uniforme dans [0, n) via tirage cryptographique sans biais (rejet). */
function randomIndex(n: number): number {
  const max = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < max) return buf[0] % n;
  }
}

/**
 * Mot de passe temporaire facile à saisir : 4 mots minuscules sans accents
 * tirés au hasard (liste de 2 048) + 2 chiffres, séparés par des tirets.
 * Environ 50 bits d'entropie. Jamais stocké.
 */
export function generateEasyPassphrase(words: readonly string[]): string {
  if (words.length < 2048) throw new Error("Liste de mots insuffisante");
  const parts: string[] = [];
  for (let i = 0; i < 4; i++) parts.push(words[randomIndex(words.length)]);
  parts.push(String(randomIndex(100)).padStart(2, "0"));
  return parts.join("-");
}

import { DUREE_LIEN_MOT_DE_PASSE_MINUTES, PAGE_MOT_DE_PASSE, creerLien, depotLiens } from "./lienMotDePasse.ts";
/** Durée unique du lien « Définir mon mot de passe » (48 h, appliquée par lienMotDePasse.ts) : sert aussi au texte du mail. */
export { DUREE_LIEN_MOT_DE_PASSE_MINUTES };

/** Texte lisible calculé depuis la durée unique (jamais écrit à la main). */
export function dureeLienLisible(minutes: number = DUREE_LIEN_MOT_DE_PASSE_MINUTES): string {
  if (minutes % 60 === 0) {
    const h = minutes / 60;
    return `${h} heure${h > 1 ? "s" : ""}`;
  }
  return `${minutes} minute${minutes > 1 ? "s" : ""}`;
}

/** Délai pendant lequel un second mail de lien n'est pas émis (double clic, deux boutons) : évite les mails en double. */
export const DELAI_ENTRE_LIENS_SECONDES = 120;

/**
 * Message de refus si un lien a été envoyé il y a moins de DELAI_ENTRE_LIENS_SECONDES (double clic, deux envois rapprochés) ;
 * null si l'envoi est permis. Date inconnue ou illisible = envoi permis.
 */
export function refusLienTropRecent(dernierEnvoi: string | null | undefined, maintenant: Date = new Date()): string | null {
  const t = dernierEnvoi ? Date.parse(dernierEnvoi) : NaN;
  if (!Number.isFinite(t)) return null;
  const ecart = (maintenant.getTime() - t) / 1000;
  if (ecart < 0 || ecart >= DELAI_ENTRE_LIENS_SECONDES) return null;
  const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(new Date(t));
  return `Un lien vient déjà d'être envoyé à ${heure}. Il n'est pas renvoyé en double. Réessayez dans ${Math.ceil(DELAI_ENTRE_LIENS_SECONDES - ecart)} secondes si l'élève ne l'a pas reçu.`;
}

export const COMPTE_DESACTIVE_SANS_LIEN = "Compte désactivé : aucun lien n'a été envoyé. Renvoyez les accès depuis la fiche de l'élève pour le réactiver.";

/** Lien d'authentification réel (courte durée), fabriqué seulement au moment du clic ou pour vérifier le compte. */
async function lienAuth(supabaseAdmin: any, email: string) {
  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: PAGE_MOT_DE_PASSE },
  });
  if (error || !data?.user?.id || !data?.properties?.action_link) {
    throw new Error(error?.message || "Impossible de générer le lien sécurisé");
  }
  const fin = Date.parse(String(data.user.banned_until ?? ""));
  return { userId: data.user.id as string, lien: data.properties.action_link as string, bloque: Number.isFinite(fin) && fin > Date.now() };
}

/** Au clic sur le lien du mail : adresse du compte relue, puis lien d'authentification frais. */
export async function fabriquerLienAuth(supabaseAdmin: any, userId: string): Promise<string> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  const email = data?.user?.email;
  if (error || !email) throw new Error("Compte introuvable");
  return (await lienAuth(supabaseAdmin, email)).lien;
}

/**
 * Lien sécurisé (usage unique, 48 h) pour définir son mot de passe.
 * Le compte est vérifié auprès du serveur d'authentification ; le mail porte un jeton de l'application,
 * jamais le lien d'authentification lui-même (limité à 24 h au plus). Aucun repli vers un lien plus court.
 */
export async function generateSetPasswordLink(
  supabaseAdmin: any,
  email: string,
): Promise<string> {
  const { userId, bloque } = await lienAuth(supabaseAdmin, email);
  // Jamais de lien mort : un compte désactivé ne reçoit pas de mail d'accès (réactivation = renvoi individuel depuis la fiche).
  if (bloque) throw new Error(COMPTE_DESACTIVE_SANS_LIEN);
  const base = (globalThis as any).Deno?.env?.get("SUPABASE_URL");
  if (!base) throw new Error("Impossible de générer le lien sécurisé");
  return await creerLien(depotLiens(supabaseAdmin), base, userId, email);
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Version de l'e-mail destinée à l'historique : chaque secret fourni est
 * remplacé (y compris sous forme HTML-échappée), ainsi que tout lien
 * d'authentification résiduel.
 */
export function redactForHistory(html: string, secrets: Array<string | null | undefined>): string {
  let out = String(html ?? "");
  for (const s of secrets) {
    if (!s) continue;
    const variants = new Set([s, s.replace(/&/g, "&amp;")]);
    for (const v of variants) out = out.replace(new RegExp(escapeRegExp(v), "g"), SECRET_MASK);
  }
  // Filet de sécurité : tout lien de vérification / jeton résiduel.
  out = out.replace(/https?:\/\/[^\s"'<>]*\/auth\/v1\/verify[^\s"'<>]*/gi, SECRET_MASK);
  out = out.replace(/https?:\/\/[^\s"'<>]*\/functions\/v1\/lien-mot-de-passe[^\s"'<>]*/gi, SECRET_MASK);
  out = out.replace(/([?&#](?:token|token_hash|access_token|refresh_token)=)[^\s"'<>&]+/gi, `$1${SECRET_MASK}`);
  return `<p><em>${HISTORY_ACCESS_NOTE}</em></p>` + out;
}

/** Bloc e-mail « Définissez votre mot de passe » (commun aux 3 services). */
export function setPasswordBlock(email: string, link: string): string {
  return `
    <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 15px; margin: 20px 0; border-radius: 4px;">
      <h3 style="color: #065f46; margin-top: 0;">🔐 Définissez votre mot de passe</h3>
      <p><strong>Votre email de connexion :</strong> ${email}</p>
      <p>Cliquez sur le bouton ci-dessous pour choisir vous-même votre mot de passe.</p>
      <p style="color: #dc2626; font-weight: bold;">⏱️ Attention : ce lien est valable ${dureeLienLisible()} après la réception de cet e-mail et ne fonctionne qu'une seule fois. Passé ce délai, allez sur la page de connexion et cliquez sur « Mot de passe oublié » pour en recevoir un nouveau.</p>
      <div style="text-align: center; margin: 20px 0;">
        <a href="${link}" style="background-color: #10b981; color: #ffffff; text-decoration: none; padding: 14px 30px; border-radius: 8px; font-size: 16px; font-weight: bold; display: inline-block;">🔑 Définir mon mot de passe</a>
      </div>
      <p style="color: #6b7280; font-size: 13px;">Vous avez reçu plusieurs e-mails comme celui-ci ? Utilisez le bouton du <strong>dernier e-mail reçu</strong>.</p>
      <p style="color: #6b7280; font-size: 13px;">Lien expiré ? Sur la page de connexion, cliquez sur « Mot de passe oublié » pour en recevoir un nouveau.</p>
    </div>`;
}
