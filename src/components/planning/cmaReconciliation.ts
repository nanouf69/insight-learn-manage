import { supabase } from '@/integrations/supabase/client';

export interface AttenteCma {
  id: string; candidatsIds: string[]; raison: string | null; prenom: string; nom: string;
  ligneId?: string; actuelId?: string; revision?: number; date?: string; heure?: string;
}
export interface LigneCmaEffective {
  id: string; apprenant_id: string; date_examen: string; heure: string; filiere: string;
  prenom_pdf: string; nom_pdf: string; revision: number;
}
export function cibleCma(l: LigneCmaEffective): AttenteCma {
  return { id: l.id, ligneId: l.id, actuelId: l.apprenant_id, revision: l.revision,
    candidatsIds: [l.apprenant_id], raison: 'Ligne CMA déjà rattachée : vérifier la fiche avant toute correction.',
    prenom: l.prenom_pdf, nom: l.nom_pdf, date: l.date_examen, heure: l.heure };
}
export async function lireCmaEffectif(debut?: string, fin?: string): Promise<LigneCmaEffective[]> {
  const rows: LigneCmaEffective[] = [];
  for (let offset = 0; ; offset += 500) {
    let q = supabase.from('cma_planning_effectif')
      .select('id,apprenant_id,date_examen,heure,filiere,prenom_pdf,nom_pdf,revision').order('id');
    if (debut) q = q.gte('date_examen', debut);
    if (fin) q = q.lte('date_examen', fin);
    const { data, error } = await q.range(offset, offset + 499);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 500) return rows;
  }
}