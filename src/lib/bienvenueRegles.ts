import { supabase } from "@/integrations/supabase/client";
import { callOnboardingInvitation } from "@/lib/onboardingInvitation";

export interface RegleBienvenue { id: string; texte: string; actif: boolean }
export interface VersionRegles { id: string; version: number; regles: RegleBienvenue[]; created_at: string }
export interface ReponseRegle { regle_id: string; coche: boolean; updated_at?: string }

export function normaliserRegles(raw: unknown): RegleBienvenue[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r) => r && typeof r.id === "string" && typeof r.texte === "string")
    .map((r) => ({ id: r.id, texte: r.texte, actif: r.actif === true }));
}

export function reglesActives(v: VersionRegles | null): RegleBienvenue[] {
  return v ? v.regles.filter((r) => r.actif && r.texte.trim()) : [];
}

/** Finalisation permise seulement si chaque règle active de la version affichée est cochée. */
export function toutesReglesCochees(v: VersionRegles | null, coches: Record<string, boolean>): boolean {
  return reglesActives(v).every((r) => coches[r.id] === true);
}

function versionDepuisLigne(row: any): VersionRegles | null {
  if (!row) return null;
  return { id: row.id, version: row.version, regles: normaliserRegles(row.regles), created_at: row.created_at };
}

export async function lireVersionCourante(): Promise<VersionRegles | null> {
  const { data, error } = await supabase.from("bienvenue_regles_versions")
    .select("id, version, regles, created_at").order("version", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Lecture des règles indisponible");
  return versionDepuisLigne(data);
}

/** Admin : nouvelle version (CAS sur la version lue), puis relecture serveur avant succès. */
export async function publierRegles(regles: RegleBienvenue[], versionAttendue: number): Promise<VersionRegles> {
  const propres = regles.map((r) => ({ id: r.id, texte: r.texte.trim(), actif: r.actif }));
  const { data, error } = await supabase.rpc("bienvenue_regles_publier" as any, {
    _regles: propres as any, _version_attendue: versionAttendue,
  });
  if (error) {
    if (error.message?.includes("version_perimee")) throw new Error("Une autre modification a été enregistrée entre-temps. Rechargez avant de réenregistrer.");
    throw new Error(error.message || "Enregistrement refusé");
  }
  const relue = await lireVersionCourante();
  const ecrite = data as any;
  if (!relue || relue.id !== ecrite?.id || JSON.stringify(relue.regles) !== JSON.stringify(propres)) {
    throw new Error("Relecture serveur non conforme : enregistrement non confirmé.");
  }
  return relue;
}

export interface EtatApprenant { version: VersionRegles | null; coches: Record<string, boolean> }

function etatDepuisReponse(res: any): EtatApprenant {
  const coches: Record<string, boolean> = {};
  for (const r of (res?.reponses ?? []) as ReponseRegle[]) coches[r.regle_id] = r.coche === true;
  return { version: versionDepuisLigne(res?.version), coches };
}

export async function lireEtatApprenant(apprenantId: string, sessionToken: string): Promise<EtatApprenant> {
  return etatDepuisReponse(await callOnboardingInvitation({ action: "bienvenue_regles_etat", apprenant_id: apprenantId, session_token: sessionToken }));
}

export async function cocherRegle(apprenantId: string, sessionToken: string, versionId: string, regleId: string, coche: boolean): Promise<EtatApprenant> {
  return etatDepuisReponse(await callOnboardingInvitation({
    action: "bienvenue_regles_cocher", apprenant_id: apprenantId, session_token: sessionToken,
    version_id: versionId, regle_id: regleId, coche,
  }));
}

/** Lignes figées pour le PDF / les données du dossier. */
export interface ReglesConfirmees { version: number; version_id: string; confirme_le: string; regles: { id: string; texte: string; coche: boolean }[] }

export function figerRegles(v: VersionRegles | null, coches: Record<string, boolean>, now = new Date()): ReglesConfirmees | undefined {
  const actives = reglesActives(v);
  if (!v || actives.length === 0) return undefined;
  return { version: v.version, version_id: v.id, confirme_le: now.toISOString(),
    regles: actives.map((r) => ({ id: r.id, texte: r.texte, coche: coches[r.id] === true })) };
}
