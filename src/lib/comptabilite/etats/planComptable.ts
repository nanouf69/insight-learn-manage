/**
 * Plan comptable utilisé par « Compte de résultat et bilan » : comptes du plan comptable général (PCG, règlement ANC 2014-03 modifié),
 * correspondance des catégories validées du rapprochement bancaire, et postes des deux états.
 * Un compte n'appartient qu'à un seul poste : les totaux se recoupent sans double comptage.
 */

export const COMPTES: Record<string, string> = {
  "101": "Capital", "106": "Réserves", "110": "Report à nouveau créditeur", "119": "Report à nouveau débiteur", "12": "Résultat de l'exercice antérieur non affecté",
  "13": "Subventions d'investissement", "15": "Provisions", "164": "Emprunts auprès des établissements de crédit", "16": "Emprunts et dettes assimilées",
  "20": "Immobilisations incorporelles", "21": "Immobilisations corporelles", "2182": "Matériel de transport", "2183": "Matériel de bureau et informatique",
  "23": "Immobilisations en cours", "26": "Participations", "27": "Autres immobilisations financières", "275": "Dépôts et cautionnements versés",
  "28": "Amortissements des immobilisations", "29": "Dépréciations des immobilisations",
  "401": "Fournisseurs", "408": "Fournisseurs — factures non parvenues", "409": "Fournisseurs débiteurs",
  "411": "Clients", "4191": "Clients — avances et acomptes reçus", "421": "Personnel — rémunérations dues", "43": "Sécurité sociale et organismes sociaux",
  "444": "État — impôt sur les bénéfices", "4455": "TVA à décaisser", "44566": "TVA déductible", "44571": "TVA collectée", "447": "Autres impôts, taxes et versements assimilés",
  "455": "Associés — comptes courants", "457": "Associés — dividendes à payer", "467": "Autres comptes débiteurs ou créditeurs",
  "4711": "Compte d'attente — sorties bancaires à classer", "4712": "Compte d'attente — encaissements à identifier",
  "4713": "Compte d'attente — paiements fournisseurs déclarés, non retrouvés en banque",
  "486": "Charges constatées d'avance", "487": "Produits constatés d'avance",
  "5121": "Banque BNP Paribas", "5122": "Banque Revolut", "5123": "Carte American Express", "5124": "Banque Boursorama", "5129": "Autre compte bancaire",
  "531": "Caisse (espèces)", "58": "Virements internes",
  "6061": "Fournitures non stockables (carburant, électricité)", "6063": "Fournitures d'entretien et petit équipement", "6064": "Fournitures administratives",
  "611": "Sous-traitance générale (formateurs, prestations)", "6132": "Locations immobilières", "6135": "Locations mobilières",
  "6152": "Entretien et réparations sur biens immobiliers", "6155": "Entretien et réparations sur biens mobiliers (véhicules)", "616": "Primes d'assurances",
  "6226": "Honoraires", "623": "Publicité, publications, relations publiques", "6238": "Dons versés", "6251": "Voyages et déplacements", "6257": "Réceptions (repas)",
  "626": "Frais postaux et de télécommunications", "627": "Services bancaires et assimilés", "6288": "Autres services extérieurs (frais d'examen CMA)",
  "635": "Autres impôts, taxes et versements assimilés", "641": "Rémunérations du personnel", "645": "Cotisations de sécurité sociale et de prévoyance",
  "651": "Redevances pour licences et logiciels", "658": "Charges diverses de gestion courante", "6582": "Pénalités, amendes fiscales et pénales",
  "661": "Charges d'intérêts", "66": "Charges financières", "67": "Charges exceptionnelles", "6811": "Dotations aux amortissements des immobilisations",
  "68": "Dotations aux amortissements, dépréciations et provisions", "695": "Impôts sur les bénéfices",
  "70610": "Prestations de services — formations TAXI", "70620": "Prestations de services — formations VTC", "70630": "Prestations de services — passerelles TAXI/VTC",
  "70640": "Prestations de services — formation continue", "70650": "Prestations de services — autres formations", "70680": "Prestations de services — formation non identifiée",
  "708": "Produits des activités annexes", "74": "Subventions d'exploitation", "75": "Autres produits de gestion courante",
  "76": "Produits financiers", "77": "Produits exceptionnels", "78": "Reprises sur amortissements, dépréciations et provisions", "79": "Transferts de charges",
};

