/**
 * Renvoi groupé des confirmations de formation pratique TAXI/VTC — règles pures.
 *
 * Incident du 03/12/2026 : l'ancien point d'entrée envoyait une confirmation
 * pour CHAQUE ligne de reservations_pratique, dates passées comprises, sans
 * contrôle d'accès ni anti-doublon.
 *
 * La table n'a pas de colonne de statut : une réservation n'est tenue pour
 * « confirmée » que si tout ce qui suit est attesté, sinon elle est écartée
 * avec son motif (jamais d'envoi « au bénéfice du doute ») :
 *   - date AAAA-MM-JJ réelle, strictement postérieure au jour courant Europe/Paris ;
 *   - formation vtc/taxi et créneau matin/apresmidi/journee ;
 *   - dossier présent, non supprimé, e-mail valide ;
 *   - journée encore ouverte dans le planning pratique (ouverte dans au moins
 *     une période, exclue dans aucune) ;
 *   - une seule réservation par élève + formation (sinon contradiction) ;
 *   - aucune confirmation identique déjà enregistrée dans l'historique.
 * Aucune écriture ici ; l'envoi passe par un transport injecté.
 */
export type ReservationBrute = { id?: unknown; apprenant_id?: unknown; date_choisie?: unknown; type_formation?: unknown; creneau?: unknown };
export type ApprenantBrut = { id: string; nom?: string | null; prenom?: string | null; email?: string | null; deleted_at?: string | null };
export type PeriodePlanning = { planning_start_date?: string | null; planning_end_date?: string | null; excluded_days?: string[] | null; extra_days?: string[] | null };
export type Motif =
  | "date_invalide" | "date_passee" | "jour_meme" | "formation_inconnue" | "creneau_inconnu"
  | "dossier_introuvable" | "dossier_supprime" | "email_invalide"
  | "creneau_annule" | "statut_non_attestable" | "statut_contradictoire"
  | "creneaux_contradictoires" | "doublon" | "deja_envoye";
export type Eligible = { cle: string; apprenant_id: string; nom: string; email: string; type: "vtc" | "taxi"; date: string; creneau: string; sujet: string };
export type Ecarte = { apprenant_id: string | null; date: string | null; type: string | null; motif: Motif };
export type Selection = { jourParis: string; eligibles: Eligible[]; ecartes: Ecarte[] };

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const CRENEAUX = new Set(["matin", "apresmidi", "journee"]);
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i;

/** Jour civil courant à Paris (AAAA-MM-JJ), indépendant du fuseau du serveur. */
export function jourParis(maintenant: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(maintenant);
  const v = (t: string) => p.find((x) => x.type === t)!.value;
  return `${v("year")}-${v("month")}-${v("day")}`;
}

