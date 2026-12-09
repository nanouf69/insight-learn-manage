import { estInstantaneBienvenue, lignesInstantaneBienvenue } from '@/lib/bienvenueInstantane';
import jsPDF from 'jspdf';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import logoImage from '@/assets/logo-ftransport.png';
import { getCompetencesForFormation } from '@/components/cours-en-ligne/competences-checklist-data';
import { lireAnalysePositionnement } from '@/lib/positionnementAnalyse';
import { ALL_DATES_EXAMEN_THEORIQUE } from '@/lib/examDatesConfig';
import { parseFrenchDate } from '@/lib/filterPastDates';
import { lignesEngagementsBienvenue } from '@/lib/bienvenueElearning';
import { TYPES_PEDAGOGIQUES, contexteDocument, lignesContexte, type ContextePedagogique } from '@/lib/formulairePedagogique';
import {
  ensureDocumentSignatures,
  getStagiaireSignatureImage,
  getStagiaireSignatureName,
  isImageSignature,
} from '@/lib/pdf/document-signatures';

// Returns the next upcoming theoretical exam session strictly after `today`,
// or null if all configured dates are past.
function getNextUpcomingExamTheorique(today: Date = new Date()): { date: string; lieu: string; horaire: string } | null {
  const t = new Date(today);
  t.setHours(0, 0, 0, 0);
  const upcoming = ALL_DATES_EXAMEN_THEORIQUE
    .map(d => ({ ...d, parsed: parseFrenchDate(d.date) }))
    .filter(d => d.parsed && d.parsed >= t)
    .sort((a, b) => (a.parsed!.getTime() - b.parsed!.getTime()));
  return upcoming.length > 0 ? upcoming[0] : null;
}

// Detects a question/label referring to the theoretical exam date.
function isDateExamenTheoriqueLabel(label: string): boolean {
  const n = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return n.includes('date') && n.includes('examen') && n.includes('theorique');
}

const COMPANY_INFO = {
  name: 'Ftransport',
  address: '86 Route de Genas 69003 Lyon',
  siret: '82346156100016',
  naf: '8559A',
  declaration: '11770762377',
};

const FIELD_LABELS: Record<string, string> = {
  formType: 'Type de formation',
  dateEntretien: "Date d'entretien",
  conseiller: 'Conseiller',
  lieuNaissance: 'Lieu de naissance',
  statutActuel: 'Statut actuel',
  metierActuel: 'Metier actuel',
  anciennete: 'Anciennete',
  niveauFormation: 'Niveau de formation',
  motivations: 'Motivations',
  dejaTransport: 'Experience transport',
  detailTransport: 'Detail transport',
  permis3ans: 'Permis > 3 ans',
  datePermis: 'Date du permis',
  modeExercice: "Mode d'exercice",
  plateformes: 'Plateformes envisagees',
  diffTaxiVtc: 'Difference Taxi/VTC',
  modeExerciceTaxi: "Mode d'exercice Taxi",
  demandeADS: 'Demande ADS',
  zoneExercice: "Zone d'exercice",
  zoneAutre: 'Zone (autre)',
  activitesCompl: 'Activites complementaires',
  demarchesEntreprise: 'Demarches entreprise',
  craintes: 'Craintes',
  commentConnu: 'Comment connu',
  consulteProgram: 'Programme consulte',
  saitExamen: "Connaissance de l'examen",
  connaitZone: 'Connaissance de la zone',
  conduiteUrbaine: 'Conduite urbaine',
  connaitSites: 'Connaissance des sites',
  besoinsAdaptation: 'Besoins adaptation',
  accesOrdinateur: 'Acces ordinateur',
  precisionsBesoins: 'Precisions besoins',
  coherenceProjet: 'Coherence du projet',
  niveauMotivation: 'Niveau de motivation',
  observations: 'Observations',
  nom: 'Nom', prenom: 'Prenom', email: 'Email', telephone: 'Telephone',
  adresse: 'Adresse', codePostal: 'Code postal', ville: 'Ville',
  formationVTC: 'Formation VTC', formationTAXI: 'Formation TAXI',
  eligibility: 'Eligibilite', complementary: 'Complementaire',
  centreFormation: 'Centre de formation', typeHandicap: 'Type handicap', besoinsCompensation: "Quels sont les besoins en compensation necessaires (humains, materiels, techniques et pedagogiques) ?", adaptationsOrganisme: "Quelles sont les adaptations mises en place par l'organisme de formation a la conception de l'information ?",
  engagementAccepted: 'Engagement accepte', dateDocument: 'Date du document',
  noteGlobale: 'Note globale', pointsForts: 'Points forts',
  pointsAmeliorer: 'Points a ameliorer', suggestions: 'Suggestions',
  formationType: 'Type de formation', commentaires: 'Commentaires',
  cgv_accepted: 'CGV acceptees', ri_accepted: 'Reglement interieur accepte',
  cgv_accepted_at: "Date d'acceptation des CGV", cgv_version: 'Version des CGV',
  accepted: 'Accepte', accepted_at: 'Date acceptation',
  signed_at: 'Date de signature', formationLabel: 'Formation',
  horaires: 'Horaires de formation',
  type_formation: 'Type de formation', prix: 'Prix', duree: 'Duree',
  date_formation: 'Date de formation', date_inscription: "Date d'inscription",
  mode_financement: 'Mode de financement', code_postal: 'Code postal',
  // Pre-information publique - Analyse du besoin
  situation_actuelle: 'Quelle est votre situation actuelle ?',
  niveau_etude: "Quel est votre niveau d'etudes ?",
  experience_transport: 'Avez-vous une experience dans le transport de personnes ?',
  type_experience: 'Si oui, dans quel secteur ?',
  permis_conduire: 'Depuis combien de temps avez-vous le permis B ?',
  motivation: 'Quelle est votre principale motivation pour cette formation ?',
  disponibilite: 'Quelles sont vos disponibilites pour suivre la formation ?',
  financement: 'Quel mode de financement envisagez-vous ?',
  besoins_specifiques: 'Avez-vous des besoins specifiques ?',
  comment_connu: 'Comment avez-vous connu FTRANSPORT ?',
  attentes: 'Quelles sont vos principales attentes vis-a-vis de la formation ?',
  delai_formation: 'Quand souhaitez-vous commencer la formation ?',
  // Pre-information publique - Projet professionnel
  objectif_court_terme: 'Quel est votre objectif a court terme (6 mois) ?',
  objectif_moyen_terme: 'Quel est votre objectif a moyen terme (1 a 3 ans) ?',
  type_activite: "Quel type d'activite envisagez-vous ?",
  zone_geographique: 'Dans quelle zone geographique souhaitez-vous exercer ?',
  statut_juridique: 'Quel statut juridique envisagez-vous ?',
  vehicule_prevu: 'Avez-vous deja prevu un vehicule pour votre activite ?',
  budget_investissement: "Quel est votre budget d'investissement estime ?",
  date_debut_activite: 'Quand souhaitez-vous demarrer votre activite professionnelle ?',
  connaissance_reglementation: 'Connaissez-vous la reglementation du secteur ?',
  plateforme_envisagee: 'Envisagez-vous de travailler avec une plateforme de mise en relation ?',
  accompagnement_souhaite: 'Souhaitez-vous un accompagnement apres la formation ?',
};