/** Libellé d'un compte : le plus long préfixe connu, sinon la classe. */
export function libelleCompte(compte: string): string {
  for (let n = compte.length; n >= 2; n--) if (COMPTES[compte.slice(0, n)]) return COMPTES[compte.slice(0, n)];
  return `Compte de classe ${compte.slice(0, 1)}`;
}
/** Comptes proposés à l'administrateur pour classer une opération (hors banque et comptes d'attente). */
export const COMPTES_CLASSEMENT = Object.keys(COMPTES).filter(c => !/^(512|471|12$)/.test(c) && c.length >= 2).sort();

export const BANQUES: { motif: RegExp; compte: string }[] = [
  { motif: /bnp/, compte: "5121" }, { motif: /revolut/, compte: "5122" }, { motif: /american express|amex/, compte: "5123" }, { motif: /bourso/, compte: "5124" },
];
export const ATTENTE_SORTIES = "4711", ATTENTE_ENCAISSEMENTS = "4712", ATTENTE_FOURNISSEURS = "4713";

/**
 * Catégories validées du rapprochement bancaire → compte. Une catégorie absente d'ici (inconnu, autre, compte d'attente,
 * libellés techniques de la banque) n'est pas un classement : l'opération reste « à vérifier ».
 */
export const COMPTE_PAR_CATEGORIE: Record<string, { compte: string; reserve?: string }> = {
  carburant: { compte: "6061" }, electricite: { compte: "6061" }, repas: { compte: "6257" }, fournitures: { compte: "6064" },
  materiel: { compte: "6063" }, telephonie: { compte: "626" }, frais_postaux: { compte: "626" },
  abonnement_logiciel: { compte: "651" }, prestations_service: { compte: "611" }, salaires_formateurs: { compte: "611" },
  loyer: { compte: "6132" }, assurance: { compte: "616" }, transport: { compte: "6251" }, honoraires: { compte: "6226" },
  publicite: { compte: "623" }, banque: { compte: "627" }, commissions: { compte: "627" },
  entretien_locaux: { compte: "6152" }, entretien_vehicule: { compte: "6155" },
  frais_examen_cma: { compte: "6288", reserve: "frais d'examen réglés à la CMA : charge, ou débours à refacturer selon la pièce" },
  salaire: { compte: "641", reserve: "salaire net payé : sans bulletin de paie, le brut et les cotisations dues ne sont pas connus" },
  urssaf: { compte: "645", reserve: "cotisation payée : sans déclaration, la part due à la clôture n'est pas connue" },
  retraite: { compte: "645", reserve: "cotisation payée : sans déclaration, la part due à la clôture n'est pas connue" },
  impots: { compte: "635", reserve: "nature de l'impôt non précisée (impôt sur les bénéfices, CFE, TVA…) : à confirmer" },
  dividendes: { compte: "457", reserve: "dividende payé : la décision d'affectation du résultat n'est pas enregistrée" },
  compte_courant_associe: { compte: "455" },
  dons: { compte: "6238", reserve: "don versé : bénéficiaire, reçu fiscal et caractère déductible non vérifiés ; aucune réduction d'impôt ni TVA retenue d'office" },
};
/**
 * Catégories sans compte de charge automatique, communes au rapprochement et au classement manuel (colonne Actions).
 * Posées sur une sortie dans le rapprochement, elles sont lues par le journal avec leur réserve ; « virement interne » posé dans
 * le rapprochement reste à confirmer. « Paiement CPF » solde la créance client (411) : le produit est compté par la facture.
 */
export const CLASSEMENT_MANUEL: Record<string, { compte: string; libelle: string; reserve: string }> = {
  amendes_penalites: { compte: "6582", libelle: "⚖️ Amendes et pénalités", reserve: "amendes fiscales ou pénales : aucune TVA ni déductibilité fiscale retenue d'office ; pour une pénalité contractuelle ou de retard, vérifier la nature et adapter le compte selon la pièce" },
  expert_comptable: { compte: "6226", libelle: "🧾 Expert-comptable", reserve: "" },
  cpf: { compte: "411", libelle: "🎓 Paiement CPF", reserve: "paiement CPF : règle la créance de la facture (411), jamais compté une seconde fois en produit ; facture concernée non vérifiée ici" },
  virement_interne: { compte: "58", libelle: "🔄 Virement interne", reserve: "mouvement entre vos propres comptes : ni produit ni charge ; à ne choisir que si l'autre compte est bien le vôtre" },
  remboursement_client: { compte: "411", libelle: "↩️ Remboursement client", reserve: "remboursement versé à un client : diminue ce qu'il a payé (411), ce n'est pas une charge ; aucun avoir n'est créé ici et la facture concernée n'est pas vérifiée" },
};
/** Compte d'une catégorie pour le classement manuel : catégories validées du rapprochement, puis catégories manuelles. */
export const compteDeCategorie = (categorie: string | null | undefined): { compte: string; reserve?: string } | undefined =>
  categorie ? COMPTE_PAR_CATEGORIE[categorie] ?? CLASSEMENT_MANUEL[categorie] : undefined;
