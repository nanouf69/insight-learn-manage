/**
 * Analyse automatique du test de positionnement (test de compétences avant formation).
 * Calcul pur : ne lit ni ne modifie les réponses ; le résultat est rangé à côté de `answers`.
 */
export const VERSION_ANALYSE_POSITIONNEMENT = 1;

export type NiveauPositionnement = 'acquis' | 'partiel' | 'a_acquerir';

export interface NiveauRubrique {
  rubrique: string;
  oui: number;
  total: number;
  pourcentage: number;
  niveau: NiveauPositionnement;
  commentaire: string;
}

export interface CommentairePositionnement {
  version: number;
  validation: 'automatique';
  analyse_le: string;
  mention: string;
  lignes: string[];
  alertes: string[];
  conclusion: string;
  /** true/false = fiche projet professionnel lue ; null = information inconnue au moment de l'analyse. */
  permis_plus_3_ans: boolean | null;
  texte: string;
}

export interface AnalysePositionnement {
  niveaux_rubriques: NiveauRubrique[];
  commentaire_positionnement: CommentairePositionnement;
}

export interface CompteRubrique { rubrique: string; oui: number; non: number; total: number }

export const ALERTE_UNIFORME = 'Réponses uniformes — à vérifier en entretien';
export const ALERTE_INCOHERENCE = 'Incohérence à vérifier';
export const ALERTE_ANGLAIS = 'Renfort anglais A2';

const normaliser = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

export function dateFrancaise(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

/** Compte les « oui » / « non » par rubrique à partir des réponses enregistrées (clés « rubrique-question »). */
export function compterRubriques(sections: string[], answers: Record<string, unknown>, sectionItems?: unknown[]): CompteRubrique[] {
  return sections.map((rubrique, si) => {
    let oui = 0, non = 0, maxIdx = -1;
    for (const [k, v] of Object.entries(answers || {})) {
      const [a, b] = k.split('-');
      if (Number(a) !== si) continue;
      maxIdx = Math.max(maxIdx, Number(b));
      if (v === 'oui') oui++; else if (v === 'non') non++;
    }
    const attendu = Array.isArray(sectionItems?.[si]) ? (sectionItems![si] as unknown[]).length : Math.max(maxIdx + 1, oui + non);
    return { rubrique: String(rubrique), oui, non, total: attendu };
  });
}

function niveauDe(ratio: number): NiveauPositionnement {
  return ratio >= 0.75 ? 'acquis' : ratio >= 0.4 ? 'partiel' : 'a_acquerir';
}

/**
 * Retourne null si une question est restée sans réponse : une réponse manquante
 * n'est jamais comptée comme un « non ».
 */
export function analyserComptes(comptes: CompteRubrique[], options: { permisPlus3Ans?: boolean | null; date: Date }): AnalysePositionnement | null {
  if (comptes.length === 0) return null;
  if (comptes.some(c => c.total <= 0 || c.oui + c.non !== c.total)) return null;
  const permis = options.permisPlus3Ans ?? null;

  const niveaux_rubriques: NiveauRubrique[] = comptes.map(c => {
    const niveau = niveauDe(c.oui / c.total);
    const commentaire = niveau === 'acquis' ? 'Acquis — révision ciblée'
      : niveau === 'partiel' ? `Partiel — renfort sur ${c.rubrique}`
      : 'À acquérir — priorité de formation, suivi renforcé';
    return { rubrique: c.rubrique, oui: c.oui, total: c.total, pourcentage: Math.round((c.oui / c.total) * 100), niveau, commentaire };
  });

  const totalOui = comptes.reduce((n, c) => n + c.oui, 0);
  const totalQuestions = comptes.reduce((n, c) => n + c.total, 0);
  const alertes: string[] = [];
  if (totalQuestions > 1 && (totalOui === 0 || totalOui === totalQuestions)) alertes.push(ALERTE_UNIFORME);
  if (permis === true && comptes.some(c => normaliser(c.rubrique).includes('SECURITE ROUTIERE') && c.non > 0)) alertes.push(ALERTE_INCOHERENCE);
  if (comptes.some(c => normaliser(c.rubrique).includes('ANGLAIS') && c.non > 0)) alertes.push(ALERTE_ANGLAIS);

  const priorites = [
    ...niveaux_rubriques.filter(n => n.niveau === 'a_acquerir'),
    ...niveaux_rubriques.filter(n => n.niveau === 'partiel'),
  ].map(n => n.rubrique);
  const conclusion = `Parcours adapté : priorités ${priorites.length ? priorites.join(' ; ') : 'aucune rubrique prioritaire (révision ciblée)'}, bilans intermédiaires obligatoires, point formateur à mi-parcours.`;

  const mention = `Analyse automatique du positionnement – ${dateFrancaise(options.date)}`;
  const lignes = niveaux_rubriques.map(n => `${n.rubrique} : ${n.oui}/${n.total} oui (${n.pourcentage} %) — ${n.commentaire}`);
  const texte = [mention, ...lignes, ...alertes.map(a => `Alerte : ${a}`), conclusion].join('\n');

  return {
    niveaux_rubriques,
    commentaire_positionnement: {
      version: VERSION_ANALYSE_POSITIONNEMENT, validation: 'automatique', analyse_le: options.date.toISOString(),
      mention, lignes, alertes, conclusion, permis_plus_3_ans: permis, texte,
    },
  };
}

export function analyserPositionnement(input: { sections: string[]; sectionItems?: unknown[]; answers: Record<string, unknown>; permisPlus3Ans?: boolean | null; date: Date }): AnalysePositionnement | null {
  return analyserComptes(compterRubriques(input.sections, input.answers, input.sectionItems), { permisPlus3Ans: input.permisPlus3Ans, date: input.date });
}

/** Lit « permis depuis plus de 3 ans » dans une fiche projet professionnel ; null si l'information n'y est pas. */
export function permisPlus3AnsDepuisProjet(donnees: unknown): boolean | null {
  if (!donnees || typeof donnees !== 'object') return null;
  const d = donnees as Record<string, any>;
  const direct = typeof d.permis3ans === 'string' ? d.permis3ans.trim().toLowerCase() : '';
  if (direct === 'oui') return true;
  if (direct === 'non') return false;
  const brut = d.reponses?.permis_conduire;
  const public_ = (Array.isArray(brut) ? brut[0] : brut);
  if (typeof public_ === 'string' && public_.trim()) return !/^moins de 3 ans/i.test(public_.trim());
  return null;
}

/** Analyse enregistrée avec le test, ou null pour un test sans analyse (anciens tests). */
export function lireAnalysePositionnement(donnees: unknown): AnalysePositionnement | null {
  if (!donnees || typeof donnees !== 'object') return null;
  const d = donnees as Record<string, any>;
  const c = d.commentaire_positionnement;
  if (!c || typeof c !== 'object' || typeof c.mention !== 'string' || typeof c.conclusion !== 'string') return null;
  if (!Array.isArray(d.niveaux_rubriques)) return null;
  return {
    niveaux_rubriques: d.niveaux_rubriques as NiveauRubrique[],
    commentaire_positionnement: { ...c, lignes: Array.isArray(c.lignes) ? c.lignes : [], alertes: Array.isArray(c.alertes) ? c.alertes : [] } as CommentairePositionnement,
  };
}