const TYPE_TITLES: Record<string, string> = {
  'test-competences': 'FICHE DE POSITIONNEMENT STAGIAIRE',
  'projet-professionnel': 'QUESTIONNAIRE PROJET PROFESSIONNEL',
  'analyse-besoin': 'ANALYSE DU BESOIN',
  'evaluation-acquis': 'EVALUATION PEDAGOGIQUE',
  'satisfaction': 'ENQUETE DE SATISFACTION',
  'cgv-acceptation': 'CONDITIONS GENERALES DE VENTE',
  'cgv-ri-acceptation': 'CGV ET REGLEMENT INTERIEUR',
  'devis-formation-continue': 'DEVIS DE FORMATION CONTINUE',
};

function getLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, s => s.toUpperCase());
}

function isBase64(val: string): boolean {
  return typeof val === 'string' && (val.startsWith('data:image/') || (val.length > 300 && /^[A-Za-z0-9+/=\n]+$/.test(val.slice(0, 100))));
}

function ensureSpace(doc: jsPDF, y: number, needed: number): number {
  if (y + needed > 278) { doc.addPage(); return 20; }
  return y;
}

// ---- Render helpers ----

function renderSectionHeader(doc: jsPDF, title: string, y: number, margin: number, pw: number): number {
  y = ensureSpace(doc, y, 14);
  doc.setFillColor(13, 37, 64);
  doc.rect(margin, y - 3, pw - margin * 2, 9, 'F');
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text(title, margin + 4, y + 3);
  return y + 12;
}

function renderQA(doc: jsPDF, question: string, answer: string, y: number, margin: number, pw: number, dateFormation = false, admisRouge = false): number {
  const maxW = pw - margin * 2 - 16;

  // Question
  y = ensureSpace(doc, y, 14);
  doc.setFontSize(dateFormation ? 10 : 8);
  doc.setFont('helvetica', 'bold');
  if (dateFormation) doc.setTextColor(185, 28, 28);
  else doc.setTextColor(13, 37, 64);
  const qLines = doc.splitTextToSize(`Question : ${question}`, maxW);
  for (const l of qLines) { y = ensureSpace(doc, y, 5); doc.text(l, margin + 6, y); y += 4.5; }

  // Answer
  y = ensureSpace(doc, y, 6);
  doc.setFont('helvetica', dateFormation || admisRouge ? 'bold' : 'normal');
  if (dateFormation || admisRouge) doc.setTextColor(185, 28, 28);
  else doc.setTextColor(30, 30, 30);
  const displayAnswer = answer || '(Non repondu)';
  const aLines = doc.splitTextToSize(`Reponse : ${displayAnswer}`, maxW);
  for (const l of aLines) { y = ensureSpace(doc, y, 5); doc.text(l, margin + 10, y); y += 4.5; }

  // Special case: theoretical exam date in the past → show next upcoming session
  if (isDateExamenTheoriqueLabel(question) && answer) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const answeredDate = parseFrenchDate(answer);
    if (answeredDate && answeredDate < today) {
      const next = getNextUpcomingExamTheorique(today);
      if (next) {
        y = ensureSpace(doc, y, 10);
        doc.setFont('helvetica', 'italic');
        doc.setTextColor(185, 28, 28); // red-700
        const noteLines = doc.splitTextToSize(
          `Cette session est passee. Prochaine session : ${next.date} (${next.horaire}) - ${next.lieu}`,
          maxW,
        );
        for (const l of noteLines) { y = ensureSpace(doc, y, 5); doc.text(l, margin + 10, y); y += 4.5; }
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 30, 30);
      }
    }
  }

  y += 3;
  return y;
}

