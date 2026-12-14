import { supabase } from '@/integrations/supabase/client';

export interface ResultatDeplacementPratique {
  deplaces: number;
  ids: string[];
  rejeu: boolean;
}

/** Appel admin uniquement ; aucun e-mail, suppression ou changement de réservation. */
export async function deplacerCandidatsPratique(params: {
  operationId: string;
  apprenantIds: string[];
  sourceExamen: string;
  sourcePeriode: string;
  cibleExamen: string;
}): Promise<ResultatDeplacementPratique> {
  const { data, error } = await (supabase.rpc as any)('deplacer_candidats_pratique', {
    p_operation_id: params.operationId,
    p_apprenant_ids: params.apprenantIds,
    p_source_examen: params.sourceExamen,
    p_source_periode: params.sourcePeriode,
    p_cible_examen: params.cibleExamen,
  });
  if (error) throw new Error(String(error.message || 'Le report a été refusé.').replace(/^REPORT_REFUSE:\s*/, ''));
  if (!data || !Array.isArray(data.ids) || typeof data.deplaces !== 'number') {
    throw new Error('Le serveur n’a pas confirmé le report.');
  }
  return data as ResultatDeplacementPratique;
}
