import { supabase } from '@/integrations/supabase/client';

export interface ResultatDeplacementPratique {
  deplaces: number;
  ids: string[];
  rejeu: boolean;
}

export type ReservationDeplacement = {
  id: string; apprenant_id: string; date_choisie: string; type_formation: string; creneau: string;
};

/** Appel admin uniquement ; libère la place et conserve l’original et les signatures. */
export async function deplacerCandidatsPratique(params: {
  operationId: string;
  apprenantIds: string[];
  sourceExamen: string;
  sourcePeriode: string;
  cibleExamen: string;
  reservations?: ReservationDeplacement[];
}): Promise<ResultatDeplacementPratique> {
  const { data, error } = await (supabase.rpc as any)('deplacer_candidats_pratique_v2', {
    p_operation_id: params.operationId,
    p_apprenant_ids: params.apprenantIds,
    p_source_examen: params.sourceExamen,
    p_source_periode: params.sourcePeriode,
    p_cible_examen: params.cibleExamen,
    p_reservations: (params.reservations ?? []).map(r => ({
      id: r.id, apprenant_id: r.apprenant_id, date_choisie: r.date_choisie,
      type_formation: r.type_formation, creneau: r.creneau,
    })),
  });
  if (error) throw new Error(String(error.message || 'Le report a été refusé.').replace(/^REPORT_REFUSE:\s*/, ''));
  const attendus = new Set(params.apprenantIds);
  if (!data || !Array.isArray(data.ids) || data.deplaces !== attendus.size
      || data.ids.length !== attendus.size || new Set(data.ids).size !== attendus.size
      || data.ids.some((id: string) => !attendus.has(id))) {
    throw new Error('Le serveur n’a pas confirmé le report.');
  }
  return data as ResultatDeplacementPratique;
}
