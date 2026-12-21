// Branchements réels de changementEmail.ts (base, comptes, transport de mail).
import { sendBrandedEmail } from "./send-branded-email.ts";
import { trouverCompteParEmail } from "./compte-existant.ts";
import type { DepsChangementEmail } from "./changementEmail.ts";

const DELAI_EN_COURS_MS = 2 * 60 * 1000;

// deno-lint-ignore no-explicit-any
export function depsChangementEmail(admin: any): DepsChangementEmail {
  const jeter = (e: { message?: string } | null) => { if (e) throw new Error(e.message || "erreur"); };
  return {
    async lireFiche(id) {
      const { data, error } = await admin.from("apprenants").select("id, email, auth_user_id, deleted_at, emails_bloques, prenom").eq("id", id).maybeSingle();
      jeter(error); return data ?? null;
    },
    async lireCompte(uid) {
      const { data, error } = await admin.auth.admin.getUserById(uid);
      if (error) { if ((error as { status?: number }).status === 404) return null; throw new Error(error.message); }
      return data?.user ? { id: data.user.id, email: data.user.email ?? null } : null;
    },
    compteParEmail: (email) => trouverCompteParEmail(email, async (page, perPage) => {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      jeter(error); return data?.users ?? [];
    }),
    async autresFiches(email, saufId) {
      const { data, error } = await admin.from("apprenants").select("id, auth_user_id")
        .ilike("email", email.replace(/[\\%_]/g, (c) => "\\" + c)).neq("id", saufId).is("deleted_at", null).limit(50);
      jeter(error); return data ?? [];
    },
    async reserver(l) {
      for (let essai = 0; essai < 2; essai++) {
        const { data, error } = await admin.from("changements_email_apprenant").insert(l).select("id").maybeSingle();
        if (!error) return data?.id ?? null;
        if (error.code !== "23505") throw new Error(error.message);
        // Une opération restée « en cours » plus de deux minutes est close comme incertaine ; l'opération est rejouable sans risque (état cible).
        const limite = new Date(Date.now() - DELAI_EN_COURS_MS).toISOString();
        const { data: libere, error: e2 } = await admin.from("changements_email_apprenant")
          .update({ statut: "incoherent", erreur: "interrompue sans compte rendu", termine_le: new Date().toISOString() })
          .eq("apprenant_id", l.apprenant_id).eq("statut", "en_cours").lt("cree_le", limite).select("id");
        jeter(e2);
        if (!libere?.length) return null;
      }
      return null;
    },
    async cloturer(id, v) {
      const { error } = await admin.from("changements_email_apprenant").update({ ...v, termine_le: new Date().toISOString() }).eq("id", id).eq("statut", "en_cours");
      jeter(error);
    },
    async majCompte(uid, email) {
      const { error } = await admin.auth.admin.updateUserById(uid, { email, email_confirm: true });
      jeter(error);
    },
    async majBase(apprenantId, attendu, nouveau) {
      const { error } = await admin.rpc("appliquer_email_apprenant", { p_apprenant: apprenantId, p_attendu: attendu, p_nouveau: nouveau });
      if (error?.code === "P0571") return false;
      jeter(error); return true;
    },
    async alerter(titre, message) {
      const { error } = await admin.from("alertes_systeme").insert({ type: "email_connexion", titre, message });
      jeter(error);
    },
    async envoyer(to, sujet, html) {
      return (await sendBrandedEmail({ to, subject: sujet, html })) !== null;
    },
  };
}