export const SEUIL_IMMOBILISATION_CENTIMES = 50_000;
/**
 * Comptes cités par une proposition de classement, dans l'ordre : « « catégorie » (n décisions…) » donne le compte de la catégorie,
 * sinon les numéros de compte écrits dans le texte. Sert seulement à préremplir le choix de l'administrateur, qui valide lui-même.
 */
export function comptesProposes(proposition: string | null | undefined): string[] {
  if (!proposition) return [];
  const cat = /^« (.+?) »/.exec(proposition)?.[1];
  if (cat) return COMPTE_PAR_CATEGORIE[cat] ? [COMPTE_PAR_CATEGORIE[cat].compte] : [];
  return [...new Set(proposition.match(/\b\d{2,5}\b/g) ?? [])].filter(c => COMPTES_CLASSEMENT.includes(c));
}

export type FamilleFormation = "TAXI" | "VTC" | "Passerelles" | "Formation continue" | "Autres formations" | "Non identifiée";
export const COMPTE_VENTE: Record<FamilleFormation, string> = {
  TAXI: "70610", VTC: "70620", Passerelles: "70630", "Formation continue": "70640", "Autres formations": "70650", "Non identifiée": "70680",
};
const net = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Famille de formation lue dans la prestation de la facture, sinon dans la fiche de l'apprenant facturé ; jamais devinée d'après le montant. */
export function familleFormation(...textes: (string | null | undefined)[]): FamilleFormation {
  for (const brut of textes) {
    const t = net(brut).split(" + ")[0].trim();
    if (!t) continue;
    if (/continue|^pa (taxi|vtc)/.test(t)) return "Formation continue";
    if (/passerelle|^ta\b|^va\b|pour chauffeurs taxi/.test(t)) return "Passerelles";
    if (/taxi/.test(t)) return "TAXI";
    if (/vtc/.test(t)) return "VTC";
    if (/anglais|marketing|location|pratique/.test(t)) return "Autres formations";
  }
  return "Non identifiée";
}

