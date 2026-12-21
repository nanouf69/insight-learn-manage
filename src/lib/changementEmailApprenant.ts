// Seul chemin côté écran pour changer l'adresse e-mail d'un élève : le serveur change
// ensemble le compte de connexion (même compte, même mot de passe), la fiche et le profil.
import { supabase } from "@/integrations/supabase/client";
import { readEdgeFunctionError } from "@/lib/edgeFunctionError";

export type ResultatChangementEmail =
  | { ok: true; statut: "applique" | "inchange"; email: string; compte: boolean; avertissements: string[]; notif_ancienne: string | null; notif_nouvelle: string | null }
  | { ok: false; message: string };

export const emailNormalise = (v: string | null | undefined) => (v ?? "").normalize("NFKC").trim().toLowerCase();

export async function changerEmailApprenant(apprenantId: string, email: string): Promise<ResultatChangementEmail> {
  try {
    const { data, error } = await supabase.functions.invoke("changer-email-apprenant", { body: { apprenant_id: apprenantId, email: emailNormalise(email) } });
    if (error) return { ok: false, message: await readEdgeFunctionError(error, "Changement d'adresse impossible. Rien n'a été confirmé : vérifiez la fiche.") };
    if (!data?.ok) return { ok: false, message: data?.error || "Changement d'adresse non confirmé : vérifiez la fiche." };
    return { ok: true, statut: data.statut, email: data.email, compte: !!data.compte, avertissements: data.avertissements ?? [], notif_ancienne: data.notif_ancienne ?? null, notif_nouvelle: data.notif_nouvelle ?? null };
  } catch (e: any) {
    return { ok: false, message: `Changement d'adresse impossible (${e?.message || "réseau"}). Rien n'a été confirmé : vérifiez la fiche.` };
  }
}

const AVIS: Record<string, string> = { envoye: "envoyé", bloque: "non envoyé (mails bloqués pour cet élève)", non_envoye: "non envoyé", inconnu: "résultat inconnu, non renvoyé" };

/** Phrase de compte rendu pour l'administrateur. */
export function compteRenduChangement(r: Extract<ResultatChangementEmail, { ok: true }>): string {
  if (r.statut === "inchange") return `Adresse déjà à jour : ${r.email}`;
  const p = [r.compte ? `Adresse et identifiant de connexion modifiés : ${r.email}. Le mot de passe est inchangé.` : `Adresse modifiée : ${r.email} (cet élève n'a pas encore de compte).`];
  if (r.notif_ancienne) p.push(`Avis à l'ancienne adresse : ${AVIS[r.notif_ancienne] ?? r.notif_ancienne}.`);
  if (r.notif_nouvelle && r.notif_nouvelle !== "non_envoye") p.push(`Avis à la nouvelle adresse : ${AVIS[r.notif_nouvelle] ?? r.notif_nouvelle}.`);
  return [...p, ...r.avertissements].join(" ");
}
