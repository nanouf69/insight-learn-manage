/**
 * Historique de remédiation (lecture seule, calcul pur). L'alerte est portée par l'EXERCICE :
 * 2 échecs sur le même exercice (quiz validé ou reprise « Refaire les fausses » restant sous le seuil).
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
/** Ligne du registre `suivi_pedagogique_evenements` (ajout seul). */
export interface EvenementSuivi {
  id: string;
  exercice_id: string;
  module_id?: number | null;
  type: "reprise" | "message_auto" | "vu_traite" | string;
  echec_ref?: string | null;
  tentative?: number | null;
  bonnes?: number | null;
  total?: number | null;
  corrigees?: number | null;
  fausses?: number | null;
  source?: string | null;
  echec_le?: string | null;
  nb_echecs?: number | null;
  auteur_nom?: string | null;
  created_at: string;
}
/** Reprise « Refaire les fausses » notée : questions corrigées / questions fausses, et résultat de l'exercice après reprise. */
export interface RepriseNotee { corrigees: number; fausses: number; bonnes: number; total: number; pourcent: number; date: string; reussi: boolean; source: string | null }
export interface ExerciceRemediation {
  exerciceId: string;
  titre: string;
  /** Quiz validés sous le seuil + reprises notées restant sous le seuil. */
  nbEchecs: number;
  dernierEchecLe: string;
  /** Référence serveur du dernier échec (`tentative:N` ou `reprise:<id>`), utilisée par « Vu, traité ». */
  dernierEchecRef: string;
  messages: EvenementSuivi[];
  traitements: EvenementSuivi[];
  /** Première reprise réussie (80 % ou plus) après le dernier échec ; elle reste dans l'historique. */
  resolutionAuto: RepriseNotee | null;
  /** 2 échecs ou plus, sans résolution automatique, « Vu, traité » ni contact depuis le dernier échec. */
  alerte: boolean;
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
  /** Dernière reprise notée rattachée à cette tentative ; null = reprise non notée ou absente. */
  repriseNotee: RepriseNotee | null;
}
export interface ModuleRemediation {
  moduleId: number;
  nom: string;
  echecs: EchecModule[];
  dernierEchecLe: string;
  contacts: ContactRemediation[];
  exercices: ExerciceRemediation[];
  /** Au moins un exercice du module est en alerte (2 échecs sur le même exercice, non traité). */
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
  evenements?: EvenementSuivi[];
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

  const evenements = (p.evenements ?? []).filter((e) => RE_EXO.test(e.exercice_id || "") && ms(e.created_at) !== null);
  const reprisesNotees = (exerciceId: string): (RepriseNotee & { tentative: number; ref: string })[] => evenements
    .filter((e) => e.type === "reprise" && e.exercice_id === exerciceId && typeof e.corrigees === "number" && typeof e.fausses === "number"
      && typeof e.bonnes === "number" && typeof e.total === "number" && e.total > 0 && e.fausses >= 1 && e.corrigees >= 0 && e.corrigees <= e.fausses)
    .map((e) => ({ corrigees: e.corrigees!, fausses: e.fausses!, bonnes: e.bonnes!, total: e.total!, pourcent: pourcent(e.bonnes!, e.total!),
      date: e.created_at, reussi: !sousSeuil(e.bonnes!, e.total!), source: e.source ?? null, tentative: Number(e.tentative) || 1, ref: `reprise:${e.id}` }))
    .sort((a, b) => ms(a.date)! - ms(b.date)!);

  const modules = new Map<number, EchecModule[]>();
  const exercices = new Map<number, ExerciceRemediation[]>();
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
        repriseNotee: (() => { const r = reprisesNotees(exerciceId).filter((x) => x.tentative === e.tentative).pop(); if (!r) return null; const { tentative: _t, ref: _r, ...reste } = r; return reste; })(),
      };
      modules.set(moduleId, [...(modules.get(moduleId) ?? []), ligne]);
    });
    if (echecs.length === 0) continue;
    // Échecs de l'exercice : quiz validés sous le seuil + reprises notées restant sous le seuil.
    const tous = [
      ...echecs.map((e) => ({ date: e.date, ref: `tentative:${e.tentative}` })),
      ...reprisesNotees(exerciceId).filter((r) => !r.reussi).map((r) => ({ date: r.date, ref: r.ref })),
    ].sort((a, b) => ms(a.date)! - ms(b.date)!);
    const dernier = tous[tous.length - 1];
    const messages = evenements.filter((e) => e.type === "message_auto" && e.exercice_id === exerciceId).sort((a, b) => ms(a.created_at)! - ms(b.created_at)!);
    const traitements = evenements.filter((e) => e.type === "vu_traite" && e.exercice_id === exerciceId).sort((a, b) => ms(a.created_at)! - ms(b.created_at)!);
    const resolutionAuto = reprisesNotees(exerciceId).find((r) => r.reussi && ms(r.date)! > ms(dernier.date)!) ?? null;
    const traite = traitements.some((t) => ms(t.created_at)! >= ms(dernier.date)!)
      || (p.contacts ?? []).some((c) => Number(c.module_id) === moduleId && (ms(c.contact_le) ?? -1) >= ms(dernier.date)!);
    exercices.set(moduleId, [...(exercices.get(moduleId) ?? []), {
      exerciceId, titre: titre(exerciceId), nbEchecs: tous.length, dernierEchecLe: dernier.date, dernierEchecRef: dernier.ref,
      messages, traitements, resolutionAuto, alerte: tous.length >= NB_ECHECS_ALERTE && !traite && !resolutionAuto,
    }]);
  }

  return [...modules.entries()].sort((a, b) => a[0] - b[0]).map(([moduleId, echecs]) => {
    const tri = echecs.sort((a, b) => ms(a.echec.date)! - ms(b.echec.date)!);
    const dernierEchecLe = tri[tri.length - 1].echec.date;
    const contacts = (p.contacts ?? []).filter((c) => Number(c.module_id) === moduleId)
      .sort((a, b) => (ms(a.contact_le) ?? 0) - (ms(b.contact_le) ?? 0));
    const exos = exercices.get(moduleId) ?? [];
    return { moduleId, nom: nomModule(moduleId), echecs: tri, dernierEchecLe, contacts, exercices: exos, alerte: exos.some((x) => x.alerte) };
  });
}

export const texteScore = (r: { bonnes: number; total: number; pourcent: number }) =>
  `${r.bonnes}/${r.total} (${String(r.pourcent).replace(".", ",")} %)`;

/** « 12/14 questions corrigées — résultat après reprise 18/20 (90 %) ». */
export const texteReprise = (r: RepriseNotee) =>
  `${r.corrigees}/${r.fausses} question${r.fausses > 1 ? "s" : ""} corrigée${r.corrigees > 1 ? "s" : ""} — résultat après reprise ${texteScore(r)}`;
