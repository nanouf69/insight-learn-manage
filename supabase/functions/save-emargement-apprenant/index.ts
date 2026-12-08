import { createClient } from "npm:@supabase/supabase-js@2";
import { traiterRegularisation } from "./regularisation.ts";
import { signatureVide, signatureVierge } from "./signatureVide.ts";
import { dateSignatureAutorisee, SIGNATURE_PASSEE_REFUSEE } from "./dateSignature.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";


type CreneauKey = "matin" | "apres_midi" | "soir" | "soir_1" | "soir_2";

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const parseDate = (value?: string | null): Date | null => {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (/^\d{2}\/\d{2}\/\d{4}/.test(value)) {
    const [d, m, y] = value.slice(0, 10).split("/");
    return new Date(`${y}-${m}-${d}T00:00:00Z`);
  }
  return null;
};

const formatISO = (d: Date) => d.toISOString().slice(0, 10);
const isFormationContinue = (type?: string | null, formation?: string | null) => {
  const t = (type || "").toLowerCase();
  const f = (formation || "").toLowerCase();
  return /\bfc\b|fco|formation\s*continue|continue/.test(t) || /continue/.test(f);
};
const isPresentielType = (type?: string | null, formation?: string | null, creneau?: string | null) => {
  const t = (type || "").toLowerCase().trim();
  const f = (formation || "").toLowerCase().trim();
  const c = (creneau || "").toLowerCase().trim();
  const value = `${t} ${f}`;
  // Bloc dur : creneau "en-ligne" / "e-learning" => jamais présentiel (sauf si type explicitement -presentiel)
  if (/(en[-\s]?ligne|e[-\s]?learning|online)/.test(c) && !/pr[eé]sentiel/.test(value)) return false;
  if (/(^|\s)(vtc|taxi|ta|va)-e(\s|$)/.test(value) && !/-e-pr[eé]sentiel/.test(value)) return false;
  return /pr[eé]sentiel/.test(value) || /\b(vtc|taxi|ta|va)(-exam)?\b/.test(t) || /^(pa|rp|continue)[\s-]/.test(t);
};

