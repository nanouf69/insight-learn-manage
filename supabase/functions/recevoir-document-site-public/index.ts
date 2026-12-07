import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { validerSignaturePng } from "../_shared/signaturePng.ts";
import { PDF_MAX_OCTETS, recevoirDocumentSite, TYPES_SITE, type DepsReception, type TypeSite } from "./core.ts";

/**
 * Point d'entrée public appelé par les formulaires du site ftransport.fr
 * (location de véhicule et formation pratique TAXI/VTC).
 * Aucun appelant à authentifier (formulaire public) : la fonction ne renvoie
 * donc jamais de donnée privée, ne modifie aucune fiche existante et
 * n'envoie aucun e-mail ni accès.
 */
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const texte = (max: number, min = 0) => z.string().trim().min(min).max(max);
const schema = z.object({
  type_document: z.enum(Object.keys(TYPES_SITE) as [TypeSite, ...TypeSite[]]),
  prenom: texte(50, 2), nom: texte(50, 2),
  email: z.string().trim().toLowerCase().email().max(255),
  telephone: texte(20, 6), adresse: texte(200, 3),
  code_postal: z.string().trim().regex(/^\d{5}$/), ville: texte(100, 2),
  montant: z.number().min(0).max(5000),
  date_souhaitee: texte(60).optional(), heure_examen: texte(20).optional(),
  formule: texte(40).optional(), modalite: texte(40).optional(),
  financeur_nom: texte(150).optional(), financeur_siren: texte(20).optional(),
  signature: z.string().max(600_000).optional(),
  pdf_base64: z.string().min(100).max(Math.ceil(PDF_MAX_OCTETS * 4 / 3) + 8).regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

const depuisBase64 = (b64: string) => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const echapper = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Méthode non autorisée" }, 405);
  try {
    const brut = await req.json().catch(() => null);
    const lu = schema.safeParse(brut);
    if (!lu.success) return json({ success: false, error: "Données invalides", champs: lu.error.flatten().fieldErrors }, 400);
    const { pdf_base64, ...demande } = lu.data;

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const deps: DepsReception = {
      empreinte: async (pdf) => {
        const h = await crypto.subtle.digest("SHA-256", pdf);
        return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
      },
      urlFichier: (chemin) => supabase.storage.from("devis").getPublicUrl(chemin).data.publicUrl,
      devisParFichier: async (url) => {
        const { data, error } = await supabase.from("devis_envois").select("id").eq("fichier_url", url).limit(1).maybeSingle();
        if (error) throw new Error(`Lecture des documents impossible : ${error.message}`);
        return data?.id ?? null;
      },
      deposer: async (chemin, contenu, type) => {
        const { error } = await supabase.storage.from("devis").upload(chemin, contenu, { contentType: type, upsert: false });
        // Le chemin contient l'empreinte : « déjà présent » signifie contenu identique, jamais un écrasement.
        if (error && !/exist|duplicate/i.test(`${error.message} ${(error as { error?: string }).error ?? ""}`)) {
          throw new Error(`Fichier non enregistré : ${error.message}`);
        }
      },
      signatureValide: async (dataUrl) => (await validerSignaturePng(dataUrl)).ok,
      octetsSignature: (dataUrl) => depuisBase64(dataUrl.slice(dataUrl.indexOf(",") + 1)),
      fichesCorrespondantes: async (nom, prenom, email) => {
        const { data, error } = await supabase.from("apprenants").select("id")
          .ilike("nom", echapper(nom)).ilike("prenom", echapper(prenom)).ilike("email", echapper(email))
          .is("deleted_at", null).limit(5);
        if (error) throw new Error(`Lecture des fiches impossible : ${error.message}`);
        return (data ?? []).map((r: { id: string }) => r.id);
      },
      creerFiche: async (fiche) => {
        const { data, error } = await supabase.from("apprenants").insert(fiche as never).select("id").single();
        if (error || !data?.id) throw new Error(`Fiche non enregistrée : ${error?.message ?? "identifiant absent"}`);
        return data.id;
      },
      creerDevis: async (devis) => {
        const { data, error } = await supabase.from("devis_envois").insert(devis as never).select("id").single();
        if (error || !data?.id) throw new Error(`Document non enregistré : ${error?.message ?? "identifiant absent"}`);
        return data.id;
      },
      maintenant: () => new Date(),
    };

    const r = await recevoirDocumentSite(deps, demande, depuisBase64(pdf_base64));
    if (!r.ok) return json({ success: false, error: r.erreur }, r.statut);
    return json({ success: true, reference: r.reference, deja_enregistre: r.deja_enregistre, signe: r.signe });
  } catch (e) {
    console.error("recevoir-document-site-public :", e);
    return json({ success: false, error: "Enregistrement impossible. Merci de réessayer." }, 500);
  }
});
