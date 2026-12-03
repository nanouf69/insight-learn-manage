import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { sendBrandedEmail } from "../_shared/send-branded-email.ts";
import { traiter, type Deps } from "./core.ts";

// Appelé par le déclencheur base de données. Ne renvoie aucune donnée privée :
// il ne traite que les lignes déjà mises en file par le serveur.
const Body = z.object({ apprenant_id: z.string().uuid().optional(), mode: z.enum(["initial", "relance"]).default("initial") });

// Rappel unique : même lien que l'enquête initiale, jamais une nouvelle enquête.
const MODELE_RELANCE = {
  subject_template: "Questionnaire de satisfaction — Formation {{formation}} (deuxième message)",
  body_template: `Bonjour {{prenom}},

Il y a quelques jours, nous vous avons envoyé notre questionnaire de satisfaction de fin de formation. Sauf erreur de notre part, il n'a pas encore été finalisé.

Votre avis nous aide à améliorer nos formations. Il suffit de quelques minutes :
https://insight-learn-manage.lovable.app/cours

Le questionnaire se trouve dans le module "FIN DE FORMATION" de votre espace. Si vous l'aviez commencé, vous pouvez le reprendre et le valider.

Si vous l'avez déjà rempli entre-temps, merci et ne tenez pas compte de ce message.

Cordialement,
L'équipe Ftransport
86 route de Genas — 69003 Lyon
contact@ftransport.fr`,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const relance = parsed.data.mode === "relance";
  if (relance && !parsed.data.apprenant_id) {
    const { error } = await db.rpc("enquete_satisfaction_relances_enfiler");
    if (error) return json({ error: error.message }, 500);
  }
  const deps: Deps = {
    async reclamer(id) {
      const { data, error } = await db.rpc(relance ? "enquete_satisfaction_relance_reclamer" : "enquete_satisfaction_reclamer", { _apprenant_id: id });
      if (error) throw error;
      return Array.isArray(data) && data[0] ? data[0] : null;
    },
    async modele() {
      if (relance) return MODELE_RELANCE;
      const { data } = await db.from("email_templates").select("subject_template, body_template").eq("id", "questionnaire-satisfaction-pratique").maybeSingle();
      return data ?? null;
    },
    envoyer: (to, subject, html) => sendBrandedEmail({ to, subject, html }),
    async historiser(id, to, subject, html, texte) {
      const { error } = await db.from("emails").insert({
        subject, body_html: html, body_preview: texte.slice(0, 200), sender_email: "contact@ftransport.fr",
        recipients: [to], type: "sent", is_read: true, sent_at: new Date().toISOString(), apprenant_id: id,
      });
      if (error) throw error;
    },
    async conclure(id, statut, detail, accuse, to) {
      const { error } = await db.rpc(relance ? "enquete_satisfaction_relance_conclure" : "enquete_satisfaction_conclure", { _apprenant_id: id, _statut: statut, _detail: detail, _accuse: accuse, _destinataire: to });
      if (error) throw error;
    },
  };

  let ids: string[];
  if (parsed.data.apprenant_id) ids = [parsed.data.apprenant_id];
  else {
    const { data } = await db.from(relance ? "enquete_satisfaction_relances" : "enquete_satisfaction_envois").select("apprenant_id").eq("statut", "a_envoyer").order("declenche_le").limit(relance ? 50 : 10);
    ids = (data ?? []).map((r) => r.apprenant_id);
  }
  let traites = 0;
  for (const id of ids) {
    try { if ((await traiter(deps, id)) !== "ignore") traites++; }
    catch (e) { console.error("[enquete-satisfaction-auto]", id, e); }
  }
  return json({ ok: true, traites });
});
