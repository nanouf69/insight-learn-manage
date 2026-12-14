import { supabase } from '@/integrations/supabase/client';
import { regleSuiviFormation } from '@/lib/suiviFormationIndicateurs';
import { passerelleTaDansPerimetre, sessionAutreFormation, BORNE_PASSERELLE_TA } from '@/lib/sessionHeures';

/**
 * Lecture seule : un même dossier TA peut porter une ancienne formation VTC puis sa
 * formation TAXI pour chauffeur VTC. Les signatures sont alors présentées dans deux
 * documents distincts, répartis par date ; aucune signature n'est modifiée ni retirée.
 */
export interface SeparationFormations { debut: string; libelleActuelle: string; libellePrecedente: string; sessionsPrecedentes: string[] }
export interface GroupeSignatures<T> { cle: 'unique' | 'actuelle' | 'precedente'; libelle: string | null; fichier: string | null; rows: T[] }

const jour = (v: unknown) => String(v ?? '').slice(0, 10);
const fr = (iso: string) => iso.split('-').reverse().join('/');
const ecartee = (row: any) => row?.liste_attente === true || row?.emargements_exclus === true || /annul/i.test(String(row?.sessions?.statut ?? ''));

/** Aucune séparation si le cas n'est pas prouvé (dates qui se chevauchent, filière inconnue). */
export function separationFormations(inscriptions: any[], filiere?: string | null): SeparationFormations | null {
  if (!passerelleTaDansPerimetre(inscriptions, filiere)) return null;
  const theorie = inscriptions.filter(row => row?.sessions && !ecartee(row) && /theorique/i.test(row.sessions.type_session ?? ''));
  const precedentes = theorie.filter(row => sessionAutreFormation(row.sessions, filiere));
  const actuelles = theorie.filter(row => !sessionAutreFormation(row.sessions, filiere) && jour(row.sessions.date_debut) >= BORNE_PASSERELLE_TA);
  if (!precedentes.length || !actuelles.length) return null;
  const debut = actuelles.map(row => jour(row.sessions.date_debut)).sort()[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(debut)) return null;
  if (precedentes.some(row => { const fin = jour(row.date_fin_personnalisee || row.sessions.date_fin || row.sessions.date_debut); return !fin || fin >= debut; })) return null;
  return {
    debut,
    libelleActuelle: `Formation TAXI pour chauffeur VTC — à partir du ${fr(debut)}`,
    libellePrecedente: `Formation VTC précédente — avant le ${fr(debut)}`,
    sessionsPrecedentes: [...new Set(precedentes.map(row => String(row.sessions.nom ?? '')).filter(Boolean))],
  };
}

/** Chaque signature figure dans un seul groupe ; l'ordre et les identifiants sont conservés. */
export function repartirSignaturesParFormation<T extends { date: string }>(rows: T[], separation: SeparationFormations | null): GroupeSignatures<T>[] {
  if (!separation) return [{ cle: 'unique', libelle: null, fichier: null, rows }];
  const actuelle = rows.filter(r => r.date >= separation.debut);
  const precedente = rows.filter(r => !(r.date >= separation.debut));
  const groupes: GroupeSignatures<T>[] = [
    { cle: 'actuelle', libelle: separation.libelleActuelle, fichier: 'formation-TAXI-pour-chauffeur-VTC', rows: actuelle },
    { cle: 'precedente', libelle: separation.libellePrecedente, fichier: 'formation-VTC-precedente', rows: precedente },
  ];
  return groupes.filter(g => g.rows.length > 0);
}

export async function chargerSeparationFormations(apprenantId: string): Promise<SeparationFormations | null> {
  const [dossier, ins] = await Promise.all([
    supabase.from('apprenants').select('type_apprenant,formation_choisie').eq('id', apprenantId).maybeSingle(),
    supabase.from('session_apprenants').select('id,liste_attente,emargements_exclus,date_fin_personnalisee,sessions:session_id(type_session,statut,date_debut,date_fin,nom,types_apprenant)').eq('apprenant_id', apprenantId).order('id').range(0, 999),
  ]);
  if (dossier.error || !dossier.data || ins.error || !Array.isArray(ins.data)) throw dossier.error ?? ins.error ?? new Error('Formations du dossier indisponibles');
  return separationFormations(ins.data, regleSuiviFormation(dossier.data).filiere);
}
