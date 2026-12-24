/**
 * Plusieurs formations pour une même personne, un seul compte de connexion.
 * Chaque formation est un dossier (identifiant stable) relié au dossier principal ; le compte est
 * actif sur un seul dossier à la fois. Toutes les écritures passent par les fonctions serveur
 * (ajouter_inscription_formation, basculer_dossier_formation, admin_activer_dossier_compte).
 */
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_MODULES_BY_TYPE } from "@/components/cours-en-ligne/modules-config";

export interface FormationCatalogue { value: string; label: string; type?: string; prix?: string }
export interface GroupeCatalogue { groupe: string; formations: FormationCatalogue[] }

/** Même catalogue que le formulaire d'inscription du CRM (mêmes clés, types et prix). */
export const CATALOGUE_FORMATIONS: GroupeCatalogue[] = [
  { groupe: "Formations Présentiel", formations: [
    { value: "vtc", label: "Formation VTC - 1 099 €", type: "vtc", prix: "1099" },
    { value: "vtc-exam", label: "Formation VTC avec frais d'examen - 1 599 €", type: "vtc", prix: "1599" },
    { value: "taxi", label: "Formation TAXI - 1 299 €", type: "taxi", prix: "1299" },
    { value: "taxi-exam", label: "Formation TAXI avec frais d'examen - 1 799 €", type: "taxi", prix: "1799" },
    { value: "passerelle-taxi", label: "Formation TAXI pour chauffeur VTC - 999 € (TA)", type: "ta", prix: "999" },
  ] },
  { groupe: "Formations E-learning", formations: [
    { value: "vtc-elearning-1099", label: "Formation VTC (E-learning) - 1 099 €", type: "vtc-e", prix: "1099" },
    { value: "vtc-elearning", label: "Formation VTC (E-learning) - 1 599 €", type: "vtc-e", prix: "1599" },
    { value: "taxi-elearning", label: "Formation TAXI (E-learning) - 1 299 €", type: "taxi-e", prix: "1299" },
    { value: "passerelle-taxi-elearning", label: "Formation TAXI pour chauffeur VTC (E-learning) - 999 € (TA)", type: "ta-e", prix: "999" },
    { value: "passerelle-vtc-elearning", label: "Formation VTC pour chauffeur TAXI (E-learning) - 499 € (VA)", type: "va-e", prix: "499" },
  ] },
  { groupe: "Formations E-learning en présentiel", formations: [
    { value: "vtc-e-presentiel", label: "Formation VTC E (Présentiel) - 1 599 €", type: "vtc-e-presentiel", prix: "1599" },
    { value: "taxi-e-presentiel", label: "Formation TAXI E (Présentiel) - 1 799 €", type: "taxi-e-presentiel", prix: "1799" },
    { value: "ta-e-presentiel", label: "Formation TA E (Présentiel) - 999 €", type: "ta-e-presentiel", prix: "999" },
  ] },
  { groupe: "Formations Continues", formations: [
    { value: "continue-vtc", label: "Formation continue VTC - 200 €", type: "vtc", prix: "200" },
    { value: "continue-taxi", label: "Formation continue TAXI - 299 €", type: "taxi", prix: "299" },
    { value: "mobilite-taxi", label: "Formation Mobilité TAXI" },
  ] },
  { groupe: "Formations pratiques seules", formations: [
    { value: "pratique-taxi", label: "Formation pratique TAXI - 299 €", type: "taxi", prix: "299" },
    { value: "pratique-vtc", label: "Formation pratique VTC - 249 €", type: "vtc", prix: "249" },
  ] },
  { groupe: "Marketing Digital", formations: [
    { value: "marketing-digital-24h", label: "Marketing Digital 24H - 1 500 €", type: "marketing-digital", prix: "1500" },
    { value: "marketing-digital-26h", label: "Marketing Digital 26H - 2 100 €", type: "marketing-digital", prix: "2100" },
    { value: "marketing-digital-28h", label: "Marketing Digital 28H - 3 300 €", type: "marketing-digital", prix: "3300" },
  ] },
  { groupe: "Anglais Professionnel", formations: [
    { value: "anglais-17h", label: "Anglais Professionnel 17H - 1 200 €", type: "anglais", prix: "1200" },
    { value: "anglais-28h", label: "Anglais Professionnel 28H - 2 000 €", type: "anglais", prix: "2000" },
    { value: "anglais-35h", label: "Anglais Professionnel 35H - 3 000 €", type: "anglais", prix: "3000" },
    { value: "anglais-45h", label: "Anglais Professionnel 45H - 4 500 €", type: "anglais", prix: "4500" },
    { value: "anglais-55h", label: "Anglais Professionnel 55H - 4 500 €", type: "anglais", prix: "4500" },
  ] },
  { groupe: "Services", formations: [
    { value: "location-vehicule", label: "Location de véhicule" },
    { value: "formation-et-location", label: "Formation et location de véhicule" },
    { value: "repassage-theorique", label: "Repassage examen théorique" },
    { value: "repassage-pratique", label: "Repassage examen pratique" },
    { value: "passage-pratique", label: "Passage examen pratique" },
    { value: "demande-carte-vtc-equivalence", label: "Demande de carte VTC par équivalence - 100 €", prix: "100" },
  ] },
];