function renderField(doc: jsPDF, key: string, value: any, y: number, margin: number, pw: number): number {
  if (value === null || value === undefined || value === '') return y;

  if (typeof value === 'string' && isBase64(value)) {
    y = ensureSpace(doc, y, 7);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(34, 150, 60);
    doc.text(`${getLabel(key)} : [Signature numerique presente]`, margin + 6, y);
    return y + 6;
  }

  if (typeof value === 'boolean') {
    y = ensureSpace(doc, y, 7);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(80, 80, 80);
    doc.text(`${getLabel(key)} :`, margin + 6, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(value ? 34 : 200, value ? 150 : 60, value ? 60 : 60);
    doc.text(value ? 'Oui' : 'Non', margin + 65, y);
    return y + 6;
  }

  if (Array.isArray(value)) {
    y = ensureSpace(doc, y, 7);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(80, 80, 80);
    doc.text(`${getLabel(key)} :`, margin + 6, y);
    y += 5;
    for (const item of value) {
      if (typeof item === 'object' && item !== null) {
        y = renderObjectFields(doc, item, y, margin, pw);
      } else {
        y = ensureSpace(doc, y, 5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 30, 30);
        doc.text(`  - ${String(item)}`, margin + 10, y);
        y += 5;
      }
    }
    return y;
  }

  if (typeof value === 'object') {
    y = renderSectionHeader(doc, getLabel(key), y, margin, pw);
    y = renderObjectFields(doc, value, y, margin, pw);
    return y;
  }

  // Simple value
  y = ensureSpace(doc, y, 7);
  const label = `${getLabel(key)} : `;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(80, 80, 80);
  doc.text(label, margin + 6, y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 30, 30);
  const strVal = String(value);
  const labelW = doc.getTextWidth(label);
  const remaining = pw - margin * 2 - labelW - 12;

  if (remaining > 25 && doc.getTextWidth(strVal) <= remaining) {
    doc.text(strVal, margin + 6 + labelW, y);
    y += 6;
  } else {
    y += 5;
    const wrapped = doc.splitTextToSize(strVal, pw - margin * 2 - 14);
    for (const line of wrapped) { y = ensureSpace(doc, y, 5); doc.text(line, margin + 10, y); y += 4.5; }
    y += 2;
  }
  return y;
}

function renderObjectFields(doc: jsPDF, obj: any, y: number, margin: number, pw: number): number {
  const SKIP = new Set(['id', 'apprenant_id', 'user_id', 'module_id', 'created_at', 'updated_at']);
  for (const [key, value] of Object.entries(obj)) {
    if (SKIP.has(key)) continue;
    y = renderField(doc, key, value, y, margin, pw);
  }
  return y;
}

// ---- Specialized renderers ----

function renderTestCompetences(doc: jsPDF, donnees: any, y: number, margin: number, pw: number): number {
  if (donnees.formationLabel) {
    y = renderField(doc, 'formationLabel', donnees.formationLabel, y, margin, pw);
  }

  if (donnees.sections && Array.isArray(donnees.sections) && donnees.answers) {
    // Fallback: use reference competences data when sectionItems not saved
    const fallbackData = getCompetencesForFormation(donnees.formationLabel);
    const fallbackItems = fallbackData.sections.map(s => s.items);

    for (let si = 0; si < donnees.sections.length; si++) {
      y = renderSectionHeader(doc, donnees.sections[si], y, margin, pw);

      const sectionItems: string[] | undefined = donnees.sectionItems?.[si] || fallbackItems[si];
      const sectionAnswers = Object.entries(donnees.answers as Record<string, string>)
        .filter(([key]) => key.startsWith(`${si}-`))
        .sort(([a], [b]) => parseInt(a.split('-')[1]) - parseInt(b.split('-')[1]));

      for (const [key, value] of sectionAnswers) {
        const qIdx = parseInt(key.split('-')[1]);
        const questionText = sectionItems?.[qIdx] || `Question ${qIdx + 1}`;
        y = renderQA(doc, questionText, String(value), y, margin, pw);
      }
    }
  }
  return renderCommentairePositionnement(doc, donnees, y, margin, pw);
}

/** Commentaire enregistré avec le test ; un ancien test sans analyse n'affiche rien. */
function renderCommentairePositionnement(doc: jsPDF, donnees: any, y: number, margin: number, pw: number): number {
  const analyse = lireAnalysePositionnement(donnees);
  if (!analyse) return y;
  const c = analyse.commentaire_positionnement;
  const largeur = pw - margin * 2 - 8;
  const ecrire = (texte: string, style: 'normal' | 'bold' | 'italic', couleur: [number, number, number]) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(9);
    doc.setTextColor(...couleur);
    for (const line of doc.splitTextToSize(texte, largeur)) {
      y = ensureSpace(doc, y, 6); doc.text(line, margin + 4, y); y += 4.5;
    }
    y += 1.5;
  };
  y = renderSectionHeader(doc, 'COMMENTAIRE DE POSITIONNEMENT', y + 2, margin, pw);
  ecrire(c.mention, 'italic', [90, 90, 90]);
  for (const n of analyse.niveaux_rubriques) ecrire(`${n.rubrique} : ${n.oui}/${n.total} oui (${n.pourcentage} %) - ${n.commentaire}`, 'normal', [30, 30, 30]);
  for (const a of c.alertes) ecrire(`Alerte : ${a}`, 'bold', [180, 30, 30]);
  ecrire(c.conclusion, 'bold', [13, 37, 64]);
  return y + 2;
}

function renderSatisfaction(doc: jsPDF, donnees: any, y: number, margin: number, pw: number): number {
  const NOTES: Record<number, string> = { 1: 'Tres insatisfait', 2: 'Insatisfait', 3: 'Neutre', 4: 'Satisfait', 5: 'Tres satisfait' };

  if (donnees.parties && Array.isArray(donnees.parties)) {
    for (const partie of donnees.parties) {
      y = renderSectionHeader(doc, partie.titre || 'Section', y, margin, pw);

      if (partie.criteres && Array.isArray(partie.criteres)) {
        for (const c of partie.criteres) {
          const noteLabel = c.value != null ? `${c.value}/5 - ${NOTES[c.value] || ''}` : 'Non repondu';
          y = renderQA(doc, c.label, noteLabel, y, margin, pw);
        }
      }
    }
  }

  for (const key of ['noteGlobale', 'pointsForts', 'pointsAmeliorer', 'suggestions', 'commentaires']) {
    if (donnees[key]) y = renderField(doc, key, donnees[key], y, margin, pw);
  }
  return y;
}

function renderEvaluationAcquis(doc: jsPDF, donnees: any, y: number, margin: number, pw: number): number {
  const NIVEAUX: Record<string, string> = { A: 'Acquis', B: 'En cours', C: 'Non acquis', D: 'Non evalue' };

  if (donnees.parties && Array.isArray(donnees.parties)) {
    for (const partie of donnees.parties) {
      y = renderSectionHeader(doc, partie.titre || 'Section', y, margin, pw);

      if (partie.competences && Array.isArray(partie.competences)) {
        for (const comp of partie.competences) {
          const val = comp.value || 'D';
          const answer = `${NIVEAUX[val] || val}${comp.observation ? ` - Obs: ${comp.observation}` : ''}`;
          y = renderQA(doc, comp.label, answer, y, margin, pw);
        }
      }
    }
  }

  if (donnees.commentaires) y = renderField(doc, 'commentaires', donnees.commentaires, y, margin, pw);
  return y;
}

