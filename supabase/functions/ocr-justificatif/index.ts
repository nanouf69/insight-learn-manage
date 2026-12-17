// Lecture automatique d'un justificatif capturé. Réservée aux administrateurs : toutes les lectures et
// écritures se font avec la session de l'appelant (aucun droit élargi), le fichier reste dans le stockage privé.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.3.6";
import type {} from "../_shared/ai-gateway/models.d.ts";
import {
  CONSIGNES_OCR, contenuDocument, lectureAcceptee, messageErreurLecture, MODELE_OCR, normaliserOcr,
  SCHEMA_OCR, TAILLE_MAX_LECTURE, texteCategories,
} from "../_shared/ocrJustificatif.ts";

const Corps = z.object({ capture_id: z.string().uuid(), forcer: z.boolean().optional() }).strict();
const reponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reponse({ error: "Méthode non autorisée." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const cle = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const autorisation = req.headers.get("Authorization");
  if (!url || !cle) return reponse({ error: "Service indisponible." }, 503);
  if (!autorisation?.match(/^Bearer\s+\S+/i)) return reponse({ error: "Session expirée." }, 401);

  // Client limité aux droits de l'appelant.
  const client = createClient(url, cle, { global: { headers: { Authorization: autorisation } }, auth: { persistSession: false } });
  const { data: session, error: erreurSession } = await client.auth.getUser(autorisation.replace(/^Bearer\s+/i, ""));
  if (erreurSession || !session?.user) return reponse({ error: "Session expirée." }, 401);
  const { data: admin, error: erreurRole } = await client.rpc("has_role", { _user_id: session.user.id, _role: "admin" });
  if (erreurRole || admin !== true) return reponse({ error: "Lecture réservée aux administrateurs." }, 403);

  let corps: unknown;
  try { corps = await req.json(); } catch { return reponse({ error: "Demande invalide." }, 400); }
  const entree = Corps.safeParse(corps);
  if (!entree.success) return reponse({ error: entree.error.flatten().fieldErrors }, 400);
  const { capture_id, forcer } = entree.data;

  const { data: capture, error: erreurCapture } = await client
    .from("justificatif_captures").select("id, storage_path, ocr_path, mime, nom_fichier").eq("id", capture_id).maybeSingle();
  if (erreurCapture) return reponse({ error: "Lecture de la capture impossible." }, 500);
  if (!capture) return reponse({ error: "Capture introuvable." }, 404);

  // Une seule lecture à la fois et un nombre limité par ticket : décidé par la base.
  const { data: reservation, error: erreurReservation } = await client.rpc("capture_justificatif_reserver_analyse", { p_capture_id: capture_id, p_forcer: forcer === true });
  if (erreurReservation) return reponse({ error: "Réservation de la lecture impossible." }, 500);
  if (reservation?.reservee !== true) return reponse({ lecture: "non_lancee", raison: reservation?.raison ?? "inconnue" }, 409);

  const echec = async (message: string, status = 200) => {
    const { error } = await client.rpc("capture_justificatif_enregistrer_analyse", { p_capture_id: capture_id, p_resultat: null, p_modele: MODELE_OCR, p_erreur: message });
    return reponse({ lecture: "echouee", message, enregistree: !error }, status);
  };

  try {
    const chemin = capture.ocr_path ?? capture.storage_path;
    const mime = capture.ocr_path ? "image/jpeg" : capture.mime;
    if (!lectureAcceptee(mime)) return await echec("Ce format de photo ne peut pas être lu automatiquement : saisissez les informations à la main.");
    const { data: fichier, error: erreurFichier } = await client.storage.from("justificatifs").download(chemin);
    if (erreurFichier || !fichier) return await echec("Fichier introuvable dans le stockage.");
    if (fichier.size > TAILLE_MAX_LECTURE) return await echec("Fichier trop volumineux pour la lecture automatique (8 Mo au plus) : saisissez les informations à la main.");
    const base64 = encodeBase64(new Uint8Array(await fichier.arrayBuffer()));

    const flux = await streamResponse({
      model: MODELE_OCR,
      instructions: CONSIGNES_OCR,
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: `${texteCategories()} Réponds en JSON selon le schéma.` },
          contenuDocument(mime, base64, capture.nom_fichier),
        ],
      }],
      text: { format: { type: "json_schema", name: "justificatif", schema: SCHEMA_OCR, strict: true } },
    });
    let texte = "";
    for await (const evenement of flux) {
      if (evenement.type === "response.output_text.delta") texte += evenement.delta;
    }

    let lu: unknown;
    try { lu = JSON.parse(texte); } catch { return await echec("La lecture automatique a renvoyé une réponse inexploitable : relancez-la ou saisissez les informations à la main."); }
    const resultat = normaliserOcr(lu);
    const { error: erreurEnregistrement } = await client.rpc("capture_justificatif_enregistrer_analyse", { p_capture_id: capture_id, p_resultat: resultat, p_modele: MODELE_OCR, p_erreur: null });
    if (erreurEnregistrement) return reponse({ error: "Lecture faite mais non enregistrée." }, 500);

    // Recherche immédiate d'une transaction : association seulement si elle est unique et forte.
    const { data: rapprochement, error: erreurRapprochement } = await client.rpc("capture_justificatif_rapprocher_auto", { p_capture_id: capture_id });
    return reponse({ lecture: "reussie", resultat, rapprochement: erreurRapprochement ? { resultat: "non_verifie" } : rapprochement });
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error("ocr-justificatif", JSON.stringify({ code: e.code, statut: e.httpStatus, issue: e.outcome, ids: e.ids }));
      return await echec(messageErreurLecture(e.code, e.httpStatus));
    }
    console.error("ocr-justificatif", e instanceof Error ? e.message : "erreur inconnue");
    return await echec("Lecture automatique impossible pour ce document : saisissez les informations à la main.");
  }
});
