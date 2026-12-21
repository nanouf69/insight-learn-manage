import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { reactiverSiDesactive, depsReactivation } from "../_shared/reactivationCompte.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // Verify caller is admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Non autorisé" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user: callerUser }, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !callerUser) {
      return new Response(JSON.stringify({ error: "Non autorisé" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", {
      _user_id: callerUser.id,
      _role: "admin",
    });

    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Réservé aux administrateurs" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { apprenant_id, action } = await req.json();

    if (!apprenant_id) {
      return new Response(
        JSON.stringify({ error: "apprenant_id requis" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get apprenant with auth_user_id
    const { data: apprenant, error: fetchErr } = await supabaseAdmin
      .from("apprenants")
      .select("auth_user_id, nom, prenom, email, compte_cours_archive_at, compte_cours_archive_par, emails_bloques")
      .eq("id", apprenant_id)
      .single();

    if (fetchErr || !apprenant) {
      return new Response(
        JSON.stringify({ error: "Apprenant introuvable" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!apprenant.auth_user_id) {
      return new Response(
        JSON.stringify({ error: "Cet apprenant n'a pas de compte cours" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const authUserId = apprenant.auth_user_id;

    // Réactivation demandée depuis la fiche (21/12) : mêmes règles que le renvoi des accès, sans e-mail.
    // Jamais un compte fermé après l'attestation de fin de formation ni un blocage d'origine inconnue.
    if (action === "reactiver") {
      const issue = await reactiverSiDesactive(depsReactivation(supabaseAdmin, "delete-apprenant-account"), {
        apprenantId: apprenant_id, userId: authUserId, acteur: callerUser.id,
        archiveAt: apprenant.compte_cours_archive_at ?? null, archivePar: apprenant.compte_cours_archive_par ?? null,
        emailsBloques: apprenant.emails_bloques === true, autorise: true,
      });
      if (issue.etat === "refus") {
        return new Response(JSON.stringify({ error: issue.message, code: issue.code }),
          { status: issue.http, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ success: true, etat: issue.etat }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Règle absolue (30/09) : la « suppression » d'un compte cours devient un ARCHIVAGE.
    // Aucune donnée élève n'est supprimée (Qualiopi / CPF) : le compte est seulement désactivé.
    const { error: banErr } = await supabaseAdmin.auth.admin.updateUserById(authUserId, { ban_duration: "876000h" });
    if (banErr) {
      return new Response(
        JSON.stringify({ error: `Erreur désactivation du compte : ${banErr.message}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    await supabaseAdmin.from("apprenants")
      .update({ compte_cours_archive_at: new Date().toISOString(), compte_cours_archive_par: callerUser.id })
      .eq("id", apprenant_id);

    return new Response(
      JSON.stringify({
        success: true,
        message: `Compte cours archivé (désactivé, données conservées) pour ${apprenant.prenom} ${apprenant.nom}`,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(
      JSON.stringify({ error: msg }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