function renderProjetProfessionnel(doc: jsPDF, donnees: any, y: number, margin: number, pw: number): number {
  // Public pre-information format: donnees.reponses contains QCM answers
  if (donnees.reponses && typeof donnees.reponses === 'object') {
    if (donnees.formation) {
      y = renderField(doc, 'formationLabel', donnees.formation, y, margin, pw);
    }
    y = renderSectionHeader(doc, 'PROJET PROFESSIONNEL', y, margin, pw);
    for (const [key, value] of Object.entries(donnees.reponses)) {
      const question = getLabel(key);
      const answer = Array.isArray(value) ? (value as string[]).join(', ') : String(value || '(Non repondu)');
      y = renderQA(doc, question, answer, y, margin, pw);
    }
    return y;
  }

  const SECTIONS = [
    { title: 'INFORMATIONS GENERALES', keys: ['formType', 'dateEntretien', 'conseiller', 'lieuNaissance'] },
    { title: 'SITUATION ACTUELLE', keys: ['statutActuel', 'metierActuel', 'anciennete', 'niveauFormation'] },
    { title: 'PROJET PROFESSIONNEL', keys: ['motivations', 'dejaTransport', 'detailTransport', 'permis3ans', 'datePermis', 'modeExercice', 'plateformes', 'diffTaxiVtc', 'modeExerciceTaxi', 'demandeADS', 'zoneExercice', 'zoneAutre', 'activitesCompl', 'demarchesEntreprise', 'craintes'] },
    { title: 'CONNAISSANCES PREALABLES', keys: ['commentConnu', 'consulteProgram', 'saitExamen', 'connaitZone', 'conduiteUrbaine', 'connaitSites'] },
    { title: 'BESOINS SPECIFIQUES', keys: ['besoinsAdaptation', 'accesOrdinateur', 'precisionsBesoins', 'besoinsCompensation', 'adaptationsOrganisme'] },
    { title: 'AVIS CONSEILLER', keys: ['coherenceProjet', 'niveauMotivation', 'observations'] },
  ];

  for (const section of SECTIONS) {
    const filled = section.keys.filter(k => donnees[k] !== undefined && donnees[k] !== null && donnees[k] !== '');
    if (filled.length === 0) continue;
    y = renderSectionHeader(doc, section.title, y, margin, pw);
    for (const key of filled) {
      y = renderQA(doc, getLabel(key), String(donnees[key]), y, margin, pw);
    }
  }
  return y;
}

// 12 questions QCM du portail public /pre-information (Analyse du besoin)
const PORTAL_ANALYSE_QUESTIONS: Array<{ key: string; question: string }> = [
  { key: 'situation_actuelle', question: 'Quelle est votre situation actuelle ?' },
  { key: 'niveau_etude', question: "Quel est votre niveau d'etudes ?" },
  { key: 'experience_transport', question: 'Avez-vous une experience dans le transport de personnes ?' },
  { key: 'type_experience', question: 'Si oui, dans quel secteur ?' },
  { key: 'permis_conduire', question: 'Depuis combien de temps avez-vous le permis B ?' },
  { key: 'motivation', question: 'Quelle est votre principale motivation pour cette formation ?' },
  { key: 'disponibilite', question: 'Quelles sont vos disponibilites pour suivre la formation ?' },
  { key: 'financement', question: 'Quel mode de financement envisagez-vous ?' },
  { key: 'besoins_specifiques', question: 'Avez-vous des besoins specifiques ?' },
  { key: 'comment_connu', question: 'Comment avez-vous connu FTRANSPORT ?' },
  { key: 'attentes', question: 'Quelles sont vos principales attentes vis-a-vis de la formation ?' },
  { key: 'delai_formation', question: 'Quand souhaitez-vous commencer la formation ?' },
];

