/**
 * Formation continue : dès que les dates sont renseignées sur la fiche, l'apprenant est ajouté à la session concernée.
 * Ajout seul : jamais de retrait d'une autre session, jamais de session créée, jamais de mail.
 * Les dates viennent du champ « Dates de formation continue » ; s'il est resté vide, de la « Date de formation »
 * de la fiche (22/12 : le formulaire la préremplissait seule et l'apprenant restait hors session).
 */
import { supabase } from "@/integrations/supabase/client";

export interface SessionFC { id: string; nom: string | null; date_debut: string | null; date_fin: string | null }
export type ResultatInscriptionFC =
  | { etat: "sans_objet" }
  | { etat: "inscrit" | "deja_inscrit"; session: SessionFC; autresSessions: string[] }
  | { etat: "liste_attente"; session: SessionFC; message: string }
  | { etat: "prospect" | "sans_date" | "session_complete" | "session_introuvable" | "plusieurs_sessions" | "erreur"; message: string };

/** Capacité d'une session de formation continue (même limite que l'inscription publique). */
export const PLACES_SESSION_FC = 16;
const AUCUNE_DATE = "pas_encore_choisi";

const cle = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Filière de formation continue de la fiche ; null si la fiche n'est pas en formation continue. */
export function filiereFC(formation: string | null | undefined): "vtc" | "taxi" | null {
  const f = cle(formation).split(" + ")[0];
  if (f === "continue-vtc" || f === "formation-continue-vtc" || f === "formation continue vtc") return "vtc";
  if (f === "continue-taxi" || f === "formation-continue-taxi" || f === "formation continue taxi") return "taxi";
  return null;
}

/**
 * Dates de formation continue retenues pour une fiche.
 * - champ « Dates de formation continue » choisi : c'est lui ;
 * - « Pas de date choisie encore » choisi explicitement : aucune date, jamais de repli ;
 * - champ resté vide : la « Date de formation » de la fiche, si elle est renseignée.
 */
export function datesFCRetenues(datesFC: string | null | undefined, datesCatalogue?: string | null): { dates: string | null; source: "fc" | "catalogue" | "aucune" } {
  const fc = (datesFC ?? "").trim();
  if (fc === AUCUNE_DATE) return { dates: null, source: "aucune" };
  if (fc) return { dates: fc, source: "fc" };
  const cat = (datesCatalogue ?? "").trim();
  if (cat && cat !== AUCUNE_DATE && cat !== "manuel") return { dates: cat, source: "catalogue" };
  return { dates: null, source: "aucune" };
}

/** Sessions « Formation Continue <filière> » dont l'intitulé porte exactement les dates choisies sur la fiche. */
export function sessionsFCPourDates(sessions: SessionFC[], filiere: "vtc" | "taxi", dates: string): SessionFC[] {
  const d = cle(dates);
  if (!d) return [];
  return sessions.filter(s => {
    const n = cle(s.nom);
    return n.includes("formation continue") && new RegExp(`\\b${filiere}\\b`).test(n) && n.endsWith(d) && !/[a-z0-9]/.test(n.charAt(n.length - d.length - 1));
  });
}

