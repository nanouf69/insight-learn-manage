/**
 * Noms connus lus dans l'intitulé d'une sortie bancaire : préremplit seulement la proposition de classement que
 * l'administrateur valide lui-même. Rien n'est classé d'office ; aucun HT, aucune TVA ni aucun justificatif n'en est déduit.
 * Seuls des noms sans équivoque figurent ici (un opérateur télécom, un assureur…) ; un nom ambigu n'y a pas sa place.
 */
import { sansAccents } from "./sourcesCommunes";
import { COMPTE_PAR_CATEGORIE, comptesProposes } from "./planComptable";

const CONNUS: { categorie: string; noms: RegExp }[] = [
  { categorie: "telephonie", noms: /\b(bouygues( ?telecom)?|sfr|sosh|orange (sa|france|mobile|pro)|free ?(mobile|telecom|pro)|freebox|la poste mobile|lebara|lycamobile|nrj mobile|prixtel|coriolis|ovh ?telecom)\b/ },
  { categorie: "electricite", noms: /\b(edf|engie|enedis|ekwateur|ohm energie|plenitude)\b/ },
  { categorie: "assurance", noms: /\b(axa|allianz|maif|macif|maaf|matmut|groupama|generali|mma|hiscox|april|swisslife|gan assurances?)\b/ },
  { categorie: "abonnement_logiciel", noms: /\b(lovable|form ?dev|microsoft|msft|google workspace|google cloud|adobe|canva|openai|chatgpt|zoom|ovh|ionos|o2switch|hostinger|dropbox|notion|qonto abonnement)\b/ },
  { categorie: "publicite", noms: /\b(google ads|facebk|facebook ads|meta ads|pages ?jaunes|solocal|linkedin ads)\b/ },
  { categorie: "frais_postaux", noms: /\b(la poste|laposte|colissimo|chronopost)\b/ },
  { categorie: "transport", noms: /\b(sncf|ouigo|tcl sytral|ratp|blablacar)\b/ },
  { categorie: "urssaf", noms: /\b(urssaf)\b/ },
  { categorie: "impots", noms: /\b(dgfip|direction generale des finances|sie lyon)\b/ },
];

/** Catégorie reconnue dans l'intitulé et nom qui l'a fait reconnaître ; rien si aucun nom connu, ou si deux natures différentes s'y lisent. */
export function categorieDIntitule(libelle: string | null | undefined): { categorie: string; nom: string } | null {
  const texte = sansAccents(libelle).replace(/[^a-z0-9]+/g, " ");
  const trouves = CONNUS.flatMap(c => { const m = c.noms.exec(texte); return m ? [{ categorie: c.categorie, nom: m[1].toUpperCase() }] : []; });
  // « OVH TELECOM » se lit aussi « OVH » : la téléphonie l'emporte ; toute autre double lecture reste sans proposition.
  if (trouves.length === 2 && trouves[0].categorie === "telephonie" && trouves[1].categorie === "abonnement_logiciel") return trouves[0];
  return trouves.length === 1 ? trouves[0] : null;
}

/**
 * Comptes à proposer pour une opération non classée : vos décisions passées d'abord (« catégorie »), puis le nom connu lu dans
 * l'intitulé, sinon les comptes cités par la proposition générique. Sert seulement à préremplir ; rien n'est classé ici.
 */
export function comptesProposesAvecIntitule(proposition: string | null | undefined, libelle: string | null | undefined): { comptes: string[]; nom: string | null } {
  const connu = /^« /.test(proposition ?? "") ? null : categorieDIntitule(libelle);
  const compte = connu ? COMPTE_PAR_CATEGORIE[connu.categorie]?.compte : undefined;
  return compte ? { comptes: [compte], nom: connu!.nom } : { comptes: comptesProposes(proposition), nom: null };
}
