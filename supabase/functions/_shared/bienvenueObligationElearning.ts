/** Shared welcome-model clause. Stored acceptances always retain their own text/version. */
export const OBLIGATION_ELEARNING_VERSION = '2026-12-04-1';
export const OBLIGATION_ELEARNING_CLE = 'obligation_modules_elearning';
export const OBLIGATION_ELEARNING_TEXTE = 'J’atteste avoir pris connaissance de mon obligation de terminer l’intégralité des modules e-learning obligatoires, même après réussite à l’examen théorique ou pratique. En cas de non-achèvement injustifié, France Travail peut, selon ma situation et les règles applicables, suspendre mes allocations ou réclamer le remboursement de sommes indûment versées. Dans le cadre du CPF, des sanctions peuvent également être appliquées, notamment une suspension de l’accès au service Mon Compte Formation pouvant aller jusqu’à un an lorsque les conditions réglementaires et contractuelles sont réunies. Le centre de formation ne saurait être tenu responsable des conséquences imputables à mon propre manquement, dès lors qu’il a respecté ses obligations. Je m’engage à terminer tous les modules obligatoires.';

export interface ObligationElearningAcceptee {
  version: string;
  texte: string;
  coche: boolean;
  confirme_le: string;
}

export const obligationElearningOk = (concerne: boolean, coche: boolean) => !concerne || coche === true;

export function figerObligationElearning(coche: boolean, confirmeLe: string): ObligationElearningAcceptee {
  return { version: OBLIGATION_ELEARNING_VERSION, texte: OBLIGATION_ELEARNING_TEXTE, coche: coche === true, confirme_le: confirmeLe };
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

/** Only the newly versioned welcome model is checked; legacy signed records are never augmented. */
export function erreurObligationArchive(dossier: { type_apprenant?: string | null; formation_choisie?: string | null; date_debut_cours_en_ligne?: string | null }, donnees: Record<string, any>): string | null {
  const instantane = donnees.instantane_validation;
  if (instantane?.version !== OBLIGATION_ELEARNING_VERSION) return null;
  const concerne = concerneClauseModules(dossier);
  const cases = Array.isArray(instantane.cases) ? instantane.cases.filter((c: any) => c?.cle === OBLIGATION_ELEARNING_CLE) : [];
  if (!concerne) return cases.length ? 'Cet engagement est réservé aux formations e-learning.' : null;
  if (cases.length !== 1 || cases[0].coche !== true || cases[0].texte !== OBLIGATION_ELEARNING_TEXTE || cases[0].version !== OBLIGATION_ELEARNING_VERSION) return 'L’engagement de terminer tous les modules e-learning doit être accepté une seule fois avec le texte affiché.';
  if (!donnees.signature?.startsWith?.('data:image/') || instantane.signature?.presente !== true || instantane.signature.signee_le !== instantane.valide_le || donnees.date_completion !== instantane.valide_le || !Number.isFinite(Date.parse(instantane.valide_le))) return 'La signature et la date de validation du dossier doivent accompagner le texte accepté.';
  return null;
}