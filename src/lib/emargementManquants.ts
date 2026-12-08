import { supabase } from '@/integrations/supabase/client';
import type { CreneauKey } from '@/lib/agendaSlots';
import { maintenantParis } from '@/lib/heureParis';
import { lireFenetresEmargement, horaireFenetre, type FenetreEmargement } from '@/lib/emargementFenetres';
import { lireSignaturesDossier, indexerEmargements, cleCreneauEmargement, type LigneEmargement } from '@/lib/emargementLecture';
import { signatureTracee, signatureVierge } from '@/lib/signatureVierge';

/**
 * Liste persistante des créneaux de l'élève : seul le serveur décide ce qui est prévu et
 * ouvert (emargement_fenetres_eleve) ; cet écran ne fait que comparer aux feuilles lues.
 * Une lecture en échec lève une erreur : jamais « tout est signé » par défaut.
 */
export type EtatCreneauEleve = 'a_signer' | 'pas_encore_ouvert' | 'signe' | 'absence';

export interface CreneauEleve {
  apprenantId: string;
  /** Dossier explicitement lié par l'administration (jamais déduit d'un nom ou d'un e-mail). */
  lie: boolean;
  date: string;
  creneau: CreneauKey;
  horaire: string;
  pratique: boolean;
  etat: EtatCreneauEleve;
  /** Heure réelle du dépôt enregistrée par le serveur (signature ou absence). */
  signeLe: string | null;
  ouvreLe: string;
  /** Une feuille a été enregistrée à cette date avec une image vierge (aucun trait) : elle reste à signer. */
  feuilleViergeLe: string | null;
}

export interface DossierCreneaux { apprenantId: string; lie: boolean; creneaux: CreneauEleve[] }

const ORDRE: Record<string, number> = { matin: 0, apres_midi: 1, soir: 2, soir_1: 3, soir_2: 4 };

/** Projection pure : aucune écriture, aucune présence supposée. */
export function etatCreneauxDossier(
  apprenantId: string, lie: boolean, fenetres: FenetreEmargement[], lignes: LigneEmargement[], aujourdhuiISO?: string,
): CreneauEleve[] {
  const serveur = fenetres.find(f => Number.isFinite(Date.parse(f.serveur_le)))?.serveur_le;
  const aujourdhui = aujourdhuiISO ?? maintenantParis(serveur ? new Date(serveur) : new Date()).dateISO;
  const index = indexerEmargements(lignes);
  const vus = new Set<string>();
  const out: CreneauEleve[] = [];
  for (const f of fenetres) {
    const cle = cleCreneauEmargement(f.date_cours, f.creneau);
    if (vus.has(cle)) continue;
    vus.add(cle);
    const ligne = index.get(cle);
    const signe = signatureTracee(ligne?.signature_data_url);
    const vierge = !signe && ligne?.absent !== true && signatureVierge(ligne?.signature_data_url);
    const absence = !signe && ligne?.absent === true;
    // Un créneau futur non encore ouvert par le serveur n'est jamais listé comme manquant.
    if (!signe && !absence && !f.ouverte && f.date_cours > aujourdhui) continue;
    out.push({
      apprenantId, lie, date: f.date_cours, creneau: f.creneau, horaire: horaireFenetre(f), pratique: f.pratique,
      etat: signe ? 'signe' : absence ? 'absence' : f.ouverte ? 'a_signer' : 'pas_encore_ouvert',
      signeLe: signe || absence ? ligne?.signed_at ?? null : null, ouvreLe: f.ouvre_le,
      feuilleViergeLe: vierge ? ligne?.signed_at ?? null : null,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (ORDRE[a.creneau] ?? 9) - (ORDRE[b.creneau] ?? 9));
}

export const creneauxASigner = (dossiers: DossierCreneaux[]) => dossiers.flatMap(d => d.creneaux.filter(c => c.etat === 'a_signer'));

/** Dossier du compte + dossiers liés par l'administration, relus sur le serveur à chaque appel. */
export async function lireCreneauxCompte(userId: string, apprenantId: string): Promise<DossierCreneaux[]> {
  const { data: liens, error } = await supabase.from('emargement_dossiers_lies' as any).select('apprenant_id').eq('auth_user_id', userId);
  if (error) throw new Error(error.message || 'Lecture des dossiers liés impossible');
  const ids = [apprenantId, ...new Set(((liens as any[]) || []).map(l => String(l?.apprenant_id || '')).filter(id => id && id !== apprenantId))];
  return Promise.all(ids.map(async (id, i) => {
    const [fenetres, lignes] = await Promise.all([lireFenetresEmargement(id), lireSignaturesDossier(id)]);
    return { apprenantId: id, lie: i > 0, creneaux: etatCreneauxDossier(id, i > 0, fenetres, lignes) };
  }));
}

export function messageErreurLecture(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof (e as any)?.message === 'string' ? (e as any).message : '';
  return m.trim() || 'Lecture des feuilles impossible';
}