function renderAnalyseBesoin(doc: jsPDF, donnees: any, y: number, margin: number, pw: number): number {
  const yesNo = (v: any) => (v === true ? 'Oui' : v === false ? 'Non' : '(Non repondu)');
  const hasPortalReponses = donnees.reponses && typeof donnees.reponses === 'object'
    && Object.keys(donnees.reponses).length > 0;

  // === Cas 1 : apprenant e-learning (rempli via le portail /pre-information) ===
  if (hasPortalReponses) {
    if (donnees.formation) {
      y = renderField(doc, 'formationLabel', donnees.formation, y, margin, pw);
    }
    y = renderSectionHeader(doc, 'ANALYSE DU BESOIN', y, margin, pw);
    for (const { key, question } of PORTAL_ANALYSE_QUESTIONS) {
      const value = donnees.reponses[key];
      const answer = Array.isArray(value)
        ? (value.length ? value.join(', ') : '(Non repondu)')
        : (value !== undefined && value !== null && value !== '' ? String(value) : '(Non repondu)');
      y = renderQA(doc, question, answer, y, margin, pw);
    }
    if (donnees.autres && typeof donnees.autres === 'object') {
      for (const [k, v] of Object.entries(donnees.autres)) {
        if (v) y = renderQA(doc, `Precision (${getLabel(k)})`, String(v), y, margin, pw);
      }
    }
    return y;
  }

  // === Cas 2 : apprenant présentiel — fiche client classique ===
  // (Pour le présentiel, l'analyse du besoin détaillée est dans le module Introduction.)
  const identityKeys: Array<[string, any]> = [
    ['Nom', donnees.nom], ['Prenom', donnees.prenom],
    ['Adresse', donnees.adresse], ['Code postal', donnees.codePostal], ['Ville', donnees.ville],
    ['Telephone', donnees.telephone], ['E-mail', donnees.email],
  ];
  if (identityKeys.some(([, v]) => v)) {
    y = renderSectionHeader(doc, '1. COORDONNEES DU STAGIAIRE', y, margin, pw);
    for (const [label, val] of identityKeys) {
      if (val) y = renderQA(doc, label, String(val), y, margin, pw);
    }
  }

  y = renderSectionHeader(doc, '2. INFORMATIONS FORMATION', y, margin, pw);
  const formations: string[] = [];
  if (donnees.formationVTC) formations.push('Habilitation VTC (RS5637)');
  if (donnees.formationTAXI) formations.push('Habilitation TAXI (RS5635)');
  y = renderQA(doc, 'Formation souhaitee (réponse d’origine)', formations.length ? formations.join(' + ') : '(Non renseignée)', y, margin, pw);

  const eligibilityQuestions = [
    "Avez-vous deja perdu 6 points d'un coup sur votre permis de conduire ?",
    "Avez-vous deja ete condamne pour conduite d'un vehicule sans permis ?",
    "Avez-vous ete condamne pour refus de restitution du permis malgre son annulation, invalidation ou interdiction de l'obtenir ?",
    "Avez-vous deja ete condamne a au moins 6 mois d'emprisonnement pour vol, escroquerie, abus de confiance, atteinte volontaire a l'integrite de la personne, agression sexuelle ou infraction a la legislation sur les stupefiants (en France ou a l'etranger) ?",
    "Avez-vous le casier judiciaire B3 vierge ?",
  ];
  const elig = donnees.eligibility || {};
  y = renderSectionHeader(doc, "3. CRITERES D'ELIGIBILITE ET DE MORALITE", y, margin, pw);
  eligibilityQuestions.forEach((q, i) => {
    y = renderQA(doc, q, yesNo(elig[`e${i}`]), y, margin, pw);
  });
  y = renderQA(doc, 'Information casier judiciaire', "Important : si le casier judiciaire (bulletin n°2) comporte une mention, vous pouvez suivre la formation, mais vous ne pourrez pas obtenir la carte professionnelle tant que la mention reste inscrite. Vous pouvez demander l'effacement de la mention du bulletin n°2 ; cet effacement n'est pas garanti et le délai d'attente peut être long. La demande de carte professionnelle pourra se faire après la formation, et l'examen reste valide, sous réserve que la législation ne change pas entre-temps.", y, margin, pw);

  const complementaryQuestions = [
    "Avez-vous deja realise une formation TAXI (en initiale ou en continue) ?",
    "Etes-vous en situation de handicap ?",
  ];
  const comp = donnees.complementary || {};
  y = renderSectionHeader(doc, '4. INFORMATIONS COMPLEMENTAIRES', y, margin, pw);
  complementaryQuestions.forEach((q, i) => {
    y = renderQA(doc, q, yesNo(comp[`c${i}`]), y, margin, pw);
    if (i === 0 && comp[`c${i}`] === true && donnees.centreFormation) {
      y = renderQA(doc, 'Centre de formation', String(donnees.centreFormation), y, margin, pw);
    }
    if (i === 1 && comp[`c${i}`] === true && donnees.typeHandicap) {
      y = renderQA(doc, 'Type de handicap', String(donnees.typeHandicap), y, margin, pw);
    }
    if (i === 1 && comp[`c${i}`] === true) {
      y = renderQA(doc, "Quels sont les besoins en compensation necessaires (humains, materiels, techniques et pedagogiques) ?", String(donnees.besoinsCompensation || '(Non renseigne)'), y, margin, pw);
      y = renderQA(doc, "Quelles sont les adaptations mises en place par l'organisme de formation a la conception de l'information ?", String(donnees.adaptationsOrganisme || '(Non renseigne)'), y, margin, pw);
    }
  });

  y = renderSectionHeader(doc, '5. ENGAGEMENT', y, margin, pw);
  y = renderQA(doc, "Le stagiaire s'engage sur l'exactitude des reponses fournies",
    yesNo(donnees.engagementAccepted), y, margin, pw);
  if (donnees.dateDocument) {
    y = renderQA(doc, 'Date du document', String(donnees.dateDocument), y, margin, pw);
  }
  return y;
}




function renderCGV(doc: jsPDF, donnees: any, y: number, margin: number, pw: number): number {
  const infoKeys = ['formationLabel', 'accepted', 'accepted_at', 'cgv_accepted', 'ri_accepted', 'signed_at'];
  y = renderSectionHeader(doc, 'ACCEPTATION', y, margin, pw);
  for (const key of infoKeys) {
    if (donnees[key] !== undefined && donnees[key] !== null) {
      const val = typeof donnees[key] === 'boolean' ? (donnees[key] ? 'Oui' : 'Non') : String(donnees[key]);
      y = renderQA(doc, getLabel(key), val, y, margin, pw);
    }
  }
  // Only the recorded snapshot is printable; never retrofit today's regulation
  // or CGV onto an older acceptance.
  if (typeof donnees.ri_version === 'string' && Array.isArray(donnees.ri_articles)) {
    y = renderQA(doc, 'Version du règlement acceptée', donnees.ri_version, y, margin, pw);
    for (const article of donnees.ri_articles) {
      y = renderQA(doc, `Article ${article.num} — ${article.titre}`, String(article.contenu), y, margin, pw);
    }
    if (Array.isArray(donnees.cgv_sections)) {
      y = renderSectionHeader(doc, 'CGV CONSERVÉES AVEC L’ACCEPTATION', y, margin, pw);
      for (const section of donnees.cgv_sections) {
        y = renderQA(doc, String(section.titre), String(section.contenu), y, margin, pw);
      }
    }
  }
  return y;
}

const ETAPES_BIENVENUE_LIBELLES: Record<string, string> = {
  etape_3_departement: "Etape 3 - Departement d'examen confirme",
  etape_4_type_epreuve: "Etape 4 - Type d'epreuve confirme",
  etape_5_date_examen: "Etape 5 - Date d'examen confirmee",
  etape_6_formulaire: 'Etape 6 - Formulaire CMA rempli',
  etape_7_mot_de_passe: 'Etape 7 - Mot de passe cree',
  etape_8_email_validation: "Etape 8 - E-mail de validation recu",
  etape_9_activation_compte: 'Etape 9 - Compte active',
  etape_10_documents: 'Etape 10 - Documents deposes',
};

