/** Shared welcome-model clause. Stored acceptances always retain their own text/version. */
export const OBLIGATION_ELEARNING_VERSION = '2026-12-04-2';
/** Model published before 04/12 evening: e-learning clause only, other cases unchecked by the server. Accepted only until the new client is published. */
export const OBLIGATION_ELEARNING_VERSION_PRECEDENTE = '2026-12-04-1';
export const OBLIGATION_ELEARNING_CLE = 'obligation_modules_elearning';
export const OBLIGATION_ELEARNING_CLE_CONDITIONNELLE = 'obligation_modules_elearning_conditionnelle';
export const OBLIGATION_ELEARNING_TEXTE = 'J’atteste avoir pris connaissance de mon obligation de terminer l’intégralité des modules e-learning obligatoires, même après réussite à l’examen théorique ou pratique. En cas de non-achèvement injustifié, France Travail peut, selon ma situation et les règles applicables, suspendre mes allocations ou réclamer le remboursement de sommes indûment versées. Dans le cadre du CPF, des sanctions peuvent également être appliquées, notamment une suspension de l’accès au service Mon Compte Formation pouvant aller jusqu’à un an lorsque les conditions réglementaires et contractuelles sont réunies. Le centre de formation ne saurait être tenu responsable des conséquences imputables à mon propre manquement, dès lors qu’il a respecté ses obligations. Je m’engage à terminer tous les modules obligatoires.';
export const OBLIGATION_ELEARNING_PREFIXE_CONDITIONNEL = 'Si je suis inscrit en formation e-learning ou si j’ai accès à des modules de cours en ligne : ';
/** Acknowledgement text for learners not (or not yet verifiably) concerned: reading the clause, never an e-learning obligation. */
export const OBLIGATION_ELEARNING_TEXTE_CONDITIONNEL = OBLIGATION_ELEARNING_PREFIXE_CONDITIONNEL + OBLIGATION_ELEARNING_TEXTE;

export interface ObligationElearningAcceptee {
  version: string;
  texte: string;
  coche: boolean;
  confirme_le: string;
  cle?: string;
}

/** 04/12 evening: every learner must check the applicable version (definitive if concerned, conditional otherwise). */
export const obligationElearningOk = (_concerne: boolean, coche: boolean) => coche === true;

export function figerObligationElearning(coche: boolean, confirmeLe: string, conditionnelle = false): ObligationElearningAcceptee {
  return { version: OBLIGATION_ELEARNING_VERSION, cle: conditionnelle ? OBLIGATION_ELEARNING_CLE_CONDITIONNELLE : OBLIGATION_ELEARNING_CLE,
    texte: conditionnelle ? OBLIGATION_ELEARNING_TEXTE_CONDITIONNEL : OBLIGATION_ELEARNING_TEXTE, coche: coche === true, confirme_le: confirmeLe };
}

const estTypeElearning = (v: string) => v.includes('e-learning') || v.includes('elearning') || /(^|[\s-])[a-z]{2,4}-e($|-)/.test(v) || v.endsWith('-e');
/** E-learning when the type OR the chosen formation says so (CRM often keeps type "TAXI" with formation "… E-learning …"); never continuing education. */
export function concerneObligationElearning(dossier: { type_apprenant?: string | null; formation_choisie?: string | null }): boolean {
  const valeurs = [dossier.type_apprenant, dossier.formation_choisie].map((v) => String(v || '').toLowerCase().trim()).filter(Boolean);
  if (valeurs.some((v) => /continu|\bfc\b/i.test(v))) return false;
  return valeurs.some(estTypeElearning);
}

/** Clause audience (04/12): e-learning OR any non-FC learner with online course access (présentiel included). */
export function concerneClauseModules(dossier: { type_apprenant?: string | null; formation_choisie?: string | null; date_debut_cours_en_ligne?: string | null }): boolean {
  const valeurs = [dossier.type_apprenant, dossier.formation_choisie].map((v) => String(v || '').toLowerCase().trim()).filter(Boolean);
  if (valeurs.some((v) => /continu|\bfc\b/i.test(v))) return false;
  return concerneObligationElearning(dossier) || !!dossier.date_debut_cours_en_ligne;
}

const CASES_TOUJOURS_REQUISES = ['responsable_contact_centre', 'contact_si_deplace', 'parcours_chauffeur', 'b2_vierge', 'email_confirme'];
const casesRequisesSiPresentes = (cle: string) => cle === 'mobilite_taxi' || /^resultats_\d+$/.test(cle) || /^regle_/.test(cle) || /^engagement_elearning_\d+$/.test(cle);

