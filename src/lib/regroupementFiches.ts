/**
 * Regroupement MANUEL de fiches existantes d'une même personne (doublons) sous un seul compte.
 * Tout passe par les fonctions serveur (aperçu, regroupement, séparation) : le navigateur ne décide rien.
 * Aucune fiche ni donnée n'est supprimée ou fusionnée ; chaque dossier garde son identifiant.
 */
import { supabase } from "@/integrations/supabase/client";

export interface CandidatRegroupement {
  id: string; racine: string; nom: string | null; prenom: string | null; email: string | null; telephone: string | null;
  date_naissance: string | null; formation_choisie: string | null; statut: string | null; abandonnee: boolean;
  a_compte: boolean; meme_nom: boolean; meme_email: boolean; meme_telephone: boolean; meme_naissance: boolean;
}
export interface DossierApercu {
  id: string; civilite: string | null; nom: string | null; prenom: string | null; email: string | null; telephone: string | null;
  date_naissance: string | null; formation_choisie: string | null; type_apprenant: string | null; statut: string | null;
  abandonnee: boolean; date_debut_formation: string | null; date_fin_formation: string | null;
  auth_user_id: string | null; compte_ferme_le: string | null; created_at: string; sessions: string[];
  donnees: Record<string, number>;
}
export interface FicheApercu { cote: "principal" | "rattache"; racine: string; dossiers: DossierApercu[] }
export interface Signalement { code: string; message: string; a_confirmer?: boolean }
export interface ApercuRegroupement {
  deja_regroupes: boolean; racine_principale: string; racine_rattachee: string;
  preuves?: { nom: boolean; email: boolean; telephone: boolean; naissance: boolean | null };
  comptes: Array<{ uid: string; apprenant_id: string; cote: "principal" | "rattache"; email: string | null; ferme_le: string | null }>;
  doublons: Array<{ principal_id: string; rattache_id: string; formation: string | null; meme_session: boolean }>;
  fiches: FicheApercu[]; blocages: Signalement[]; avertissements: Signalement[];
}
export interface RegroupementActif {
  id: string; racine_principale: string; racine_rattachee: string; created_at: string;
  /** Dossiers rattachés, avec l'identité qu'ils portaient avant le regroupement (rétablie à la séparation). */
  dossiers: Array<{ id: string; ancien_principal?: string | null; nom?: string | null; prenom?: string | null; civilite?: string | null }>;
}

const CODES = ["P0650", "P0651", "P0652", "P0653", "P0654", "P0655", "P0656", "P0632", "P0633", "P0634"];
export function messageErreurRegroupement(e: { code?: string; message?: string } | null | undefined): string {
  if (e?.code && CODES.includes(e.code) && e.message) return e.message;
  if (e?.code === "42501") return "Action réservée aux administrateurs.";
  return `Opération non confirmée${e?.message ? ` : ${e.message}` : ""}. Rien n'a été modifié en double : vous pouvez réessayer.`;
}
const appel = async <T,>(nom: string, args: Record<string, unknown>): Promise<T> => {
  const { data, error } = await (supabase.rpc as any)(nom, args);
  if (error) throw Object.assign(new Error(messageErreurRegroupement(error)), { code: error.code });
  return data as T;
};

export const rechercherFichesARegrouper = async (apprenantId: string, recherche: string) =>
  (await appel<CandidatRegroupement[] | null>("rechercher_fiches_a_regrouper", { p_apprenant: apprenantId, p_recherche: recherche.trim() || null })) ?? [];

export const lireApercuRegroupement = (principalId: string, rattacheId: string) =>
  appel<ApercuRegroupement>("apercu_regroupement_fiches", { p_principal: principalId, p_rattache: rattacheId });

export interface ResultatRegroupement { etat: "regroupe" | "deja_regroupe"; racine: string; rattachement_id?: string; dossiers?: number }
export async function regrouperFiches(p: { operationId: string; principalId: string; rattacheId: string; compteAttendu: string | null; confirmations: string[] }): Promise<ResultatRegroupement> {
  const r = await appel<ResultatRegroupement | null>("rattacher_fiches_existantes", {
    p_operation_id: p.operationId, p_principal: p.principalId, p_rattache: p.rattacheId,
    p_compte_attendu: p.compteAttendu, p_confirmations: p.confirmations,
  });
  if (!r?.etat) throw new Error("Réponse du serveur incomplète : vérifiez les fiches avant de réessayer.");
  return r;
}
export const separerFiches = (rattachementId: string, motif: string) =>
  appel<{ etat: "delie" | "deja_delie" }>("delier_fiches_regroupees", { p_rattachement_id: rattachementId, p_motif: motif });

