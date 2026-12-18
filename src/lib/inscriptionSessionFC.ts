/**
 * Formation continue : dès que les dates sont renseignées sur la fiche, l'apprenant est ajouté à la session concernée.
 * Ajout seul : jamais de retrait d'une autre session, jamais de session créée, jamais de mail.
 */
import { supabase } from "@/integrations/supabase/client";

export interface SessionFC { id: string; nom: string | null; date_debut: string | null; date_fin: string | null }
export type ResultatInscriptionFC =
  | { etat: "sans_objet" }
  | { etat: "inscrit" | "deja_inscrit"; session: SessionFC; autresSessions: string[] }
  | { etat: "session_introuvable" | "plusieurs_sessions" | "erreur"; message: string };

const cle = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Filière de formation continue de la fiche ; null si la fiche n'est pas en formation continue. */
export function filiereFC(formation: string | null | undefined): "vtc" | "taxi" | null {
  const f = cle(formation).split(" + ")[0];
  if (f === "continue-vtc" || f === "formation-continue-vtc") return "vtc";
  if (f === "continue-taxi" || f === "formation-continue-taxi") return "taxi";
  return null;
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
  apprenantId: string; formation: string | null | undefined; dates: string | null | undefined; modeFinancement?: string | null; montant?: number | null;
}): Promise<ResultatInscriptionFC> {
  const filiere = filiereFC(p.formation);
  if (!filiere || !p.dates || p.dates === "pas_encore_choisi") return { etat: "sans_objet" };
  try {
    const { data: sessions, error } = await supabase.from("sessions").select("id, nom, date_debut, date_fin").ilike("nom", "%formation continue%").limit(1000);
    if (error) throw error;
    const cibles = sessionsFCPourDates((sessions ?? []) as SessionFC[], filiere, p.dates);
    if (cibles.length === 0) return { etat: "session_introuvable", message: `Aucune session « Formation Continue ${filiere.toUpperCase()} - ${p.dates} » n'existe : créez-la dans Sessions, puis enregistrez de nouveau la fiche.` };
    if (cibles.length > 1) return { etat: "plusieurs_sessions", message: `Plusieurs sessions de formation continue ${filiere.toUpperCase()} portent les dates « ${p.dates} » : ajoutez l'apprenant à la bonne depuis Sessions.` };
    const session = cibles[0];
    const { data: liens, error: lienErreur } = await supabase.from("session_apprenants").select("session_id").eq("apprenant_id", p.apprenantId);
    if (lienErreur) throw lienErreur;
    const autres = (sessions ?? []).filter(s => s.id !== session.id && (liens ?? []).some(l => l.session_id === s.id)).map(s => s.nom ?? "session sans nom");
    if ((liens ?? []).some(l => l.session_id === session.id)) return { etat: "deja_inscrit", session, autresSessions: autres };
    const { error: ajoutErreur } = await supabase.from("session_apprenants").insert({
      session_id: session.id, apprenant_id: p.apprenantId, date_debut: session.date_debut, date_fin: session.date_fin,
      mode_financement: p.modeFinancement || "personnel", montant_total: p.montant ?? 0,
    });
    // Double enregistrement simultané : l'inscription existe déjà, ce n'est pas une erreur.
    if (ajoutErreur && ajoutErreur.code === "23505") return { etat: "deja_inscrit", session, autresSessions: autres };
    if (ajoutErreur) throw ajoutErreur;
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
  return { type: "error", texte: (r as { message: string }).message };
}
