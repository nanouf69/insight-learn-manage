/**
 * Session théorique attendue pour une inscription initiale en présentiel (VTC, TAXI, TA, VA).
 * Lecture pure : jamais de session créée, jamais de choix arbitraire. Une seule session possible = rattachement ;
 * aucune ou plusieurs = message précis pour l'administrateur.
 * Les formations continues passent par inscriptionSessionFC ; l'e-learning n'a pas de session théorique.
 */
import { SESSIONS_TAXI, SESSIONS_VTC } from "@/lib/sessionsCatalogue";
import { filiereFC } from "@/lib/inscriptionSessionFC";

export interface SessionRattachement {
  id: string; nom: string | null; date_debut: string | null; date_fin: string | null;
  types_apprenant?: string[] | null; creneaux?: string[] | null; type_session?: string | null;
}
export interface DossierRattachement {
  type_apprenant?: string | null; formation_choisie?: string | null; creneau_horaire?: string | null;
  date_formation_catalogue?: string | null; date_debut_formation?: string | null; date_fin_formation?: string | null;
}
export type Filiere = "vtc" | "taxi" | "ta" | "va";
export type ResultatRattachement =
  | { etat: "sans_objet"; motif: "elearning" | "formation_continue" | "hors_parcours" }
  | { etat: "sans_date"; message: string }
  | { etat: "unique"; session: SessionRattachement }
  | { etat: "aucune" | "plusieurs"; message: string; candidates: SessionRattachement[] };

const bas = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

/** Date ISO depuis AAAA-MM-JJ ou JJ/MM/AAAA ; null si illisible (jamais de date inventée). */
export function dateIso(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Premier jour d'un libellé du catalogue (« Du lundi 11 au vendredi 22 janvier 2027 ») ; null si illisible. */
export function debutLibelleCatalogue(libelle: string | null | undefined): string | null {
  const l = (libelle ?? "").trim();
  if (!l) return null;
  const connu = [...SESSIONS_VTC, ...SESSIONS_TAXI].find(s => s.label === l);
  if (connu) return connu.debut;
  const t = bas(l);
  const m = t.match(/^du (?:[a-z]+ )?(\d{1,2})(?:er)?(?: ([a-z]+))?(?: (\d{4}))? au (?:[a-z]+ )?\d{1,2}(?:er)? ([a-z]+) (\d{4})$/);
  if (!m) return null;
  const mois = MOIS.indexOf(m[2] ?? m[4]);
  if (mois < 0) return null;
  const annee = m[3] ?? (m[2] && MOIS.indexOf(m[2]) > MOIS.indexOf(m[4]) ? String(Number(m[5]) - 1) : m[5]);
  return `${annee}-${String(mois + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export const estElearning = (d: DossierRattachement) => {
  const t = bas(d.type_apprenant).split(" + ")[0], f = bas(d.formation_choisie);
  return /(^|-)e(-|$)/.test(t) || /e-?learning/.test(`${t} ${f}`);
};

/** Filière d'une inscription initiale en présentiel ; null avec le motif quand aucune session théorique n'est attendue. */
export function filiereInitiale(d: DossierRattachement): { filiere: Filiere } | { filiere: null; motif: "elearning" | "formation_continue" | "hors_parcours" } {
  const t = bas(d.type_apprenant).split(" + ")[0], f = bas(d.formation_choisie).split(" + ")[0];
  if (filiereFC(d.formation_choisie) || /continue/.test(f) || /^pa[ -]/.test(t) || /continue/.test(t)) return { filiere: null, motif: "formation_continue" };
  if (estElearning(d)) return { filiere: null, motif: "elearning" };
  if (/^(pratique|location|repassage|passage|mobilite)/.test(f) || /location/.test(f)) return { filiere: null, motif: "hors_parcours" };
  if (t === "ta" || f === "passerelle-taxi") return { filiere: "ta" };
  if (t === "va" || f === "passerelle-vtc") return { filiere: "va" };
  if (t === "vtc" || /^vtc[-_]/.test(t)) return { filiere: "vtc" };
  if (t === "taxi" || /^taxi[-_]/.test(t)) return { filiere: "taxi" };
  return { filiere: null, motif: "hors_parcours" };
}

/** true = cours du soir, false = journée, null = non renseigné sur la fiche. */
export function creneauSoir(d: DossierRattachement): boolean | null {
  const c = bas(d.creneau_horaire), f = bas(d.formation_choisie);
  if (/soir/.test(c) || /soir/.test(f)) return true;
  if (/journee|jour/.test(c)) return false;
  return null;
}
export const sessionDuSoir = (s: SessionRattachement) =>
  /soir/.test(bas(s.nom)) || (s.creneaux ?? []).some(c => /soir|^17|^18/.test(bas(c)));
export const sessionTheoriqueInitiale = (s: SessionRattachement) =>
  !/pratique|examen/.test(bas(s.type_session)) && !/formation continue|pratique|examen/.test(bas(s.nom));
const types = (s: SessionRattachement) => (s.types_apprenant ?? []).map(bas);

/** La session convient-elle à cette inscription (filière + journée/soir) ? */
export function sessionCompatible(s: SessionRattachement, filiere: Filiere, soir: boolean | null): boolean {
  if (!sessionTheoriqueInitiale(s) || !types(s).includes(filiere)) return false;
  return soir === null || sessionDuSoir(s) === soir;
}

export function debutInscription(d: DossierRattachement): string | null {
  const cat = (d.date_formation_catalogue ?? "").trim();
  return (cat && cat !== "manuel" && cat !== "pas_encore_choisi" ? debutLibelleCatalogue(cat) : null) ?? dateIso(d.date_debut_formation);
}

export function resoudreSessionInitiale(d: DossierRattachement, sessions: SessionRattachement[]): ResultatRattachement {
  const f = filiereInitiale(d);
  if (!f.filiere) return { etat: "sans_objet", motif: (f as { motif: "elearning" | "formation_continue" | "hors_parcours" }).motif };
  const F = f.filiere.toUpperCase();
  const debut = debutInscription(d);
  if (!debut) return { etat: "sans_date", message: `Aucune date de formation lisible sur la fiche : impossible de trouver la session ${F}. Renseignez les dates puis enregistrez.` };
  const soir = creneauSoir(d);
  let possibles = sessions.filter(s => sessionCompatible(s, f.filiere, soir) && !!s.date_debut && !!s.date_fin && s.date_debut <= debut && debut <= s.date_fin);
  // Un TAXI suit d'abord la session « TAXI et TA » ; l'inscription croisée VTC/TAXI est faite par le serveur.
  if (f.filiere === "taxi" && possibles.some(s => types(s).includes("ta"))) possibles = possibles.filter(s => types(s).includes("ta"));
  const exactes = possibles.filter(s => s.date_debut === debut);
  const retenues = exactes.length ? exactes : possibles;
  const jour = debut.split("-").reverse().join("/");
  const mode = soir === true ? " cours du soir" : soir === false ? " journée" : "";
  if (retenues.length === 1) return { etat: "unique", session: retenues[0] };
  if (retenues.length === 0) return { etat: "aucune", candidates: [], message: `Aucune session ${F}${mode} ne couvre le ${jour} : créez-la dans Sessions ou corrigez les dates de la fiche.` };
  return {
    etat: "plusieurs", candidates: retenues,
    message: `Plusieurs sessions ${F} possibles pour le ${jour}${soir === null ? " (créneau journée/soir non renseigné sur la fiche)" : ""} : ${retenues.map(s => `« ${s.nom} »`).join(" ; ")}. Choisissez la bonne depuis Sessions.`,
  };
}
