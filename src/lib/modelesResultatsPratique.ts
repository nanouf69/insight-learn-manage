import listeMedecinsAgrees from "@/assets/medecins/liste-medecins-agrees.pdf.asset.json";
const LISTE_MEDECINS_AGREES_URL = `https://gestion.ftransport.fr${listeMedecinsAgrees.url}`;

export const MODELES_RESULTATS_PRATIQUE = [
  { id: "resultat-pratique-felicitations", label: "Résultats pratique — Félicitations (admis)", icon: "📧", subject_template: `Félicitations - Vous êtes professionnel du transport de personnes`, body_template: `Bonjour,\n\nFélicitations, vous êtes maintenant professionnel du transport de personnes.\n\nNous vous remercions de votre confiance et nous vous souhaitons une belle aventure dans ce secteur d'activité.\n\nAvant de vous donner la procédure pour effectuer la demande de carte professionnelle, nous vous demanderons de bien vouloir rédiger un avis sur le centre de formation sur google et réaliser une très courte évaluation concernant la formation sur le compte CPF.\n\nVoici le lien pour mettre un avis sur google :\n[Cliquez ici](https://www.google.fr/search?q=ftransport#lrd=0x47f4c1cfb1d26135:0x7b288437c427e7b9,3,,,)\n\nVoici la démarche pour évaluer la formation sur le CPF :\n1. Connectez-vous sur le site www.moncompteformation.gouv.fr\n2. Connectez-vous avec France connect\n3. Cliquez sur dossier\n4. Cliquez sur la formation que vous avez réalisée\n5. Cliquez sur évaluer ma formation\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n🚖 NOUVEAU : Faites établir votre carte professionnelle VTC directement chez nous pour 30 € !\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\nNous nous occupons de toute la démarche pour vous. Il vous suffit de nous apporter les 3 documents suivants :\n\n1. Un justificatif de domicile de moins de 3 mois\n2. Votre attestation de réussite de la CMA\n3. Le certificat médical établi par un médecin agréé par la préfecture\n\n📋 Liste officielle des médecins agréés (à jour) :\n[Cliquez ici](${LISTE_MEDECINS_AGREES_URL})\n\n📅 Prendre rendez-vous au centre pour faire établir votre carte VTC :\n[Cliquez ici](https://gestion.ftransport.fr/reservation-carte-vtc)\n\n(ou contactez-nous directement au 04.28.29.60.91)\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\nAprès avoir effectué ces deux tâches (avis Google + évaluation CPF), merci de nous contacter pour que l'on puisse vous informer de la démarche à suivre pour la demande de carte professionnelle.\n\nCordialement.\n\nFTRANSPORT\nCentre de formation\n86 Route de genas 69003 Lyon\n04.28.29.60.91\nDe 9h à 17h sur rendez-vous` },
  { id: "resultat-pratique-repassage_pratique", label: "Résultats pratique — Repassage (ajourné)", icon: "📧", subject_template: `Réinscription à l'examen pratique T3P`, body_template: `Bonjour {{prenom}},\n\nSuite à votre précédent examen pratique, vous devez procéder à une nouvelle inscription pour repasser l'examen pratique.\n\n📌 ÉTAPES À SUIVRE :\n\n1️⃣ Rendez-vous sur le site :\n👉 www.exament3p.fr\n\n2️⃣ Connectez-vous avec :\n• Login : votre adresse email\n• Mot de passe : cliquez sur "Mot de passe oublié" pour en créer un nouveau\n\n3️⃣ Une fois connecté(e), procédez à votre réinscription à l'examen pratique en suivant les instructions du site.\n\n⚠️ IMPORTANT — Département 69 obligatoire :\n🔴 ATTENTION : Lors de votre réinscription, vous devez IMPÉRATIVEMENT sélectionner le département 69 (Rhône), même si vous résidez dans un autre département. Si vous choisissez un autre département, nous ne pourrons pas vous former ni vous louer un véhicule pour l'examen pratique.\n\n<div style="background:#fee2e2;border:2px solid #dc2626;padding:14px;border-radius:8px;margin:12px 0"><span style="color:#b91c1c;font-size:20px;font-weight:900;text-transform:uppercase;display:block;margin-bottom:6px">⚠️ ÉTAPE OBLIGATOIRE</span><span style="color:#b91c1c;font-size:17px;font-weight:800;line-height:1.5">Une fois votre réinscription effectuée ET le paiement réalisé sur exament3p.fr, vous DEVEZ nous recontacter IMMÉDIATEMENT au 04 28 29 60 91 pour que nous puissions finaliser votre dossier. Sans cet appel après paiement, votre dossier ne pourra pas être pris en charge.</span></div>\n\n📞 Tél : 04 28 29 60 91\n📧 Email : contact@ftransport.fr\n\nN'hésitez pas à nous contacter si vous rencontrez des difficultés lors de votre réinscription.\n\nCordialement,\nL'équipe Ftransport\n86 Route de Genas, 69003 Lyon` },
  { id: "resultat-pratique-derniere_relance", label: "Résultats pratique — Dernière relance", icon: "📧", subject_template: `DERNIÈRE RELANCE — Réinscription examen pratique T3P`, body_template: `Bonjour {{prenom}},\n\nCe message constitue une dernière relance concernant votre réinscription à l'examen pratique T3P.\n\nSi vous souhaitez vous réinscrire, voici les deux options :\n\n📌 Option 1 — En ligne :\n👉 Rendez-vous sur www.exament3p.fr\n• Cliquez sur "Examen VTC" ou "Examen TAXI" selon votre formation\n• Créez un compte\n• Sélectionnez le département 69 - Rhône (⚠️ ATTENTION : choisissez toujours le département 69 même si vous habitez dans un autre département)\n• Cochez la case "J'ai échoué à mon épreuve pratique VTC/TAXI et je souhaite la repasser"\n• Remplissez les informations demandées\n• Cliquez sur "Mot de passe oublié" si vous avez déjà un compte pour réinitialiser votre accès\n\n📌 Option 2 — Sur place :\nRendez-vous à notre bureau dans les 48 heures avec les documents suivants :\n• Votre ancienne convocation\n• Un justificatif de domicile de moins de 3 mois\n• Votre carte bleue (pour le règlement)\n\n🕐 Horaires du bureau : ouvert toute la journée, fermé entre 12h et 13h.\n\n⚠️ Il n'est pas nécessaire d'appeler le bureau, présentez-vous directement.\n\n<div style="background:#fee2e2;border:2px solid #dc2626;padding:14px;border-radius:8px;margin:12px 0"><span style="color:#b91c1c;font-size:20px;font-weight:900;text-transform:uppercase;display:block;margin-bottom:6px">⚠️ ÉTAPE OBLIGATOIRE APRÈS RÉINSCRIPTION</span><span style="color:#b91c1c;font-size:17px;font-weight:800;line-height:1.5">Dès que vous serez RÉINSCRIT(E) ET QUE VOUS AUREZ PAYÉ sur exament3p.fr, vous DEVEZ nous appeler IMMÉDIATEMENT au 04 28 29 60 91 pour finaliser votre dossier. Sans cet appel après paiement, nous ne pourrons pas prendre en charge votre repassage.</span></div>\n\n📍 Si vous êtes déjà réinscrit(e) ET que vous nous avez déjà contactés après paiement, merci de ne pas tenir compte de ce message.\n\nCordialement,\nL'équipe Ftransport\n86 Route de Genas, 69003 Lyon\n📞 04 28 29 60 91 — 📧 contact@ftransport.fr` },
  { id: "resultat-pratique-carte_pro_vtc", label: "Carte professionnelle VTC", icon: "📧", subject_template: `Demande de carte professionnelle VTC`, body_template: `Bonjour {{prenom}},

Félicitations, vous êtes maintenant chauffeur VTC. Nous tenions encore une fois à vous féliciter et à vous remercier pour votre persévérance, votre patience et toute la confiance que vous nous avez accordée.

Il faudra maintenant attendre l'attestation de réussite que vous enverra la chambre des métiers et de l'artisanat par voie postale, et demander votre carte professionnelle en cliquant sur le lien correspondant à votre département de résidence :

🔗 Demande de carte VTC — Rhône (69) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F31482)

🔗 Demande de carte VTC — Isère (38) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F31482)

🔗 Demande de carte VTC — Loire (42) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F31482)

🔗 Demande de carte VTC — Haute-Savoie (74) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F31482)

⚠️ Si vous résidez dans un autre département, contactez la préfecture de votre département.

⚠️ Avant d'effectuer votre demande de carte professionnelle, vous devez obtenir un rendez-vous auprès d'un médecin agréé conduite pour l'obtention d'un certificat médical.

📋 Liste officielle des médecins agréés :
[Cliquez ici](${LISTE_MEDECINS_AGREES_URL})

Vous devez également répondre au mail envoyé par l'Imprimerie Nationale en envoyant une photo et une signature depuis votre téléphone portable ou ordinateur.

N'oubliez pas de faire tamponner votre certificat médical après réception de la carte professionnelle.

⭐ Nous vous serions très reconnaissants de laisser un avis Google sur notre page :
[Cliquez ici pour laisser un avis](https://www.google.fr/search?q=ftransport)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚖 Si vous trouvez des difficultés pour demander votre carte professionnelle, nous pouvons le faire à votre place. Nous procédons aussi à l'inscription au registre des VTC, le tout pour 30 €.
📞 Contactez-nous directement par téléphone au 04.28.29.60.91
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Nous vous souhaitons prospérité et bonheur dans votre nouvelle activité.

Cordialement,
FTRANSPORT
Centre de formation
86 Route de Genas 69003 Lyon
📞 04.28.29.60.91
De 9h à 17h sur rendez-vous` },
  { id: "resultat-pratique-carte_pro_taxi", label: "Carte professionnelle TAXI", icon: "📧", subject_template: `Demande de carte professionnelle TAXI`, body_template: `Bonjour {{prenom}},

Félicitations, vous êtes maintenant chauffeur TAXI. Nous tenions encore une fois à vous féliciter et à vous remercier pour votre persévérance, votre patience et toute la confiance que vous nous avez accordée.

Il faudra maintenant attendre l'attestation de réussite que vous enverra la chambre des métiers et de l'artisanat par voie postale, et demander votre carte professionnelle en cliquant sur le lien suivant :

🔗 Demande de carte TAXI — Rhône (69) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F2010)

⚠️ Vous devez demander votre carte TAXI sur le département du Rhône, même si vous résidez dans un autre département. Votre carte professionnelle est rattachée au département où vous passez l'examen et n'est valide que pour exercer votre activité dans ce département.

⚠️ Avant d'effectuer votre demande de carte professionnelle, vous devez :
1️⃣ Obtenir un rendez-vous auprès d'un médecin agréé conduite pour un certificat médical
2️⃣ Passer une formation PSC1

🔗 Réserver une formation PSC1 — Croix Rouge :
[Cliquez ici](https://www.croix-rouge.fr/formation/psc1)

🔗 Réserver une formation PSC1 — Protection Civile :
[Cliquez ici](https://www.protection-civile.org/formations/grand-public/premiers-secours-psc1/)

📋 Liste officielle des médecins agréés :
[Cliquez ici](${LISTE_MEDECINS_AGREES_URL})

Vous devez également répondre au mail envoyé par l'Imprimerie Nationale en envoyant une photo et une signature depuis votre téléphone portable ou ordinateur.

N'oubliez pas de faire tamponner votre certificat médical après réception de la carte professionnelle.

⭐ Nous vous serions très reconnaissants de laisser un avis Google sur notre page :
[Cliquez ici pour laisser un avis](https://www.google.fr/search?q=ftransport)

🚖 Pour l'achat ou la location d'une licence TAXI, n'hésitez pas à vous renseigner auprès de :
• Le Bon Coin
• Mingat (Vaulx-en-Velin)
• Taxi Lyonnais
• Allo Taxi Genas

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚕 Sachez que nous pouvons vous aider pour l'attribution de la carte professionnelle.
📞 Contactez-nous directement au 04.28.29.60.91
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Nous vous souhaitons un excellent début d'aventure !

Cordialement,
FTRANSPORT
Centre de formation
86 Route de Genas 69003 Lyon
📞 04.28.29.60.91
De 9h à 17h sur rendez-vous` },
];
