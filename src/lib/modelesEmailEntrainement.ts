// Modèles d'e-mail liés à l'entraînement pratique.
// Règle du 17/12/2026 (dirigeant) : contact UNIQUEMENT par e-mail, délai maximum de deux mois.
// Ne jamais ajouter de numéro de téléphone ni de proposition d'appel dans ces modèles.

export interface ModeleEmailEntrainement {
  id: string;
  label: string;
  icon: string;
  getSubject: (a: { prenom?: string | null; nom?: string | null }) => string;
  getBody: (a: { prenom?: string | null; nom?: string | null }) => string;
}

export const MODELES_EMAIL_ENTRAINEMENT: ModeleEmailEntrainement[] = [
  {
    id: 'entrainement-pratique-non-effectue',
    label: '🚗 Entraînement pratique non effectué',
    icon: '🚗',
    getSubject: (a) =>
      `Entraînement pratique non effectué - ${a.prenom ?? ''} ${a.nom ?? ''}`.trim(),
    getBody: (a) => {
      const prenom = (a.prenom ?? '').trim();
      return `Bonjour${prenom ? ` ${prenom}` : ''},<br><br>À ce jour, vous n'avez pas effectué votre entraînement pratique.<br><br>Vous aurez la possibilité de le réaliser <strong>dans un délai maximum de deux mois</strong>.<br><br><strong>Merci de nous recontacter uniquement par e-mail à contact@ftransport.fr</strong> le mois prochain afin de vous inscrire à une prochaine session et de vérifier les dates disponibles.<br><br>Cordialement,<br><strong>L'équipe FTRANSPORT</strong>`;
    },
  },
];
