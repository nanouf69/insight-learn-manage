import { supabase } from "@/integrations/supabase/client";

/**
 * Verrou des attestations de formation continue (VTC/TAXI) : le serveur vérifie que
 * chaque demi-journée (matin + après-midi) de chaque jour de la session est réellement
 * signée et enregistrée. Erreur de lecture = refus (jamais « autorisé par défaut »).
 */
export interface CreneauManquant { date: string; creneau: string }
export interface ControleAttestationFC { autorise: boolean; requis?: number; signes?: number; session_id?: string; manquants: CreneauManquant[]; motif?: string | null; /** Jours signés retenus sur plusieurs sessions de la personne. */ dates?: string[]; dates_a_confirmer?: string[] }

const LIBELLE: Record<string, string> = { matin: "matin", apres_midi: "après-midi" };
const dateFr = (iso: string) => { const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };

export function messageRefusAttestationFC(c: ControleAttestationFC): string {
  if (c.manquants?.length) {
    const liste = c.manquants.map((x) => `${dateFr(x.date)} ${LIBELLE[x.creneau] ?? x.creneau}`).join(", ");
    return `Attestation bloquée : ${c.signes ?? 0}/${c.requis ?? "?"} émargements signés. Manquant : ${liste}.`;
  }
  if (c.dates_a_confirmer?.length) return `Attestation bloquée : ${c.signes ?? 0} signatures trouvées, présence du ${c.dates_a_confirmer.map(dateFr).join(" et du ")} à confirmer avec « Débloquer ».`;
  return `Attestation bloquée : ${c.motif || "émargements non vérifiés"}.`;
}

export async function controlerAttestationFC(apprenantId: string | null | undefined, sessionId?: string): Promise<ControleAttestationFC> {
  if (!apprenantId) return { autorise: false, manquants: [], motif: "apprenant non identifié" };
  try {
    const { data, error } = sessionId
      ? await (supabase as any).rpc("attestation_fc_autorisee_session", { p_apprenant: apprenantId, p_session: sessionId })
      : await (supabase as any).rpc("attestation_fc_autorisee", { p_apprenant: apprenantId });
    if (error || !data) return { autorise: false, manquants: [], motif: "vérification des émargements impossible, réessayez" };
    return { autorise: data.autorise === true, requis: data.requis, signes: data.signes, session_id: data.session_id, manquants: data.manquants ?? [], motif: data.motif,
      ...(data.dates?.length ? { dates: data.dates } : {}), ...(data.dates_a_confirmer?.length ? { dates_a_confirmer: data.dates_a_confirmer } : {}) };
  } catch {
    return { autorise: false, manquants: [], motif: "vérification des émargements impossible, réessayez" };
  }
}

/** Décision de l'administrateur sur les jours proposés ; les signatures restent inchangées. */
export async function confirmerDatesAttestationFC(apprenantId: string, dates: string[]): Promise<void> {
  const { data, error } = await (supabase as any).rpc("attestation_fc_confirmer_dates", { p_apprenant: apprenantId, p_dates: dates });
  if (error || data?.autorise !== true) throw new Error(error?.message || "Dates non confirmées, réessayez.");
}

export const listeDatesFr = (dates: string[]) => dates.map(dateFr).join(" et le ");

/** Le contrôle serveur prouve les deux créneaux de chacun des jours ouvrés
 * de cette session précise, y compris les feuilles papier vérifiées. */
export function datesPresenceFCControlees(c: ControleAttestationFC, debut: string, fin: string): string[] {
  if (!c.autorise || c.manquants.length || !/^\d{4}-\d{2}-\d{2}$/.test(debut) || !/^\d{4}-\d{2}-\d{2}$/.test(fin)) {
    throw new Error("Dates de présence signées non vérifiées.");
  }
  const start = new Date(`${debut}T00:00:00Z`);
  const end = new Date(`${fin}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start || start.toISOString().slice(0, 10) !== debut || end.toISOString().slice(0, 10) !== fin || end.getTime() - start.getTime() > 366 * 86400000) {
    throw new Error("Dates de session FC invalides.");
  }
  const dates: string[] = [];
  for (const day = new Date(start); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) dates.push(day.toISOString().slice(0, 10));
  }
  if (!dates.length || c.requis !== dates.length * 2 || c.signes !== c.requis) {
    throw new Error("Deux signatures par jour doivent être confirmées avant de générer l’attestation FC.");
  }
  return dates;
}

export async function chargerDatesPresenceAttestationFC(apprenantId: string, sessionId?: string): Promise<string[]> {
  const controle = await controlerAttestationFC(apprenantId, sessionId);
  if (!controle.autorise) throw new Error(messageRefusAttestationFC(controle));
  if (controle.dates) {
    if (controle.manquants.length || !controle.requis || controle.signes !== controle.requis || !controle.dates.length || !controle.dates.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) {
      throw new Error("Dates de présence signées non vérifiées.");
    }
    return [...controle.dates].sort();
  }
  if (!controle.session_id || (sessionId && controle.session_id !== sessionId)) {
    throw new Error("La session de cette attestation ne correspond pas aux émargements vérifiés.");
  }
  const { data, error } = await supabase.from("sessions").select("date_debut,date_fin").eq("id", controle.session_id).single();
  if (error || !data) throw new Error("Lecture des dates de présence impossible, réessayez.");
  return datesPresenceFCControlees(controle, data.date_debut, data.date_fin ?? data.date_debut);
}