/** Liste fidèle des cases enregistrées au moment de la signature ; une valeur absente n'est jamais présentée comme cochée. */
function renderCasesCocheesBienvenue(doc: jsPDF, d: any, y: number, margin: number, pw: number): number {
  const lignes: string[] = [];
  const box = (v: unknown) => (v === true ? '[X]' : '[ ]');
  if (d.parcours_chauffeur_ack !== undefined) lignes.push(`${box(d.parcours_chauffeur_ack)} J'ai bien pris en compte le parcours pour devenir chauffeur Taxi ou VTC.`);
  if (d.b2_vierge !== undefined) lignes.push(`${box(d.b2_vierge)} Je confirme que mon casier judiciaire (B2) est vierge et ne comporte aucune condamnation incompatible avec l'exercice de la profession de conducteur VTC/Taxi.`);
  const engRes = Array.isArray(d.engagements_resultats?.cases) ? d.engagements_resultats.cases : [];
  for (const c of engRes) if (c && typeof c.texte === 'string') lignes.push(`${box(c.coche)} ${c.texte}`);
  const regles = Array.isArray(d.regles_supplementaires?.regles) ? d.regles_supplementaires.regles : [];
  for (const r of regles) if (r && typeof r.texte === 'string') lignes.push(`${box(r.coche)} ${r.texte}`);
  if (d.etapes_confirmees && typeof d.etapes_confirmees === 'object') {
    for (const [k, v] of Object.entries(d.etapes_confirmees)) lignes.push(`${box(v)} ${ETAPES_BIENVENUE_LIBELLES[k] ?? getLabel(k)}`);
  }
  if (lignes.length === 0) return y;
  y = renderSectionHeader(doc, 'CASES COCHEES AVANT SIGNATURE', y, margin, pw);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 30, 30);
  for (const t of lignes) {
    for (const line of doc.splitTextToSize(t, pw - margin * 2 - 12)) { y = ensureSpace(doc, y, 6); doc.text(line, margin + 6, y); y += 4.8; }
    y += 2;
  }
  if (engRes.length && d.engagements_resultats?.version) {
    y = ensureSpace(doc, y, 6); doc.setFontSize(7); doc.setTextColor(110, 110, 110);
    doc.text(`Engagements resultats examen theorique : version ${d.engagements_resultats.version}`, margin + 6, y); y += 6;
    doc.setFontSize(9); doc.setTextColor(30, 30, 30);
  }
  if (regles.length && d.regles_supplementaires?.version) {
    y = ensureSpace(doc, y, 6); doc.setFontSize(7); doc.setTextColor(110, 110, 110);
    doc.text(`Regles supplementaires : version ${d.regles_supplementaires.version}`, margin + 6, y); y += 6;
  }
  return y + 2;
}

// ---- Dispatch ----
function renderDocContent(doc: jsPDF, typeDocument: string, donnees: any, y: number, margin: number, pw: number): number {
  switch (typeDocument) {
    case 'dossier-bienvenue': {
      const { instantane_validation, responsable_contact_centre, contact_si_deplace_ack, mobilite_taxi_ack, email_contact_confirme, ...reste } = donnees ?? {};
      if (estInstantaneBienvenue(instantane_validation)) {
        // Dossier récent : l'instantané figé fait foi (aucun doublon avec les anciens champs).
        const { engagements_elearning: _e, b2_vierge: _b, parcours_chauffeur_ack: _p, engagements_resultats: _r, regles_supplementaires: _s, etapes_confirmees: _t, ...hist } = reste;
        y = renderGenericContent(doc, hist, y, margin, pw);
        y = renderSectionHeader(doc, 'INSTANTANE DE VALIDATION - CASES COCHEES ET TEXTES ACCEPTES', y, margin, pw);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(30, 30, 30);
        for (const t of lignesInstantaneBienvenue(instantane_validation)) {
          for (const line of doc.splitTextToSize(t, pw - margin * 2 - 12)) { y = ensureSpace(doc, y, 6); doc.text(line, margin + 6, y); y += 4.8; }
          y += 2;
        }
        return y;
      }
      const ancien = { ...reste, ...(email_contact_confirme !== undefined ? { email_contact_confirme } : {}), ...(responsable_contact_centre !== undefined ? { responsable_contact_centre } : {}), ...(contact_si_deplace_ack !== undefined ? { contact_si_deplace_ack } : {}), ...(mobilite_taxi_ack !== undefined ? { mobilite_taxi_ack } : {}) };
      const { engagements_elearning, b2_vierge, parcours_chauffeur_ack, engagements_resultats, regles_supplementaires, etapes_confirmees, ...historique } = ancien ?? {};
      y = renderGenericContent(doc, historique, y, margin, pw);
      y = renderCasesCocheesBienvenue(doc, { b2_vierge, parcours_chauffeur_ack, engagements_resultats, regles_supplementaires, etapes_confirmees }, y, margin, pw);
      if (engagements_elearning?.version === 1) {
        y = renderSectionHeader(doc, 'VOTRE FORMATION E-LEARNING', y, margin, pw);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(30, 30, 30);
        for (const text of lignesEngagementsBienvenue(engagements_elearning)) {
          for (const line of doc.splitTextToSize(text, pw - margin * 2 - 12)) {
            y = ensureSpace(doc, y, 6); doc.text(line, margin + 6, y); y += 5;
          }
          y += 5;
        }
      }
      return y;
    }
    case 'test-competences': return renderTestCompetences(doc, donnees, y, margin, pw);
    case 'satisfaction': return renderSatisfaction(doc, donnees, y, margin, pw);
    case 'evaluation-acquis': return renderEvaluationAcquis(doc, donnees, y, margin, pw);
    case 'projet-professionnel': return renderProjetProfessionnel(doc, donnees, y, margin, pw);
    case 'analyse-besoin': return renderAnalyseBesoin(doc, donnees, y, margin, pw);
    case 'cgv-acceptation':
    case 'cgv-ri-acceptation': return renderCGV(doc, donnees, y, margin, pw);
    default: return renderGenericContent(doc, donnees, y, margin, pw);
  }
}

