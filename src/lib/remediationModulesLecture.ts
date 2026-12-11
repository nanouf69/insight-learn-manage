import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import { resolveExerciceTitle, resolveModuleName } from "@/lib/reports/connexion-detail-rows";
import { construireRemediation, type ContactRemediation, type EvenementSuivi, type LigneReponseModule, type ModuleRemediation, type TypeContact } from "@/lib/remediationModules";

const COLS = "exercice_id,status,submitted_at,tentative,bonnes_reponses,total_questions";

/** Lecture seule. Toute erreur de lecture remonte : jamais « aucun échec » par défaut. */
export async function chargerRemediation(apprenantId: string): Promise<ModuleRemediation[]> {
  const [reponses, historique, contacts, evenements] = await Promise.all([
    fetchAllRows<LigneReponseModule>((from, to) => supabase.from("reponses_apprenants")
      .select(`${COLS},updated_at,reponses,reponses_meta`).eq("apprenant_id", apprenantId)
      .like("exercice_id", "module_%").order("exercice_id").range(from, to)),
    fetchAllRows<LigneReponseModule>((from, to) => (supabase as any).from("reponses_apprenants_historique")
      .select(COLS).eq("apprenant_id", apprenantId).like("exercice_id", "module_%").order("id").range(from, to)),
    fetchAllRows<ContactRemediation>((from, to) => supabase.from("remediation_contacts")
      .select("id,module_id,type_contact,contact_le,nb_echecs").eq("apprenant_id", apprenantId).order("contact_le").range(from, to)),
    fetchAllRows<EvenementSuivi>((from, to) => supabase.from("suivi_pedagogique_evenements")
      .select("id,exercice_id,module_id,type,echec_ref,tentative,bonnes,total,corrigees,fausses,source,echec_le,nb_echecs,auteur_nom,created_at")
      .eq("apprenant_id", apprenantId).order("created_at").order("id").range(from, to)),
  ]);
  return construireRemediation({ reponses, historique, contacts, evenements, nomModule: resolveModuleName, titreExercice: resolveExerciceTitle });
}

/** Ajoute une ligne au registre des contacts (jamais de modification) et confirme par relecture serveur. */
export async function enregistrerContactRemediation(p: { apprenantId: string; moduleId: number; type: TypeContact; nbEchecs: number }): Promise<ContactRemediation> {
  const { data, error } = await supabase.from("remediation_contacts")
    .insert({ apprenant_id: p.apprenantId, module_id: p.moduleId, type_contact: p.type, nb_echecs: p.nbEchecs })
    .select("id,module_id,type_contact,contact_le,nb_echecs").single();
  if (error) throw error;
  if (!data?.id || !data.contact_le) throw new Error("Contact non confirmé par le serveur.");
  return data as ContactRemediation;
}