const PAR_CLE = new Map(CATALOGUE_FORMATIONS.flatMap((g) => g.formations).map((f) => [f.value, f]));
export const formationDuCatalogue = (cle: string | null | undefined) => PAR_CLE.get(String(cle ?? "").trim());
/** Libellé lisible d'une formation enregistrée (plusieurs clés jointes par « + » comprises). */
export function libelleFormation(cle: string | null | undefined): string {
  const parts = String(cle ?? "").split("+").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return "Formation non précisée";
  return parts.map((p) => (PAR_CLE.get(p)?.label ?? p).replace(/ - [\d\s ]+€.*$/, "")).join(" + ");
}

export interface BlocInscription {
  /** Clé stable de l'opération : conservée d'un essai à l'autre, un rejeu ne crée jamais un second dossier. */
  operationId: string;
  formation: string;
  sessionId: string;
  dateDebut: string;
  dateFin: string;
  accesDebut: string;
  accesFin: string;
  heures: string;
  financement: "personnel" | "cpf" | "organisme";
  organisme: string;
  montant: string;
  statut: "inscrit" | "prospect";
}

export const nouvelleCle = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

export const blocVide = (): BlocInscription => ({
  operationId: nouvelleCle(), formation: "", sessionId: "", dateDebut: "", dateFin: "", accesDebut: "", accesFin: "",
  heures: "", financement: "personnel", organisme: "", montant: "", statut: "inscrit",
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Contrôle avant envoi ; le serveur refait tous les contrôles. */
export function erreurBloc(b: BlocInscription): string | null {
  if (!b.formation) return "Choisissez une formation.";
  for (const d of [b.dateDebut, b.dateFin, b.accesDebut, b.accesFin]) if (d && !DATE.test(d)) return "Date invalide.";
  if (b.dateDebut && b.dateFin && b.dateFin < b.dateDebut) return "La date de fin précède la date de début.";
  if (b.accesDebut && b.accesFin && b.accesFin < b.accesDebut) return "La fin d'accès précède le début d'accès.";
  if (b.heures && !(Number(b.heures) > 0)) return "Durée invalide.";
  if (b.montant && !(Number(b.montant) >= 0)) return "Montant invalide.";
  return null;
}

/** Deux blocs identiques dans la même saisie (même formation, même session ou mêmes dates). */
export function blocsEnDouble(blocs: BlocInscription[]): boolean {
  const vus = new Set<string>();
  for (const b of blocs) {
    const cle = `${b.formation}|${b.sessionId || `dates:${b.dateDebut}:${b.dateFin}`}`;
    if (vus.has(cle)) return true;
    vus.add(cle);
  }
  return false;
}

export function donneesInscription(b: BlocInscription): Record<string, unknown> {
  const f = formationDuCatalogue(b.formation);
  const modules = DEFAULT_MODULES_BY_TYPE[b.formation] ?? (f?.type ? DEFAULT_MODULES_BY_TYPE[f.type] : undefined);
  return {
    formation_choisie: b.formation,
    type_apprenant: f?.type ?? null,
    statut: b.statut,
    mode_financement: b.financement,
    organisme_financeur: b.organisme.trim() || null,
    montant_ttc: b.montant || null,
    session_id: b.sessionId || null,
    date_debut_formation: b.dateDebut || null,
    date_fin_formation: b.dateFin || null,
    date_debut_cours_en_ligne: b.accesDebut || null,
    date_fin_cours_en_ligne: b.accesFin || null,
    heures_totales: b.heures || null,
    ...(modules?.length ? { modules_autorises: modules } : {}),
  };
}

export interface ResultatAjout { etat: "cree" | "deja_cree"; apprenant_id: string; session_inscrite?: boolean; liste_attente?: boolean }

export function messageErreurInscription(e: { code?: string; message?: string } | null | undefined): string {
  const code = e?.code ?? "";
  if (["P0630", "P0631", "P0632", "P0633", "P0634", "P0570", "P0573"].includes(code) && e?.message) return e.message;
  if (code === "42501") return "Action réservée aux administrateurs.";
  return `Enregistrement non confirmé${e?.message ? ` : ${e.message}` : ""}. Rien n'a été ajouté en double : vous pouvez réessayer.`;
}

export async function ajouterInscription(sourceId: string, bloc: BlocInscription): Promise<ResultatAjout> {
  const { data, error } = await (supabase.rpc as any)("ajouter_inscription_formation", {
    p_operation_id: bloc.operationId, p_source: sourceId, p_donnees: donneesInscription(bloc),
  });
  if (error) throw Object.assign(new Error(messageErreurInscription(error)), { code: error.code });
  const r = data as ResultatAjout | null;
  if (!r?.apprenant_id) throw new Error("Réponse du serveur incomplète : vérifiez la fiche avant de réessayer.");
  return r;
}

export interface DossierPersonne {
  id: string; nom?: string | null; prenom?: string | null; civilite?: string | null; formation_choisie: string | null; type_apprenant: string | null; statut: string | null;
  date_debut_formation: string | null; date_fin_formation: string | null;
  date_debut_cours_en_ligne: string | null; date_fin_cours_en_ligne: string | null;
  auth_user_id: string | null; dossier_principal_id: string | null; abandonnee: boolean | null; created_at: string;
}

/** Tous les dossiers de la même personne (administrateur). Erreur de lecture = erreur, jamais une liste vide. */
export async function lireDossiersPersonne(apprenantId: string, principalId: string | null): Promise<DossierPersonne[]> {
  const racine = principalId ?? apprenantId;
  const { data, error } = await supabase.from("apprenants")
    .select("id, nom, prenom, civilite, formation_choisie, type_apprenant, statut, date_debut_formation, date_fin_formation, date_debut_cours_en_ligne, date_fin_cours_en_ligne, auth_user_id, dossier_principal_id, abandonnee, created_at" as any)
    .or(`id.eq.${racine},dossier_principal_id.eq.${racine}`)
    .is("deleted_at", null)
    .order("created_at", { ascending: true }).order("id");
  if (error) throw error;
  return (data ?? []) as unknown as DossierPersonne[];
}

export async function activerDossierCompte(apprenantId: string): Promise<void> {
  const { error } = await (supabase.rpc as any)("admin_activer_dossier_compte", { p_apprenant_id: apprenantId });
  if (error) throw new Error(messageErreurInscription(error));
}

export interface MaFormation {
  apprenant_id: string; formation_choisie: string | null; type_apprenant: string | null;
  date_debut: string | null; date_fin: string | null; acces_debut: string | null; acces_fin: string | null;
  sessions: string | null; actif: boolean; ouvrable: boolean;
}

export async function lireMesFormations(): Promise<MaFormation[]> {
  const { data, error } = await (supabase.rpc as any)("mes_formations");
  if (error) throw error;
  return (data ?? []) as MaFormation[];
}

export async function basculerVersFormation(apprenantId: string): Promise<void> {
  const { error } = await (supabase.rpc as any)("basculer_dossier_formation", { p_apprenant_id: apprenantId });
  if (error) throw new Error(messageErreurInscription(error));
}

const finDe = (f: { date_fin?: string | null; acces_fin?: string | null; date_fin_formation?: string | null; date_fin_cours_en_ligne?: string | null }) => {
  const v = [f.acces_fin ?? f.date_fin_cours_en_ligne, f.date_fin ?? f.date_fin_formation]
    .map((d) => String(d ?? "").slice(0, 10)).filter((d) => DATE.test(d)).sort();
  return v.length ? v[v.length - 1] : null;
};
/** Passée = toutes ses dates de fin connues sont avant aujourd'hui ; sans date, elle reste « en cours ». */
export function estFormationPassee(f: Parameters<typeof finDe>[0], aujourdhui: string): boolean {
  const fin = finDe(f);
  return !!fin && fin < aujourdhui;
}
export const periodeLisible = (debut: string | null | undefined, fin: string | null | undefined): string => {
  const fr = (d: string | null | undefined) => {
    const m = String(d ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : (d || "");
  };
  if (!debut && !fin) return "Dates non renseignées";
  return debut && fin ? `du ${fr(debut)} au ${fr(fin)}` : `${debut ? "à partir du" : "jusqu'au"} ${fr(debut || fin)}`;
};
