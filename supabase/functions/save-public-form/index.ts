import { createClient } from "npm:@supabase/supabase-js@2";
import { erreurObligationArchive } from '../_shared/bienvenueObligationElearning.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const signatureKeys = [
  "signature",
  "_signature_image",
  "signature_apprenant",
  "signatureDataUrl",
  "signature_data_url",
  "onboarding_signature",
];

const hasValidSignature = (value: unknown): boolean => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const fields = value as Record<string, unknown>;
  return signatureKeys.some((key) => {
    const signature = fields[key];
    return typeof signature === "string" && signature.trim().startsWith("data:image/");
  });
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const url = new URL(req.url);

    // GET: fetch apprenant basic info
    if (req.method === "GET") {
      const apprenantId = url.searchParams.get("id");
      if (!apprenantId) {
        return new Response(JSON.stringify({ error: "Missing id" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data, error } = await supabase
        .from("apprenants")
        .select("id, nom, prenom, email, telephone, adresse, code_postal, ville, type_apprenant, date_naissance, formation_choisie")
        .eq("id", apprenantId)
        .maybeSingle();

      if (error || !data) {
        return new Response(JSON.stringify({ error: "Apprenant non trouvé" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // POST: save form document
    if (req.method === "POST") {
      const body = await req.json();
      const { apprenantId, typeDocument, titre, donnees, financeur, mode } = body;

      if (!apprenantId || !typeDocument || !titre || !donnees) {
        return new Response(JSON.stringify({ error: "Missing fields" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Validate apprenant exists
      const { data: apprenant } = await supabase
        .from("apprenants")
        .select("id, auth_user_id, type_apprenant, formation_choisie, date_debut_cours_en_ligne")
        .eq("id", apprenantId)
        .maybeSingle();

      if (!apprenant) {
        return new Response(JSON.stringify({ error: "Apprenant non trouvé" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Save financeur to organismes table if provided
      if (financeur && financeur.nom) {
        try {
          let existingOrg = null;
          if (financeur.siren) {
            const { data } = await supabase
              .from("organismes")
              .select("id")
              .eq("siret", financeur.siren)
              .maybeSingle();
            existingOrg = data;
          }
          if (!existingOrg) {
            await supabase.from("organismes").insert({
              nom: financeur.nom,
              siret: financeur.siren || null,
              adresse: financeur.adresse || null,
              code_postal: financeur.code_postal || null,
              ville: financeur.ville || null,
              email: financeur.email || null,
              telephone: financeur.telephone || null,
            });
            console.log("✅ Organisme financeur créé:", financeur.nom);
          } else {
            console.log("ℹ️ Organisme déjà existant (SIREN:", financeur.siren, ")");
          }
        } catch (e) {
          console.warn("Erreur sauvegarde organisme:", e);
        }
      }

      // Use auth_user_id if available, otherwise use a placeholder
      const userId = apprenant.auth_user_id || "00000000-0000-0000-0000-000000000000";

      // Check if document already exists (upsert logic)
      const { data: existing, error: existingError } = await supabase
        .from("apprenant_documents_completes")
        .select("id, donnees")
        .eq("apprenant_id", apprenantId)
        .eq("type_document", typeDocument)
        .maybeSingle();

      if (existingError) return new Response(JSON.stringify({ error: 'Lecture des documents existants impossible : aucun dossier remplacé ou dupliqué.' }), { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      if (typeDocument === 'dossier-bienvenue' && hasValidSignature(existing?.donnees)) {
        return new Response(JSON.stringify({ error: 'Ce dossier de bienvenue est déjà signé et ne peut pas être remplacé.' }), { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      if (typeDocument === 'dossier-bienvenue') {
        const blocage = erreurObligationArchive(apprenant, donnees);
        if (blocage) return new Response(JSON.stringify({ error: blocage }), { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const ancienEtat = (existing as any)?.donnees ?? null;
      const premiereDateDepot =
        typeDocument === "dossier-bienvenue" &&
        hasValidSignature(ancienEtat) &&
        typeof ancienEtat?.date_completion === "string" &&
        ancienEtat.date_completion.trim()
          ? ancienEtat.date_completion
          : null;
      const donneesAPersister = premiereDateDepot
        ? { ...donnees, date_completion: premiereDateDepot }
        : donnees;

      if (existing) {
        const { data: written, error } = await supabase
          .from("apprenant_documents_completes")
          .update({
            donnees: donneesAPersister,
            titre,
            updated_at: new Date().toISOString(),
            completed_at: new Date().toISOString(),
          })
          .eq("id", existing.id)
          .eq('donnees', existing.donnees)
          .select('id, donnees').maybeSingle();

        if (error) {
          console.error("Update error:", error);
          return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (!written) return new Response(JSON.stringify({ error: 'Le document a changé pendant la sauvegarde : aucune ancienne version remplacée.' }), { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      } else {
        const { error } = await supabase
          .from("apprenant_documents_completes")
          .insert({
            apprenant_id: apprenantId,
            user_id: userId,
            type_document: typeDocument,
            titre,
            donnees: donneesAPersister,
          });

        if (error) {
          console.error("Insert error:", error);
          return new Response(JSON.stringify({ error: error.message }), {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      // Alerte admin : création vs modification, avec anti-spam (30 min)
      try {
        const isModification = mode === "modification" || Boolean(existing);

        // Anti-spam : une seule alerte par apprenant/document toutes les 30 minutes
        const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        const { data: recentes } = await supabase
          .from("alertes_systeme")
          .select("id")
          .ilike("details", `%${apprenantId}%${typeDocument}%`)
          .gte("created_at", since)
          .limit(1);

        if (!recentes || recentes.length === 0) {
          const { data: infos } = await supabase
            .from("apprenants")
            .select("nom, prenom")
            .eq("id", apprenantId)
            .maybeSingle();
          const nomComplet = infos ? `${infos.prenom ?? ""} ${infos.nom ?? ""}`.trim() : "Apprenant";

          // Champs réellement modifiés
          let champsModifies: string[] = [];
          if (isModification && ancienEtat) {
            champsModifies = Object.keys(donnees).filter(
              (k) => JSON.stringify(donnees[k]) !== JSON.stringify((ancienEtat as any)[k]),
            );
          }

          await supabase.from("alertes_systeme").insert({
            type: "document_upload",
            titre: isModification
              ? `✏️ Dossier modifié — ${nomComplet}`
              : `📋 Dossier complété — ${nomComplet}`,
            message: isModification
              ? `${nomComplet} a modifié son dossier : ${titre}`
              : `${titre} rempli par ${nomComplet}`,
            details: `Apprenant ID: ${apprenantId}, Document: ${typeDocument}${
              champsModifies.length ? ` | Champs modifiés: ${champsModifies.join(", ")}` : ""
            }`,
          });
        }
      } catch (e) {
        console.warn("Alerte non créée:", e);
      }

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
