import { blocPrerequisMail } from '../_shared/prerequisMail.ts';
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { sendBrandedEmail } from "../_shared/send-branded-email.ts";
import { reactiverSiDesactive, depsReactivation } from "../_shared/reactivationCompte.ts";
import { redactForHistory, HISTORY_ACCESS_NOTE, generateSetPasswordLink, setPasswordBlock, generateEasyPassphrase, refusLienTropRecent } from "../_shared/credential-secrets.ts";
import { MOTS_PHRASE_DE_PASSE } from "../_shared/passphrase-words.ts";
import { changerEmail } from "../_shared/changementEmail.ts";
import { depsChangementEmail } from "../_shared/changementEmailDeps.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Deux modes, jamais de relecture ni de stockage du mot de passe :
// - "reset_link"     : l'élève reçoit un lien sécurisé et définit lui-même son mot de passe.
// - "temp_password"  : un mot de passe temporaire est généré, appliqué au compte, envoyé par
//                      email et affiché UNE SEULE FOIS à l'administrateur. Jamais mémorisé.
// Compatibilité ascendante : reset_password=true => temp_password, sinon reset_link.
type Mode = "reset_link" | "temp_password";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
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

    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: claimsErr } = await callerClient.auth.getClaims(token);
    if (claimsErr || !claims?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Non autorisé" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", {
      _user_id: claims.claims.sub,
      _role: "admin",
    });

    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Réservé aux administrateurs" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { apprenant_id } = body;
    const mode: Mode =
      body.mode === "reset_link" || body.mode === "temp_password"
        ? body.mode
        : body.reset_password
          ? "temp_password"
          : "reset_link";
    console.log("[resend-credentials] request", { apprenant_id, mode });

    if (!apprenant_id) {
      return new Response(
        JSON.stringify({ error: "apprenant_id requis" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch apprenant
    const { data: apprenant, error: appErr } = await supabaseAdmin
      .from("apprenants")
      .select("*")
      .eq("id", apprenant_id)
      .single();

    if (appErr || !apprenant) {
      return new Response(
        JSON.stringify({ error: "Apprenant non trouvé" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!apprenant.auth_user_id) {
      return new Response(
        JSON.stringify({ error: "Cet apprenant n'a pas de compte" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!apprenant.email) {
      return new Response(
        JSON.stringify({ error: "Cet apprenant n'a pas d'email" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const accessUpdates: Record<string, string> = {};
    if (apprenant.date_debut_formation && (!apprenant.date_debut_cours_en_ligne || apprenant.date_debut_cours_en_ligne < apprenant.date_debut_formation)) {
      accessUpdates.date_debut_cours_en_ligne = apprenant.date_debut_formation;
    }
    if (!apprenant.date_fin_cours_en_ligne && apprenant.date_fin_formation) {
      accessUpdates.date_fin_cours_en_ligne = apprenant.date_fin_formation;
    }
    if (Object.keys(accessUpdates).length > 0) {
      await supabaseAdmin.from("apprenants").update(accessUpdates).eq("id", apprenant_id);
      Object.assign(apprenant, accessUpdates);
    }

    // L'identifiant de connexion suit l'adresse de la fiche, par la logique unique
    // (collisions refusées, compte et fiche ensemble, journal) — jamais de mise à jour partielle.
    const sync = await changerEmail(depsChangementEmail(supabaseAdmin), {
      apprenantId: apprenant_id, email: apprenant.email, origine: "renvoi_identifiants", acteur: claims.claims.sub, sansAvisNouvelle: true,
    });
    if (sync.ok === false) {
      return new Response(
        JSON.stringify({ error: sync.message, code: sync.code }),
        { status: sync.http, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const targetEmail = sync.email;
    apprenant.email = sync.email;

    // Compte désactivé à la main : l'envoi des accès par un administrateur le réactive (jamais un compte fermé après attestation).
    const reactivation = await reactiverSiDesactive(depsReactivation(supabaseAdmin), {
      apprenantId: apprenant_id, userId: apprenant.auth_user_id, acteur: claims.claims.sub,
      archiveAt: apprenant.compte_cours_archive_at ?? null, archivePar: apprenant.compte_cours_archive_par ?? null,
      emailsBloques: apprenant.emails_bloques === true, autorise: body.debloquer === true,
    });
    if (reactivation.etat === "refus") {
      return new Response(
        JSON.stringify({ error: reactivation.message, code: reactivation.code }),
        { status: reactivation.http, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const compteDebloque = reactivation.etat === "debloque";

    let tempPassword: string | null = null;
    let resetLink: string | null = null;

    if (mode === "temp_password") {
      // Génère un mot de passe temporaire facile à saisir (mots minuscules + chiffres),
      // l'applique au compte, ne le stocke JAMAIS.
      const generated = generateEasyPassphrase(MOTS_PHRASE_DE_PASSE);
      const { error: pwdErr } = await supabaseAdmin.auth.admin.updateUserById(
        apprenant.auth_user_id,
        { password: generated }
      );
      if (pwdErr) {
        return new Response(
          JSON.stringify({ error: pwdErr.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      tempPassword = generated;
    } else {
      // Lien sécurisé : l'élève définit lui-même son mot de passe.
      // Pas de second mail juste après le premier (double clic, deux boutons).
      const { data: compte } = await supabaseAdmin.auth.admin.getUserById(apprenant.auth_user_id);
      const refus = refusLienTropRecent(compte?.user?.recovery_sent_at);
      if (refus) {
        return new Response(
          JSON.stringify({ error: refus, code: "lien_deja_envoye" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      try {
        resetLink = await generateSetPasswordLink(supabaseAdmin, targetEmail);
      } catch (linkErr: any) {
        return new Response(
          JSON.stringify({ error: linkErr?.message || "Impossible de générer le lien sécurisé" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    const formationLabels: Record<string, string> = {
      "vtc": "Formation VTC Présentiel",
      "vtc-exam": "Formation VTC Présentiel (avec examen)",
      "taxi": "Formation TAXI Présentiel",
      "taxi-exam": "Formation TAXI Présentiel (avec examen)",
      "passerelle-taxi": "Passerelle TAXI → VTC (TA)",
      "vtc-elearning-1099": "Formation VTC E-learning",
      "vtc-elearning": "Formation VTC E-learning (avec examen)",
      "taxi-elearning": "Formation TAXI E-learning",
      "passerelle-taxi-elearning": "Passerelle TAXI → VTC E-learning (TA)",
      "passerelle-vtc-elearning": "Passerelle VTC → TAXI E-learning (VA)",
      "vtc-cours-du-soir": "Formation VTC Cours du soir",
      "vtc-e-presentiel": "Formation VTC E (Présentiel)",
      "taxi-e-presentiel": "Formation TAXI E (Présentiel)",
      "ta-e-presentiel": "Formation TA E (Présentiel)",
      "continue-vtc": "Formation Continue VTC",
      "continue-taxi": "Formation Continue TAXI",
      "repassage-theorique": "Repassage examen théorique",
      "repassage-pratique": "Repassage examen pratique",
      "passage-pratique": "Passage examen pratique",
    };
    const rawFormation = apprenant.formation_choisie || "";
    const formationParts = rawFormation.split(" + ").map((p: string) => formationLabels[p.trim()] || p.trim()).filter(Boolean);
    const formation = formationParts.length > 0 ? formationParts.join(" + ") : "Non spécifiée";
    const dateDebut = apprenant.date_debut_formation || apprenant.date_debut_cours_en_ligne || "Non définie";
    const dateFin = apprenant.date_fin_cours_en_ligne || apprenant.date_fin_formation || "Non définie";
    const prenom = apprenant.prenom || "";
    const nom = apprenant.nom || "";
    const coursUrl = "https://insight-learn-manage.lovable.app/cours-public";

    const accessBlock = mode === "temp_password"
      ? `
        <div style="background-color: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0; border-radius: 4px;">
          <h3 style="color: #92400e; margin-top: 0;">🔐 Vos identifiants de connexion</h3>
          <p><strong>Email :</strong> ${apprenant.email}</p>
          <p><strong>Mot de passe temporaire :</strong> <code style="background: #e5e7eb; padding: 2px 8px; border-radius: 4px; font-size: 16px; letter-spacing: 1px;">${tempPassword}</code></p>
          <p style="color: #92400e; font-size: 14px;">🔑 Pour votre sécurité, changez ce mot de passe dès votre première connexion (bouton « Changer le mot de passe » dans votre espace).</p>
        </div>`
      : setPasswordBlock(apprenant.email, resetLink ?? "");

    const emailBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background-color: #1a1a2e; padding: 20px; text-align: center;">
          <h1 style="color: #ffffff; margin: 0;">🎓 FTRANSPORT</h1>
          <p style="color: #e0e0e0; margin: 5px 0 0;">Centre de formation VTC & TAXI</p>
        </div>

        <div style="padding: 30px; background-color: #ffffff;">
          <h2 style="color: #1a1a2e;">Bonjour ${prenom} ${nom},</h2>

          <p>Voici vos accès à la plateforme de cours en ligne. 📚</p>

          <div style="background-color: #f0f9ff; border-left: 4px solid #3b82f6; padding: 15px; margin: 20px 0; border-radius: 4px;">
            <h3 style="color: #1e40af; margin-top: 0;">📋 Informations de formation</h3>
            <p><strong>Formation :</strong> ${formation}</p>
            <p><strong>Période des cours :</strong> du <strong>${dateDebut}</strong> au <strong>${dateFin}</strong></p>
          </div>

          ${accessBlock}

          <div style="text-align: center; margin: 30px 0;">
            <a href="${coursUrl}" style="background-color: #3b82f6; color: #ffffff; text-decoration: none; padding: 14px 30px; border-radius: 8px; font-size: 16px; font-weight: bold; display: inline-block;">
              🚀 Accéder aux cours en ligne
            </a>
          </div>

          <div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 15px; margin: 20px 0; border-radius: 4px;">
            <h3 style="color: #991b1b; margin-top: 0;">💰 Frais d'examen en cas d'échec (à votre charge) :</h3>
            <p>Examen complet CMA TAXI/VTC : 241 € en 2026 ; 246 € à partir du 1er janvier 2027. Les tarifs de repassage et de mobilité professionnelle sont distincts.</p>
            <p style="margin: 5px 0;">• <strong>Examen théorique :</strong> environ 240 €</p>
            <p style="margin: 5px 0;">• <strong>Examen pratique :</strong> environ 220 €</p>
          </div>

          ${blocPrerequisMail(apprenant as any)}

          <p style="color: #6b7280; font-size: 14px;">⚠️ Nous vous recommandons de ne pas partager vos identifiants.</p>
        </div>

        <div style="background-color: #f3f4f6; padding: 20px; text-align: center; font-size: 13px; color: #6b7280;">
          <p><strong>FTRANSPORT</strong> – Centre de formation VTC & TAXI</p>
          <p>86 Route de Genas, 69003 Lyon</p>
          <p>📞 04.28.29.60.91 | 📧 contact@ftransport.fr</p>
        </div>
      </div>
    `;

    let emailSent = false;
    try {
      const senderEmail = "contact@ftransport.fr";
      const emailSubject = mode === "temp_password"
        ? "Votre accès à la plateforme FTRANSPORT"
        : "🔑 Définissez votre mot de passe FTRANSPORT";
      await sendBrandedEmail({
        to: apprenant.email,
        subject: emailSubject,
        html: emailBody,
        replyTo: senderEmail,
      });
      emailSent = true;
      // Historique : jamais le mot de passe temporaire ni le lien personnel.
      await supabaseAdmin.from("emails").insert({
        apprenant_id: apprenant_id,
        subject: emailSubject,
        body_preview: `Bonjour ${prenom}, voici vos accès à la plateforme de cours en ligne. ${HISTORY_ACCESS_NOTE}.`,
        body_html: redactForHistory(emailBody, [tempPassword, resetLink]),
        sender_email: senderEmail,
        sender_name: "FTRANSPORT",
        recipients: [apprenant.email],
        type: "sent",
        is_read: true,
        has_attachments: false,
        sent_at: new Date().toISOString(),
      });
    } catch (emailErr) {
      console.error("Email error:", emailErr);
    }

    return new Response(
      JSON.stringify({
        success: true,
        mode,
        password: tempPassword || undefined,
        email: apprenant.email,
        emailSent,
        compte_debloque: compteDebloque,
        message: (compteDebloque ? "Compte réactivé. " : "") + (emailSent
          ? mode === "temp_password"
            ? `Mot de passe temporaire envoyé à ${apprenant.email}`
            : `Lien sécurisé envoyé à ${apprenant.email}`
          : mode === "temp_password"
            ? `Mot de passe temporaire appliqué mais l'email n'a pas pu être envoyé`
            : `L'email n'a pas pu être envoyé`),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