export interface PosteResultat { cle: string; libelle: string; prefixes: string[] }
export interface SectionResultat { cle: string; libelle: string; nature: "produit" | "charge"; postes: PosteResultat[] }
/** Compte de résultat : le dernier poste de chaque section (préfixe de classe) recueille les comptes non listés au-dessus. */
export const SECTIONS_RESULTAT: SectionResultat[] = [
  { cle: "produits_exploitation", libelle: "Produits d'exploitation", nature: "produit", postes: [
    { cle: "ca_taxi", libelle: "Chiffre d'affaires — formations TAXI", prefixes: ["70610"] },
    { cle: "ca_vtc", libelle: "Chiffre d'affaires — formations VTC", prefixes: ["70620"] },
    { cle: "ca_passerelles", libelle: "Chiffre d'affaires — passerelles", prefixes: ["70630"] },
    { cle: "ca_fc", libelle: "Chiffre d'affaires — formation continue", prefixes: ["70640"] },
    { cle: "ca_autres", libelle: "Chiffre d'affaires — autres formations", prefixes: ["70650"] },
    { cle: "ca_non_identifie", libelle: "Chiffre d'affaires — formation non identifiée", prefixes: ["70680"] },
    { cle: "subventions", libelle: "Subventions d'exploitation", prefixes: ["74"] },
    { cle: "reprises_transferts", libelle: "Reprises et transferts de charges", prefixes: ["781", "791", "78", "79"] },
    { cle: "autres_produits", libelle: "Autres produits d'exploitation", prefixes: ["70", "71", "72", "73", "75"] },
  ] },
  { cle: "charges_exploitation", libelle: "Charges d'exploitation", nature: "charge", postes: [
    { cle: "achats", libelle: "Achats et fournitures", prefixes: ["60"] },
    { cle: "sous_traitance", libelle: "Sous-traitance et formateurs", prefixes: ["611"] },
    { cle: "loyers", libelle: "Loyers et locations", prefixes: ["613", "614"] },
    { cle: "entretien", libelle: "Entretien et réparations", prefixes: ["615"] },
    { cle: "assurances", libelle: "Assurances", prefixes: ["616"] },
    { cle: "honoraires", libelle: "Honoraires", prefixes: ["622"] },
    { cle: "dons", libelle: "Dons versés", prefixes: ["6238"] },
    { cle: "publicite", libelle: "Publicité", prefixes: ["623"] },
    { cle: "deplacements", libelle: "Déplacements et repas", prefixes: ["624", "625"] },
    { cle: "telecom", libelle: "Télécommunications et frais postaux", prefixes: ["626"] },
    { cle: "banque", libelle: "Frais bancaires", prefixes: ["627"] },
    { cle: "logiciels", libelle: "Logiciels et licences", prefixes: ["651"] },
    { cle: "autres_externes", libelle: "Autres services extérieurs", prefixes: ["61", "62"] },
    { cle: "impots_taxes", libelle: "Impôts et taxes", prefixes: ["63"] },
    { cle: "personnel", libelle: "Personnel et cotisations sociales", prefixes: ["64"] },
    { cle: "dotations", libelle: "Dotations aux amortissements et provisions", prefixes: ["681", "68"] },
    { cle: "autres_charges", libelle: "Autres charges d'exploitation", prefixes: ["65"] },
  ] },
  { cle: "produits_financiers", libelle: "Produits financiers", nature: "produit", postes: [{ cle: "produits_financiers", libelle: "Produits financiers", prefixes: ["76", "786", "796"] }] },
  { cle: "charges_financieres", libelle: "Charges financières", nature: "charge", postes: [{ cle: "charges_financieres", libelle: "Intérêts et charges financières", prefixes: ["66", "686"] }] },
  { cle: "produits_exceptionnels", libelle: "Produits exceptionnels", nature: "produit", postes: [{ cle: "produits_exceptionnels", libelle: "Produits exceptionnels", prefixes: ["77", "787", "797"] }] },
  { cle: "charges_exceptionnelles", libelle: "Charges exceptionnelles", nature: "charge", postes: [{ cle: "charges_exceptionnelles", libelle: "Charges exceptionnelles", prefixes: ["67", "687"] }] },
  { cle: "impot_benefices", libelle: "Impôt sur les bénéfices", nature: "charge", postes: [{ cle: "impot_benefices", libelle: "Impôt sur les bénéfices", prefixes: ["69"] }] },
];

/** Poste d'un compte de classe 6 ou 7 : préfixe le plus long, tous postes confondus ; null hors classes 6 et 7. */
export function posteResultat(compte: string): { section: SectionResultat; poste: PosteResultat } | null {
  if (!/^[67]/.test(compte)) return null;
  let meilleur: { section: SectionResultat; poste: PosteResultat; n: number } | null = null;
  for (const section of SECTIONS_RESULTAT) for (const poste of section.postes) for (const p of poste.prefixes) {
    if (compte.startsWith(p) && (!meilleur || p.length > meilleur.n)) meilleur = { section, poste, n: p.length };
  }
  if (meilleur) return meilleur;
  const section = SECTIONS_RESULTAT[compte.startsWith("7") ? 0 : 1];
  return { section, poste: section.postes[section.postes.length - 1] };
}

export interface PosteBilan { cle: string; libelle: string; cote: "actif" | "passif"; rubrique: string; prefixes: string[]; /** Solde retenu : débiteur, créditeur, ou les deux sens (poste à sens fixe). */ sens: "debiteur" | "crediteur" | "fixe" }
/**
 * Bilan : un compte de tiers ou de trésorerie figure à l'actif s'il est débiteur et au passif s'il est créditeur (pas de compensation
 * entre comptes). Les postes « fixe » gardent leur côté quel que soit le solde (capital, amortissements…).
 */
