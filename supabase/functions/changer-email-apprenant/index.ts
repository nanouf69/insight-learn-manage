// Seul point d'entrée administrateur pour changer l'adresse e-mail d'un élève.
// Compte de connexion (même UUID, mot de passe intact), fiche et profil changent ensemble ou pas du tout.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { changerEmail } from "../_shared/changementEmail.ts";
import { depsChangementEmail } from "../_shared/changementEmailDeps.ts";

const Corps = z.object({ apprenant_id: z.string().uuid(), email: z.string().min(3).max(254) });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(401, { error: "Non autorisé" });
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const appelant = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: claims, error: cErr } = await appelant.auth.getClaims(authHeader.replace("Bearer ", ""));
    const uid = claims?.claims?.sub;
    if (cErr || !uid) return json(401, { error: "Non autorisé" });
    const { data: estAdmin } = await admin.rpc("has_role", { _user_id: uid, _role: "admin" });
    if (!estAdmin) return json(403, { error: "Réservé aux administrateurs" });

    const lu = Corps.safeParse(await req.json().catch(() => null));
    if (!lu.success) return json(400, { error: "Demande invalide", code: "demande_invalide", champs: lu.error.flatten().fieldErrors });

    const r = await changerEmail(depsChangementEmail(admin), { apprenantId: lu.data.apprenant_id, email: lu.data.email, origine: "admin", acteur: uid });
    if (!r.ok) return json(r.http, { error: r.message, code: r.code });
    return json(200, r);
  } catch (e) {
    console.error("changer-email-apprenant", e);
    return json(500, { error: "Erreur inattendue. Vérifiez la fiche avant de réessayer.", code: "erreur_inattendue" });
  }
});
