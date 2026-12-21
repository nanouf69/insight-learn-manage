// « Mot de passe oublié » : envoie le lien de 48 h (usage unique) au titulaire du compte.
// Appel public : aucune information sur l'existence d'un compte n'est renvoyée ; un seul mail par compte toutes les 2 minutes.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { demanderLienOubli } from "../_shared/motDePasseOublie.ts";
import { trouverCompteParEmail } from "../_shared/compte-existant.ts";
import { generateSetPasswordLink, refusLienTropRecent, setPasswordBlock } from "../_shared/credential-secrets.ts";
import { sendBrandedEmail } from "../_shared/send-branded-email.ts";

const Corps = z.object({ email: z.string().min(3).max(254) });
const json = (status: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Méthode non autorisée" });
  const lu = Corps.safeParse(await req.json().catch(() => null));
  if (!lu.success) return json(400, { error: lu.error.flatten().fieldErrors });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const issue = await demanderLienOubli({
      async compte(email) {
        const u: any = await trouverCompteParEmail(email, async (page, perPage) => {
          const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
          if (error) throw new Error(error.message);
          return data?.users ?? [];
        });
        if (!u?.email) return null;
        return { id: u.id, email: u.email, bloque: !!u.banned_until && new Date(u.banned_until) > new Date(), dernierLien: u.recovery_sent_at ?? null };
      },
      lien: (email) => generateSetPasswordLink(admin, email),
      tropRecent: (d) => refusLienTropRecent(d),
      async envoyer(email, lien) {
        await sendBrandedEmail({
          to: email,
          subject: "Choisissez votre nouveau mot de passe",
          html: `<p>Bonjour,</p><p>Vous avez demandé à choisir un nouveau mot de passe pour votre compte FTRANSPORT. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.</p>${setPasswordBlock(email, lien)}`,
        });
      },
    }, lu.data.email);
    console.log("mot-de-passe-oublie", issue);
  } catch (e) {
    console.error("mot-de-passe-oublie", (e as Error)?.message);
  }
  // Même réponse dans tous les cas : ne révèle pas si un compte existe.
  return json(200, { ok: true });
});
