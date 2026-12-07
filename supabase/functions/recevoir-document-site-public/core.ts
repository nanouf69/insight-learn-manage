/**
 * Réception d'un document rempli sur le site public ftransport.fr.
 * Règles pures (aucune dépendance Deno) : testées depuis src/test.
 * - jamais d'e-mail, d'accès, d'inscription à une session ni de paiement ;
 * - jamais d'écrasement : fiche existante inchangée, fichier unique par contenu ;
 * - rattachement à une fiche existante uniquement si nom + prénom + e-mail
 *   correspondent à une seule fiche ; sinon nouvelle fiche à vérifier.
 */
export const PDF_MAX_OCTETS = 4 * 1024 * 1024;

export const TYPES_SITE = {
  location_vehicule_taxi: { modele: "contrat_location", libelle: "Location véhicule TAXI", filiere: "taxi" },
  location_vehicule_vtc: { modele: "contrat_location", libelle: "Location véhicule VTC", filiere: "vtc" },
  formation_pratique_taxi: { modele: "inscription_formation_pratique", libelle: "Formation pratique TAXI", filiere: "taxi" },
  formation_pratique_vtc: { modele: "inscription_formation_pratique", libelle: "Formation pratique VTC", filiere: "vtc" },
} as const;
export type TypeSite = keyof typeof TYPES_SITE;

export type DemandeSite = {
  type_document: TypeSite;
  prenom: string; nom: string; email: string; telephone: string;
  adresse: string; code_postal: string; ville: string;
  montant: number;
  date_souhaitee?: string; heure_examen?: string; formule?: string; modalite?: string;
  financeur_nom?: string; financeur_siren?: string;
  signature?: string;
};

export type FicheNouvelle = Record<string, string | number | boolean | null>;
export type DevisNouveau = Record<string, string | null>;

export interface DepsReception {
  empreinte(pdf: Uint8Array): Promise<string>;
  urlFichier(chemin: string): string;
  devisParFichier(url: string): Promise<string | null>;
  /** Dépose sans jamais écraser ; un fichier identique déjà présent n'est pas une erreur. */
  deposer(chemin: string, contenu: Uint8Array, type: string): Promise<void>;
  signatureValide(dataUrl: string): Promise<boolean>;
  octetsSignature(dataUrl: string): Uint8Array;
  fichesCorrespondantes(nom: string, prenom: string, email: string): Promise<string[]>;
  creerFiche(fiche: FicheNouvelle): Promise<string>;
  creerDevis(devis: DevisNouveau): Promise<string>;
  maintenant(): Date;
}

export type ResultatReception =
  | { ok: true; reference: string; deja_enregistre: boolean; signe: boolean }
  | { ok: false; statut: number; erreur: string };

export const estPdf = (b: Uint8Array) =>
  b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d;

const propre = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "x";

export function dateParis(d: Date): { iso: string; fr: string } {
  const p = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return { iso: `${v("year")}-${v("month")}-${v("day")}`, fr: `${v("day")}/${v("month")}/${v("year")}` };
}

export function souhaits(d: DemandeSite): string | null {
  const parts: string[] = [];
  if (d.date_souhaitee) parts.push(`Date souhaitée non confirmée : ${d.date_souhaitee}`);
  if (d.heure_examen) parts.push(`heure d'examen indiquée : ${d.heure_examen}`);
  if (d.formule) parts.push(`formule : ${d.formule}`);
  if (d.modalite) parts.push(`modalité : ${d.modalite}`);
  return parts.length ? parts.join(" – ") : null;
}

export async function recevoirDocumentSite(deps: DepsReception, d: DemandeSite, pdf: Uint8Array): Promise<ResultatReception> {
  if (!estPdf(pdf)) return { ok: false, statut: 400, erreur: "Le fichier transmis n'est pas un PDF." };
  if (pdf.length > PDF_MAX_OCTETS) return { ok: false, statut: 413, erreur: "PDF trop volumineux (4 Mo maximum)." };
  const type = TYPES_SITE[d.type_document];
  if (!type) return { ok: false, statut: 400, erreur: "Type de document inconnu." };

  const sha = await deps.empreinte(pdf);
  const base = `public/site/${sha}_${d.type_document}_${propre(d.nom)}_${propre(d.prenom)}`;
  const chemin = `${base}.pdf`;
  const url = deps.urlFichier(chemin);

  // Même PDF déjà enregistré : aucune seconde ligne, aucune seconde fiche.
  const existant = await deps.devisParFichier(url);
  if (existant) return { ok: true, reference: existant, deja_enregistre: true, signe: false };

  // Une signature ne compte que si le tracé transmis est réellement lisible.
  const signe = !!d.signature && (await deps.signatureValide(d.signature));

  await deps.deposer(chemin, pdf, "application/pdf");
  if (signe) await deps.deposer(`${base}_signature.png`, deps.octetsSignature(d.signature!), "image/png");

  const now = deps.maintenant();
  const jour = dateParis(now);
  const voeux = souhaits(d);
  const montantTxt = `${d.montant} €`;

  const fiches = await deps.fichesCorrespondantes(d.nom, d.prenom, d.email);
  let apprenantId: string;
  if (fiches.length === 1) {
    apprenantId = fiches[0]; // fiche existante : aucune de ses valeurs n'est modifiée
  } else {
    const notes = [
      `Fiche créée automatiquement depuis le site ftransport.fr (${type.libelle}) le ${jour.fr}.`,
      voeux ? `${voeux}.` : null,
      `Montant indiqué : ${montantTxt}. Aucun paiement confirmé.`,
      signe ? "Signature tracée sur le site (image conservée avec le PDF)." : "Aucune signature vérifiée.",
      d.financeur_nom ? `Financeur indiqué : ${d.financeur_nom}${d.financeur_siren ? ` (SIREN ${d.financeur_siren})` : ""}.` : null,
      fiches.length > 1
        ? `ATTENTION : ${fiches.length} fiches existantes portent déjà ce nom et cet e-mail ; aucun rattachement automatique, à rapprocher manuellement.`
        : "Vérifier qu'il n'existe pas déjà une fiche pour cette personne avec une autre adresse e-mail.",
      `Empreinte SHA-256 du PDF : ${sha}.`,
    ].filter(Boolean).join(" ");
    apprenantId = await deps.creerFiche({
      nom: d.nom, prenom: d.prenom, email: d.email, telephone: d.telephone,
      adresse: d.adresse, code_postal: d.code_postal, ville: d.ville,
      formation_choisie: type.libelle, type_apprenant: type.filiere,
      montant_ttc: d.montant, mode_financement: d.financeur_nom ? "organisme" : "personnel",
      organisme_financeur: d.financeur_nom || null,
      statut: "particulier", source_inscription: "site_public",
      // Client d'une prestation ponctuelle : jamais de relance « dossier de bienvenue ».
      relance_dossier_bienvenue_exclu: true,
      notes,
    });
  }

  const reference = await deps.creerDevis({
    apprenant_id: apprenantId,
    modele: type.modele,
    montant: montantTxt,
    formation: type.libelle,
    fichier_url: url,
    devis_signe_url: signe ? url : null,
    signed_at: signe ? now.toISOString() : null,
    statut: signe ? "signe" : "telecharge",
    dates_formation: voeux,
    date_devis: jour.iso,
    client_nom: `${d.prenom} ${d.nom}`,
    client_email: d.email,
    client_telephone: d.telephone,
    client_adresse: d.adresse,
    client_code_postal: d.code_postal,
    client_ville: d.ville,
  });
  return { ok: true, reference, deja_enregistre: false, signe };
}
