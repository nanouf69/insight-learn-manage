const sansAccents = (s: string | null | undefined): string =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export const CATEGORIES_HORS_CPF = ["france_travail", "organisme_public", "opco", "entreprise", "particulier"] as const;
export type CategorieHorsCpf = typeof CATEGORIES_HORS_CPF[number];
export const LIBELLES_HORS_CPF: Record<CategorieHorsCpf, string> = {
  france_travail: "France Travail",
  organisme_public: "Organisme public",
  opco: "OPCO",
  entreprise: "Entreprise",
  particulier: "Particulier",
};

export interface FactureFinanceur {
  id: string;
  client_nom: string | null;
  client_siret?: string | null;
  apprenant_id?: string | null;
}
export interface ApprenantFinanceur { id: string; nom: string | null; prenom: string | null }
export interface RattachementFinanceur {
  facture_id: string; apprenant_id: string | null; nom_apprenant: string | null;
}
export interface ContexteFinanceurs {
  apprenants?: ApprenantFinanceur[];
  rattachements?: RattachementFinanceur[];
}

/** Identité de personne comparable malgré la civilité, les accents et l'ordre nom/prénom. */
const clePersonne = (valeur: string | null | undefined) => sansAccents(valeur)
  .replace(/\b(m|mr|mme|madame|monsieur)\b/g, " ")
  .replace(/[^a-z0-9]+/g, " ")
  .trim()
  .replace(/\s+/g, " ");

const nomsApprenant = (a: ApprenantFinanceur) => {
  const nom = (a.nom ?? "").trim();
  const prenom = (a.prenom ?? "").trim();
  return [`${nom} ${prenom}`, `${prenom} ${nom}`].map(clePersonne).filter(Boolean);
};

/** Noms affichés dans le détail ; aucune identité n'est inventée si la fiche est absente. */
export function nomsApprenantsFacture(f: FactureFinanceur, contexte: ContexteFinanceurs): string[] {
  const parId = new Map((contexte.apprenants ?? []).map(a => [a.id, a]));
  const noms: string[] = [];
  const ajouterApprenant = (id: string | null | undefined) => {
    const a = id ? parId.get(id) : undefined;
    if (!a) return;
    const nom = [a.nom?.trim(), a.prenom?.trim()].filter(Boolean).join(" ");
    if (nom) noms.push(nom);
  };
  ajouterApprenant(f.apprenant_id);
  for (const r of contexte.rattachements ?? []) {
    if (r.facture_id !== f.id) continue;
    ajouterApprenant(r.apprenant_id);
    const libre = r.nom_apprenant?.trim();
    if (libre) noms.push(libre);
  }
  return [...new Set(noms)];
}

/**
 * Ordre de priorité demandé : France Travail, organisme public, OPCO, entreprise, puis particulier.
 * Le classement est purement visuel et ne modifie ni le client ni le financement enregistré.
 */
export function classificateurHorsCpf(contexte: ContexteFinanceurs = {}): (f: FactureFinanceur) => CategorieHorsCpf {
  const apprenantsParId = new Map((contexte.apprenants ?? []).map(a => [a.id, a]));
  const rattachementsParFacture = new Map<string, RattachementFinanceur[]>();
  for (const r of contexte.rattachements ?? []) {
    rattachementsParFacture.set(r.facture_id, [...(rattachementsParFacture.get(r.facture_id) ?? []), r]);
  }

  return f => {
    const client = sansAccents(f.client_nom);
    if (client.includes("france travail") || client.includes("pole emploi")) return "france_travail";
    if (["ville de", "mairie", "commune", "metropole", "region", "departement", "ministere", "prefecture", "ccas", "mission locale", "tresor public"]
      .some(mot => client.includes(mot))) return "organisme_public";
    if (["opco", "operateur de competences", "akto", "fafcea", "agefice", "constructys", "atlas"]
      .some(mot => client.includes(mot))) return "opco";

    const siret = (f.client_siret ?? "").replace(/\s/g, "");
    const formeJuridique = /(^|[^a-z0-9])(sas|sasu|sarl|eurl|sa|snc|ei)([^a-z0-9]|$)/.test(client);
    if (/^\d{14}$/.test(siret) || formeJuridique || /\b(taxi|vtc)\b/.test(client) || client.includes("transport") || client.includes("societe"))
      return "entreprise";

    const identiteClient = clePersonne(f.client_nom);
    const identitesApprenants = new Set<string>();
    const ajouter = (id: string | null | undefined) => {
      const a = id ? apprenantsParId.get(id) : undefined;
      if (a) for (const nom of nomsApprenant(a)) identitesApprenants.add(nom);
    };
    ajouter(f.apprenant_id);
    for (const r of rattachementsParFacture.get(f.id) ?? []) {
      ajouter(r.apprenant_id);
      const libre = clePersonne(r.nom_apprenant);
      if (libre) {
        identitesApprenants.add(libre);
        identitesApprenants.add(libre.split(" ").reverse().join(" "));
      }
    }
    if (identiteClient && identitesApprenants.size > 0 && !identitesApprenants.has(identiteClient)) return "entreprise";
    return "particulier";
  };
}
