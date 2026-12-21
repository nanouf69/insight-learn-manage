// Ouverture du lien « Définir mon mot de passe » reçu par mail (48 h, usage unique).
// Appel public : le seul secret est le jeton du mail, vérifié par son empreinte ; aucune donnée n'est renvoyée,
// seulement une redirection vers la page de mot de passe (ou vers son écran « Lien expiré ou déjà utilisé »).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { depotLiens, ouvrirLien, pageRefus } from "../_shared/lienMotDePasse.ts";
import { fabriquerLienAuth } from "../_shared/credential-secrets.ts";

const rediriger = (url: string) =>
  new Response(null, { status: 302, headers: { ...corsHeaders, Location: url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  // Seule une vraie ouverture (GET) consomme le lien.
  if (req.method !== "GET") return new Response(null, { status: 405, headers: corsHeaders });
  try {
    const jeton = new URL(req.url).searchParams.get("token");
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const r = await ouvrirLien(depotLiens(admin), jeton, (userId) => fabriquerLienAuth(admin, userId));
    return rediriger(r.ok ? r.url : pageRefus(r.motif));
  } catch (e) {
    console.error("lien-mot-de-passe", (e as Error)?.message);
    return rediriger(pageRefus("erreur"));
  }
});
