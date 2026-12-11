import { supabase } from "@/integrations/supabase/client";

/** Server state of admin prerequisites; legacy accounts (no parcours_version) are never concerned, including when server guards are enabled. */
export type TypePrerequis = "test-competences" | "analyse-besoin" | "projet-professionnel" | "cgv-ri-acceptation" | "dossier-bienvenue";
export interface EtatPrerequis {
  version: string | null;
  modalite: "elearning" | "presentiel" | "fc" | "inconnue";
  concerne: boolean;
  debloque: boolean;
  documents: { type: TypePrerequis; complet: boolean; rempli?: boolean; a_signer?: boolean; source_apprenant_id: string | null; autre_fiche: boolean }[];
}
export const LIBELLES_PREREQUIS: Record<TypePrerequis, string> = {
  "test-competences": "Test de compétences avant formation",
  "analyse-besoin": "Analyse du besoin – Fiche client",
  "projet-professionnel": "Questionnaire Projet professionnel",
  "cgv-ri-acceptation": "CGV et règlement intérieur",
  "dossier-bienvenue": "Dossier de bienvenue complet et signé",
};
export const EVENEMENT_PREREQUIS = "prerequis:refresh";

export async function lireEtatPrerequis(apprenantId: string): Promise<EtatPrerequis> {
  const { data, error } = await supabase.rpc("prerequis_administratifs_etat", { p_apprenant: apprenantId });
  if (error || !data) throw error ?? new Error("Lecture des prérequis indisponible");
  return data as unknown as EtatPrerequis;
}

/**
 * Décision du dirigeant (11/12/2026) : un document ou une signature manquante ne ferme JAMAIS l'accès
 * (compte, cours, bilans, examens). Cette fonction reste pour les appels existants et répond toujours « non verrouillé ».
 */
export function coursVerrouilles(_parcoursVersion?: string | null, _etat?: EtatPrerequis, _erreur?: boolean): boolean {
  return false;
}
/** Signalement seul : documents encore à compléter ou à signer d'un nouveau compte concerné ; lecture impossible = rien à afficher. */
export function documentsASignaler(parcoursVersion: string | null | undefined, etat: EtatPrerequis | undefined): EtatPrerequis["documents"] {
  if (!parcoursVersion || !etat?.concerne) return [];
  return (etat.documents ?? []).filter((d) => !d.complet);
}
/** Hide the 4 admin forms from the Introduction only for concerned new-version accounts. */
export const masquerFormulairesIntroduction = (parcoursVersion: string | null | undefined, etat: EtatPrerequis | undefined) =>
  !!parcoursVersion && etat?.concerne === true;

/** Source unique des activités retirées du numérateur de progression des nouveaux comptes. */
const FORMULAIRES_ADMINISTRATIFS = new Set(["analyse-besoin", "projet-professionnel", "competences", "cgv", "cgv-reglement"]);
export function sansFormulairesAdministratifs<T extends { checklistType?: string }>(cours: T[], masquer: boolean): T[] {
  return masquer ? cours.filter((c) => !c.checklistType || !FORMULAIRES_ADMINISTRATIFS.has(c.checklistType)) : cours;
}

/** Only the 4 admin forms can be signed alone; the welcome dossier is signed inside its own form (its snapshot holds the signature). */
export const signatureSeulePossible = (d: { type: TypePrerequis; a_signer?: boolean }) => !!d.a_signer && d.type !== "dossier-bienvenue";

/** Asks the server to decode existing signatures (real ink) before reading the state; never unlocks by itself. */
export async function verifierSignaturesPrerequis(): Promise<void> {
  const { error } = await supabase.functions.invoke("prerequis-signature", { body: { action: "verifier" } });
  if (error) throw error;
}
export async function signerDocumentPrerequis(type: TypePrerequis, signature: string): Promise<void> {
  const { error } = await supabase.functions.invoke("prerequis-signature", { body: { action: "signer", type_document: type, signature } });
  if (error) {
    const ctx = (error as any).context;
    const detail = ctx && typeof ctx.json === "function" ? await ctx.json().catch(() => null) : null;
    throw new Error(detail?.error || "La signature n'a pas pu être enregistrée.");
  }
}
