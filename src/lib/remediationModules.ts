/**
 * Historique de remédiation par module (lecture seule, calcul pur).
 *
 * Source : uniquement les quiz de module enregistrés (`module_X_exo_Y`, statut « submitted »),
 * leurs anciennes tentatives archivées et les reprises « Refaire les fausses »
 * (`module_X_revision_exo_Y`). Aucune réponse, note ni validation n'est modifiée.
 *
 * Échec = quiz validé avec un résultat strictement inférieur au seuil. Un résultat
 * sans total connu n'est jamais interprété comme un échec.
 */
export const SEUIL_ECHEC_QUIZ_POURCENT = 80;
export const NB_ECHECS_ALERTE = 2;

export type TypeContact = "appel" | "message" | "rendez_vous";
export const TYPES_CONTACT: { value: TypeContact; label: string }[] = [
  { value: "appel", label: "Appel" },
  { value: "message", label: "Message" },
  { value: "rendez_vous", label: "Rendez-vous" },
];
export const libelleContact = (t: string) => TYPES_CONTACT.find((c) => c.value === t)?.label ?? t;

export interface LigneReponseModule {
  exercice_id: string;
  status?: string | null;
  submitted_at?: string | null;
  updated_at?: string | null;
  tentative?: number | null;
  bonnes_reponses?: number | null;
  total_questions?: number | null;
  reponses?: Record<string, unknown> | null;
  reponses_meta?: Record<string, { at?: string } | null> | null;
}
export interface ContactRemediation {
  id: string;
  module_id: number;
  type_contact: string;
  contact_le: string;
  nb_echecs?: number | null;
}
export interface ResultatQuiz { bonnes: number; total: number; pourcent: number; date: string; tentative: number }
export interface EchecModule {
  exerciceId: string;
  titre: string;
  echec: ResultatQuiz;
  /** Reprise « Refaire les fausses » enregistrée après l'échec ; null = aucune reprise enregistrée. */
  refaites: { nbReponses: number; date: string | null } | null;
  /** Nouvelle tentative validée du même quiz après l'échec ; null = aucun nouveau résultat noté. */
  nouveau: (ResultatQuiz & { reussi: boolean }) | null;
}
export interface ModuleRemediation {
  moduleId: number;
  nom: string;
  echecs: EchecModule[];
  dernierEchecLe: string;
  contacts: ContactRemediation[];
  /** 2 échecs ou plus, sans contact enregistré depuis le dernier échec. */
  alerte: boolean;
}

const RE_EXO = /^module_(\d+)_exo_(\d+)$/;
const RE_REVISION = /^module_(\d+)_revision_exo_(\d+)$/;
const ms = (d?: string | null) => { const t = d ? Date.parse(d) : NaN; return Number.isFinite(t) ? t : null; };
const pourcent = (b: number, t: number) => Math.round((b / t) * 1000) / 10;
/** Comparaison exacte sur entiers : bonnes/total < seuil %. */
const sousSeuil = (b: number, t: number) => b * 100 < t * SEUIL_ECHEC_QUIZ_POURCENT;

function resultat(l: LigneReponseModule): ResultatQuiz | null {
  const b = l.bonnes_reponses, t = l.total_questions;
  if (l.status !== "submitted" || !l.submitted_at || ms(l.submitted_at) === null) return null;
  if (typeof b !== "number" || typeof t !== "number" || !(t > 0) || b < 0 || b > t) return null;
  return { bonnes: b, total: t, pourcent: pourcent(b, t), date: l.submitted_at, tentative: Number(l.tentative) || 1 };
}

function reprise(l: LigneReponseModule): { nbReponses: number; date: string | null } | null {
  const rep = l.reponses && typeof l.reponses === "object" ? l.reponses : {};
  const nb = Object.values(rep).filter((v) => (Array.isArray(v) ? v.length > 0 : typeof v === "string" ? v.trim() !== "" : v != null)).length;
  if (nb === 0) return null;
  let max: number | null = null;
  for (const m of Object.values(l.reponses_meta ?? {})) { const t = ms(m?.at); if (t !== null && (max === null || t > max)) max = t; }
  const date = max !== null ? new Date(max).toISOString() : (ms(l.updated_at) !== null ? l.updated_at! : null);
  return { nbReponses: nb, date };
}

