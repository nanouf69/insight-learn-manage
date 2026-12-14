import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { traiter, type ApprenantBrut, type Deps, type PeriodePlanning, type ReservationBrute } from "./core.ts";
import { corpsConfirmation } from "./modele.ts";

/**
 * Renvoi groupé des confirmations de formation pratique (administrateur seulement).
 * Par défaut : APERÇU sans effet. L'envoi effectif est désactivé tant que le
 * secret RESEND_CONFIRMATIONS_ENVOI_ACTIF ne vaut pas exactement "true", et
 * exige en plus le jeton de l'aperçu et la phrase de confirmation.
 * Ne modifie jamais réservations, dossiers ni brouillons.
 */
const Corps = z.object({
  mode: z.enum(["apercu", "envoyer"]).optional(),
  jeton: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  confirmation: z.string().max(60).optional(),
}).strict();

const json = (status: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function toutLire<T>(page: (de: number, a: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const lignes: T[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await page(de, de + 999);
    if (error) throw new Error("lecture_impossible");
    lignes.push(...(data ?? []));
    if (!data || data.length < 1000) return lignes;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { success: false, code: "methode_refusee" });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const cleService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, cleService);

    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!jwt) return json(401, { success: false, code: "non_authentifie" });
    const { data: u, error: errU } = await admin.auth.getUser(jwt);
    if (errU || !u?.user) return json(401, { success: false, code: "non_authentifie" });
    const { data: estAdmin, error: errRole } = await admin.rpc("has_role", { _user_id: u.user.id, _role: "admin" });
    if (errRole || estAdmin !== true) return json(403, { success: false, code: "reserve_administrateur" });

    const brut = await req.json().catch(() => ({}));
    const lu = Corps.safeParse(brut ?? {});
    if (!lu.success) return json(400, { success: false, code: "demande_invalide", erreurs: lu.error.flatten() });

    const dejaEnvoye = async (apprenantId: string, sujet: string) => {
      const { data, error } = await admin.from("emails").select("id").eq("apprenant_id", apprenantId).eq("type", "sent").eq("subject", sujet).limit(1);
      if (error) throw new Error("lecture_impossible");
      return (data ?? []).length > 0;
    };

    const deps: Deps = {
      maintenant: () => new Date(),
      lire: async () => {
        const reservations = await toutLire<ReservationBrute>((de, a) =>
          admin.from("reservations_pratique_actives").select("id, apprenant_id, date_choisie, type_formation, creneau").order("id").range(de, a));
        const periodes = await toutLire<PeriodePlanning>((de, a) =>
          admin.from("planning_pratique_config").select("planning_start_date, planning_end_date, excluded_days, extra_days").order("id").range(de, a));
        // Seuls les dossiers d'une réservation non passée sont lus (date comparée en texte AAAA-MM-JJ, recontrôlée ensuite).
        const hier = new Date(Date.now() - 48 * 3600 * 1000).toISOString().slice(0, 10);
        const ids = [...new Set(reservations.filter((r) => typeof r.date_choisie === "string" && r.date_choisie >= hier && typeof r.apprenant_id === "string").map((r) => r.apprenant_id as string))];
        const apprenants: ApprenantBrut[] = [];
        const dejaEnvoyes = new Set<string>();
        for (let i = 0; i < ids.length; i += 50) {
          const lot = ids.slice(i, i + 50);
          const { data, error } = await admin.from("apprenants").select("id, nom, prenom, email, deleted_at").in("id", lot);
          if (error) throw new Error("lecture_impossible");
          apprenants.push(...((data ?? []) as ApprenantBrut[]));
          const mails = await toutLire<{ apprenant_id: string; subject: string }>((de, a) =>
            admin.from("emails").select("apprenant_id, subject").in("apprenant_id", lot).eq("type", "sent")
              .like("subject", "%Confirmation formation pratique%").order("id").range(de, a));
          for (const m of mails) dejaEnvoyes.add(`${m.apprenant_id}|${m.subject}`);
        }
        return { reservations, apprenants, periodes, dejaEnvoyes };
      },
      dejaEnvoye,
      envoyer: async (e) => {
        const r = await fetch(`${url}/functions/v1/sync-outlook-emails`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${cleService}` },
          body: JSON.stringify({ action: "send", userEmail: "contact@ftransport.fr", to: e.email, subject: e.sujet, body: corpsConfirmation(e) }),
        });
        const d = await r.json();
        return { success: d?.success === true, error: d?.error };
      },
      journaliser: async (e) => {
        const { error } = await admin.from("emails").insert({
          apprenant_id: e.apprenant_id, type: "sent", subject: e.sujet, body_html: corpsConfirmation(e),
          sender_email: "contact@ftransport.fr", recipients: [e.email], sent_at: new Date().toISOString(),
        });
        if (error) throw new Error("trace_impossible");
      },
    };

    const envoiActif = Deno.env.get("RESEND_CONFIRMATIONS_ENVOI_ACTIF") === "true";
    const r = await traiter(lu.data, deps, envoiActif);
    return json(r.status, r.corps);
  } catch (e) {
    console.error("resend-confirmations:", e instanceof Error ? e.message : "erreur");
    return json(500, { success: false, code: "erreur_serveur", envoye: 0 });
  }
});