/** Date civile stricte : AAAA-MM-JJ existant réellement (pas de 31/02, pas d'heure, pas de format ambigu). */
export function dateCivileValide(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export function dateEnFrancais(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${JOURS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MOIS[m - 1]} ${y}`;
}

export const sujetConfirmation = (type: string, date: string) =>
  `✅ Confirmation formation pratique ${type.toUpperCase()} - ${dateEnFrancais(date)}`;

/** État de la journée dans le planning pratique : ouverte, annulée, contradictoire ou non attestable. */
export function etatJournee(date: string, periodes: PeriodePlanning[]): "ouverte" | "annulee" | "contradictoire" | "inconnue" {
  let ouverte = 0, exclue = 0;
  for (const p of periodes) {
    const exclu = (p.excluded_days ?? []).includes(date);
    const ajoute = (p.extra_days ?? []).includes(date);
    const dans = dateCivileValide(p.planning_start_date) && dateCivileValide(p.planning_end_date)
      && date >= p.planning_start_date! && date <= p.planning_end_date!;
    if (exclu) exclue++;
    else if (ajoute || dans) ouverte++;
  }
  if (ouverte && exclue) return "contradictoire";
  if (ouverte) return "ouverte";
  return exclue ? "annulee" : "inconnue";
}

export function selectionner(p: {
  reservations: ReservationBrute[]; apprenants: ApprenantBrut[]; periodes: PeriodePlanning[];
  /** Sujets déjà enregistrés comme envoyés, par élève (`apprenant_id|sujet`). */
  dejaEnvoyes: Set<string>; maintenant: Date;
}): Selection {
  const jour = jourParis(p.maintenant);
  const parId = new Map(p.apprenants.map((a) => [a.id, a]));
  const eligibles: Eligible[] = [];
  const ecartes: Ecarte[] = [];
  const candidats: Eligible[] = [];
  for (const r of p.reservations) {
    const apprenant_id = typeof r.apprenant_id === "string" && r.apprenant_id ? r.apprenant_id : null;
    const type = typeof r.type_formation === "string" ? r.type_formation.trim().toLowerCase() : null;
    const date = typeof r.date_choisie === "string" ? r.date_choisie : null;
    const refus = (motif: Motif) => { ecartes.push({ apprenant_id, date, type, motif }); };
    if (!dateCivileValide(r.date_choisie)) { refus("date_invalide"); continue; }
    if (r.date_choisie < jour) { refus("date_passee"); continue; }
    if (r.date_choisie === jour) { refus("jour_meme"); continue; }
    if (type !== "vtc" && type !== "taxi") { refus("formation_inconnue"); continue; }
    if (typeof r.creneau !== "string" || !CRENEAUX.has(r.creneau)) { refus("creneau_inconnu"); continue; }
    const a = apprenant_id ? parId.get(apprenant_id) : undefined;
    if (!a) { refus("dossier_introuvable"); continue; }
    if (a.deleted_at) { refus("dossier_supprime"); continue; }
    const email = typeof a.email === "string" ? a.email.trim() : "";
    if (!EMAIL.test(email)) { refus("email_invalide"); continue; }
    const etat = etatJournee(r.date_choisie, p.periodes);
    if (etat === "annulee") { refus("creneau_annule"); continue; }
    if (etat === "contradictoire") { refus("statut_contradictoire"); continue; }
    if (etat === "inconnue") { refus("statut_non_attestable"); continue; }
    candidats.push({
      cle: `${a.id}|${type}|${r.date_choisie}|${r.creneau}`, apprenant_id: a.id,
      nom: `${a.prenom ?? ""} ${a.nom ?? ""}`.trim(), email, type, date: r.date_choisie, creneau: r.creneau,
      sujet: sujetConfirmation(type, r.date_choisie),
    });
  }
  // Élève + formation : un seul créneau possible. Plusieurs créneaux différents = contradiction, aucun n'est choisi.
  const parEleve = new Map<string, Eligible[]>();
  for (const c of candidats) {
    const k = `${c.apprenant_id}|${c.type}`;
    parEleve.set(k, [...(parEleve.get(k) ?? []), c]);
  }
  for (const groupe of parEleve.values()) {
    const cles = new Set(groupe.map((g) => g.cle));
    if (cles.size > 1) {
      for (const g of groupe) ecartes.push({ apprenant_id: g.apprenant_id, date: g.date, type: g.type, motif: "creneaux_contradictoires" });
      continue;
    }
    const [premier, ...copies] = groupe;
    for (const g of copies) ecartes.push({ apprenant_id: g.apprenant_id, date: g.date, type: g.type, motif: "doublon" });
    if (p.dejaEnvoyes.has(`${premier.apprenant_id}|${premier.sujet}`)) {
      ecartes.push({ apprenant_id: premier.apprenant_id, date: premier.date, type: premier.type, motif: "deja_envoye" });
    } else eligibles.push(premier);
  }
  eligibles.sort((a, b) => a.cle.localeCompare(b.cle));
  return { jourParis: jour, eligibles, ecartes };
}

/** Jeton liant la confirmation à l'aperçu exact (jour de Paris + liste). Toute différence invalide la confirmation. */
export async function jetonApercu(s: Selection): Promise<string> {
  const brut = new TextEncoder().encode(`${s.jourParis}\n${s.eligibles.map((e) => `${e.cle}|${e.email.toLowerCase()}`).join("\n")}`);
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", brut));
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const PHRASE_CONFIRMATION = "ENVOYER LES CONFIRMATIONS";

export type Deps = {
  maintenant: () => Date;
  /** Lecture fraîche de toutes les sources ; doit lever une erreur si une lecture échoue. */
  lire: () => Promise<{ reservations: ReservationBrute[]; apprenants: ApprenantBrut[]; periodes: PeriodePlanning[]; dejaEnvoyes: Set<string> }>;
  /** Relecture de l'historique juste avant un envoi (clic répété, autre onglet). */
  dejaEnvoye: (apprenantId: string, sujet: string) => Promise<boolean>;
  envoyer: (e: Eligible) => Promise<{ success: boolean; error?: string }>;
  journaliser: (e: Eligible) => Promise<void>;
};
export type Demande = { mode?: unknown; jeton?: unknown; confirmation?: unknown };
export type Reponse = { status: number; corps: Record<string, unknown> };

export async function traiter(demande: Demande, deps: Deps, envoiActif: boolean): Promise<Reponse> {
  const mode = demande.mode ?? "apercu";
  if (mode !== "apercu" && mode !== "envoyer") return { status: 400, corps: { success: false, code: "mode_invalide" } };
  const sel = selectionner({ ...(await deps.lire()), maintenant: deps.maintenant() });
  const jeton = await jetonApercu(sel);
  const motifs: Record<string, number> = {};
  for (const e of sel.ecartes) motifs[e.motif] = (motifs[e.motif] ?? 0) + 1;
  const resume = { jour_paris: sel.jourParis, a_envoyer: sel.eligibles.length, ecartes: sel.ecartes.length, motifs, eligibles: sel.eligibles.map(({ cle: _c, ...e }) => e), details_ecartes: sel.ecartes };
  if (mode === "apercu") return { status: 200, corps: { success: true, mode: "apercu", envoye: 0, envoi_actif: envoiActif, jeton, phrase_confirmation: PHRASE_CONFIRMATION, ...resume } };

  if (!envoiActif) return { status: 409, corps: { success: false, code: "envoi_desactive", envoye: 0, message: "L'envoi groupé est désactivé par défaut. Seul l'aperçu est disponible." } };
  if (demande.confirmation !== PHRASE_CONFIRMATION || typeof demande.jeton !== "string")
    return { status: 400, corps: { success: false, code: "confirmation_requise", envoye: 0 } };
  if (demande.jeton !== jeton) return { status: 409, corps: { success: false, code: "apercu_perime", envoye: 0, message: "La liste a changé depuis l'aperçu : refaire l'aperçu avant de confirmer." } };

  const details: { apprenant_id: string; date: string; statut: string }[] = [];
  for (const e of sel.eligibles) {
    const ligne = (statut: string) => details.push({ apprenant_id: e.apprenant_id, date: e.date, statut });
    if (await deps.dejaEnvoye(e.apprenant_id, e.sujet)) { ligne("deja_envoye"); continue; }
    let r: { success: boolean; error?: string };
    try { r = await deps.envoyer(e); } catch {
      // Résultat inconnu : on ne rejoue pas et on arrête le lot pour contrôle manuel.
      ligne("resultat_inconnu");
      return { status: 502, corps: { success: false, code: "resultat_inconnu", envoye: details.filter((d) => d.statut === "envoye").length, details } };
    }
    if (!r.success) { ligne("echec"); continue; }
    ligne("envoye");
    try { await deps.journaliser(e); } catch {
      // Envoyé mais non tracé : sans trace, l'anti-doublon ne tient plus. Arrêt du lot.
      return { status: 500, corps: { success: false, code: "trace_non_enregistree", envoye: details.filter((d) => d.statut === "envoye").length, details } };
    }
  }
  return { status: 200, corps: { success: true, mode: "envoyer", envoye: details.filter((d) => d.statut === "envoye").length, details } };
}
