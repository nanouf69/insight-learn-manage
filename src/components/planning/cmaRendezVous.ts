import { supabase } from '@/integrations/supabase/client';

/**
 * Rendez-vous CMA d'une ligne du planning pratique : heure et lieu de la convocation,
 * distincts du créneau jury (`cma_planning_lignes.heure`). Annotation admin append-only
 * (`cma_planning_rendez_vous`), affichage seul : jamais lue par un mail, un SMS ou une fiche.
 */
export interface RendezVousCmaLigne { ligne_id: string; revision: number; heure_rendez_vous: string; lieu: string | null }
export interface RendezVousCma { ligneId: string; creneauJury: string; rendezVous: string; lieu: string | null }

/** « 13:15 » → « 13 h 15 » ; toute autre forme est rendue telle quelle, jamais réinterprétée. */
export function heureFr(heure: string): string {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec((heure ?? '').trim());
  return m ? `${Number(m[1])} h ${m[2]}` : (heure ?? '');
}

/** Dernière révision par ligne ; une révision ne remplace jamais une ligne du planning. */
export function dernieresRevisions(rows: RendezVousCmaLigne[]): Map<string, RendezVousCmaLigne> {
  const parLigne = new Map<string, RendezVousCmaLigne>();
  for (const r of rows) {
    const actuel = parLigne.get(r.ligne_id);
    if (!actuel || r.revision > actuel.revision) parLigne.set(r.ligne_id, r);
  }
  return parLigne;
}

/** Associe le rendez-vous à SA ligne (identifiant), jamais par nom, date ou heure. */
export function rendezVousDeLigne(
  ligne: { id: string; heure: string }, parLigne: Map<string, RendezVousCmaLigne>,
): RendezVousCma | null {
  const r = parLigne.get(ligne.id);
  if (!r) return null;
  return { ligneId: ligne.id, creneauJury: ligne.heure, rendezVous: r.heure_rendez_vous, lieu: r.lieu?.trim() || null };
}

export const libelleCreneauJury = (r: RendezVousCma) => `Créneau jury : ${heureFr(r.creneauJury)}`;
export const libelleRendezVous = (r: RendezVousCma) => `Rendez-vous CMA : ${heureFr(r.rendezVous)}`;
export const libelleLieu = (r: RendezVousCma) => (r.lieu ? `Lieu : ${r.lieu}` : '');

export async function lireRendezVousCma(ligneIds: string[]): Promise<Map<string, RendezVousCmaLigne>> {
  const rows: RendezVousCmaLigne[] = [];
  const ids = [...new Set(ligneIds)];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from('cma_planning_rendez_vous')
      .select('ligne_id,revision,heure_rendez_vous,lieu').in('ligne_id', ids.slice(i, i + 100)).order('id').limit(1000);
    if (error) throw error;
    rows.push(...(data ?? []));
  }
  return dernieresRevisions(rows);
}