function renderGenericContent(doc: jsPDF, donnees: any, y: number, margin: number, pw: number): number {
  const SKIP = new Set(['id', 'apprenant_id', 'user_id', 'module_id', 'created_at', 'updated_at', 'signature', 'signatureResponsable', 'signed_at']);

  if (Array.isArray(donnees)) {
    for (const item of donnees) {
      if (typeof item === 'object' && item !== null) {
        const header = item.titre || item.label || item.name;
        if (header) y = renderSectionHeader(doc, String(header), y, margin, pw);
        y = renderObjectFields(doc, item, y, margin, pw);
      } else {
        y = ensureSpace(doc, y, 5);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(30, 30, 30);
        doc.text(`- ${String(item)}`, margin + 6, y);
        y += 5;
      }
    }
    return y;
  }

  for (const [key, value] of Object.entries(donnees)) {
    if (SKIP.has(key)) continue;
    if (typeof value === 'string' && isBase64(value)) {
      y = ensureSpace(doc, y, 7);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(34, 150, 60);
      doc.text(`${getLabel(key)} : [Signature numerique presente]`, margin + 6, y);
      y += 6;
      continue;
    }
    if (typeof value === 'object' && value !== null) {
      if (Array.isArray(value)) {
        // Sub-array (parties, criteres, etc.)
        if (value.length > 0 && typeof value[0] === 'object') {
          y = renderSectionHeader(doc, getLabel(key), y, margin, pw);
          for (const sub of value) {
            if (sub.titre || sub.label) {
              y = ensureSpace(doc, y, 10);
              doc.setFontSize(8);
              doc.setFont('helvetica', 'bold');
              doc.setTextColor(13, 37, 64);
              doc.text(sub.titre || sub.label, margin + 8, y);
              y += 6;
            }
            y = renderObjectFields(doc, sub, y, margin, pw);
          }
        } else {
          y = renderField(doc, key, value.join(', '), y, margin, pw);
        }
      } else {
        y = renderSectionHeader(doc, getLabel(key), y, margin, pw);
        y = renderObjectFields(doc, value, y, margin, pw);
      }
    } else {
      y = renderQA(doc, getLabel(key), value === null || value === undefined ? '(Non renseigne)' : String(value), y, margin, pw);
    }
  }
  return y;
}

// Signature du responsable (image privée admin) apposée sur les analyses du besoin exportées.
let signatureCentreCache: string | null = null;
export async function prechargerSignatureCentre(): Promise<void> {
  if (signatureCentreCache) return;
  try { const { chargerElementAdmin } = await import('@/lib/documentAdminElements'); signatureCentreCache = await chargerElementAdmin('signature'); } catch { /* non admin : nom seul */ }
}
const TYPES_SIGNATURE_CENTRE = new Set(['analyse-besoin', 'projet-professionnel', 'test-competences']);

