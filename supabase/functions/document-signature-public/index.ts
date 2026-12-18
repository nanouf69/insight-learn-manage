import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { lienActif, vuePublique, soumettre, reviser } from "../_shared/echecChoixPratiqueCore.ts";
import { depsSupabase } from "../_shared/echecChoixPratiqueDeps.ts";
import { lienActifAttestation, vuePubliqueAttestation, signerApprenant } from "../_shared/attestationFinCore.ts";
import { depsAttestation, imageSignatureCentre } from "../_shared/attestationFinDeps.ts";
import { MODELE_CODE_ATTESTATION } from "../_shared/modeleAttestationFin.ts";
import { LOCATION_MODEL, LOCATION_SIGNATURE_ACTIVE, locationLinkActive, signLocation } from "../_shared/locationSignatureCore.ts";
import { depsLocation } from "../_shared/locationSignatureDeps.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { action, token, reponses, choix, signature, reinscription, consentement, empreinte_vue, operation_id } = await req.json();
    if (!token || typeof token !== "string" || token.length < 10 || token.length > 200) {
      return json({ error: "Lien invalide" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: doc, error } = await supabase
      .from("documents_a_signer")
      .select("id, nom, champs, statut, file_path, destinataire_nom, reponses, signed_at, modele_code, modele_version, texte_fige, texte_empreinte, apprenant_id, choix, signe_le_paris, envoye_le")
      .eq("token", token)
      .maybeSingle();

    if (error) throw error;
    if (!doc) return json({ error: "Document introuvable ou lien expiré" }, 404);
    // Competency tokens must never enter generic choice/signature handlers.
    if (["justification_competences_intervenant", "validation_competences_responsable", "reglement_services_pro", "contrat_cadre_prestation_intervenant"].includes(doc.modele_code ?? "")) {
      return json({ error: "Ce document relève de son formulaire individuel dédié." }, 404);
    }

    // Rental must never fall through to generic choice/PDF submission before its own atomic circuit is installed.
    // ---------- Contrat de location (PDF figé + signature du locataire) : circuit dédié, jamais le circuit générique ----------
    if (doc.modele_code === LOCATION_MODEL) {
      if (!LOCATION_SIGNATURE_ACTIVE) return json({ error: "Signature des contrats de location non activée." }, 409);
      const loc = depsLocation(supabase, { userAgent: req.headers.get("user-agent") || "" });
      const row = await loc.rowBy("token", token);
      if (!row || !locationLinkActive(row)) return json({ error: "Document introuvable ou lien expiré" }, 404);
      if (action === "get") return json({ document: await loc.publicView(row) });
      if (action === "submit") {
        if (typeof operation_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(operation_id)) return json({ error: "Requête invalide" }, 400);
        const r = await signLocation(loc.signing, row.id, { fingerprint: String(empreinte_vue ?? ""), signature: typeof signature === "string" ? signature : "", consent: consentement === true, operation: operation_id });
        if (r.state === "signed" || r.state === "already_signed") return json({ success: true });
        if (r.state === "invalid_signature") return json({ error: "Merci de signer dans le cadre prévu." }, 400);
        if (r.state === "blocked") return json({ error: "Signature impossible : rechargez la page ou contactez FTRANSPORT." }, 409);
        return json({ error: "Signature non enregistrée, merci de réessayer." }, 500);
      }
      return json({ error: "Action inconnue" }, 400);
    }

    // ---------- Attestation de fin de formation (texte figé + double signature) ----------
    if (doc.modele_code === MODELE_CODE_ATTESTATION) {
      const deps = depsAttestation(supabase);
      const full = await deps.getDocByToken(token);
      if (!full || !lienActifAttestation(full)) return json({ error: "Document introuvable ou lien expiré" }, 404);
      if (action === "get") return json({ document: vuePubliqueAttestation(full, full.statut === "signe" ? await imageSignatureCentre(supabase) : null) });
      if (action === "submit") {
        const r = await signerApprenant(deps, token, { signature, consentement, empreinteVue: empreinte_vue, userAgent: req.headers.get("user-agent") || "" });
        return json(r.body, r.status);
      }
      return json({ error: "Action inconnue" }, 400);
    }

    // ---------- Modèle à choix unique (aucun PDF source) ----------
    // Identité, texte et version lus UNIQUEMENT depuis l'instantané figé du document.
    if (doc.modele_code) {
      const deps = depsSupabase(supabase);
      const full = await deps.getDocByToken(token);
      if (!full || !lienActif(full)) return json({ error: "Document introuvable ou lien expiré" }, 404);
      if (action === "get") return json({ document: vuePublique(full, full.statut === "signe" ? await deps.listRevisions!(full.id) : []) });
      if (action === "reviser") {
        const r = await reviser(deps, token, choix, signature, req.headers.get("user-agent") || "", reinscription);
        return json(r.body, r.status);
      }
      if (action === "submit") {
        const r = await soumettre(deps, token, choix, signature, req.headers.get("user-agent") || "", reinscription);
        return json(r.body, r.status);
      }
      return json({ error: "Action inconnue" }, 400);
    }

    // ---------- Documents PDF à zones (circuit existant inchangé) ----------
    if (action === "get") {
      const { data: signed } = await supabase.storage
        .from("documents-a-signer")
        .createSignedUrl(doc.file_path, 3600);

      return json({
        document: {
          nom: doc.nom,
          champs: doc.champs,
          statut: doc.statut,
          destinataire_nom: doc.destinataire_nom,
          reponses: doc.reponses,
          signed_at: doc.signed_at,
          fileUrl: signed?.signedUrl || null,
        },
      });
    }

    if (action === "submit") {
      if (doc.statut === "signe") return json({ error: "Ce document a déjà été signé" }, 409);
      if (!reponses || typeof reponses !== "object") return json({ error: "Réponses manquantes" }, 400);

      const { error: upErr } = await supabase
        .from("documents_a_signer")
        .update({ reponses, statut: "signe", signed_at: new Date().toISOString() })
        .eq("id", doc.id)
        .neq("statut", "signe");
      if (upErr) throw upErr;

      return json({ success: true });
    }

    return json({ error: "Action inconnue" }, 400);
  } catch (e) {
    console.error("[document-signature-public]", e);
    return json({ error: "Erreur serveur" }, 500);
  }
});
