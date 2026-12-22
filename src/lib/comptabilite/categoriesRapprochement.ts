// Catégories du rapprochement bancaire : liste unique, utilisée par l'écran de rapprochement
// et par la capture mobile des justificatifs (mêmes valeurs côté lecture automatique, vérifié par test).
export const CATEGORIES = [
  { value: "recette_formation", label: "📚 Recette formation", color: "bg-emerald-100 text-emerald-700" },
  { value: "cpf", label: "🎓 CPF", color: "bg-emerald-100 text-emerald-700" },
  { value: "remboursement_client", label: "↩️ Remboursement client", color: "bg-emerald-100 text-emerald-700" },
  { value: "frais_examen_cma", label: "🏛️ Paiement frais examen CMA", color: "bg-indigo-100 text-indigo-700" },
  { value: "carburant", label: "⛽ Carburant", color: "bg-orange-100 text-orange-700" },
  { value: "repas", label: "🍽️ Repas", color: "bg-yellow-100 text-yellow-700" },
  { value: "materiel", label: "🖥️ Matériel", color: "bg-blue-100 text-blue-700" },
  { value: "fournitures", label: "📎 Fournitures", color: "bg-cyan-100 text-cyan-700" },
  { value: "telephonie", label: "📱 Téléphonie & Internet", color: "bg-purple-100 text-purple-700" },
  { value: "abonnement_logiciel", label: "💻 Abonnement logiciel / CRM", color: "bg-fuchsia-100 text-fuchsia-700" },
  { value: "attente_facture_prestataire", label: "🧾 En attente de la facture du prestataire", color: "bg-amber-100 text-amber-700" },
  { value: "prestations_service", label: "🤝 Prestations de service", color: "bg-blue-100 text-blue-700" },
  { value: "dons", label: "🎁 Dons", color: "bg-rose-100 text-rose-700" },
  { value: "loyer", label: "🏢 Loyer", color: "bg-indigo-100 text-indigo-700" },
  { value: "assurance", label: "🛡️ Assurance", color: "bg-green-100 text-green-700" },
  { value: "salaires_formateurs", label: "👨‍🏫 Formateurs", color: "bg-teal-100 text-teal-700" },
  { value: "salaire", label: "💼 Salaire", color: "bg-lime-100 text-lime-700" },
  { value: "transport", label: "🚌 Transport", color: "bg-sky-100 text-sky-700" },
  { value: "honoraires", label: "⚖️ Honoraires", color: "bg-violet-100 text-violet-700" },
  { value: "expert_comptable", label: "🧾 Expert-comptable", color: "bg-violet-100 text-violet-700" },
  { value: "publicite", label: "📢 Publicité", color: "bg-pink-100 text-pink-700" },
  { value: "banque", label: "🏦 Frais bancaires", color: "bg-slate-100 text-slate-700" },
  { value: "impots", label: "🏛️ Impôts & taxes", color: "bg-red-100 text-red-700" },
  { value: "amendes_penalites", label: "⚖️ Amendes et pénalités", color: "bg-red-100 text-red-700" },
  { value: "virement_interne", label: "🔄 Virement interne", color: "bg-gray-100 text-gray-700" },
  { value: "dividendes", label: "💰 Dividendes", color: "bg-amber-100 text-amber-700" },
  { value: "electricite", label: "⚡ Électricité", color: "bg-yellow-100 text-yellow-700" },
  { value: "entretien_locaux", label: "🧹 Entretien des locaux", color: "bg-teal-100 text-teal-700" },
  { value: "entretien_vehicule", label: "🚗 Entretien véhicule", color: "bg-blue-100 text-blue-700" },
  { value: "compte_courant_associe", label: "🏦 Compte courant associé", color: "bg-purple-100 text-purple-700" },
  { value: "frais_postaux", label: "📮 Frais postaux", color: "bg-rose-100 text-rose-700" },
  { value: "urssaf", label: "🏛️ URSSAF", color: "bg-red-100 text-red-700" },
  { value: "retraite", label: "👴 Retraite", color: "bg-stone-100 text-stone-700" },
  { value: "inconnu", label: "❓ Inconnu", color: "bg-zinc-100 text-zinc-700" },
  { value: "autre", label: "📄 Autre", color: "bg-muted text-muted-foreground" },
];

export function getCat(value: string | null) {
  return CATEGORIES.find(c => c.value === value) || CATEGORIES[CATEGORIES.length - 1];
}
