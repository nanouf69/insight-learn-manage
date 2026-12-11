/**
 * Libellés imprimés dans les PDF des formulaires pédagogiques : la question
 * telle que l'apprenant la lit dans le formulaire, et la réponse en clair.
 * Lecture seule : aucune réponse enregistrée n'est modifiée.
 */
export const NON_REPONDU = '(Non répondu)';

const estImage = (v: string) => v.trim().startsWith('data:image/');

/** Réponse lisible : jamais « [object Object] », listes et cases cochées en clair. */
export function formaterReponse(valeur: unknown): string {
  if (valeur === null || valeur === undefined) return NON_REPONDU;
  if (typeof valeur === 'boolean') return valeur ? 'Oui' : 'Non';
  if (typeof valeur === 'number') return Number.isFinite(valeur) ? String(valeur) : NON_REPONDU;
  if (typeof valeur === 'string') {
    const t = valeur.trim();
    if (!t) return NON_REPONDU;
    if (estImage(t)) return '[Image enregistrée]';
    // Date enregistrée au format technique : affichée en jj/mm/aaaa, valeur stockée inchangée.
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
    return d ? `${d[3]}/${d[2]}/${d[1]}` : t;
  }
  if (Array.isArray(valeur)) {
    const items = valeur.filter(v => v !== null && v !== undefined && v !== '').map(formaterReponse);
    return items.length ? items.join(', ') : NON_REPONDU;
  }
  if (typeof valeur === 'object') {
    const entrees = Object.entries(valeur as Record<string, unknown>);
    if (entrees.length === 0) return NON_REPONDU;
    // Cases à cocher enregistrées sous la forme { choix: true/false }.
    if (entrees.every(([, v]) => typeof v === 'boolean')) {
      const coches = entrees.filter(([, v]) => v === true).map(([k]) => k);
      return coches.length ? coches.join(', ') : 'Aucun choix coché';
    }
    const o = valeur as Record<string, unknown>;
    for (const cle of ['label', 'libelle', 'titre', 'nom', 'value', 'valeur']) {
      if (typeof o[cle] === 'string' && (o[cle] as string).trim()) return (o[cle] as string).trim();
    }
    return entrees.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k} : ${formaterReponse(v)}`).join(' ; ') || NON_REPONDU;
  }
  return String(valeur);
}

/** Une réponse absente ou un groupe de cases jamais affiché (objet vide) n'est pas imprimé. */
export function reponseRenseignee(valeur: unknown): boolean {
  if (valeur === null || valeur === undefined || valeur === '') return false;
  if (Array.isArray(valeur)) return valeur.length > 0;
  if (typeof valeur === 'object') return Object.keys(valeur as object).length > 0;
  return true;
}

export interface SectionFormulaire { titre: string; questions: Array<{ cle: string; question: string }> }

/** Questions du « Questionnaire projet professionnel », mot pour mot comme à l'écran. */
export function sectionsProjetProfessionnel(formType: unknown): SectionFormulaire[] {
  const taxi = typeof formType === 'string' && formType.toUpperCase().includes('TAXI');
  const type = taxi ? 'TAXI' : 'VTC';
  const rsCode = taxi ? 'RS5635' : 'RS5637';
  return [
    { titre: 'IDENTIFICATION DU CANDIDAT', questions: [
      { cle: 'lieuNaissance', question: 'Lieu de naissance' },
      { cle: 'dateEntretien', question: "Date de l'entretien" },
      { cle: 'conseiller', question: 'Conseiller / Formateur' },
    ] },
    { titre: 'SITUATION PROFESSIONNELLE ACTUELLE', questions: [
      { cle: 'statutActuel', question: 'Statut actuel' },
      { cle: 'metierActuel', question: 'Métier / Secteur actuel' },
      { cle: 'anciennete', question: 'Ancienneté dans le poste' },
      { cle: 'niveauFormation', question: 'Niveau de formation' },
    ] },
    { titre: `PROJET PROFESSIONNEL ${type}`, questions: [
      { cle: 'motivations', question: `Pourquoi souhaitez-vous devenir conducteur ${type.toLowerCase()} ?` },
      { cle: 'dejaTransport', question: 'Avez-vous déjà exercé une activité de transport de personnes ?' },
      { cle: 'detailTransport', question: 'Précisez (type, durée, employeur)' },
      { cle: 'permis3ans', question: 'Permis de conduire depuis plus de 3 ans ?' },
      { cle: 'datePermis', question: "Date d'obtention du permis" },
      { cle: 'diffTaxiVtc', question: 'Connaissez-vous la différence entre le taxi et le VTC ?' },
      { cle: 'modeExerciceTaxi', question: "Mode d'exercice envisagé après l'obtention de la carte taxi ?" },
      { cle: 'demandeADS', question: 'Avez-vous envisagé de demander une ADS ?' },
      { cle: 'zoneExercice', question: "Zone d'exercice envisagée ?" },
      { cle: 'zoneAutre', question: 'Précisez la zone' },
      { cle: 'activitesCompl', question: 'Activités complémentaires au taxi ?' },
      { cle: 'modeExercice', question: "Mode d'exercice envisagé après la certification ?" },
      { cle: 'plateformes', question: 'Plateformes envisagées' },
      { cle: 'demarchesEntreprise', question: 'Démarches pour créer votre entreprise ?' },
      { cle: 'craintes', question: 'Principales craintes ou difficultés anticipées' },
    ] },
    { titre: taxi ? 'CONNAISSANCE DU TERRITOIRE' : 'CONNAISSANCE DE LA FORMATION', questions: [
      { cle: 'commentConnu', question: 'Comment avez-vous connu FTRANSPORT ?' },
      { cle: 'consulteProgram', question: 'Avez-vous consulté le programme de formation ?' },
      { cle: 'saitExamen', question: `Savez-vous ce qu'implique l'examen ${rsCode} ?` },
      { cle: 'connaitZone', question: "Connaissez-vous bien la zone d'exercice ?" },
      { cle: 'conduiteUrbaine', question: 'Expérience de conduite en milieu urbain dense ?' },
      { cle: 'connaitSites', question: 'Connaissance des sites et bâtiments publics de Lyon ?' },
    ] },
    { titre: 'BESOINS SPÉCIFIQUES ET ACCESSIBILITÉ', questions: [
      { cle: 'besoinsAdaptation', question: "Besoins d'adaptation pédagogique ?" },
      { cle: 'besoinsCompensation', question: 'Quels sont les besoins en compensation nécessaires (humains, matériels, techniques et pédagogiques) ?' },
      { cle: 'adaptationsOrganisme', question: "Quelles sont les adaptations mises en place par l'organisme de formation à la conception de l'information ?" },
      { cle: 'accesOrdinateur', question: 'Accès à un ordinateur ou tablette pour le e-learning ?' },
      { cle: 'precisionsBesoins', question: 'Précisions éventuelles' },
    ] },
    { titre: 'AVIS DU CONSEILLER / FORMATEUR', questions: [
      { cle: 'coherenceProjet', question: 'Cohérence du projet professionnel' },
      { cle: 'niveauMotivation', question: 'Niveau de motivation perçu' },
      { cle: 'observations', question: 'Observations du conseiller' },
    ] },
  ];
}

/** Questions du portail public de pré-information (analyse du besoin et projet professionnel). */
export const QUESTIONS_PORTAIL: Record<string, string> = {
  situation_actuelle: 'Quelle est votre situation actuelle ?',
  niveau_etude: "Quel est votre niveau d'études ?",
  experience_transport: 'Avez-vous une expérience dans le transport de personnes ?',
  type_experience: 'Si oui, dans quel secteur ?',
  permis_conduire: 'Depuis combien de temps avez-vous le permis B ?',
  motivation: 'Quelle est votre principale motivation pour cette formation ?',
  disponibilite: 'Quelles sont vos disponibilités pour suivre la formation ?',
  financement: 'Quel mode de financement envisagez-vous ?',
  besoins_specifiques: 'Avez-vous des besoins spécifiques ?',
  comment_connu: 'Comment avez-vous connu FTRANSPORT ?',
  attentes: 'Quelles sont vos principales attentes vis-à-vis de la formation ?',
  delai_formation: 'Quand souhaitez-vous commencer la formation ?',
  objectif_court_terme: 'Quel est votre objectif à court terme (6 mois) ?',
  objectif_moyen_terme: 'Quel est votre objectif à moyen terme (1 à 3 ans) ?',
  type_activite: "Quel type d'activité envisagez-vous ?",
  zone_geographique: 'Dans quelle zone géographique souhaitez-vous exercer ?',
  statut_juridique: 'Quel statut juridique envisagez-vous ?',
  vehicule_prevu: 'Avez-vous déjà prévu un véhicule pour votre activité ?',
  budget_investissement: "Quel est votre budget d'investissement estimé pour démarrer ?",
  date_debut_activite: 'Quand souhaitez-vous démarrer votre activité professionnelle ?',
  connaissance_reglementation: 'Connaissez-vous la réglementation du secteur ?',
  plateforme_envisagee: 'Envisagez-vous de travailler avec une plateforme de mise en relation ?',
  accompagnement_souhaite: 'Souhaitez-vous un accompagnement après la formation ?',
};
export const CLES_ANALYSE_PORTAIL = ['situation_actuelle', 'niveau_etude', 'experience_transport', 'type_experience', 'permis_conduire', 'motivation', 'disponibilite', 'financement', 'besoins_specifiques', 'comment_connu', 'attentes', 'delai_formation'];