export function construireRemediation(p: {
  reponses: LigneReponseModule[];
  historique?: LigneReponseModule[];
  contacts?: ContactRemediation[];
  nomModule?: (id: number) => string;
  titreExercice?: (exerciceId: string) => string;
}): ModuleRemediation[] {
  const nomModule = p.nomModule ?? ((id) => `Module ${id}`);
  const titre = p.titreExercice ?? ((id) => id);
  // Tentatives validées par exercice (actuelle + archivées), sans doublon.
  const parExo = new Map<string, ResultatQuiz[]>();
  const vus = new Set<string>();
  for (const l of [...(p.historique ?? []), ...p.reponses]) {
    if (!RE_EXO.test(l.exercice_id || "")) continue;
    const r = resultat(l);
    if (!r) continue;
    const cle = `${l.exercice_id}|${r.tentative}|${r.date}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    parExo.set(l.exercice_id, [...(parExo.get(l.exercice_id) ?? []), r]);
  }
  const reprises = new Map<string, { nbReponses: number; date: string | null }>();
  for (const l of p.reponses) {
    const m = RE_REVISION.exec(l.exercice_id || "");
    const r = m ? reprise(l) : null;
    if (m && r) reprises.set(`module_${m[1]}_exo_${m[2]}`, r);
  }

  const modules = new Map<number, EchecModule[]>();
  for (const [exerciceId, liste] of parExo) {
    const moduleId = Number(RE_EXO.exec(exerciceId)![1]);
    const tri = [...liste].sort((a, b) => ms(a.date)! - ms(b.date)!);
    const echecs = tri.filter((r) => sousSeuil(r.bonnes, r.total));
    echecs.forEach((e, i) => {
      const suivant = tri.find((r) => ms(r.date)! > ms(e.date)!) ?? null;
      const rep = reprises.get(exerciceId) ?? null;
      // La reprise est rattachée au dernier échec qui la précède ; date inconnue = dernier échec.
      const tRep = ms(rep?.date);
      const prochainEchec = echecs[i + 1];
      const rattachee = !!rep && (tRep === null ? !prochainEchec : tRep >= ms(e.date)! && (!prochainEchec || tRep < ms(prochainEchec.date)!));
      const ligne: EchecModule = {
        exerciceId, titre: titre(exerciceId), echec: e,
        refaites: rattachee ? rep : null,
        nouveau: suivant ? { ...suivant, reussi: !sousSeuil(suivant.bonnes, suivant.total) } : null,
      };
      modules.set(moduleId, [...(modules.get(moduleId) ?? []), ligne]);
    });
  }

  return [...modules.entries()].sort((a, b) => a[0] - b[0]).map(([moduleId, echecs]) => {
    const tri = echecs.sort((a, b) => ms(a.echec.date)! - ms(b.echec.date)!);
    const dernierEchecLe = tri[tri.length - 1].echec.date;
    const contacts = (p.contacts ?? []).filter((c) => Number(c.module_id) === moduleId)
      .sort((a, b) => (ms(a.contact_le) ?? 0) - (ms(b.contact_le) ?? 0));
    const contactDepuis = contacts.some((c) => (ms(c.contact_le) ?? -1) >= ms(dernierEchecLe)!);
    return { moduleId, nom: nomModule(moduleId), echecs: tri, dernierEchecLe, contacts, alerte: tri.length >= NB_ECHECS_ALERTE && !contactDepuis };
  });
}

export const texteScore = (r: { bonnes: number; total: number; pourcent: number }) =>
  `${r.bonnes}/${r.total} (${String(r.pourcent).replace(".", ",")} %)`;