function erreurSignature(donnees: Record<string, any>, instantane: any): string | null {
  if (!donnees.signature?.startsWith?.('data:image/') || instantane.signature?.presente !== true || instantane.signature.signee_le !== instantane.valide_le || donnees.date_completion !== instantane.valide_le || !Number.isFinite(Date.parse(instantane.valide_le))) return 'La signature et la date de validation du dossier doivent accompagner le texte accepté.';
  return null;
}

/** Signed welcome dossiers must carry the frozen snapshot; legacy model -1 keeps its own (e-learning-only) rule; any other version is refused. */
export function erreurObligationArchive(dossier: { type_apprenant?: string | null; formation_choisie?: string | null; date_debut_cours_en_ligne?: string | null }, donnees: Record<string, any>): string | null {
  const instantane = donnees.instantane_validation;
  if (instantane?.version === OBLIGATION_ELEARNING_VERSION_PRECEDENTE) return erreurObligationArchiveV1(dossier, donnees);
  if (!instantane || instantane.version !== OBLIGATION_ELEARNING_VERSION || !Array.isArray(instantane.cases)) return 'Modèle du dossier de bienvenue obsolète ou incomplet : rechargez la page puis validez à nouveau.';
  const cases: any[] = instantane.cases;
  const concerne = concerneClauseModules(dossier);
  const def = cases.filter((c) => c?.cle === OBLIGATION_ELEARNING_CLE);
  const cond = cases.filter((c) => c?.cle === OBLIGATION_ELEARNING_CLE_CONDITIONNELLE);
  const [attendue, texte, autre] = concerne ? [def, OBLIGATION_ELEARNING_TEXTE, cond] : [cond, OBLIGATION_ELEARNING_TEXTE_CONDITIONNEL, def];
  if (autre.length) return concerne ? 'La version conditionnelle ne remplace pas l’engagement e-learning.' : 'Cet engagement est réservé aux formations e-learning.';
  if (attendue.length !== 1 || attendue[0].coche !== true || attendue[0].texte !== texte || attendue[0].version !== OBLIGATION_ELEARNING_VERSION) return 'La clause d’achèvement des modules e-learning doit être cochée une seule fois avec le texte affiché.';
  for (const cle of CASES_TOUJOURS_REQUISES) {
    const c = cases.filter((x) => x?.cle === cle);
    if (c.length !== 1 || c[0].coche !== true || typeof c[0].texte !== 'string' || !c[0].texte.trim()) return 'Tous les engagements du dossier de bienvenue doivent être cochés avant la signature.';
  }
  if (!cases.some((c) => /^resultats_\d+$/.test(c?.cle))) return 'Tous les engagements du dossier de bienvenue doivent être cochés avant la signature.';
  if (cases.some((c) => casesRequisesSiPresentes(String(c?.cle)) && (c.coche !== true || typeof c.texte !== 'string' || !c.texte.trim()))) return 'Tous les engagements du dossier de bienvenue doivent être cochés avant la signature.';
  if (donnees.b2_vierge !== true || donnees.parcours_chauffeur_ack !== true) return 'Tous les engagements du dossier de bienvenue doivent être cochés avant la signature.';
  return erreurSignature(donnees, instantane);
}

/** Legacy rule for model -1 (published client before 04/12 evening). */
function erreurObligationArchiveV1(dossier: { type_apprenant?: string | null; formation_choisie?: string | null; date_debut_cours_en_ligne?: string | null }, donnees: Record<string, any>): string | null {
  const instantane = donnees.instantane_validation;
  const concerne = concerneClauseModules(dossier);
  const cases = Array.isArray(instantane.cases) ? instantane.cases.filter((c: any) => c?.cle === OBLIGATION_ELEARNING_CLE) : [];
  if (!concerne) return cases.length ? 'Cet engagement est réservé aux formations e-learning.' : null;
  if (cases.length !== 1 || cases[0].coche !== true || cases[0].texte !== OBLIGATION_ELEARNING_TEXTE || cases[0].version !== OBLIGATION_ELEARNING_VERSION_PRECEDENTE) return 'L’engagement de terminer tous les modules e-learning doit être accepté une seule fois avec le texte affiché.';
  return erreurSignature(donnees, instantane);
}
