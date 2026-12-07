import { createClient } from "npm:@supabase/supabase-js@2";
import { validerSignatureImage } from "../_shared/signaturePng.ts";

import { corsHeaders as cors } from "npm:@supabase/supabase-js@2/cors";
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const TYPES_SIGNABLES = new Set(["test-competences", "analyse-besoin", "projet-professionnel", "cgv-ri-acceptation"]);

/** Nouveau parcours seulement : vérifie le tracé réel des signatures (décodage PNG) et permet la signature seule d'un document déjà rempli. */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response('ok', { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "Connexion requise" }, 401);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user) return json({ error: "Session invalide" }, 401);
    const body = await req.json().catch(() => ({}));
    const { data: a, error: ae } = await admin.from("apprenants").select("id, parcours_version")
      .eq("auth_user_id", u.user.id).is("deleted_at", null).not("parcours_version", "is", null).limit(2);
    if (ae) return json({ error: "Lecture du dossier impossible" }, 500);
    if (!a || a.length !== 1) return json({ statut: "non_concerne" });
    const apprenantId = a[0].id as string;

    if (body.action === "signer") {
      if (!TYPES_SIGNABLES.has(body.type_document)) return json({ error: "Document non signable ici" }, 400);
      const v = await validerSignatureImage(body.signature);
      if (!v.ok) return json({ error: "Signature vide ou illisible : dessinez votre signature.", raison: v.raison }, 422);
      const { data, error } = await admin.rpc("prerequis_signer_document", {
        p_apprenant: apprenantId, p_type: body.type_document, p_signature: body.signature, p_largeur: v.largeur, p_hauteur: v.hauteur,
      });
      if (error) return json({ error: error.message, code: error.code }, error.code === "P0002" ? 404 : 400);
      return json(data);
    }

    // action "verifier" : atteste les signatures déjà présentes dont le tracé est réel.
    const { data: cands, error: ce } = await admin.rpc("prerequis_documents_candidats", { p_apprenant: apprenantId });
    if (ce) return json({ error: "Lecture des documents impossible" }, 500);
    let verifiees = 0, refusees = 0;
    for (const c of (cands || []) as any[]) {
      if (!c.rempli || c.signe || !c.signature) continue;
      const v = await validerSignatureImage(c.signature);
      if (!v.ok) { refusees++; continue; }
      const { data: ok, error } = await admin.rpc("prerequis_attester_signature", { p_doc: c.document_id, p_signature: c.signature, p_largeur: v.largeur, p_hauteur: v.hauteur });
      if (error) return json({ error: "Enregistrement de la vérification impossible" }, 500);
      if (ok) verifiees++; else refusees++;
    }
    return json({ statut: "verifie", verifiees, refusees });
  } catch (e) {
    console.error("prerequis-signature", e);
    return json({ error: "Erreur serveur" }, 500);
  }
});