/** Regroupements en vigueur pour une personne (administrateur). Erreur de lecture = erreur. */
export async function lireRegroupementsActifs(racine: string): Promise<RegroupementActif[]> {
  const { data, error } = await (supabase.from as any)("rattachements_dossiers")
    .select("id, racine_principale, racine_rattachee, dossiers, created_at")
    .eq("racine_principale", racine).eq("actif", true).order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as RegroupementActif[];
}

/** Personnes (dossier racine) qui ont déjà un compte de connexion sur l'un de leurs dossiers. */
export async function lireRacinesAvecCompte(): Promise<Set<string>> {
  const racines = new Set<string>(); const taille = 1000;
  for (let debut = 0; ; debut += taille) {
    const { data, error } = await supabase.from("apprenants").select("id, dossier_principal_id" as any)
      .not("auth_user_id", "is", null).order("id").range(debut, debut + taille - 1);
    if (error) throw error;
    for (const d of (data ?? []) as any[]) racines.add(d.dossier_principal_id ?? d.id);
    if (!data || data.length < taille) break;
  }
  return racines;
}
/** Vrai quand la personne a un compte sur un AUTRE de ses dossiers : on n'en crée jamais un second. */
export const compteSurAutreDossier = (
  d: { id: string; auth_user_id?: string | null; dossier_principal_id?: string | null }, racines: Set<string> | undefined,
): boolean => !d.auth_user_id && !!racines?.has(d.dossier_principal_id ?? d.id);

export interface GroupeCarte<T> { racine: string; representant: T; dossiers: T[] }
type Ligne = { id: string; auth_user_id?: string | null; dossier_principal_id?: string | null; created_at?: string | null };
/**
 * Une carte par personne : les dossiers reliés sont réunis sous un seul représentant (dossier qui
 * porte le compte, sinon dossier principal, sinon le premier de la liste filtrée). L'ordre de la
 * liste filtrée est conservé ; `tous` fournit l'ensemble des dossiers de la personne.
 */
export function regrouperParPersonne<T extends Ligne>(filtres: T[], tous: T[]): GroupeCarte<T>[] {
  const racine = (d: Ligne) => d.dossier_principal_id ?? d.id;
  const parRacine = new Map<string, T[]>();
  for (const d of tous) { const r = racine(d); const l = parRacine.get(r); if (l) l.push(d); else parRacine.set(r, [d]); }
  const groupes = new Map<string, GroupeCarte<T> & { visibles: T[] }>();
  for (const d of filtres) {
    const r = racine(d); const g = groupes.get(r);
    if (g) g.visibles.push(d);
    else groupes.set(r, { racine: r, representant: d, visibles: [d], dossiers: [] });
  }
  return [...groupes.values()].map((g) => {
    const dossiers = [...(parRacine.get(g.racine) ?? g.visibles)]
      .sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")) || a.id.localeCompare(b.id));
    const representant = g.visibles.find((d) => d.auth_user_id) ?? g.visibles.find((d) => d.id === g.racine) ?? g.visibles[0];
    return { racine: g.racine, representant, dossiers };
  });
}

const propre = (t: string | null | undefined) => String(t ?? "").trim();
export const nomComplet = (d: { civilite?: string | null; prenom?: string | null; nom?: string | null } | null | undefined): string =>
  [propre(d?.civilite), propre(d?.prenom), propre(d?.nom)].filter(Boolean).join(" ");
/** Anciens noms des fiches rattachées, quand ils différaient de l'identité de la fiche principale. */
export function anciensNoms(r: RegroupementActif, principale: { prenom?: string | null; nom?: string | null } | null | undefined): string[] {
  const actuel = `${propre(principale?.prenom)} ${propre(principale?.nom)}`;
  return [...new Set(r.dossiers.filter((d) => d.nom != null || d.prenom != null)
    .map((d) => `${propre(d.prenom)} ${propre(d.nom)}`).filter((n) => n.trim() && n !== actuel))];
}

export const LIBELLES_DONNEES: Record<string, string> = {
  session_apprenants: "session(s)", factures: "facture(s)", devis_envois: "devis envoyé(s)", apprenant_paiements: "paiement(s)",
  documents_inscription: "document(s) d'inscription", documents: "document(s)", emargements_fc: "signature(s)",
  apprenant_quiz_results: "résultat(s) de quiz", apprenant_module_completion: "module(s) suivis", apprenant_connexions: "connexion(s)",
};
export const resumeDonnees = (donnees: Record<string, number> | null | undefined): string => {
  const parts = Object.entries(donnees ?? {}).filter(([, n]) => Number(n) > 0).map(([k, n]) => `${n} ${LIBELLES_DONNEES[k] ?? k}`);
  return parts.length ? parts.join(" · ") : "Aucune donnée enregistrée";
};