export async function inscrireDansSessionFC(p: {
  apprenantId: string; formation: string | null | undefined; dates: string | null | undefined; datesCatalogue?: string | null;
  modeFinancement?: string | null; montant?: number | null; statut?: string | null;
}): Promise<ResultatInscriptionFC> {
  const filiere = filiereFC(p.formation);
  if (!filiere) return { etat: "sans_objet" };
  const F = filiere.toUpperCase();
  const { dates } = datesFCRetenues(p.dates, p.datesCatalogue);
  // Un prospect (devis non accepté, simple demande) ne prend jamais de place dans une session.
  if (cle(p.statut) === "prospect") {
    return dates
      ? { etat: "prospect", message: `Fiche en « prospect » : non ajoutée à la session de formation continue ${F} du ${dates}, aucune place n'est prise. Passez la fiche en « inscrit » puis enregistrez pour l'y ajouter.` }
      : { etat: "sans_objet" };
  }
  try {
    const { data: sessions, error } = await supabase.from("sessions").select("id, nom, date_debut, date_fin").ilike("nom", "%formation continue%").limit(1000);
    if (error) throw error;
    const { data: liens, error: lienErreur } = await supabase.from("session_apprenants").select("session_id").eq("apprenant_id", p.apprenantId);
    if (lienErreur) throw lienErreur;
    const dejaDans = (id: string) => (liens ?? []).some(l => l.session_id === id);
    if (!dates) {
      // Déjà placé à la main dans une session de formation continue : rien à signaler.
      if ((sessions ?? []).some(s => dejaDans(s.id))) return { etat: "sans_objet" };
      return { etat: "sans_date", message: `Aucune date de formation continue ${F} n'est choisie : l'apprenant n'est rattaché à aucune session. Choisissez les dates sur sa fiche puis enregistrez.` };
    }
    const cibles = sessionsFCPourDates((sessions ?? []) as SessionFC[], filiere, dates);
    if (cibles.length === 0) return { etat: "session_introuvable", message: `Aucune session « Formation Continue ${F} - ${dates} » n'existe : créez-la dans Sessions, puis enregistrez de nouveau la fiche.` };
    if (cibles.length > 1) return { etat: "plusieurs_sessions", message: `Plusieurs sessions de formation continue ${F} portent les dates « ${dates} » : ajoutez l'apprenant à la bonne depuis Sessions.` };
    const session = cibles[0];
    const autres = (sessions ?? []).filter(s => s.id !== session.id && dejaDans(s.id)).map(s => s.nom ?? "session sans nom");
    if (dejaDans(session.id)) return { etat: "deja_inscrit", session, autresSessions: autres };
    // Session complète : aucun rattachement, à traiter par l'administrateur.
    const { data: occupants, error: occErreur } = await supabase.from("session_apprenants").select("session_id, liste_attente").eq("session_id", session.id).limit(1000);
    if (occErreur) throw occErreur;
    const inscrits = (occupants ?? []).filter((o: any) => o.session_id === session.id && o.liste_attente !== true).length;
    if (inscrits >= PLACES_SESSION_FC) return { etat: "session_complete", message: `La session « ${session.nom} » est complète (${inscrits}/${PLACES_SESSION_FC}) : l'apprenant n'y a pas été ajouté. À traiter : choisissez d'autres dates ou ajoutez-le à la main depuis Sessions.` };
    const { data: cree, error: ajoutErreur } = await supabase.from("session_apprenants").insert({
      session_id: session.id, apprenant_id: p.apprenantId, date_debut: session.date_debut, date_fin: session.date_fin,
      mode_financement: p.modeFinancement || "personnel", montant_total: p.montant ?? 0,
    }).select("id, liste_attente");
    // Double enregistrement simultané : l'inscription existe déjà, ce n'est pas une erreur.
    if (ajoutErreur && ajoutErreur.code === "23505") return { etat: "deja_inscrit", session, autresSessions: autres };
    if (ajoutErreur) throw ajoutErreur;
    const ligne: any = Array.isArray(cree) ? cree[0] : cree;
    if (!ligne) throw new Error("l'inscription n'a pas été confirmée par le serveur");
    if (ligne.liste_attente === true) return { etat: "liste_attente", session, message: `La session « ${session.nom} » est complète : l'apprenant a été placé en liste d'attente, pas parmi les participants.` };
    return { etat: "inscrit", session, autresSessions: autres };
  } catch (e: any) {
    return { etat: "erreur", message: `Dates enregistrées, mais l'ajout à la session a échoué : ${e?.message ?? e}` };
  }
}

/** Message à afficher à l'administrateur ; null quand il n'y a rien à dire. */
export function messageInscriptionFC(r: ResultatInscriptionFC): { type: "success" | "error" | "warning"; texte: string } | null {
  if (r.etat === "sans_objet") return null;
  if (r.etat === "inscrit" || r.etat === "deja_inscrit") {
    if (r.etat === "deja_inscrit" && r.autresSessions.length === 0) return null;
    const autres = r.autresSessions.length ? ` Il reste aussi inscrit dans : ${r.autresSessions.join(" ; ")} — retirez-le à la main si ce n'est plus voulu.` : "";
    return r.etat === "inscrit"
      ? { type: r.autresSessions.length ? "warning" : "success", texte: `Ajouté à la session « ${r.session.nom} ».${autres}` }
      : { type: "warning", texte: `Déjà inscrit dans « ${r.session.nom} ».${autres}` };
  }
  const texte = (r as { message: string }).message;
  return { type: r.etat === "sans_date" || r.etat === "liste_attente" || r.etat === "prospect" ? "warning" : "error", texte };
}
