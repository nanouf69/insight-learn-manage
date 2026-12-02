export interface LigneMatrice {
  id?: string;
  ref_key: string;
  matiere: string;
  competence_officielle: string;
  contenu_cours: string;
  reference_diapos: string;
  evaluation_quiz: string;
  couverture: string;
  observations: string;
  referentiel_url: string;
  source_modele?: string;
  verification_source?: string | null;
  verifie_le?: string | null;
}
export interface VerificationMatrice {
  schema: 1;
  version: string;
  parcours: string[];
  couverture: 'complete' | 'partielle' | 'manquante' | 'non_verifiee';
  annexe: string;
  supports: { module: number; cours: string; titre: string; fichier: string; url: string; pages: number[]; sha256: string; extrait: string }[];
  questions: { module: number; exercice: string; titre: string; id: string; numero: number; type: string; texte: string }[];
}
export function verificationMatrice(r: LigneMatrice): VerificationMatrice | null {
  try {
    const v = JSON.parse(r.verification_source ?? 'null');
    if (v?.schema !== 1 || typeof v.version !== 'string' || !Array.isArray(v.parcours) || !Array.isArray(v.supports) || !Array.isArray(v.questions) || !['complete', 'partielle', 'manquante', 'non_verifiee'].includes(v.couverture)) return null;
    return v;
  } catch { return null; }
}
export const VERSION_ANCIENNE = 'Ancien tableau conservé';
export const versionMatrice = (r: LigneMatrice) => verificationMatrice(r)?.version ?? VERSION_ANCIENNE;
export const couvertureMatrice = (r: LigneMatrice) => verificationMatrice(r)?.couverture ?? r.couverture;
export const COUVERTURES: Record<string, string> = { complete: 'Complète vérifiée', partielle: 'Partielle vérifiée', non_verifiee: 'Non vérifiée', verifiee: 'Thème présent (ancien tableau)', a_verifier: 'À vérifier (ancien tableau)', manquante: 'Manquante' };
export function filtrerMatrice(rows: LigneMatrice[], matiere: string, couverture: string, recherche: string) {
  const q = recherche.trim().toLocaleLowerCase('fr');
  return rows.filter(r => (matiere === 'all' || r.matiere === matiere) && (couverture === 'all' || couvertureMatrice(r) === couverture) && (!q || [r.matiere, r.competence_officielle, r.contenu_cours, r.reference_diapos, r.evaluation_quiz, r.observations].join(' ').toLocaleLowerCase('fr').includes(q)));
}
export function filtrerVersionParcours(rows: LigneMatrice[], version: string, parcours: string) {
  return rows.filter(r => versionMatrice(r) === version && (parcours === 'all' || verificationMatrice(r)?.parcours.includes(parcours)));
}
export function bilanMatrice(rows: LigneMatrice[]) {
  const compte = (statut: string) => rows.filter(r => couvertureMatrice(r) === statut).length;
  return { total: rows.length, completes: compte('complete'), partielles: compte('partielle'), manquantes: compte('manquante'), nonVerifiees: compte('non_verifiee') };
}
export function cellulesMatrice(r: LigneMatrice) {
  const v = verificationMatrice(r);
  return [r.matiere, r.competence_officielle, r.contenu_cours || 'Non vérifié', r.reference_diapos || 'Non vérifié', r.evaluation_quiz || 'Non vérifié', COUVERTURES[couvertureMatrice(r)] ?? r.couverture, r.observations, r.referentiel_url, v?.parcours.join(' / ') ?? 'Ancien périmètre déclaré', v?.annexe ?? '', versionMatrice(r), r.verifie_le ?? ''];
}
export const ENTETES_MATRICE = ['Matière', 'Compétence officielle (ancien tableau : thème)', 'Module / cours / support exact', 'Diapositives / pages (positions dans le fichier)', 'Module exercices / quiz / questions', 'Couverture documentaire', 'Justification / limites', 'Source officielle', 'Parcours', 'Annexe / épreuve', 'Version', 'Date de contrôle'];
export function matriceCsv(rows: LigneMatrice[]) {
  const quote = (s: string) => `"${(/^[=+@-]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
  return '\uFEFF' + [ENTETES_MATRICE, ...rows.map(cellulesMatrice)].map(r => r.map(quote).join(';')).join('\r\n');
}