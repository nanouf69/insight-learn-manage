import { supabase } from "@/integrations/supabase/client";

export type Row = {
  id: string; nom: string | null; prenom: string | null; type_apprenant: string | null;
  resultat_examen: string | null; date_examen_theorique: string | null;
  date_debut_formation: string | null; date_fin_formation: string | null; created_at: string;
  /** Examen pratique : affichage seul dans le détail, n'entre pas dans les comptes. */
  resultat_examen_pratique?: string | null; date_examen_pratique?: string | null;
};

export const annee = (s?: string | null) => s?.match(/(20\d\d)/)?.[1] ?? null;

export const categorie = (t?: string | null): string | null => {
  const v = (t || "").toLowerCase().trim();
  if (v === "continue-vtc") return "FC VTC";
  if (v === "continue-taxi") return "FC TAXI";
  if (v.startsWith("vtc")) return "VTC";
  if (v.startsWith("taxi")) return "TAXI";
  if (v.startsWith("ta")) return "TA";
  if (v.startsWith("va")) return "VA";
  return null;
};

export async function chargerTous(): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("apprenants")
      .select("id, nom, prenom, type_apprenant, resultat_examen, date_examen_theorique, date_debut_formation, date_fin_formation, created_at, resultat_examen_pratique, date_examen_pratique")
      .is("deleted_at", null).not("type_apprenant", "is", null)
      .range(from, from + 999);
    if (error) throw error;
    out.push(...((data || []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export type FcRow = { key: string; apprenantId: string; nom: string | null; prenom: string | null; debut: string | null; fin: string | null; factures: string[]; annee: string | null; cat: "FC VTC" | "FC TAXI" };

// Formation continue = stagiaires ayant au moins une facture rattachée à une session FC (ou dossier continue-*).
export async function chargerFc(): Promise<FcRow[]> {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("factures")
      .select("numero, date_emission, apprenant_id, session_id, apprenants(id, nom, prenom, type_apprenant, date_debut_formation, date_fin_formation, deleted_at), sessions(id, nom, date_debut, date_fin)")
      .not("apprenant_id", "is", null).range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const map = new Map<string, FcRow>();
  for (const f of rows) {
    const a = f.apprenants; const s = f.sessions;
    if (!a || a.deleted_at) continue;
    const t = (a.type_apprenant || "").toLowerCase();
    const sn = (s?.nom || "").toLowerCase();
    const isFc = t.startsWith("continue") || sn.includes("formation continue");
    if (!isFc) continue;
    const taxi = sn ? sn.includes("taxi") : t.includes("taxi");
    const cat = taxi ? "FC TAXI" : "FC VTC";
    const debut = s?.date_debut ?? a.date_debut_formation ?? null;
    const fin = s?.date_fin ?? a.date_fin_formation ?? null;
    const key = `${a.id}|${s?.id ?? "-"}`;
    const ex = map.get(key);
    if (ex) { if (f.numero && !ex.factures.includes(f.numero)) ex.factures.push(f.numero); continue; }
    map.set(key, { key, apprenantId: a.id, nom: a.nom, prenom: a.prenom, debut, fin, factures: f.numero ? [f.numero] : [], annee: annee(debut) ?? annee(f.date_emission), cat });
  }
  return [...map.values()];
}


/** Comptage partagé BPF / Rapport d'activité : même source, même règle. */
export function compterAnnee(rows: Row[], fcRows: FcRow[], an: string) {
  const stats: Record<string, { oui: number; non: number }> = {};
  const fc: Record<string, FcRow[]> = { "FC VTC": [], "FC TAXI": [] };
  const annees = new Set<string>([an]);
  for (const r of fcRows) { if (r.annee) annees.add(r.annee); if (r.annee === an) fc[r.cat].push(r); }
  for (const r of rows) {
    const c = categorie(r.type_apprenant);
    if (!c || c.startsWith("FC")) continue;
    const y = annee(r.date_examen_theorique);
    if (!y) continue;
    annees.add(y);
    if (y !== an) continue;
    const res = (r.resultat_examen || "").toLowerCase();
    if (res !== "oui" && res !== "non") continue;
    stats[c] ??= { oui: 0, non: 0 };
    stats[c][res as "oui" | "non"]++;
  }
  const initiale = Object.values(stats).reduce((t, s) => t + s.oui + s.non, 0);
  const continue_ = fc["FC VTC"].length + fc["FC TAXI"].length;
  return { stats, fc, annees: [...annees].sort().reverse(), initiale, continue_, total: initiale + continue_ };
}

const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
/** Date d'examen saisie (« 27 janvier 2026 » ou « 2026-11-17 ») en AAAA-MM-JJ ; null si illisible. */
export function dateExamenIso(s?: string | null): string | null {
  const v = (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const iso = /^(20\d\d)-(\d\d)-(\d\d)/.exec(v);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const fr = /(\d{1,2})(?:er)?\s+([a-z]+)\s+(20\d\d)/.exec(v);
  const m = fr ? MOIS.indexOf(fr[2]) : -1;
  return fr && m >= 0 ? `${fr[3]}-${String(m + 1).padStart(2, "0")}-${fr[1].padStart(2, "0")}` : null;
}

const LIBELLES_PRATIQUE: Record<string, string> = { oui: "Admis", non: "Non admis", absent: "Absent", deplace: "Déplacé", reporte: "Reporté", annule: "Annulé" };
/** Examen pratique tel qu'enregistré sur la fiche : résultat, date, et ton d'affichage. Rien n'est déduit. */
export function examenPratique(r: Pick<Row, "resultat_examen_pratique" | "date_examen_pratique">): { libelle: string; date: string | null; ton: "admis" | "non_admis" | "attente" | "aucun" } {
  const res = (r.resultat_examen_pratique || "").toLowerCase().trim();
  const brut = (r.date_examen_pratique || "").trim();
  // Une saisie sur plusieurs jours (« 17 et 18 novembre 2026 ») est affichée telle quelle.
  const iso = /^\d{4}-\d{2}-\d{2}/.test(brut) || /^\d{1,2}(er)?\s+\S+\s+20\d\d$/i.test(brut) ? dateExamenIso(brut) : null;
  const date = iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : brut || null;
  if (res) return { libelle: LIBELLES_PRATIQUE[res] ?? r.resultat_examen_pratique!.trim(), date, ton: res === "oui" ? "admis" : res === "non" ? "non_admis" : "attente" };
  return date ? { libelle: "Résultat non saisi", date, ton: "attente" } : { libelle: "Pas d'examen pratique enregistré", date: null, ton: "aucun" };
}

export type LigneDetail = Row & { cat: string; dateIso: string | null };
/**
 * Détail nominatif du rapport d'activité, avec exactement la règle de compterAnnee (mêmes lignes que les chiffres affichés),
 * et liste « sans résultat » : examen de l'année déjà passé (ou date illisible) et aucun résultat saisi. Lecture seule.
 */
export function detailAnnee(rows: Row[], an: string, aujourdhui: string) {
  const parCategorie: Record<string, { oui: LigneDetail[]; non: LigneDetail[] }> = {};
  const sansResultat: LigneDetail[] = [];
  for (const r of rows) {
    const cat = categorie(r.type_apprenant);
    if (!cat || cat.startsWith("FC") || annee(r.date_examen_theorique) !== an) continue;
    const dateIso = dateExamenIso(r.date_examen_theorique);
    const ligne = { ...r, cat, dateIso };
    const res = (r.resultat_examen || "").toLowerCase().trim();
    if (res === "oui" || res === "non") { (parCategorie[cat] ??= { oui: [], non: [] })[res].push(ligne); continue; }
    if (!res && (!dateIso || dateIso < aujourdhui)) sansResultat.push(ligne);
  }
  const tri = (a: LigneDetail, b: LigneDetail) => (a.dateIso ?? "").localeCompare(b.dateIso ?? "") || (a.nom || "").localeCompare(b.nom || "") || (a.prenom || "").localeCompare(b.prenom || "");
  for (const c of Object.values(parCategorie)) { c.oui.sort(tri); c.non.sort(tri); }
  sansResultat.sort(tri);
  return { parCategorie, sansResultat };
}

/** Décision manuelle sur la liste « Sans résultat » : retrait ou ajout d'un élève pour une année, annulable, jamais supprimée. */
export type DecisionListe = { id: string; apprenant_id: string; annee: string; action: "retire" | "ajoute"; cree_le: string; annule_le: string | null };
export type LigneListe = LigneDetail & { decisionId?: string };

export async function chargerDecisionsListe(): Promise<DecisionListe[]> {
  const out: DecisionListe[] = [];
  for (let from = 0; ; ) {
    const { data, error } = await (supabase.from("rapport_activite_liste_manuelle" as any) as any)
      .select("id, apprenant_id, annee, action, cree_le, annule_le").is("annule_le", null).order("id", { ascending: true }).range(from, from + 999);
    if (error) throw error;
    out.push(...((data || []) as DecisionListe[]));
    if (!data || data.length === 0) break;
    from += data.length;
  }
  return out;
}

/**
 * Liste « Sans résultat » après les décisions manuelles de l'année : les élèves retirés sortent (et restent consultables),
 * les élèves ajoutés entrent. Les chiffres Admis / Non admis ne dépendent jamais de ces décisions.
 */
export function appliquerListeManuelle(sansResultat: LigneDetail[], rows: Row[], decisions: DecisionListe[], an: string) {
  const actives = decisions.filter(d => !d.annule_le && d.annee === an);
  const retraits = new Map(actives.filter(d => d.action === "retire").map(d => [d.apprenant_id, d.id]));
  const ajouts = new Map(actives.filter(d => d.action === "ajoute").map(d => [d.apprenant_id, d.id]));
  const parId = new Map(rows.map(r => [r.id, r]));
  const ligne = (r: Row): LigneDetail => ({ ...r, cat: categorie(r.type_apprenant) ?? "—", dateIso: dateExamenIso(r.date_examen_theorique) });
  const lignes: LigneListe[] = sansResultat.filter(l => !retraits.has(l.id));
  const presents = new Set(lignes.map(l => l.id));
  for (const [id, decisionId] of ajouts) {
    const r = parId.get(id);
    if (r && !presents.has(id)) lignes.push({ ...ligne(r), decisionId });
  }
  const retires: LigneListe[] = [...retraits].flatMap(([id, decisionId]) => {
    const r = sansResultat.find(l => l.id === id) ?? (parId.has(id) ? ligne(parId.get(id)!) : null);
    return r ? [{ ...r, decisionId }] : [];
  });
  return { lignes, retires };
}

async function decider(apprenantId: string, an: string, action: "retire" | "ajoute") {
  const { data, error } = await (supabase.from("rapport_activite_liste_manuelle" as any) as any)
    .insert({ apprenant_id: apprenantId, annee: an, action }).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Décision non enregistrée");
}
export const retirerDeLaListe = (apprenantId: string, an: string) => decider(apprenantId, an, "retire");
export const ajouterALaListe = (apprenantId: string, an: string) => decider(apprenantId, an, "ajoute");
/** Annule une décision (remet un élève retiré, ou enlève un élève ajouté à la main) ; la trace est conservée. */
export async function annulerDecisionListe(id: string) {
  const { data, error } = await (supabase.from("rapport_activite_liste_manuelle" as any) as any)
    .update({ annule_le: new Date().toISOString() }).eq("id", id).is("annule_le", null).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Décision introuvable ou déjà annulée");
}

/** Résultat de l'examen pratique (réussi / échoué) : même champ que l'écran Examens, confirmé par la ligne relue. */
export async function enregistrerResultatPratique(apprenantId: string, resultat: "oui" | "non") {
  const { data, error } = await supabase.from("apprenants")
    .update({ resultat_examen_pratique: resultat } as any).eq("id", apprenantId).select("id, resultat_examen_pratique");
  if (error) throw error;
  if ((data as any)?.[0]?.resultat_examen_pratique !== resultat) throw new Error("Résultat non enregistré");
}
