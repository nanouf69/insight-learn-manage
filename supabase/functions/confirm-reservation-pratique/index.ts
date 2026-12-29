import { choisirEcritureReservation } from './ecritureReservation.ts';
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DAY_NAMES = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const MONTH_NAMES = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const KNOWN_EXAM_DATES = [
  "27 janvier 2026",
  "31 mars 2026",
  "26 mai 2026",
  "21 juillet 2026",
  "29 septembre 2026",
  "17 novembre 2026",
];

function normalizeText(value: string | null | undefined) {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function detectPlanningExamDate(rawDate: string | null) {
  const normalizedRaw = normalizeText(rawDate);
  if (!normalizedRaw) return null;

  return KNOWN_EXAM_DATES.find((date) => normalizedRaw.includes(normalizeText(date))) || null;
}

function formatDateFR(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  return `${DAY_NAMES[dt.getDay()]} ${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

function toIsoDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parsePratiquePeriod(period: string | null | undefined): { start: string; end: string } | null {
  if (!period) return null;

  const norm = period.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const moisMap: Record<string, number> = {
    janvier: 0,
    fevrier: 1,
    mars: 2,
    avril: 3,
    mai: 4,
    juin: 5,
    juillet: 6,
    aout: 7,
    septembre: 8,
    octobre: 9,
    novembre: 10,
    decembre: 11,
  };

  const sameMonthMatch = norm.match(/du\s+(\d+)(?:er)?\s+au\s+(\d+)(?:er)?\s+(\w+)\s+(\d{4})/);
  if (sameMonthMatch) {
    const [, d1, d2, month, year] = sameMonthMatch;
    const monthIndex = moisMap[month];
    if (monthIndex === undefined) return null;

    return {
      start: toIsoDateKey(new Date(Number(year), monthIndex, Number(d1))),
      end: toIsoDateKey(new Date(Number(year), monthIndex, Number(d2))),
    };
  }

  const multiMonthMatch = norm.match(/du\s+(\d+)(?:er)?\s+(\w+)\s+au\s+(\d+)(?:er)?\s+(\w+)\s+(\d{4})/);
  if (multiMonthMatch) {
    const [, d1, month1, d2, month2, year] = multiMonthMatch;
    const monthIndex1 = moisMap[month1];
    const monthIndex2 = moisMap[month2];
    if (monthIndex1 === undefined || monthIndex2 === undefined) return null;

    return {
      start: toIsoDateKey(new Date(Number(year), monthIndex1, Number(d1))),
      end: toIsoDateKey(new Date(Number(year), monthIndex2, Number(d2))),
    };
  }

  return null;
}

function normalizePlanningConfig<T extends { date_pratique?: string | null; planning_start_date?: string | null; planning_end_date?: string | null }>(config: T | null): T | null {
  if (!config) return config;

  const storedStart = config.planning_start_date || null;
  const storedEnd = config.planning_end_date || null;

  // If stored dates exist, always use them (admin configured manually)
  if (storedStart && storedEnd) {
    return config;
  }

  // Fallback: parse from date_pratique label
  const parsedRange = parsePratiquePeriod(config.date_pratique);
  if (parsedRange) {
    return {
      ...config,
      planning_start_date: parsedRange.start,
      planning_end_date: parsedRange.end,
    };
  }

  return config;
}

function buildDerivedPlanningConfig<T extends {
  exam_date?: string | null;
  date_pratique?: string | null;
  planning_start_date?: string | null;
  planning_end_date?: string | null;
  excluded_days?: string[] | null;
  extra_days?: string[] | null;
  extra_candidats?: string[] | null;
}>(baseConfig: T | null, resolvedExamDate: string, pratiqueDate: string): T {
  const parsedRange = parsePratiquePeriod(pratiqueDate);

  return {
    ...(baseConfig || {}),
    exam_date: resolvedExamDate,
    date_pratique: pratiqueDate,
    planning_start_date: parsedRange?.start || baseConfig?.planning_start_date || null,
    planning_end_date: parsedRange?.end || baseConfig?.planning_end_date || null,
    excluded_days: parsedRange ? [] : (baseConfig?.excluded_days || []),
    extra_days: parsedRange ? [] : (baseConfig?.extra_days || []),
    extra_candidats: parsedRange ? [] : (baseConfig?.extra_candidats || []),
  } as T;
}

function getShortDayMonth(dateStr: string) {
  const [, m, d] = dateStr.split("-").map(Number);
  const DAYS_SHORT = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
  const MONTHS_SHORT = ["jan", "fév", "mar", "avr", "mai", "jun", "jul", "aoû", "sep", "oct", "nov", "déc"];
  const dt = new Date(Number(dateStr.split("-")[0]), m - 1, d, 12);
  return `${DAYS_SHORT[dt.getDay()]} ${d} ${MONTHS_SHORT[m - 1]}`;
}

function resolveHoraires(
  type: string,
  selectedDate: string,
  config: { day_time_slots?: Record<string, { matin?: string; apresmidi?: string; am?: string; pm?: string } | string> } | null,
): string {
  const slots = config?.day_time_slots?.[selectedDate];
  if (slots) {
    const parts: string[] = [];
    if (typeof slots === "string") parts.push(slots);
    else {
      if (slots.matin || slots.am) parts.push(slots.matin || slots.am || "");
      if (slots.apresmidi || slots.pm) parts.push(slots.apresmidi || slots.pm || "");
    }
    if (parts.length > 0) return parts.join(" puis ");
  }
  // Fallback defaults
  return type === "vtc" ? "9h00 - 12h00 puis 13h00 - 16h00" : "9h00 - 12h00 puis 13h00 - 17h30";
}

function horairesPratiqueConvocation(horaires: string): string {
  return horaires.replace(/^(\s*(?:de\s*)?)(?:0?9h(?:00)?|09:00)/i, (_m, prefixe) => `${prefixe}8h45`);
}

function accueilPratique(horaires: string): string {
  const h = horaires.trim().toLowerCase().replace(/\s+/g, "");
  return /^(?:0?9h(?:00)?|09:00|0?8h45|08:45)/.test(h) ? "⏰ Accueil : 8h45\n" : "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { apprenantId, selectedDate, type, isModification, mode, examDate, pratiqueDate } = body;

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // ── LOAD MODE: fetch apprenant + reservation data for the public page ──
    if (mode === "load") {
      if (!apprenantId) {
        return new Response(JSON.stringify({ error: "Missing apprenantId" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const [{ data: appData, error: appErr }, { data: existingRes }, { data: allRes }] = await Promise.all([
        supabase
          .from("apprenants")
          .select("id, prenom, nom, type_apprenant, date_examen_theorique")
          .eq("id", apprenantId)
          .is("deleted_at", null)
          .single(),
        supabase
          .from("reservations_pratique_actives")
          .select("date_choisie")
          .eq("apprenant_id", apprenantId)
          .maybeSingle(),
        supabase
          .from("reservations_pratique_actives")
          .select("date_choisie, type_formation"),
      ]);

      if (appErr || !appData) {
        return new Response(JSON.stringify({ error: "Apprenant non trouvé" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const resolvedExamDate = examDate || detectPlanningExamDate(appData.date_examen_theorique);
      let config = null;
      let allApprenants: unknown[] = [];
      let examApprenants: unknown[] = [];
      let deplacesSession: unknown[] = [];
      let deplacesApprenants: unknown[] = [];
      let dejaFormes: unknown[] = [];
      let existingSessions: unknown[] = [];

      if (resolvedExamDate) {
        let latestConfig = null;

        if (pratiqueDate) {
          const { data: explicitConfig, error: explicitConfigError } = await supabase
            .from("planning_pratique_config")
            .select("*")
            .eq("exam_date", resolvedExamDate)
            .eq("date_pratique", pratiqueDate)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (explicitConfigError) throw explicitConfigError;
          config = normalizePlanningConfig(explicitConfig);
        }

        if (!config || pratiqueDate) {
          const { data: fetchedLatestConfig, error: latestConfigError } = await supabase
            .from("planning_pratique_config")
            .select("*")
            .eq("exam_date", resolvedExamDate)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (latestConfigError) throw latestConfigError;
          latestConfig = fetchedLatestConfig;
        }

        if (!config && pratiqueDate) {
          config = normalizePlanningConfig(buildDerivedPlanningConfig(latestConfig, resolvedExamDate, pratiqueDate));
        }

        if (!config) {
          config = normalizePlanningConfig(latestConfig);
        }

        if (config) {
          const [allAppsResult, examAppsResult, deplacesSessionResult, deplacesApprenantsResult, dejaFormesResult, existingSessionsResult] = await Promise.all([
            supabase
              .from("apprenants")
              .select("id, prenom, nom, type_apprenant, date_examen_theorique, resultat_examen, resultat_examen_pratique")
              .is("deleted_at", null)
              .order("nom", { ascending: true }),
            supabase
              .from("apprenants")
              .select("id, prenom, nom, type_apprenant, date_examen_theorique, resultat_examen, resultat_examen_pratique")
              .ilike("date_examen_theorique", `%${resolvedExamDate}%`)
              .is("deleted_at", null)
              .order("nom", { ascending: true }),
            supabase
              .from("session_apprenants")
              .select("apprenant_id, sessions!inner(type_session)")
              .eq("presence_pratique", "deplace")
              .eq("sessions.type_session", "pratique"),
            supabase
              .from("apprenants")
              .select("id")
              .eq("resultat_examen_pratique", "deplace")
              .is("deleted_at", null),
            supabase
              .from("session_apprenants")
              .select("apprenant_id, sessions!inner(type_session)")
              .eq("sessions.type_session", "pratique")
              .eq("presence_pratique", "present"),
            supabase
              .from("sessions")
              .select("id, date_debut, date_fin, type_session, nom")
              .neq("type_session", "pratique")
              .gte("date_fin", config.planning_start_date)
              .lte("date_debut", config.planning_end_date),
          ]);

          if (allAppsResult.error || examAppsResult.error || deplacesSessionResult.error || deplacesApprenantsResult.error || dejaFormesResult.error || existingSessionsResult.error) {
            throw allAppsResult.error || examAppsResult.error || deplacesSessionResult.error || deplacesApprenantsResult.error || dejaFormesResult.error || existingSessionsResult.error;
          }

          allApprenants = allAppsResult.data || [];
          examApprenants = examAppsResult.data || [];
          deplacesSession = deplacesSessionResult.data || [];
          deplacesApprenants = deplacesApprenantsResult.data || [];
          dejaFormes = dejaFormesResult.data || [];
          existingSessions = existingSessionsResult.data || [];
        }
      }

      return new Response(JSON.stringify({
        apprenant: appData,
        existingReservation: existingRes || null,
        allReservations: allRes || [],
        resolvedExamDate,
        config,
        allApprenants,
        examApprenants,
        deplacesSession,
        deplacesApprenants,
        dejaFormes,
        existingSessions,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── CONFIRM MODE ──
    if (!apprenantId || !selectedDate || !type) {
      return new Response(JSON.stringify({ error: "Missing parameters" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    // 1. Get apprenant info
    const { data: apprenant, error: appErr } = await supabase
      .from("apprenants")
      .select("id, prenom, nom, email, type_apprenant")
      .eq("id", apprenantId)
      .single();

    if (appErr || !apprenant) {
      return new Response(JSON.stringify({ error: "Apprenant not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1b. Enforce per-day capacity (max_per_day_map / max_per_day from planning config)
    {
      const { data: appForCap } = await supabase
        .from("apprenants")
        .select("date_examen_theorique")
        .eq("id", apprenantId)
        .single();
      const resolvedExamForCap = examDate || detectPlanningExamDate(appForCap?.date_examen_theorique);
      if (resolvedExamForCap) {
        let capCfg = null;
        if (pratiqueDate) {
          const { data: exactCapCfg } = await supabase
            .from("planning_pratique_config")
            .select("max_per_day, max_per_day_map")
            .eq("exam_date", resolvedExamForCap)
            .eq("date_pratique", pratiqueDate)
            .maybeSingle();
          capCfg = exactCapCfg;
        }
        if (!capCfg) {
          const { data: latestCapCfg } = await supabase
            .from("planning_pratique_config")
            .select("max_per_day, max_per_day_map")
            .eq("exam_date", resolvedExamForCap)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          capCfg = latestCapCfg;
        }
        const defaultMax = (capCfg?.max_per_day as number | null) ?? 3;
        const perDayMap = (capCfg?.max_per_day_map as Record<string, number> | null) || {};
        const dayMax = perDayMap[selectedDate] ?? defaultMax;

        const { data: dayResas } = await supabase
          .from("reservations_pratique_actives")
          .select("apprenant_id, type_formation")
          .eq("date_choisie", selectedDate);
        const sameTypeCount = (dayResas || []).filter(
          (r: any) => String(r.type_formation).toLowerCase() === String(type).toLowerCase()
            && r.apprenant_id !== apprenantId,
        ).length;
        if (sameTypeCount >= dayMax) {
          return new Response(JSON.stringify({
            error: `Cette journée est complète (${dayMax} candidats max pour ${String(type).toUpperCase()}). Merci de choisir une autre date.`,
            code: "DAY_FULL",
          }), {
            status: 409,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // 2. Existing released originals are archived by the move; never overwrite an active first confirmation.
    const { data: rawReservation, error: rawError } = await supabase.from('reservations_pratique')
      .select('id,liberee_le').eq('apprenant_id', apprenantId).maybeSingle();
    if (rawError) throw rawError;
    const ecriture = choisirEcritureReservation(rawReservation, isModification === true);
    if (ecriture === 'modifier') {
      // Remove from old session first
      const { data: oldRes } = await supabase
        .from("reservations_pratique_actives")
        .select("date_choisie")
        .eq("apprenant_id", apprenantId)
        .maybeSingle();

      if (oldRes) {
        // Find old session and remove apprenant
        const { data: oldSession } = await supabase
          .from("sessions")
          .select("id")
          .eq("type_session", "pratique")
          .eq("date_debut", oldRes.date_choisie)
          .eq("date_fin", oldRes.date_choisie)
          .maybeSingle();

        if (oldSession) {
          await supabase
            .from("session_apprenants")
            .delete()
            .eq("apprenant_id", apprenantId)
            .eq("session_id", oldSession.id);
        }
      }

      const { error: updateErr } = await supabase
        .from("reservations_pratique")
        .update({ date_choisie: selectedDate, type_formation: type, liberee_le: null })
        .eq("apprenant_id", apprenantId);

      if (updateErr) throw updateErr;
    } else if (ecriture === 'reprendre') {
      const { data: saved, error: rebookError } = await supabase.from('reservations_pratique')
        .update({date_choisie:selectedDate,type_formation:type,liberee_le:null})
        .eq('id',rawReservation!.id).eq('liberee_le',rawReservation!.liberee_le!)
        .select('id').single();
      if (rebookError || !saved) throw rebookError ?? new Error('Réservation modifiée depuis votre choix : rechargez.');
    } else {
      const { error: insertErr } = await supabase.from('reservations_pratique')
        .insert({apprenant_id:apprenantId,date_choisie:selectedDate,type_formation:type});
      if (insertErr) throw insertErr;
    }

    // 3. Update date_examen_pratique
    await supabase
      .from("apprenants")
      .update({ date_examen_pratique: selectedDate })
      .eq("id", apprenantId);

    // 3b. Load planning config for time slots
    const { data: appForExam } = await supabase
      .from("apprenants")
      .select("date_examen_theorique")
      .eq("id", apprenantId)
      .single();

    let planningConfig: { day_time_slots?: Record<string, { matin?: string; apresmidi?: string; am?: string; pm?: string } | string> } | null = null;
    const resolvedExam = examDate || detectPlanningExamDate(appForExam?.date_examen_theorique);
    if (resolvedExam) {
      if (pratiqueDate) {
        const { data: exactCfgData } = await supabase
          .from("planning_pratique_config")
          .select("day_time_slots")
          .eq("exam_date", resolvedExam)
          .eq("date_pratique", pratiqueDate)
          .maybeSingle();
        planningConfig = exactCfgData;
      }
      if (!planningConfig) {
        const { data: cfgData } = await supabase
          .from("planning_pratique_config")
          .select("day_time_slots")
          .eq("exam_date", resolvedExam)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        planningConfig = cfgData;
      }
    }

    // 4. Find or create the session for this date
    const formationLabel = type === "vtc" ? "VTC" : "TAXI";
    const shortDate = getShortDayMonth(selectedDate);
    const sessionName = `Formation pratique ${formationLabel} - ${shortDate}`;

    let { data: existingSession } = await supabase
      .from("sessions")
      .select("id")
      .eq("type_session", "pratique")
      .eq("date_debut", selectedDate)
      .eq("date_fin", selectedDate)
      .ilike("nom", `%${formationLabel}%`)
      .maybeSingle();

    let sessionId: string;

    if (existingSession) {
      sessionId = existingSession.id;
    } else {
      // Also check for any pratique session on that date
      const { data: anySession } = await supabase
        .from("sessions")
        .select("id")
        .eq("type_session", "pratique")
        .eq("date_debut", selectedDate)
        .eq("date_fin", selectedDate)
        .maybeSingle();

      if (anySession) {
        sessionId = anySession.id;
      } else {
        // Create the session
        const { data: newSession, error: createErr } = await supabase
          .from("sessions")
          .insert({
            nom: sessionName,
            type_session: "pratique",
            date_debut: selectedDate,
            date_fin: selectedDate,
            heure_debut: "09:00",
            // Pratique VTC/TAXI : 9h-12h / 13h-16h strict (Planning pratique).
            heure_fin: "16:00",
            places_disponibles: 3,
            statut: "planifiee",
            lieu: "86 Route de Genas, 69003 Lyon",
          })
          .select("id")
          .single();

        if (createErr) throw createErr;
        sessionId = newSession.id;
      }
    }

    // 5. Add apprenant to session (ignore if already there)
    const { data: existingLink } = await supabase
      .from("session_apprenants")
      .select("id")
      .eq("apprenant_id", apprenantId)
      .eq("session_id", sessionId)
      .maybeSingle();

    if (!existingLink) {
      await supabase.from("session_apprenants").insert({
        apprenant_id: apprenantId,
        session_id: sessionId,
        presence_pratique: "en_attente",
      });
    }

    // Le planning fait foi dans toutes les sessions compatibles du jour, pas
    // seulement dans la session générique utilisée par ce portail. Cet appel
    // est additif et ne déclenche aucun email supplémentaire.
    const { error: reconciliationError } = await supabase.rpc("reconcilier_inscriptions_pratique", {
      p_depuis: selectedDate,
    });
    if (reconciliationError) {
      console.error("Réconciliation des sessions pratiques impossible:", reconciliationError);
    }

    // 6. Format email content
    const dateStr = formatDateFR(selectedDate);
    const horairesEnregistres = resolveHoraires(type, selectedDate, planningConfig);
    const horaires = horairesPratiqueConvocation(horairesEnregistres);
    const accueil = accueilPratique(horairesEnregistres);
    const exerciceLink = type === "vtc" ? "https://app.formative.com/join/DNFDZS" : "https://app.formative.com/join/ZT924H";
    const exerciceNom = type === "vtc"
      ? '"Formation Pratique VTC" : Quizz Lyon et Questions à apprendre'
      : '"Formation Pratique TAXI" : QCM Taximètre, Cas pratique, Quizz Lyon et Questions à apprendre';

    const actionLabel = isModification ? "Modification" : "Confirmation";

    // 7. Send confirmation email to apprenant
    if (apprenant.email) {
      const subject = `${actionLabel} de votre date de formation pratique ${formationLabel} - ${apprenant.prenom} ${apprenant.nom}`;
      const body = `Bonjour ${apprenant.prenom},\n\nNous ${isModification ? "confirmons la modification de" : "confirmons"} votre inscription à la journée de formation pratique ${formationLabel} :\n\n📅 Date : ${dateStr}\n🕐 Horaires : ${horaires}\n${accueil}📍 Lieu : 86 Route de Genas, 69003 Lyon\n🍽️ Pause déjeuner : Confluences (12h - 13h)\n\n📚 Rappel important :\nMerci de bien réviser les exercices suivants dans ${exerciceNom}.\nLien : ${exerciceLink}\n\nCordialement,\n\nFTRANSPORT\nCentre de formation\n86 Route de Genas 69003 Lyon\n📞 04.28.29.60.91\nSur rendez-vous`;

      try {
        const { data: emailResult, error: emailError } = await supabase.functions.invoke("sync-outlook-emails", {
          body: { action: "send", userEmail: "contact@ftransport.fr", to: apprenant.email, subject, body, apprenantId },
        });
        if (emailError || emailResult?.success === false) {
          console.error("Email apprenant failed:", emailError || emailResult);
        }
      } catch (e) {
        console.error("Email apprenant failed:", e);
      }
    }

    // 8. Send notification email to admin
    const adminSubject = `📋 ${actionLabel} réservation pratique ${formationLabel} — ${apprenant.prenom} ${apprenant.nom}`;
    const adminBody = `${actionLabel} de réservation pratique :\n\n👤 Apprenant : ${apprenant.prenom} ${apprenant.nom}\n📧 Email : ${apprenant.email || "Non renseigné"}\n🏷️ Formation : ${formationLabel}\n📅 Date choisie : ${dateStr}\n🕐 Horaires : ${horaires}\n\n📌 L'apprenant a été automatiquement ajouté à la session "${sessionName}" dans le planning.`;

    try {
      const { data: adminEmailResult, error: adminEmailError } = await supabase.functions.invoke("sync-outlook-emails", {
        body: { action: "send", userEmail: "contact@ftransport.fr", to: "contact@ftransport.fr", subject: adminSubject, body: adminBody },
      });
      if (adminEmailError || adminEmailResult?.success === false) {
        console.error("Admin notification email failed:", adminEmailError || adminEmailResult);
      }
    } catch (e) {
      console.error("Admin notification email failed:", e);
    }

    return new Response(JSON.stringify({ success: true, sessionId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("confirm-reservation-pratique error:", err);
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("Journée complète")) {
      return new Response(JSON.stringify({ error: message, code: "DAY_FULL" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});