import { blocPrerequisMail } from '../_shared/prerequisMail.ts';
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { sendBrandedEmail } from "../_shared/send-branded-email.ts";
import { trouverCompteParEmail, deciderReutilisation } from "../_shared/compte-existant.ts";
import {
  generateSetPasswordLink,
  generateUnsharedPassword,
  redactForHistory,
  setPasswordBlock,
  HISTORY_ACCESS_NOTE,
} from "../_shared/credential-secrets.ts";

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
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let targetId: string | null = null;
    try {
      const b = await req.json();
      if (b && typeof b.apprenantId === "string" && /^[0-9a-f-]{36}$/i.test(b.apprenantId)) targetId = b.apprenantId;
    } catch { /* appel cron sans corps */ }

    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = tomorrowDate.toISOString().split("T")[0];

    console.log(`[auto-send-credentials] Running for dates: today=${today}, tomorrow=${tomorrow}`);

    // Find ALL apprenants whose formation starts today OR tomorrow (J-1 send)
    // ⚠️ Pagination obligatoire : PostgREST plafonne à 1000 lignes et la base
    // contient > 3000 apprenants (des inscrits récents étaient donc ignorés).
    const apprenants: any[] = [];
    {
      const PAGE = 1000;
      let from = 0;
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { data: page, error: fetchErr } = await supabaseAdmin
          .from("apprenants")
          .select("id, nom, prenom, email, auth_user_id, dossier_principal_id, formation_choisie, type_apprenant, parcours_version, date_debut_cours_en_ligne, date_fin_cours_en_ligne, date_debut_formation, date_fin_formation")
          .not("email", "is", null)
          .is("deleted_at", null)
          .order("id", { ascending: true })
          .range(from, from + PAGE - 1);
        if (fetchErr) {
          console.error("[auto-send-credentials] Fetch error:", fetchErr);
          throw fetchErr;
        }
        apprenants.push(...(page || []));
        if (!page || page.length < PAGE) break;
        from += PAGE;
      }
      console.log(`[auto-send-credentials] ${apprenants.length} apprenants chargés (pagination)`);
    }


    // Normalisation : certaines dates sont stockées en texte au format JJ/MM/AAAA
    const normalizeDate = (value: any): string | null => {
      if (!value) return null;
      const s = String(value).trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
      const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (m) return `${m[3]}-${m[2]}-${m[1]}`;
      return null;
    };
    const minDate = (...values: Array<string | null>): string | null => {
      const list = values.filter((v): v is string => !!v);
      return list.length ? list.sort()[0] : null;
    };
    const maxDate = (...values: Array<string | null>): string | null => {
      const list = values.filter((v): v is string => !!v);
      return list.length ? list.sort()[list.length - 1] : null;
    };

    // On se base STRICTEMENT sur les dates du CRM de l'apprenant :
    // priorité aux dates "cours en ligne" si renseignées, sinon les dates de formation.
    // Plusieurs formations pour une même personne : un seul compte, actif sur un dossier à la fois.
    // Un autre dossier de cette personne n'a pas besoin d'un nouveau compte ni d'un nouveau mail d'accès.
    const racineDossier = (a: any): string => a.dossier_principal_id ?? a.id;
    const personnesAvecCompte = new Set<string>((apprenants || []).filter((a: any) => a.auth_user_id).map(racineDossier));
    const eligibleApprenants = (apprenants || []).filter((a: any) => {
      if (!a.auth_user_id && personnesAvecCompte.has(racineDossier(a))) return false;
      const debut =
        normalizeDate(a.date_debut_cours_en_ligne) ??
        normalizeDate(a.date_debut_formation);
      const fin =
        normalizeDate(a.date_fin_cours_en_ligne) ??
        normalizeDate(a.date_fin_formation);
      if (!debut) return false;
      if (debut > today) return false; // formation pas encore commencée
      if (fin && fin < today) return false; // accès terminé
      return true;
    });

    console.log(`[auto-send-credentials] Found ${eligibleApprenants.length} apprenants éligibles (dates CRM: début ≤ aujourd'hui, fin ≥ aujourd'hui)`);



    if (eligibleApprenants.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "Aucun apprenant à notifier aujourd'hui", count: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check which ones already received credentials in the last 3 days (avoid duplicates with J-1)
    // Dédoublonnage : si un email d'identifiants a déjà été envoyé (quelle que soit la date),
    // ne pas renvoyer automatiquement. L'admin peut toujours utiliser resend-credentials.
    const apprenantIds = eligibleApprenants.map((a: any) => a.id);
    // Dédoublonnage robuste : pagination complète (le cap PostgREST à 1000 lignes
    // tronquait la liste et provoquait des renvois indus) + filtre côté JS.
    const alreadySent = new Set<string>();
    {
      const CHUNK = 100;
      const PAGE = 1000;
      for (let i = 0; i < apprenantIds.length; i += CHUNK) {
        const slice = apprenantIds.slice(i, i + CHUNK);
        let from = 0;
        // eslint-disable-next-line no-constant-condition
        while (true) {
          const { data: existingEmails, error: mailErr } = await supabaseAdmin
            .from("emails")
            .select("apprenant_id, subject")
            .in("apprenant_id", slice)
            .eq("type", "sent")
            .order("id", { ascending: true })
            .range(from, from + PAGE - 1);
          if (mailErr) throw mailErr;
          for (const e of existingEmails || []) {
            if (e.apprenant_id && /identifiant/i.test(String(e.subject || ""))) {
              alreadySent.add(e.apprenant_id);
            }
          }
          if (!existingEmails || existingEmails.length < PAGE) break;
          from += PAGE;
        }
      }
    }



    // Mode ciblé (fiche élève) : un seul élève ; si aucun compte n'est lié,
    // on renvoie les identifiants même si un ancien e-mail existe.
    const toProcess = eligibleApprenants.filter((a: any) => {
      if (targetId) return a.id === targetId && (!a.auth_user_id || !alreadySent.has(a.id));
      return !alreadySent.has(a.id);
    });

    console.log(`[auto-send-credentials] ${toProcess.length} apprenants to process (${alreadySent.size} already sent)`);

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

    const results: { id: string; email: string; success: boolean; accountCreated?: boolean; error?: string; ignore?: boolean }[] = [];
    const senderEmail = "contact@ftransport.fr";
    const coursUrl = "https://insight-learn-manage.lovable.app/cours-public";

    for (const apprenant of toProcess) {
      try {
        // Mot de passe interne aléatoire, jamais communiqué (nouveau compte uniquement).
        const newPassword = generateUnsharedPassword();
        let authUserId = apprenant.auth_user_id;

        // ===== STEP 1: Create account if needed =====
        if (!authUserId) {
          console.log(`[auto-send-credentials] Creating account for ${apprenant.email}`);

          const { data: createData, error: authError } = await supabaseAdmin.auth.admin.createUser({
            email: apprenant.email,
            password: newPassword,
            email_confirm: true,
            user_metadata: {
              full_name: `${apprenant.prenom || ""} ${apprenant.nom || ""}`.trim(),
              is_apprenant: true,
            },
          });

          if (authError) {
            // If user already exists, find (all pages, case-insensitive) and reuse only if orphan
            if (authError.message.includes("already been registered")) {
              console.log(`[auto-send-credentials] User already exists for ${apprenant.email}, linking...`);
              const existingUser = await trouverCompteParEmail(apprenant.email, async (page, perPage) => {
                const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
                if (error) throw error;
                return data?.users ?? [];
              });
              let lies: { id: string; created_at: string | null }[] = [];
              if (existingUser) {
                const { data } = await supabaseAdmin.from("apprenants").select("id, created_at").eq("auth_user_id", existingUser.id);
                lies = data ?? [];
              }
              const decision = deciderReutilisation(existingUser, apprenant.id, lies);
              if (decision.action === "reutiliser") {
                // Réutilisation sans modifier le mot de passe existant.
                authUserId = decision.authUserId;
              } else {
                console.error(`[auto-send-credentials] ${apprenant.email}: ${decision.raison}`);
                // Dossier volontairement bloqué (réinscription) : ignoré avec motif, pas compté comme échec.
                results.push({ id: apprenant.id, email: apprenant.email, success: false, ignore: decision.raison.startsWith("Réinscription"), error: decision.raison });
                continue;
              }
            } else {
              console.error(`[auto-send-credentials] Account creation failed for ${apprenant.email}:`, authError.message);
              results.push({ id: apprenant.id, email: apprenant.email, success: false, error: authError.message });
              continue;
            }
          } else {
            authUserId = createData?.user?.id;
          }

          if (!authUserId) {
            results.push({ id: apprenant.id, email: apprenant.email, success: false, error: "ID auth manquant" });
            continue;
          }

          // Link auth_user_id to apprenant
          await supabaseAdmin
            .from("apprenants")
            .update({ auth_user_id: authUserId })
            .eq("id", apprenant.id);

          // Also set cours en ligne dates from the real training window if missing
          const normDebutFormation = normalizeDate(apprenant.date_debut_formation);
          const normFinFormation = normalizeDate(apprenant.date_fin_formation);
          const updates: Record<string, string> = {};
          if (normDebutFormation && !apprenant.date_debut_cours_en_ligne) {
            updates.date_debut_cours_en_ligne = normDebutFormation;
          }
          if (!apprenant.date_fin_cours_en_ligne && normFinFormation) {
            updates.date_fin_cours_en_ligne = normFinFormation;
          }
          if (Object.keys(updates).length > 0) {
            await supabaseAdmin.from("apprenants").update(updates).eq("id", apprenant.id);
          }


          console.log(`[auto-send-credentials] ✅ Account created for ${apprenant.email} (${authUserId})`);
        }
        // Compte existant : son mot de passe actuel n'est JAMAIS modifié.

        // Le mot de passe n'est jamais stocké dans le CRM : le service
        // d'authentification est la seule référence. L'élève reçoit un lien
        // sécurisé à usage unique pour définir lui-même son mot de passe.
        const setPasswordLink = await generateSetPasswordLink(
          supabaseAdmin,
          String(apprenant.email).trim().toLowerCase(),
        );

        // ===== STEP 2: Send email =====
        const rawFormation = apprenant.formation_choisie || "";
        const formationParts = rawFormation.split(" + ").map((p: string) => formationLabels[p.trim()] || p.trim()).filter(Boolean);
        const formation = formationParts.length > 0 ? formationParts.join(" + ") : "Non spécifiée";
        const effectiveStart = minDate(
          normalizeDate(apprenant.date_debut_cours_en_ligne),
          normalizeDate(apprenant.date_debut_formation)
        );
        const effectiveEnd = maxDate(
          normalizeDate(apprenant.date_fin_cours_en_ligne),
          normalizeDate(apprenant.date_fin_formation)
        );
        const dateDebut = effectiveStart || "Non définie";
        const dateFin = effectiveEnd || "Non définie";
        const prenom = apprenant.prenom || "";
        const nom = apprenant.nom || "";

        const startsTomorrow = effectiveStart === tomorrow;
        const alreadyStarted = !!effectiveStart && effectiveStart < today;

        const startPhrase = alreadyStarted
          ? "Votre formation a déjà démarré"
          : startsTomorrow
            ? "Votre formation commence demain"
            : "Votre formation commence aujourd'hui";
        const subjectLine = `🎓 ${startPhrase} – Vos identifiants de connexion`;

        const emailBody = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <div style="background-color: #1a1a2e; padding: 20px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0;">🎓 FTRANSPORT</h1>
              <p style="color: #e0e0e0; margin: 5px 0 0;">Centre de formation VTC & TAXI</p>
            </div>
            
            <div style="padding: 30px; background-color: #ffffff;">
              <h2 style="color: #1a1a2e;">Bonjour ${prenom} ${nom},</h2>
              
              <p>${startPhrase} ! 🎉 Voici vos identifiants pour accéder à vos cours en ligne.</p>
              
              <div style="background-color: #f0f9ff; border-left: 4px solid #3b82f6; padding: 15px; margin: 20px 0; border-radius: 4px;">
                <h3 style="color: #1e40af; margin-top: 0;">📋 Informations de formation</h3>
                <p><strong>Formation :</strong> ${formation}</p>
                <p><strong>Période des cours :</strong> du <strong>${dateDebut}</strong> au <strong>${dateFin}</strong></p>
              </div>
              
              ${setPasswordBlock(apprenant.email, setPasswordLink)}
              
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

              <p style="color: #6b7280; font-size: 14px;">⚠️ Nous vous recommandons de conserver ce mail et de ne pas partager vos identifiants.</p>
            </div>
            
            <div style="background-color: #f3f4f6; padding: 20px; text-align: center; font-size: 13px; color: #6b7280;">
              <p><strong>FTRANSPORT</strong> – Centre de formation VTC & TAXI</p>
              <p>86 Route de Genas, 69003 Lyon</p>
              <p>📞 04.28.29.60.91 | 📧 contact@ftransport.fr</p>
            </div>
          </div>
        `;

        await sendBrandedEmail({
          to: apprenant.email,
          subject: subjectLine,
          html: emailBody,
          replyTo: senderEmail,
        });
          // Log email — sans aucun secret exploitable
          await supabaseAdmin.from("emails").insert({
            apprenant_id: apprenant.id,
            subject: subjectLine,
            body_preview: `Bonjour ${prenom}, ${startPhrase.toLowerCase()} ! ${HISTORY_ACCESS_NOTE}.`,
            body_html: redactForHistory(emailBody, [setPasswordLink]),
            sender_email: senderEmail,
            sender_name: "FTRANSPORT",
            recipients: [apprenant.email],
            type: "sent",
            is_read: true,
            has_attachments: false,
            sent_at: new Date().toISOString(),
          });
          results.push({ id: apprenant.id, email: apprenant.email, success: true, accountCreated: !apprenant.auth_user_id });
          console.log(`[auto-send-credentials] ✅ Sent to ${apprenant.email} (account created: ${!apprenant.auth_user_id})`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[auto-send-credentials] Error for ${apprenant.email}:`, err);
        results.push({ id: apprenant.id, email: apprenant.email, success: false, error: msg });
      }
    }

    const successCount = results.filter((r) => r.success).length;
    const ignoredCount = results.filter((r: any) => r.ignore).length;
    const failCount = results.filter((r: any) => !r.success && !r.ignore).length;
    const accountsCreated = results.filter((r) => r.accountCreated).length;

    // Create admin alert
    if (results.length > 0) {
      await supabaseAdmin.from("alertes_systeme").insert({
        type: "auto_credentials",
        titre: `📧 Envoi automatique des identifiants`,
        message: `${successCount} identifiant(s) envoyé(s), ${accountsCreated} compte(s) créé(s), ${failCount} échec(s), ${ignoredCount} ignoré(s) (décision Admin requise)`,
        details: JSON.stringify(results),
      });
    }

    // Alerte e-mail au personnel si au moins un envoi a échoué
    const echecs = results.filter((r: any) => !r.success && !r.ignore);
    if (echecs.length > 0) {
      try {
        const noms = new Map(toProcess.map((a: any) => [a.id, `${a.prenom || ""} ${a.nom || ""}`.trim()]));
        const lignes = echecs.map((r) => `<li><b>${noms.get(r.id) || "?"}</b> — ${r.email} : ${r.error ?? "erreur inconnue"}</li>`).join("");
        await sendBrandedEmail({
          to: senderEmail,
          subject: `⚠️ Envoi automatique des accès : ${echecs.length} échec(s)`,
          html: `<p>L'envoi automatique des identifiants de ce matin a échoué pour :</p><ul>${lignes}</ul><p>Aucun accès n'a été envoyé à ces élèves. Action manuelle requise dans le CRM.</p>`,
          replyTo: senderEmail,
        });
      } catch (e) {
        console.error("[auto-send-credentials] Alerte personnel non envoyée:", e);
      }
    }

    console.log(`[auto-send-credentials] Done: ${successCount} sent, ${accountsCreated} accounts created, ${failCount} failed`);

    return new Response(
      JSON.stringify({ success: true, sent: successCount, accountsCreated, failed: failCount, results }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[auto-send-credentials] Fatal error:", err);
    return new Response(
      JSON.stringify({ error: msg }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