// ===== Main export =====
export function generateDocumentIndividuelPdf(
  apprenant: { nom: string; prenom: string; civilite?: string; type_apprenant?: string; formation_choisie?: string },
  document: { type_document: string; titre: string; donnees: any; completed_at: string; contexte_pedagogique?: ContextePedagogique },
  opts?: { returnBlob?: boolean }
): { blob: Blob; fileName: string } | void {
  const doc = new jsPDF();
  const pw = doc.internal.pageSize.getWidth();
  const margin = 15;
  const pedagogique = TYPES_PEDAGOGIQUES.has(document.type_document);
  const contexte = contexteDocument(document.donnees || {}, document.contexte_pedagogique);
  const donneesWithSignatures = pedagogique ? { ...(document.donnees || {}) } : ensureDocumentSignatures(document.donnees);

  // ---- Header with logo ----
  try { doc.addImage(logoImage, 'PNG', margin, 8, 45, 16); } catch (_) {}

  doc.setFontSize(7);
  doc.setTextColor(120, 120, 120);
  doc.text(COMPANY_INFO.name, pw - margin, 12, { align: 'right' });
  doc.text(COMPANY_INFO.address, pw - margin, 16, { align: 'right' });
  doc.text(`SIRET : ${COMPANY_INFO.siret}`, pw - margin, 20, { align: 'right' });

  // ---- Title banner ----
  const title = TYPE_TITLES[document.type_document] || document.titre.toUpperCase();
  doc.setFillColor(13, 37, 64);
  doc.rect(0, 28, pw, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(title, pw / 2, 39, { align: 'center' });

  // ---- Apprenant info ----
  let y = 56;
  const fullName = `${apprenant.civilite || ''} ${apprenant.prenom} ${apprenant.nom}`.trim();
  doc.setFillColor(240, 245, 250);
  doc.rect(margin, y - 4, pw - margin * 2, 20, 'F');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(13, 37, 64);
  doc.text(`Stagiaire : ${fullName}`, margin + 4, y + 2);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 80, 80);
  doc.text(doc.splitTextToSize(`Formation : ${pedagogique ? contexte.formation : (apprenant.type_apprenant || apprenant.formation_choisie || '-').toUpperCase()}`, pw - margin * 2 - 8), margin + 4, y + 9);

  let completedDateStr = '';
  try {
    completedDateStr = format(new Date(document.completed_at), 'dd MMMM yyyy a HH:mm', { locale: fr });
  } catch (_) {
    completedDateStr = document.completed_at;
  }
  if (!pedagogique) doc.text(`Complete le : ${completedDateStr}`, pw - margin - 4, y + 2, { align: 'right' });

  y += 24;

  // ---- Document content ----
  if (document.donnees && typeof document.donnees === 'object') {
    y = renderDocContent(doc, document.type_document, donneesWithSignatures, y, margin, pw);
  } else {
    y = ensureSpace(doc, y, 10);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(200, 60, 60);
    doc.text('Aucune donnee disponible pour ce document.', margin + 6, y);
    y += 10;
  }

  // ---- RIB block (devis formation continue only) ----
  if (document.type_document === 'devis-formation-continue') {
    y = ensureSpace(doc, y, 42);

    y += 6;
    y = renderSectionHeader(doc, 'COORDONNEES BANCAIRES POUR REGLEMENT PAR VIREMENT', y, margin, pw);
    const boxY = y - 2;
    const boxH = 32;
    doc.setFillColor(245, 249, 253);
    doc.setDrawColor(13, 37, 64);
    doc.setLineWidth(0.3);
    doc.rect(margin, boxY, pw - margin * 2, boxH, 'FD');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 30, 30);
    const ribLines = [
      'Titulaire : SASU SERVICES PRO FTRANSPORT',
      'Adresse : 86 Route de Genas, 69003 Lyon 3eme',
      'Banque : Revolut Bank UAB',
      'IBAN : FR76 2823 3000 0185 7527 9099 426',
      'BIC / SWIFT : REVOFRP2',
      "Merci d'indiquer en reference du virement : NOM Prenom du stagiaire + intitule de la formation.",
    ];
    let ly = boxY + 5;
    for (const line of ribLines) {
      doc.text(line, margin + 4, ly);
      ly += 4.5;
    }
    y = boxY + boxH + 4;
  }



  // ---- CGV acceptation block (always shown when accepted) ----
  if (document.donnees && typeof document.donnees === 'object' && donneesWithSignatures.cgv_accepted) {
    y = ensureSpace(doc, y, 38);
    y += 6;
    y = renderSectionHeader(doc, 'ACCEPTATION DES CONDITIONS GENERALES DE VENTE', y, margin, pw);
    doc.setFillColor(245, 250, 245);
    doc.setDrawColor(34, 150, 60);
    const boxY = y - 2;
    const boxH = 26;
    doc.rect(margin, boxY, pw - margin * 2, boxH, 'FD');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 60, 30);
    const acceptedAt = donneesWithSignatures.cgv_accepted_at
      ? (() => { try { return format(new Date(donneesWithSignatures.cgv_accepted_at), "dd/MM/yyyy a HH:mm", { locale: fr }); } catch { return String(donneesWithSignatures.cgv_accepted_at); } })()
      : '-';
    const version = donneesWithSignatures.cgv_version || 'CGV Ftransport';
    const lines = [
      `Le stagiaire reconnait avoir pris connaissance et accepte sans reserve les Conditions Generales`,
      `de Vente de Ftransport (${version}).`,
      `Acceptation electronique enregistree le : ${acceptedAt}`,
      `Cette acceptation est confirmee par la signature electronique apposee ci-dessous.`,
    ];
    let ly = boxY + 5;
    for (const line of lines) {
      doc.text(line, margin + 4, ly);
      ly += 5;
    }
    y = boxY + boxH + 4;
  }

  // ---- Décision et dates réelles, apposées juste avant les signatures ----
  if (pedagogique) {
    if (document.contexte_pedagogique) y = renderQA(doc, 'Statut', 'APERÇU LOCAL — NON ENREGISTRÉ', y, margin, pw);
    const seulAdmisRouge = ['analyse-besoin', 'projet-professionnel'].includes(document.type_document);
    for (const [label, value] of lignesContexte(contexte)) y = renderQA(doc, label, value, y, margin, pw, !seulAdmisRouge && Boolean(contexte.periode_formation) && ['Inscription', 'Session'].includes(label), seulAdmisRouge && label === 'Décision pédagogique' && value === 'Admis');
  }

  // ---- Signatures section ----
  const SIG_BLOCK_HEIGHT = 50; // header + box
  y = ensureSpace(doc, y, SIG_BLOCK_HEIGHT + 6);
  y += 8;
  doc.setDrawColor(200, 200, 200);
  doc.line(margin, y, pw - margin, y);
  y += 8;


  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(13, 37, 64);
  doc.text('SIGNATURES', margin, y);
  y += 6;

  // Two columns side-by-side, each with a framed signature box
  const colGap = 8;
  const colW = (pw - margin * 2 - colGap) / 2;
  const boxH = 32;
  const sigImgH = 24;
  const sigImgW = Math.min(colW - 8, 60);

  const drawSignatureBlock = (
    label: string,
    sigData: string | undefined,
    signedName: string | undefined,
    x: number,
    yTop: number,
  ) => {
    // Label
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(80, 80, 80);
    doc.text(label, x, yTop);

    // Box
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, yTop + 2, colW, boxH, 2, 2, 'FD');

    const present = sigData && (isImageSignature(sigData) || isBase64(sigData));
    if (present) {
      try {
        const formatImage = sigData!.startsWith('data:image/') ? doc.getImageProperties(sigData!).fileType : 'PNG';
        doc.addImage(
          sigData!,
          formatImage,
          x + 4,
          yTop + 5,
          colW - 8,
          boxH - 7,
        );
        return;
      } catch (e) {
        // fall through to text fallback
      }
      doc.setTextColor(34, 150, 60);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.text('[Signature numerique enregistree]', x + 4, yTop + 2 + boxH / 2);
    } else if (signedName) {
      doc.setTextColor(30, 30, 30);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      const lines = doc.splitTextToSize(`Signe electroniquement : ${signedName}`, colW - 8);
      doc.text(lines, x + 4, yTop + 2 + boxH / 2);
    } else {
      doc.setTextColor(170, 170, 170);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.text('(Non signe)', x + 4, yTop + 2 + boxH / 2);
    }
  };

  drawSignatureBlock(
    'Signature du stagiaire :',
    getStagiaireSignatureImage(donneesWithSignatures),
    getStagiaireSignatureName(donneesWithSignatures),
    margin,
    y,
  );
  drawSignatureBlock(
    'Signature du responsable pedagogique :',
    donneesWithSignatures.signatureResponsable || (TYPES_SIGNATURE_CENTRE.has(document.type_document) ? signatureCentreCache ?? undefined : undefined),
    pedagogique ? getStagiaireSignatureName({ _signed_by: donneesWithSignatures.responsable_nom }) : 'Naoufal GUENICHI',
    margin + colW + colGap,
    y,
  );

  y += boxH + 6;

  // ---- Footer ----
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `${COMPANY_INFO.name} - ${COMPANY_INFO.address} | Document genere le ${format(new Date(), 'dd/MM/yyyy a HH:mm', { locale: fr })}`,
      pw / 2, 290, { align: 'center' }
    );
    doc.text(`Page ${i}/${totalPages}`, pw - margin, 290, { align: 'right' });
  }

  const fileName = `${document.type_document}_${apprenant.nom}_${apprenant.prenom}_${format(new Date(), 'yyyy-MM-dd')}.pdf`
    .replace(/\s+/g, '-').toLowerCase();
  if (opts?.returnBlob) {
    return { blob: doc.output('blob'), fileName };
  }
  doc.save(fileName);
}
