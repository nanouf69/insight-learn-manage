import { supabase } from "@/integrations/supabase/client";
import { dateIso, filiereInitiale, creneauSoir, resoudreSessionInitiale, sessionCompatible, type SessionRattachement } from "@/lib/rattachementSession";

interface AssignSessionResult {
  success: boolean;
  sessionId?: string;
  sessionName?: string;
  created?: boolean;
  /** Message à montrer à l'administrateur quand l'inscrit reste sans session (jamais pour l'e-learning ou la formation continue). */
  alerte?: string;
  /** Autres sessions théoriques où l'inscrit figure encore (jamais retirées automatiquement). */
  autresSessions?: string[];
  error?: string;
}

/**
 * Rattache une inscription initiale en présentiel à SA session théorique (filière, dates, journée/soir).
 * Ajout seul : jamais de session créée, jamais de retrait, jamais de choix entre plusieurs sessions possibles.
 */
export async function autoAssignToSession(
  apprenantId: string,
  typeApprenant: string | null,
  creneauHoraire: string | null,
  dateCatalogue: string | null,
  montantTtc: number | null,
  formationChoisie?: string | null,
  dates?: { debut?: string | null; fin?: string | null; modeFinancement?: string | null; statut?: string | null },
): Promise<AssignSessionResult> {
  try {
    const dossier = { type_apprenant: typeApprenant, formation_choisie: formationChoisie, creneau_horaire: creneauHoraire,
      date_formation_catalogue: dateCatalogue, date_debut_formation: dates?.debut, date_fin_formation: dates?.fin };
    const f = filiereInitiale(dossier);
    if (f.filiere === null) return { success: false, error: "Pas de session théorique attendue pour cette inscription" };
    // Un prospect ne prend jamais de place dans une session.
    if ((dates?.statut ?? "").toLowerCase().trim() === "prospect") return { success: false, error: "Fiche en prospect : aucune place prise" };

    const { data: sessions, error: sessionsError } = await supabase
      .from('sessions')
      .select('id, nom, date_debut, date_fin, types_apprenant, creneaux, type_session')
      .gte('date_fin', new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10))
      .order('date_debut', { ascending: true })
      .limit(1000);
    if (sessionsError) throw sessionsError;
    const { data: liens, error: liensError } = await supabase.from('session_apprenants').select('session_id').eq('apprenant_id', apprenantId);
    if (liensError) throw liensError;
    const dans = new Set((liens ?? []).map((l: any) => l.session_id));

    const r = resoudreSessionInitiale(dossier, (sessions ?? []) as SessionRattachement[]);
    if (r.etat === "plusieurs") {
      // Déjà placé dans l'une des sessions possibles : rien à signaler.
      const deja = r.candidates.find(s => dans.has(s.id));
      if (deja) return { success: true, sessionId: deja.id, sessionName: deja.nom ?? undefined, created: false };
    }
    if (r.etat !== "unique") return { success: false, alerte: r.etat === "sans_objet" ? undefined : r.message, error: r.etat === "sans_objet" ? "Sans objet" : r.message };

    const session = r.session;
    const soir = creneauSoir(dossier);
    const debutFiche = dateIso(dates?.debut) ?? session.date_debut!;
    const autresSessions = ((sessions ?? []) as SessionRattachement[])
      .filter(s => s.id !== session.id && dans.has(s.id) && sessionCompatible(s, f.filiere, soir) && (s.date_fin ?? "") >= debutFiche && !(f.filiere === "taxi" && (s.types_apprenant ?? []).some(t => t.toLowerCase() === "vtc")))
      .map(s => s.nom ?? "session sans nom");
    if (dans.has(session.id)) return { success: true, sessionId: session.id, sessionName: session.nom ?? undefined, created: false, autresSessions };

    const { data: cree, error: linkError } = await supabase
      .from('session_apprenants')
      .insert({
        session_id: session.id,
        apprenant_id: apprenantId,
        date_debut: session.date_debut,
        date_fin: session.date_fin,
        montant_total: montantTtc || 0,
        montant_paye: 0,
        mode_financement: dates?.modeFinancement || 'personnel',
      })
      .select('id');
    // Double enregistrement simultané : l'inscription existe déjà, ce n'est pas une erreur.
    if (linkError && linkError.code !== '23505') throw linkError;
    if (!linkError && !(Array.isArray(cree) ? cree[0] : cree)) throw new Error("l'inscription à la session n'a pas été confirmée par le serveur");

    return { success: true, sessionId: session.id, sessionName: session.nom ?? undefined, created: false, autresSessions };
  } catch (error: any) {
    console.error('Erreur auto-assign session:', error);
    const message = `L'ajout à la session a échoué : ${error?.message ?? error}`;
    return { success: false, error: message, alerte: message };
  }
}
