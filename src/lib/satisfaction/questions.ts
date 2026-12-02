export interface CritereSatisfaction {
  label: string;
  value: number | null;
}

export interface PartieSatisfaction {
  titre: string;
  criteres: CritereSatisfaction[];
}

export const getFormationLabel = (formationType?: string | null): string => {
  const type = String(formationType ?? "").toLowerCase();
  if (type.includes("taxi")) return "TAXI";
  if (type === "ta" || type.includes("passerelle-ta")) return "Passerelle TA";
  if (type === "va" || type.includes("passerelle-va")) return "Passerelle VA";
  return "VTC";
};

export const buildSatisfactionData = (formationLabel: string): PartieSatisfaction[] => [
  {
    titre: "PARTIE 1 – ORGANISATION ET ACCUEIL",
    criteres: [
      "Les informations reçues avant la formation étaient claires et complètes",
      "Les modalités d'accès à la formation (délais, inscription) ont été satisfaisantes",
      "Le déroulement de la formation a correspondu au programme annoncé",
      "L'accueil et les conditions matérielles étaient adaptés",
    ].map(label => ({ label, value: null })),
  },
  {
    titre: "PARTIE 2 – CONTENU ET PÉDAGOGIE",
    criteres: [
      "Le contenu de la formation correspond à mes attentes",
      "La progression pédagogique était claire et logique",
      "Les méthodes et supports pédagogiques étaient adaptés",
      "Les exercices et entraînements m'ont aidé à progresser",
      "Les évaluations et examens blancs reflètent bien le niveau de l'examen officiel",
    ].map(label => ({ label, value: null })),
  },
  {
    titre: "PARTIE 3 – FORMATEUR / SUIVI",
    criteres: [
      "Le formateur maîtrise les sujets abordés",
      "Le formateur est disponible et répond aux questions",
      "Le suivi pédagogique individualisé a été efficace",
      "Le rythme de la formation était adapté à mon niveau",
    ].map(label => ({ label, value: null })),
  },
  {
    titre: "PARTIE 4 – ATTEINTE DES OBJECTIFS",
    criteres: [
      `Je me sens prêt(e) à passer l'examen ${formationLabel}`,
      "La formation a répondu à mes objectifs professionnels",
      "Je recommanderais cette formation à mon entourage",
    ].map(label => ({ label, value: null })),
  },
];