export const POSTES_BILAN: PosteBilan[] = [
  { cle: "immo_brut", libelle: "Immobilisations — valeur brute", cote: "actif", rubrique: "Actif immobilisé", prefixes: ["2"], sens: "fixe" },
  { cle: "stocks", libelle: "Stocks et en-cours", cote: "actif", rubrique: "Actif circulant", prefixes: ["3"], sens: "fixe" },
  { cle: "immo_amort", libelle: "Amortissements et dépréciations (à déduire)", cote: "actif", rubrique: "Actif immobilisé", prefixes: ["28", "29"], sens: "fixe" },
  { cle: "clients", libelle: "Créances clients", cote: "actif", rubrique: "Actif circulant", prefixes: ["411", "41"], sens: "debiteur" },
  { cle: "fournisseurs_debiteurs", libelle: "Fournisseurs débiteurs et avances versées", cote: "actif", rubrique: "Actif circulant", prefixes: ["40"], sens: "debiteur" },
  { cle: "creances_fiscales_sociales", libelle: "Créances fiscales et sociales", cote: "actif", rubrique: "Actif circulant", prefixes: ["42", "43", "44"], sens: "debiteur" },
  { cle: "associes_debiteurs", libelle: "Associés — comptes débiteurs", cote: "actif", rubrique: "Actif circulant", prefixes: ["45"], sens: "debiteur" },
  { cle: "autres_creances", libelle: "Autres créances et charges constatées d'avance", cote: "actif", rubrique: "Actif circulant", prefixes: ["46", "486", "48", "4"], sens: "debiteur" },
  { cle: "attente_actif", libelle: "Opérations à classer (comptes d'attente débiteurs)", cote: "actif", rubrique: "Actif circulant", prefixes: ["47"], sens: "debiteur" },
  { cle: "virements_internes_actif", libelle: "Virements internes non dénoués (débiteurs)", cote: "actif", rubrique: "Actif circulant", prefixes: ["58"], sens: "debiteur" },
  { cle: "disponibilites", libelle: "Disponibilités (banques et caisse)", cote: "actif", rubrique: "Actif circulant", prefixes: ["5"], sens: "debiteur" },
  { cle: "capital", libelle: "Capital", cote: "passif", rubrique: "Capitaux propres", prefixes: ["101", "10"], sens: "fixe" },
  { cle: "reserves", libelle: "Réserves", cote: "passif", rubrique: "Capitaux propres", prefixes: ["106"], sens: "fixe" },
  { cle: "report", libelle: "Report à nouveau et résultats antérieurs", cote: "passif", rubrique: "Capitaux propres", prefixes: ["11", "12"], sens: "fixe" },
  { cle: "subventions_provisions", libelle: "Subventions d'investissement, provisions et autres fonds propres", cote: "passif", rubrique: "Capitaux propres", prefixes: ["13", "14", "15", "1"], sens: "fixe" },
  { cle: "emprunts", libelle: "Emprunts et dettes financières", cote: "passif", rubrique: "Dettes", prefixes: ["16", "17", "18"], sens: "fixe" },
  { cle: "fournisseurs", libelle: "Dettes fournisseurs", cote: "passif", rubrique: "Dettes", prefixes: ["40"], sens: "crediteur" },
  { cle: "clients_crediteurs", libelle: "Clients créditeurs et avances reçues", cote: "passif", rubrique: "Dettes", prefixes: ["411", "41"], sens: "crediteur" },
  { cle: "dettes_fiscales_sociales", libelle: "Dettes fiscales et sociales", cote: "passif", rubrique: "Dettes", prefixes: ["42", "43", "44"], sens: "crediteur" },
  { cle: "associes_crediteurs", libelle: "Associés — comptes courants et dividendes à payer", cote: "passif", rubrique: "Dettes", prefixes: ["45"], sens: "crediteur" },
  { cle: "autres_dettes", libelle: "Autres dettes et produits constatés d'avance", cote: "passif", rubrique: "Dettes", prefixes: ["46", "487", "48", "4"], sens: "crediteur" },
  { cle: "attente_passif", libelle: "Opérations à classer (comptes d'attente créditeurs)", cote: "passif", rubrique: "Dettes", prefixes: ["47"], sens: "crediteur" },
  { cle: "virements_internes_passif", libelle: "Virements internes non dénoués (créditeurs)", cote: "passif", rubrique: "Dettes", prefixes: ["58"], sens: "crediteur" },
  { cle: "decouverts", libelle: "Comptes bancaires créditeurs", cote: "passif", rubrique: "Dettes", prefixes: ["5"], sens: "crediteur" },
];

/** Poste de bilan d'un compte de classes 1 à 5 selon le sens de son solde (débit − crédit, en centimes). */
export function posteBilan(compte: string, solde: number): PosteBilan | null {
  if (!/^[1-5]/.test(compte)) return null;
  let meilleur: { poste: PosteBilan; n: number } | null = null;
  for (const poste of POSTES_BILAN) {
    if (poste.sens === "debiteur" && solde < 0) continue;
    if (poste.sens === "crediteur" && solde >= 0) continue;
    for (const p of poste.prefixes) if (compte.startsWith(p) && (!meilleur || p.length > meilleur.n)) meilleur = { poste, n: p.length };
  }
  return meilleur?.poste ?? null;
}
