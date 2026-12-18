import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { LOCATION_SIGNATURE_ACTIVE, prepareLocation, sendLocation } from "../_shared/locationSignatureCore.ts";
import { POLICES } from "../_shared/policesLocationVehicules.ts";
import { depsLocation } from "../_shared/locationSignatureDeps.ts";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const texte = (max: number) => z.string().max(max);
const Resume = z.object({
  version: texte(80),
  client: z.object({ nom: texte(160), adresse: texte(300), telephone: texte(40), email: texte(200) }),
  examen: z.enum(["taxi", "vtc", ""]), prixTtc: texte(20), dateExamen: texte(10), heureExamen: texte(5), option: z.enum(["A", "B", ""]),
  vehicule: z.object({ duParc: z.boolean(), libelle: texte(160), immatriculation: texte(20) }),
  police: z.object({ assureur: texte(160), numero: texte(80), validiteDebut: texte(10), validiteFin: texte(10) }).nullable(),
  accordEcritAssureur: z.boolean(), depotGarantie: z.number().min(0).max(5000),
  zoneSignature: z.object({ page: z.number().int().min(1).max(60), x: z.number().min(0).max(210), y: z.number().min(0).max(297), w: z.number().min(10).max(210), h: z.number().min(5).max(120) }).nullable().optional(),
});
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("preparer"), apprenantId: z.string().uuid(), pdfPath: texte(200), resume: Resume }),
  z.object({ action: z.literal("envoyer"), docId: z.string().uuid(), confirmation: z.literal(true), destinataire: z.string().email().max(200) }),
  z.object({ action: z.literal("renvoyer"), docId: z.string().uuid(), confirmation: z.literal(true), destinataire: z.string().email().max(200) }),
]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Non autorisé" }, 401);
    const authClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: claims, error: cErr } = await authClient.auth.getClaims(authHeader.slice(7));
    if (cErr || !claims?.claims?.sub) return json({ error: "Non autorisé" }, 401);
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const adminId = claims.claims.sub as string;
    const { data: isAdmin } = await db.rpc("has_role", { _user_id: adminId, _role: "admin" });
    if (!isAdmin) return json({ error: "Réservé aux administrateurs" }, 403);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Requête invalide", champs: parsed.error.flatten().fieldErrors }, 400);
    const body = parsed.data;
    const deps = depsLocation(db, { authHeader, supabaseUrl: url, adminId });

    if (body.action === "preparer") {
      const { data: a, error } = await db.from("apprenants").select("id").eq("id", body.apprenantId).maybeSingle();
      if (error) throw error;
      if (!a) return json({ etat: "bloque", raisons: ["Fiche introuvable."] });
      // Relecture du parc et de la police côté serveur : les champs du navigateur ne constituent pas une preuve.
      const { data: fleet, error: fleetErr } = await db.from("renouvellements").select("id,libelle").eq("categorie", "vehicule").order("id").limit(1000);
      if (fleetErr) throw fleetErr;
      const vehicle = fleet?.find(v => v.libelle === body.resume.vehicule.libelle && v.libelle.includes(body.resume.vehicule.immatriculation));
      const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const police = POLICES.find(p => norm(p.immatriculation) === norm(body.resume.vehicule.immatriculation));
      if (!vehicle || !police || (fleet?.length ?? 0) >= 1000) return json({ etat: "bloque", raisons: ["Véhicule du parc ou police non vérifiés côté serveur."] });
      body.resume.police = { assureur: police.assureur, numero: police.numeroPolice, validiteDebut: police.validiteDebut, validiteFin: police.validiteFin };
      return json(await prepareLocation(deps.preparing, { learnerId: body.apprenantId, adminId, pdfPath: body.pdfPath, resume: body.resume, active: LOCATION_SIGNATURE_ACTIVE }));
    }

    if (!LOCATION_SIGNATURE_ACTIVE) return json({ state: "blocked", raison: "Envoi par mail non activé." });
    const row = await deps.rowBy("id", body.docId);
    if (!row || !row.apprenant_id) return json({ state: "blocked", raison: "Contrat introuvable." });
    if (body.destinataire !== row.destinataire_email) return json({ state: "blocked", raison: "Le destinataire confirmé ne correspond pas à ce contrat figé." });
    const { data: a, error } = await db.from("apprenants").select("id, emails_bloques").eq("id", row.apprenant_id).maybeSingle();
    if (error) throw error;
    if (!a) return json({ state: "blocked", raison: "Fiche introuvable." });
    if (a.emails_bloques) return json({ state: "blocked", raison: "Les e-mails sont bloqués pour cette fiche." });
    const r = await sendLocation(deps.signing, body.docId, crypto.randomUUID(), body.action === "renvoyer");
    return json({ ...r, destinataire: row.destinataire_email });
  } catch (e) {
    console.error("[contrat-location]", e);
    return json({ error: "Erreur serveur" }, 500);
  }
});
