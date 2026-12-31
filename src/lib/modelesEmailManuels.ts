const ONBOARDING_URL = "https://insight-learn-manage.lovable.app/bienvenue";
const PUBLIC_APP_URL = "https://gestion.ftransport.fr";

function getFormationType(typeApprenant: string | null | undefined): string {
  if (typeApprenant === '{{formation}}') return '{{formation}}';
  const type = (typeApprenant || '').toLowerCase();
  if (type.includes('ta-e') || type === 'ta') return 'TAXI (mobilité VTC vers TAXI)';
  if (type.includes('va-e') || type === 'va') return 'VTC (mobilité TAXI vers VTC)';
  if (type.includes('taxi')) return 'TAXI';
  if (type.includes('vtc')) return 'VTC';
  return 'TAXI / VTC';
}

interface EmailTemplate {
  id: string;
  label: string;
  icon: string;
  getSubject: (apprenant: any) => string;
  getBody: (apprenant: any) => string;
}

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: 'urgent-recontacter',
    label: '🚨 Urgent — Nous recontacter',
    icon: '🚨',
    getSubject: () => 'URGENT — Merci de recontacter FTRANSPORT',
    getBody: (a) => `Bonjour ${a.prenom},

Nous vous demandons de nous recontacter dans les plus brefs délais concernant votre dossier de formation.

Merci de nous appeler au 04 28 29 60 91 ou de répondre directement à ce mail à contact@ftransport.fr.

Si vous ne pouvez pas nous joindre immédiatement, merci de nous indiquer vos disponibilités afin que nous puissions convenir d'un échange.

Cordialement,
L'équipe FTRANSPORT`.replace(/\n/g, '<br>'),
  },
  {
    id: 'bienvenue',
    label: '📄 Document de bienvenue',
    icon: '📄',
    getSubject: (a) => `Bienvenue chez Ftransport - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const formation = getFormationType(a.type_apprenant);
      return `Bonjour ${a.prenom} ${a.nom},

Nous avons le plaisir de vous confirmer votre inscription à la formation ${formation}.

⚠️ IMPORTANT : Afin de valider définitivement votre inscription à l'examen, merci de cliquer sur le lien ci-dessous et de suivre les étapes. Sans cela, vous ne serez pas inscrit à l'examen.

👉 CLIQUEZ ICI POUR VOUS INSCRIRE : ${ONBOARDING_URL}

Pour toute question, contactez-nous :
📞 Tél : 04 28 29 60 91
📧 Email : contact@ftransport.fr

Cordialement,
L'équipe Ftransport
86 Route de Genas, 69003 Lyon`;
    },
  },
  {
    id: 'rappel-documents',
    label: '📋 Rappel documents manquants',
    icon: '📋',
    getSubject: (a) => `Rappel : Documents manquants - ${a.prenom} ${a.nom}`,
    getBody: (a) => `Bonjour ${a.prenom},

Nous vous rappelons que certains documents nécessaires à la finalisation de votre dossier d'inscription sont encore manquants.

Merci de nous transmettre les pièces manquantes dans les plus brefs délais afin que nous puissions procéder à votre inscription à l'examen.

Vous pouvez compléter votre dossier en ligne : ${ONBOARDING_URL}

N'hésitez pas à nous contacter si vous avez des questions.

Cordialement,
L'équipe Ftransport
📞 04 28 29 60 91`,
  },
  {
    id: 'convocation-examen',
    label: '🎓 Convocation examen',
    icon: '🎓',
    getSubject: (a) => `Convocation à l'examen - ${a.prenom} ${a.nom}`,
    getBody: (a) => `Bonjour ${a.prenom},

Nous avons le plaisir de vous informer que votre inscription à l'examen a bien été validée.

📅 Date de l'examen : [À compléter]
📍 Lieu : [À compléter]
🕐 Heure de convocation : [À compléter]

Documents à apporter le jour de l'examen :
- Pièce d'identité en cours de validité
- Convocation (ce mail)

Nous vous souhaitons bonne chance !

Cordialement,
L'équipe Ftransport
📞 04 28 29 60 91`,
  },
  {
    id: 'confirmation-inscription',
    label: '✅ Confirmation d\'inscription',
    icon: '✅',
    getSubject: (a) => `Confirmation d'inscription - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const formation = getFormationType(a.type_apprenant);
      return `Bonjour ${a.prenom},

Nous vous confirmons que votre inscription à la formation ${formation} est bien enregistrée et votre dossier est complet.

Votre formation débutera prochainement. Nous vous transmettrons les informations pratiques (dates, horaires, lieu) par email.

En attendant, n'hésitez pas à nous contacter pour toute question.

Cordialement,
L'équipe Ftransport
📞 04 28 29 60 91
📧 contact@ftransport.fr`;
    },
  },
  {
    id: 'repassage-examen',
    label: '🔄 Repassage examen théorique',
    icon: '🔄',
    getSubject: (a) => `Réinscription à l'examen théorique T3P - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const formation = getFormationType(a.type_apprenant);
      return `Bonjour ${a.prenom},<br><br>Suite à votre précédent examen théorique ${formation}, vous devez procéder à une nouvelle inscription pour repasser l'examen théorique.<br><br>📌 <strong>ÉTAPES À SUIVRE :</strong><br><br><strong>1️⃣ Rendez-vous sur le site :</strong><br>👉 <a href="https://www.exament3p.fr" target="_blank">www.exament3p.fr</a><br><br><strong>2️⃣ Connectez-vous avec :</strong><br>• Login : votre adresse email<br>• Mot de passe : cliquez sur "Mot de passe oublié" pour en créer un nouveau<br><br><strong>3️⃣ Une fois connecté(e), procédez à votre réinscription à l'examen théorique</strong> en suivant les instructions du site.<br><br>⚠️ <strong>IMPORTANT — Département 69 obligatoire :</strong><br><span style="color: red; font-size: 16px; font-weight: bold;">🔴 ATTENTION : Lors de votre réinscription, vous devez IMPÉRATIVEMENT sélectionner le département 69 (Rhône), même si vous résidez dans un autre département. Si vous choisissez un autre département, nous ne pourrons pas vous former ni vous louer un véhicule pour l'examen pratique.</span><br><br>⚠️ <strong>IMPORTANT :</strong> Une fois votre réinscription effectuée sur le site, merci de nous recontacter immédiatement afin que nous puissions finaliser votre dossier et vous accompagner pour la suite.<br><br>📞 Tél : <strong>04 28 29 60 91</strong><br>📧 Email : contact@ftransport.fr<br><br>N'hésitez pas à nous contacter si vous rencontrez des difficultés lors de votre réinscription.<br><br>Cordialement,<br><strong>L'équipe Ftransport</strong><br>86 Route de Genas, 69003 Lyon`;
    },
  },
  {
    id: 'felicitations-vtc-pratique',
    label: '🎉 Félicitations VTC - Choix date pratique',
    icon: '🎉',
    getSubject: (a) => `Félicitations - Choix de votre date de formation pratique VTC - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const bookingUrl = `https://insight-learn-manage.lovable.app/reservation-pratique?id=${a.id}`;

      return `Bonjour ${a.prenom},<br><br>Félicitations, vous venez de réussir votre épreuve d'admissibilité, face à l'épreuve d'admission.<br><br>Vous devrez choisir une journée complète d'entraînement pratique (accueil à 8h45, jusqu'à 17h).<br><br>👉 <a href="${bookingUrl}">CHOISISSEZ VOTRE DATE ICI</a><br><br>⚠️ Attention : vous ne pouvez choisir qu'UNE SEULE date. Tout créneau choisi ne pourra pas être modifié.<br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique VTC" : Quizz Lyon et Questions à apprendre.<br>Ou cliquez sur le lien suivant : <a href="https://app.formative.com/join/DNFDZS">https://app.formative.com/join/DNFDZS</a><br><br>⚠️ Attention, si vous n'effectuez pas les exercices et que vous n'apprenez pas les éléments de la ville, vous risquez fortement d'échouer votre examen pratique.<br><br>🍽️ Vous aurez une pause à Confluences aux alentours de 12h jusqu'à 13h.<br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie.<br><br>⏰ <strong>Accueil : 8h45</strong><br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous`;
    },
  },
  {
    id: 'felicitations-taxi-pratique',
    label: '🎉 Félicitations TAXI - Choix date pratique',
    icon: '🎉',
    getSubject: (a) => `Félicitations - Choix de votre date de formation pratique TAXI - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const bookingUrl = `https://insight-learn-manage.lovable.app/reservation-pratique?id=${a.id}`;

      return `Bonjour ${a.prenom},<br><br>Félicitations, vous venez de réussir votre épreuve d'admissibilité, face à l'épreuve d'admission.<br><br>Vous devrez choisir une journée complète d'entraînement pratique (jusqu'à 17h au maximum).<br><br>👉 <a href="${bookingUrl}">CHOISISSEZ VOTRE DATE ICI</a><br><br>⚠️ Attention : vous ne pouvez choisir qu'UNE SEULE date. Tout créneau choisi ne pourra pas être modifié.<br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique TAXI" : QCM Taximètre, Cas pratique, Quizz Lyon et Questions à apprendre.<br>Ou cliquez ici : <a href="https://app.formative.com/join/ZT924H">https://app.formative.com/join/ZT924H</a><br><br>⚠️ Attention, si vous n'effectuez pas les exercices et que vous n'apprenez pas les éléments de la ville, vous risquez fortement d'échouer votre examen pratique.<br><br>🍽️ Vous aurez une pause à Confluences aux alentours de 12h jusqu'à 13h.<br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie.<br><br>⏰ <strong>Accueil : 8h45</strong><br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous`;
    },
  },
  {
    id: 'echec-theorique',
    label: '❌ Échec examen théorique',
    icon: '❌',
    getSubject: (a) => `Suite à votre examen T3P - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const formation = getFormationType(a.type_apprenant);
      return `Bonjour ${a.prenom},<br><br>Nous avons bien pris connaissance des résultats de votre examen théorique ${formation} et nous tenons d'abord à vous encourager : <strong>l'échec n'est qu'une étape, pas une fin</strong>. Beaucoup de candidats ont dû repasser plusieurs fois avant de décrocher leur certification. La persévérance paie toujours.<br><br>Voici les étapes à suivre pour vous réinscrire à l'examen :<br><br><strong>1️⃣ Rendez-vous sur le site officiel :</strong><br>👉 <a href="http://www.exament3p.fr">www.exament3p.fr</a><br><br><strong>2️⃣ Connectez-vous à votre espace :</strong><br>Cliquez sur <em>"Mot de passe oublié"</em> pour accéder à votre compte (votre login est votre adresse email).<br><br><strong>3️⃣ Procédez à votre réinscription</strong> en suivant les instructions du site et réglez les frais d'examen en ligne.<br><br>⚠️ <strong>IMPORTANT — Département 69 obligatoire :</strong><br><span style="color: red; font-size: 16px; font-weight: bold;">🔴 ATTENTION : Lors de votre réinscription, vous devez IMPÉRATIVEMENT sélectionner le département 69 (Rhône), même si vous résidez dans un autre département. Si vous choisissez un autre département, je ne pourrai pas vous former ni vous louer un véhicule pour l'examen pratique.</span><br><br><strong>📅 Attention aux dates !</strong><br>Les places partent vite. Inscrivez-vous dès que possible pour ne pas manquer les prochaines sessions disponibles.<br><br>✅ <strong>Une fois votre réinscription effectuée et le paiement des frais d'examen validé</strong>, merci de nous contacter par téléphone le jour même des résultats de l'examen théorique afin que nous puissions organiser la suite de votre formation.<br><br>📞 <strong>04 28 29 60 91</strong><br>📧 contact@ftransport.fr<br>🕐 Du lundi au vendredi, 9h – 17h<br><br>Ne baissez pas les bras — vous êtes capable de réussir. Nous sommes là pour vous accompagner à chaque étape.<br><br>Cordialement,<br><br><strong>FTRANSPORT</strong><br>Centre de formation VTC & TAXI<br>86 Route de Genas, 69003 Lyon`;
    },
  },
  {
    id: 'relance-paiement',
    label: '💰 Relance paiement',
    icon: '💰',
    getSubject: (a) => `Relance paiement - ${a.prenom} ${a.nom}`,
    getBody: (a) => `Bonjour ${a.prenom},

Nous vous contactons au sujet du règlement de votre formation. À ce jour, nous n'avons pas encore reçu votre paiement.

Merci de procéder au règlement dans les meilleurs délais ou de nous contacter pour convenir d'un échéancier.

Cordialement,
L'équipe Ftransport
📞 04 28 29 60 91
📧 contact@ftransport.fr`,
  },
  {
    id: 'confirmation-formation-continue',
    label: '📩 Confirmation formation continue',
    icon: '📩',
    getSubject: (a) => `Confirmation d'inscription formation continue - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const formation = getFormationType(a.type_apprenant);
      const dateDebut = a.date_debut_formation || '[date a completer]';
      const today = a.date_jour || new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

      return `${a.civilite || ''} ${a.prenom} ${a.nom}<br><br>${a.adresse || ''}<br>${a.code_postal || ''} ${a.ville || ''}<br><br><br><br><br>Lyon, le ${today}<br><br>Bonjour,<br><br>Nous avons le plaisir de vous convier pour la formation :<br><br><strong>${formation}</strong><br><br>Le <strong>${dateDebut}</strong><br><br>⏰ <strong>Accueil : 8h45</strong><br><br>Horaires : de 8h45 a 12h et de 13h a 17h<br><br>Adresse : 86 route de Genas 69003 Lyon<br><br><br>A l'issue des quatorze heures de formation, une attestation de formation continue vous sera delivree et vous pourrez effectuer votre demande de renouvellement de carte professionnelle aupres de la prefecture.<br><br>Le reste des informations vous sera communique ce mardi.<br><br>Attention, si vous venez en voiture, merci de venir en avance, actuellement, il y a de nombreux travaux sur la route de Genas. Nous vous conseillons de vous garer sur l'avenue des Acacias a Lyon et de rejoindre le centre a pied.<br><br>Rappel, pour la formation vous devez :<br>- savoir lire et ecrire le francais<br>- avoir un permis de conduire plus de 3 ans en cours de validite<br>- avoir le casier judiciaire B2 vierge<br><br><span style="color: red; font-size: 18px; font-weight: bold;">⚠️ IMPORTANT : Nous vous rappelons que votre présence est obligatoire. En cas d'absence et/ou de retard, l'attestation de formation continue ne vous sera pas remise. Il est inutile de négocier ou de trouver des raisons : vous serez reporté(e) à la session suivante.</span><br><br>Pour les personnes qui n'ont pas réglé leur formation, merci de préparer l'appoint. Les chèques et la carte bleue ne seront pas acceptés le jour de l'entrée en formation. Pour les personnes qui souhaiteraient payer par virement, vous trouverez ci-joint le RIB du centre de formation. Une facture vous sera bien sûr remise pour les paiements effectués.<br><br>Nous vous souhaitons une excellente formation et esperons qu'elle repondra pleinement a vos attentes.<br><br><strong>RIB - SASU SERVICES PRO F TRANSPORT</strong><br><br>Destinataire : SERVICES PRO<br>Adresse : 86 ROUTE DE GENAS, 69003, LYON, France<br>IBAN : FR76 2823 3000 0185 7527 9099 426<br>BIC : REVOFRP2<br><br>SERVICES PRO 86 ROUTE DE GENAS 69003, LYON 3EME - FR`;
    },
  },
  {
    id: 'consultation-copies',
    label: '📝 Demande consultation copies examen',
    icon: '📝',
    getSubject: (a) => `Demande de consultation des copies examen - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const typeExamen = a.type_apprenant === '{{formation}}' ? '{{formation}}' : (a.type_apprenant || '').toLowerCase().includes('taxi') ? 'TAXI' : 'VTC';
      const dateExamen = a.date_examen_theorique || '[date à compléter]';
      const today = a.date_jour || new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

      return `${a.prenom} ${a.nom}<br><br>${a.adresse || '[adresse]'}<br>${a.code_postal || '[code postal]'} ${a.ville || '[ville]'}<br>${a.telephone || '[téléphone]'}<br>${a.email || '[email]'}<br><br>A l'attention du président de la chambre des métiers et de l'artisanat de Lyon<br>10 rue Paul Montrochet, 69002 Lyon<br><br>A Lyon, le ${today}<br><br><strong>Objet : demande de consultation des copies examen Taxi/VTC</strong><br><br>Madame, Monsieur,<br><br>Je me permets de vous contacter car je souhaiterais consulter mes copies de l'examen <strong>${typeExamen}</strong> qui a eu lieu le <strong>${dateExamen}</strong>.<br><br>Merci de me communiquer un rendez-vous pour que je puisse répondre à cette requête.<br><br>Je vous prie de bien vouloir agréer, Madame, Monsieur, l'assurance de mes salutations distinguées.`;
    },
  },
  {
    id: 'relance-paiement-fc',
    label: '💸 Relance paiement Formation Continue',
    icon: '💸',
    getSubject: (a) => `URGENT – Inscription non validée sans paiement - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const formation = getFormationType(a.type_apprenant);
      const dateDebut = a.date_debut_formation || "à définir";
      const dateFin = a.date_fin_formation || "à définir";
      return "Bonjour " + a.prenom + ",<br><br>Nous faisons suite à votre demande d'inscription à la <strong>Formation Continue " + formation + "</strong>" + (dateDebut !== "à définir" ? " du <strong>" + dateDebut + "</strong> au <strong>" + dateFin + "</strong>" : "") + ".<br><br><span style=\"color: red; font-size: 16px; font-weight: bold;\">⚠️ ATTENTION : À ce jour, nous n'avons reçu aucun règlement de votre part. Votre inscription n'est donc PAS validée et vous ne pourrez PAS accéder à la Formation Continue.</span><br><br>Si vous souhaitez confirmer votre inscription à la <strong>Formation Continue " + formation + "</strong>, vous devez effectuer un <strong>virement bancaire immédiat</strong> aux coordonnées suivantes :<br><br><strong>RIB - SASU SERVICES PRO F TRANSPORT</strong><br><br>Destinataire : SERVICES PRO<br>Adresse : 86 ROUTE DE GENAS, 69003, LYON, France<br>IBAN : FR76 2823 3000 0185 7527 9099 426<br>BIC : REVOFRP2<br><br>Sans réception du virement, votre place sera automatiquement libérée et attribuée à un autre candidat.<br><br><strong>Si vous avez déjà effectué le virement</strong>, merci de nous envoyer immédiatement la <strong>preuve de virement</strong> (capture d'écran ou justificatif bancaire) par retour de mail à <strong>contact@ftransport.fr</strong> afin que nous puissions valider votre inscription dans les plus brefs délais.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>📧 contact@ftransport.fr";
    },
  },
  {
    id: 'devis-personnel',
    label: '📝 Devis personnel à compléter',
    icon: '📝',
    getSubject: (a) => `Votre devis de formation - ${a.prenom} ${a.nom}`,
    getBody: (a) => {
      const formation = getFormationType(a.type_apprenant);
      const typeParam = a.type_apprenant ? `?type=${encodeURIComponent(a.type_apprenant)}` : '';
      const devisUrl = a.devis_url || `https://gestion.ftransport.fr/devis-personnel${typeParam}`;
      return `Bonjour ${a.prenom},<br><br>Nous faisons suite à notre échange concernant votre inscription à la formation <strong>${formation}</strong>.<br><br>Afin de finaliser votre inscription, merci de compléter et signer votre devis en ligne en cliquant sur le lien ci-dessous :<br><br>👉 <a href="${devisUrl}" style="font-size: 16px; font-weight: bold;">CLIQUEZ ICI POUR COMPLÉTER VOTRE DEVIS</a><br><br>📌 <strong>Étapes à suivre :</strong><br>1️⃣ Remplissez vos coordonnées<br>2️⃣ Signez le devis<br>3️⃣ Téléchargez le document<br>4️⃣ Effectuez le premier virement aux coordonnées bancaires indiquées sur le devis<br>5️⃣ Recontactez-nous au <strong>04 28 29 60 91</strong> après avoir effectué le virement<br><br>⚠️ <strong>IMPORTANT :</strong> Votre inscription ne sera prise en compte qu'après réception du premier virement.<br><br>Pour toute question, n'hésitez pas à nous contacter.<br><br>Cordialement,<br><br><strong>FTRANSPORT</strong><br>Centre de formation VTC & TAXI<br>86 Route de Genas, 69003 Lyon<br>📞 04.28.29.60.91<br>📧 contact@ftransport.fr`;
    },
  },
];


