import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { sendBrandedEmail } from "../_shared/send-branded-email.ts";
import { traiter, type Deps } from "./core.ts";

// Appelé par le déclencheur base de données. Ne renvoie aucune donnée privée :
// il ne traite que les lignes déjà mises en file par le serveur.
const Body = z.object({ apprenant_id: z.string().uuid().optional() });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const deps: Deps = {
    async reclamer(id) {
      const { data, error } = await db.rpc("enquete_satisfaction_reclamer", { _apprenant_id: id });
      if (error) throw error;
      return Array.isArray(data) && data[0] ? data[0] : null;
    },
    async modele() {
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
      const { error } = await db.rpc("enquete_satisfaction_conclure", { _apprenant_id: id, _statut: statut, _detail: detail, _accuse: accuse, _destinataire: to });
      if (error) throw error;
    },
  };

  let ids: string[];
  if (parsed.data.apprenant_id) ids = [parsed.data.apprenant_id];
  else {
    const { data } = await db.from("enquete_satisfaction_envois").select("apprenant_id").eq("statut", "a_envoyer").order("declenche_le").limit(10);
    ids = (data ?? []).map((r) => r.apprenant_id);
  }
  let traites = 0;
  for (const id of ids) {
    try { if ((await traiter(deps, id)) !== "ignore") traites++; }
    catch (e) { console.error("[enquete-satisfaction-auto]", id, e); }
  }
  return json({ ok: true, traites });
});