const isEveningText = (value?: string | null): boolean => {
  const v = (value || "").toLowerCase();
  if (/soir/.test(v) || /vtc-s|cours-du-soir/.test(v)) return true;
  const m = v.match(/(\d{1,2})\s*[h:]/);
  if (m) {
    const h = parseInt(m[1], 10);
    if (!isNaN(h) && h >= 17) return true;
  }
  return false;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Session apprenant requise" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) return json({ error: "Service indisponible" }, 503);
    const supabase = createClient(supabaseUrl, serviceKey);

    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user) return json({ error: "Session apprenant invalide" }, 401);

    const body = await req.json();

    // Retired route: no authorization may grant a past learner signature.
    if (body?.regularisation_id) {
      return await traiterRegularisation(supabase, user.id, body);
    }

    const apprenantId = String(body?.apprenant_id || "");
    const demi = String(body?.demi_journee || "") as CreneauKey;
    const dateEmargement = String(body?.date_emargement || "");
    const absent = Boolean(body?.absent);
    const signature = typeof body?.signature_data_url === "string" ? body.signature_data_url : null;
    const justificatifUrl = typeof body?.justificatif_url === "string" ? body.justificatif_url : null;

    if (!apprenantId || !["matin", "apres_midi", "soir", "soir_1", "soir_2"].includes(demi) || !/^\d{4}-\d{2}-\d{2}$/.test(dateEmargement)) {
      return json({ error: "Données d'émargement invalides" }, 400);
    }
    // 16/11 : décision explicite du centre — les créneaux passés non signés de l'inscription
    // sont de nouveau signables (heure réelle, sans remplacement) ; contrôle central ci-dessous.
    if (!absent && !signature) return json({ error: "Signature requise" }, 400);
    // Une signature vide (aucun trait) n'est jamais enregistrée comme signature.
    if (!absent && signature && signatureVide(signature)) return json({ error: "Signature vide : merci de signer dans le cadre" }, 400);
    if (absent && !justificatifUrl) return json({ error: "Justificatif d'absence requis" }, 400);

    const { data: apprenant, error: apprenantError } = await supabase
      .from("apprenants")
      .select("id, auth_user_id, formation_choisie, type_apprenant, creneau_horaire, date_debut_formation, date_fin_formation, date_debut_cours_en_ligne, date_fin_cours_en_ligne")
      .eq("id", apprenantId)
      .maybeSingle();

    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: user.id,
      _role: "admin",
    });

    // Dossier lié (émargement seulement) : lien explicite posé par l'Admin, jamais déduit de l'e-mail.
    let isLinked = false;
    if (apprenant && !apprenant.auth_user_id && apprenant.auth_user_id !== user.id) {
      const { data: lien } = await supabase
        .from("emargement_dossiers_lies")
        .select("id")
        .eq("auth_user_id", user.id)
        .eq("apprenant_id", apprenantId)
        .maybeSingle();
      isLinked = Boolean(lien);
    }
    if (apprenantError || !apprenant || (apprenant.auth_user_id !== user.id && isAdmin !== true && !isLinked)) {
      return json({ error: "Accès apprenant refusé" }, 403);
    }
    const ownerUserId = String(apprenant.auth_user_id || user.id);

    const signedDate = parseDate(dateEmargement);
    const today = parseDate(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()));
    if (!signedDate || !today) return json({ error: "Date d'émargement non autorisée" }, 403);

    // Same central authorization as direct learner inserts and the popup schedule.
    const { data: controle, error: controleError } = await supabase.rpc('emargement_controle_creneau', {
      p_apprenant_id: apprenantId, p_date: dateEmargement, p_creneau: demi,
    });
    if (controleError) return json({ error: "Vérification des horaires impossible", code: controleError.code }, 503);
    if (controle?.autorise !== true) return json({ error: controle?.motif || "Signature disponible trente minutes avant le début réel du créneau", code: 'P0541' }, 403);

    const row = {
      apprenant_id: apprenantId,
      user_id: ownerUserId,
      date_emargement: dateEmargement,
      demi_journee: demi,
      signature_data_url: absent ? null : signature,
      absent,
      justificatif_url: absent ? justificatifUrl : null,
      motif_absence: absent ? (String(body?.motif_absence || "").trim() || null) : null,
      user_agent: String(body?.user_agent || "").slice(0, 500) || null,
      confirme_presence_lieu: !absent && Boolean(body?.confirme_presence_lieu),
      confirme_identite: Boolean(body?.confirme_identite),
    };

    const lireFeuilleVisible = () => supabase
      .from("emargements_fc")
      .select("id, signature_data_url, absent, signed_at, masque")
      .eq("apprenant_id", apprenantId)
      .eq("date_emargement", dateEmargement)
      .eq("demi_journee", demi)
      .eq("masque", false)
      .limit(1);
    const { data: existingRows, error: existingError } = await lireFeuilleVisible();

    if (existingError) return json({ error: existingError.message, code: existingError.code }, 400);

    const existing = existingRows?.[0];
    // Feuille visible dont l'image enregistrée est VIERGE (aucun trait) : ce n'est pas une signature.
    // L'image est archivée à l'identique puis complétée par la signature de l'élève (heure réelle), en une transaction.
    const ancienneImage = String(existing?.signature_data_url || "");
    // Validateur unique du centre : public.presentiel_signature_valide (images vides connues, format),
    // complété par le contrôle strict « PNG entièrement transparent ». L'absence est traitée séparément.
    let ancienneInvalide = false;
    if (existing?.masque === false && existing?.absent !== true && ancienneImage.trim()) {
      if (signatureVierge(ancienneImage)) ancienneInvalide = true;
      else {
        const { data: valide, error: valideError } = await supabase.rpc("presentiel_signature_valide", { u: ancienneImage });
        if (valideError) return json({ success: false, error: "Vérification de la signature enregistrée impossible", code: valideError.code }, 503);
        ancienneInvalide = valide !== true;
      }
    }
    if (ancienneInvalide) {
      if (absent) return json({ success: false, code: "feuille_vierge",
        error: "Une feuille sans signature est enregistrée pour ce créneau. Signez-le, ou contactez le centre pour une absence." }, 409);
      const { error: completerError } = await supabase.rpc("emargement_completer_feuille_vide", {
        p_emargement_id: existing.id, p_image_vierge: ancienneImage, p_signature: signature, p_auteur: user.id,
        p_user_agent: row.user_agent, p_confirme_lieu: row.confirme_presence_lieu, p_confirme_identite: row.confirme_identite,
      });
      if (completerError) return json({ success: false, error: completerError.message, code: completerError.code }, completerError.code === "P0541" ? 403 : 400);
      const { data: relu, error: reluError } = await lireFeuilleVisible();
      if (reluError) return json({ success: false, error: "Émargement non confirmé : vérification impossible", code: "relecture_emargement" }, 503);
      if (relu?.[0]?.id !== existing.id || relu[0].signature_data_url !== signature) return json({ success: false,
        error: "Aucune feuille visible signée ne confirme cet émargement. Contactez le centre.", code: "emargement_non_confirme" }, 409);
      return json({ success: true, complete: true });
    }
    // Doublon uniquement si une vraie signature valide ou une absence est déjà enregistrée.
    const hasValidSignature = (Boolean(ancienneImage.trim()) && !ancienneInvalide) || existing?.absent === true;
    if (existing?.masque === false && hasValidSignature) return json({ success: true, duplicate: true });

    if (!existing) {
      // Occupancy check only, never a signature proof: the unique slot includes
      // masked history. Do not unmask, overwrite it, or insert a conflicting row.
      const { data: maskedRows, error: maskedError } = await supabase.from("emargements_fc")
        .select("id").eq("apprenant_id", apprenantId).eq("date_emargement", dateEmargement)
        .eq("demi_journee", demi).eq("masque", true).limit(1);
      if (maskedError) return json({ error: "Vérification de la feuille impossible", code: maskedError.code }, 503);
      if (maskedRows?.length) return json({ success: false, code: "feuille_masquee",
        error: "Une feuille masquée existe pour ce créneau. Aucun nouvel émargement n'a été enregistré. Contactez le centre." }, 409);
    }

    const rowToSave = existing
      ? { ...row, signed_at: new Date().toISOString() }
      : row;

    const { error } = existing
      ? await supabase.from("emargements_fc").update(rowToSave).eq("id", existing.id).eq("masque", false)
      : await supabase.from("emargements_fc").insert(rowToSave);

    if (error && error.code !== "23505") return json({ error: error.message, code: error.code }, 400);

    // A concurrent insert or a zero-row update is not success by itself.
    const { data: confirmedRows, error: confirmedError } = await lireFeuilleVisible();
    const confirmed = confirmedRows?.[0];
    const confirmedFilled = Boolean(String(confirmed?.signature_data_url || "").trim()) || confirmed?.absent === true;
    if (confirmedError) return json({ success: false, error: "Émargement non confirmé : vérification impossible", code: "relecture_emargement" }, 503);
    if (confirmed?.masque !== false || !confirmedFilled) return json({ success: false,
      error: "Aucune feuille visible signée ne confirme cet émargement. Contactez le centre.", code: "emargement_non_confirme" }, 409);
    if (error?.code === "23505") return json({ success: true, duplicate: true });

    return json({ success: true });
  } catch (e) {
    console.error("save-emargement-apprenant error", e);
    return json({ error: "Erreur serveur pendant l'enregistrement" }, 500);
  }
});