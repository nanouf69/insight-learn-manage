/** Engagements « après l'examen théorique » du dossier de bienvenue (étape 12). Texte versionné et figé dans chaque dossier signé. */
export const ENGAGEMENTS_RESULTATS_VERSION = "2026-12-01-3";
export const ENGAGEMENTS_RESULTATS_TEXTES = [
  "J'atteste avoir pris connaissance de mon obligation d'informer le centre de formation de ma réussite à l'examen théorique (épreuve d'admissibilité), dans un délai de 48 heures suivant la publication des résultats, par e-mail à contact@ftransport.fr ou par téléphone au 04 28 29 60 91. Attention : n'envoyez pas de SMS à ce numéro, utilisez uniquement l'e-mail ou l'appel téléphonique.",
  "J'atteste avoir pris connaissance que, dans la semaine suivant la publication des résultats de l'examen théorique, je recevrai par e-mail les dates d'entraînement pratique proposées par le centre de formation. Je m'engage à consulter régulièrement ma boîte mail, y compris mes courriers indésirables (spams), afin de choisir un créneau parmi les dates proposées. Les places seront attribuées par ordre d'inscription, les premiers inscrits étant prioritaires. Aucune date supplémentaire ne sera ajoutée pour la session en cours. Si aucun créneau n'est disponible, je devrai attendre la prochaine session, prévue environ deux mois plus tard.",
] as const;

export interface EngagementsResultats { version: string; cases: { texte: string; coche: boolean }[]; confirme_le: string }

export const engagementsResultatsOk = (coches: boolean[]) =>
  coches.length === ENGAGEMENTS_RESULTATS_TEXTES.length && coches.every((c) => c === true);

export const figerEngagementsResultats = (coches: boolean[], date = new Date()): EngagementsResultats => ({
  version: ENGAGEMENTS_RESULTATS_VERSION,
  cases: ENGAGEMENTS_RESULTATS_TEXTES.map((texte, i) => ({ texte, coche: coches[i] === true })),
  confirme_le: date.toISOString(),
});
