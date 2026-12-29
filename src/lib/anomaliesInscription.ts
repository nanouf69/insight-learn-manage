/**
 * Anomalies réelles d'une inscription (session, compte, cours), calculées à partir des données enregistrées.
 * Lecture seule. Chaque cause affichée est un fait constaté (ligne, date, dernier essai journalisé) ;
 * quand la cause n'est pas connue, le texte le dit au lieu d'en supposer une.
 */
import { supabase } from "@/integrations/supabase/client";
import { findMissingModules } from "@/lib/modulesIntegrity";
import { filiereFC } from "@/lib/inscriptionSessionFC";
import {
  creneauSoir, dateIso, filiereInitiale, resoudreSessionInitiale, sessionCompatible, sessionDuSoir, sessionTheoriqueInitiale,
  type SessionRattachement,
} from "@/lib/rattachementSession";

export interface DossierAnomalie {
  id: string; nom: string | null; prenom: string | null; email: string | null; statut: string | null;
  type_apprenant: string | null; formation_choisie: string | null; creneau_horaire: string | null;
  date_formation_catalogue: string | null; date_debut_formation: string | null; date_fin_formation: string | null;
  date_debut_cours_en_ligne: string | null; date_fin_cours_en_ligne: string | null;
  modules_autorises: number[] | null; auth_user_id: string | null; dossier_principal_id: string | null;
  date_naissance?: string | null; telephone?: string | null; abandonnee?: boolean | null; deleted_at?: string | null; compte_cours_archive_at?: string | null;
}
export interface EssaiCompte { date: string; succes: boolean; ignore: boolean; erreur: string | null }
export type CodeAnomalie =
  | "compte_non_cree" | "compte_bloque" | "sans_email" | "identifiants_non_generes"
  | "non_rattache" | "session_ambigue" | "mauvaise_session" | "modules_manquants" | "doublon" | "controle_impossible";
export type ActionAnomalie =
  | { type: "creer_compte" | "envoyer_acces" } | { type: "ajouter_modules"; modules: number[] }
  | { type: "rattacher"; session: SessionRattachement } | { type: "aucune" };
export interface Anomalie { code: CodeAnomalie; titre: string; cause: string; action: ActionAnomalie; conseil?: string;
  /** Doublon : autres fiches que l'administrateur peut comparer puis fusionner. */
  fiches?: { id: string; nom: string | null; prenom: string | null }[] }

export interface ContexteAnomalies {
  /** Jour et heure de Paris. */
  aujourdhui: string; heureParis: number;
  sessions: SessionRattachement[];
  /** Sessions où ce dossier est inscrit. */
  inscriptions: SessionRattachement[];
  /** Un dossier de la même personne (dossiers regroupés) porte déjà le compte. */
  compteDansGroupe: boolean;
  /** Un mail d'identifiants figure dans l'historique de la personne. */
  mailIdentifiants: boolean;
  /** Dernier essai automatique journalisé pour ce dossier, s'il y en a un. */
  dernierEssai: EssaiCompte | null;
  /** Autres fiches actives, hors de son groupe, avec la même adresse ou la même identité. */
  doublons: { id: string; nom: string | null; prenom: string | null; motif: "email" | "identite" | "telephone" }[];
  /** Autres dossiers du même groupe pour la même formation et les mêmes dates. */
  doublonsInscription: number;
}

/** Heure de Paris à partir de laquelle un compte prévu le jour même est considéré en retard (création prévue à 7 h, 8 h l'été). */
export const HEURE_ALERTE_COMPTE = 9;
const MOTIF_DOUBLON = { email: " (même adresse e-mail)", identite: " (mêmes nom, prénom et date de naissance)", telephone: " (même nom, même téléphone, prénom très proche)" } as const;
const fr = (iso: string) => iso.split("-").reverse().join("/");
const horodate = (iso: string) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" }).format(new Date(iso)).replace(" ", " à ");

export function periodeAcces(d: DossierAnomalie): { debut: string | null; fin: string | null } {
  return { debut: dateIso(d.date_debut_cours_en_ligne) ?? dateIso(d.date_debut_formation), fin: dateIso(d.date_fin_cours_en_ligne) ?? dateIso(d.date_fin_formation) };
}

export function detecterAnomalies(d: DossierAnomalie, c: ContexteAnomalies): Anomalie[] {
  const out: Anomalie[] = [];
  if (d.deleted_at || d.abandonnee || (d.statut ?? "").toLowerCase() === "fournisseur") return out;
  const { debut, fin } = periodeAcces(d);
  const enCours = !!debut && debut <= c.aujourdhui && (!fin || fin >= c.aujourdhui);
  const aVenirOuEnCours = !fin || fin >= c.aujourdhui;
  const prospect = (d.statut ?? "").toLowerCase().trim() === "prospect";

  // ── Compte : jamais d'alerte avant l'échéance.
  const echu = enCours && (debut! < c.aujourdhui || c.heureParis >= HEURE_ALERTE_COMPTE);
  if (echu && !d.auth_user_id && !c.compteDansGroupe && !d.compte_cours_archive_at) {
    const essai = c.dernierEssai;
    if (!d.email || !d.email.trim()) {
      out.push({ code: "sans_email", titre: "Compte non créé", cause: `Accès prévus depuis le ${fr(debut!)}, mais la fiche n'a pas d'adresse e-mail : aucun compte ne peut être créé.`, action: { type: "aucune" }, conseil: "Renseignez l'adresse e-mail sur la fiche." });
    } else if (essai && !essai.succes && essai.ignore) {
      out.push({ code: "compte_bloque", titre: "Compte non créé — décision à prendre", cause: `Accès prévus depuis le ${fr(debut!)}. Dernier essai automatique le ${horodate(essai.date)} : « ${essai.erreur ?? "refus sans motif enregistré"} ».`, action: { type: "aucune" }, conseil: c.doublons.length
        ? "Cette adresse a déjà un compte sur une autre fiche : fusionnez-les avec le bouton du doublon signalé ci-dessous, ou laissez ainsi si c'est voulu."
        : "Cette adresse a déjà un compte sur une autre fiche : utilisez « Fusionner les fiches » ou laissez ainsi si c'est voulu." });
    } else {
      out.push({
        code: "compte_non_cree", titre: "Compte non créé à la date prévue",
        cause: essai && !essai.succes
          ? `Accès prévus depuis le ${fr(debut!)}. Dernier essai automatique le ${horodate(essai.date)} : échec « ${essai.erreur ?? "erreur non précisée"} ».`
          : `Accès prévus depuis le ${fr(debut!)}. Aucun essai automatique n'est enregistré pour cette fiche sur les 60 derniers jours : la cause n'est pas connue.`,
        action: { type: "creer_compte" },
      });
    }
  }
  if (enCours && d.auth_user_id && !c.mailIdentifiants && !d.compte_cours_archive_at) {
    out.push({ code: "identifiants_non_generes", titre: "Identifiants non envoyés", cause: "Le compte existe, mais aucun mail d'identifiants n'est enregistré dans l'historique de cette personne.", action: { type: "envoyer_acces" } });
  }

  // ── Session.
  const f = filiereInitiale(d);
  const soir = creneauSoir(d);
  const theoriques = c.inscriptions.filter(sessionTheoriqueInitiale);
  const fc = filiereFC(d.formation_choisie);
  if (f.filiere && aVenirOuEnCours && !prospect) {
    const bonnes = theoriques.filter(s => sessionCompatible(s, f.filiere, soir));
    if (bonnes.length === 0) {
      const r = resoudreSessionInitiale(d, c.sessions);
      if (r.etat === "unique") out.push({ code: "non_rattache", titre: "Non rattaché à sa session", cause: `Cette inscription ${f.filiere.toUpperCase()} ne figure dans aucune session théorique ; la session correspondante est « ${r.session.nom} ».`, action: { type: "rattacher", session: r.session } });
      else if (r.etat === "plusieurs") out.push({ code: "session_ambigue", titre: "Non rattaché — plusieurs sessions possibles", cause: r.message, action: { type: "aucune" } });
      else if (r.etat === "aucune" || r.etat === "sans_date") out.push({ code: "non_rattache", titre: "Non rattaché à une session", cause: r.message, action: { type: "aucune" } });
    }
  }
  // Mauvaise formation : inscrit dans une session théorique d'une autre filière ou d'un autre créneau.
  for (const s of c.inscriptions) {
    const nom = (s.nom ?? "").toLowerCase();
    const estFC = /formation continue/.test(nom);
    if (estFC) {
      const filiereSession = /\btaxi\b/.test(nom) ? "taxi" : /\bvtc\b/.test(nom) ? "vtc" : null;
      if (!fc) out.push({ code: "mauvaise_session", titre: "Formation différente de la session", cause: `Inscrit dans « ${s.nom} », alors que la fiche indique « ${d.formation_choisie || "aucune formation"} » (pas une formation continue).`, action: { type: "aucune" }, conseil: "Corrigez la formation de la fiche ou retirez l'inscription depuis la session." });
      else if (filiereSession && filiereSession !== fc) out.push({ code: "mauvaise_session", titre: "Formation différente de la session", cause: `Inscrit dans « ${s.nom} », alors que la fiche indique une formation continue ${fc.toUpperCase()}.`, action: { type: "aucune" }, conseil: "Corrigez la formation de la fiche ou retirez l'inscription depuis la session." });
    } else if (sessionTheoriqueInitiale(s) && f.filiere) {
      const typesSession = (s.types_apprenant ?? []).map(t => t.toLowerCase());
      if (typesSession.length && !typesSession.includes(f.filiere)) out.push({ code: "mauvaise_session", titre: "Formation différente de la session", cause: `Inscrit dans « ${s.nom} » (${(s.types_apprenant ?? []).join(", ")}), alors que la fiche indique ${f.filiere.toUpperCase()}.`, action: { type: "aucune" }, conseil: "Corrigez la formation de la fiche ou déplacez l'inscription depuis la session." });
      else if (soir !== null && sessionDuSoir(s) !== soir) out.push({ code: "mauvaise_session", titre: "Créneau différent de la session", cause: `Inscrit dans « ${s.nom} », alors que la fiche indique ${soir ? "le cours du soir" : "la journée"}.`, action: { type: "aucune" }, conseil: "Corrigez le créneau de la fiche ou déplacez l'inscription depuis la session." });
    } else if (sessionTheoriqueInitiale(s) && fc) {
      out.push({ code: "mauvaise_session", titre: "Formation différente de la session", cause: `Inscrit dans « ${s.nom} », alors que la fiche indique une formation continue ${fc.toUpperCase()}.`, action: { type: "aucune" }, conseil: "Corrigez la formation de la fiche ou retirez l'inscription depuis la session." });
    }
  }

  // ── Cours : modules du programme absents de la liste de la fiche (ajout seul proposé).
  if (aVenirOuEnCours) {
    const { missing } = findMissingModules(d);
    if (missing.length) out.push({ code: "modules_manquants", titre: "Modules du programme manquants", cause: `${missing.length} module(s) prévu(s) par le parcours ne sont pas attribués sur la fiche (n° ${missing.join(", ")}).`, action: { type: "ajouter_modules", modules: missing } });
  }

  // ── Doublons.
  if (c.doublons.length) {
    out.push({ code: "doublon", titre: "Doublon possible", fiches: c.doublons.map(({ id, nom, prenom }) => ({ id, nom, prenom })), cause: `${c.doublons.length} autre(s) fiche(s) non regroupée(s) : ${c.doublons.map(x => `${x.prenom ?? ""} ${x.nom ?? ""}`.trim() + MOTIF_DOUBLON[x.motif]).join(" ; ")}.`, action: { type: "aucune" }, conseil: c.doublons.some(x => x.motif === "telephone")
      ? "Si c'est la même personne, ses signatures peuvent être sur l'autre fiche. Comparez-les puis fusionnez-les ; rien n'est fusionné sans votre validation."
      : "Si c'est la même personne, comparez les fiches puis fusionnez-les ; rien n'est fusionné sans votre validation." });
  }
  if (c.doublonsInscription > 0) {
    out.push({ code: "doublon", titre: "Inscription en double", cause: `${c.doublonsInscription} autre(s) dossier(s) de cette personne porte(nt) la même formation aux mêmes dates.`, action: { type: "aucune" }, conseil: "Vérifiez lequel conserver ; rien n'est supprimé automatiquement." });
  }
  return out;
}

// ───────────────────────── Lecture (quelques requêtes groupées, jamais un contrôle global) ─────────────────────────

const CHAMPS = "id, nom, prenom, email, statut, type_apprenant, formation_choisie, creneau_horaire, date_formation_catalogue, date_debut_formation, date_fin_formation, date_debut_cours_en_ligne, date_fin_cours_en_ligne, modules_autorises, auth_user_id, dossier_principal_id, date_naissance, telephone, abandonnee, deleted_at, compte_cours_archive_at";
const CHAMPS_SESSION = "id, nom, date_debut, date_fin, types_apprenant, creneaux, type_session";
const norm = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/** 9 derniers chiffres : « 06 09… » et « +33 6 09… » désignent le même numéro. */
const numero = (t: string | null | undefined) => { const n = (t ?? "").replace(/\D/g, ""); return n.length >= 9 ? n.slice(-9) : null; };
function distance(a: string, b: string): number {
  let l = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    l = n;
  }
  return l[b.length];
}
type Identite = Pick<DossierAnomalie, "nom" | "prenom" | "telephone" | "date_naissance">;
/** Même nom, même téléphone et prénom à deux lettres près (deux frères « Karim » / « Samir » ne sont pas signalés). Dates de naissance contraires = autre personne. */
export function memePersonneProbable(a: Identite, b: Identite): boolean {
  const pa = norm(a.prenom), pb = norm(b.prenom), tel = numero(a.telephone);
  if (!norm(a.nom) || norm(a.nom) !== norm(b.nom) || !tel || tel !== numero(b.telephone) || !pa || !pb) return false;
  if (a.date_naissance && b.date_naissance && a.date_naissance !== b.date_naissance) return false;
  return pa === pb || (Math.min(pa.length, pb.length) >= 5 && pa[0] === pb[0] && distance(pa, pb) <= 2);
}
const lots = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

export function maintenantParisAnomalies(now = new Date()): { aujourdhui: string; heureParis: number } {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const v = (t: string) => p.find(x => x.type === t)?.value ?? "";
  return { aujourdhui: `${v("year")}-${v("month")}-${v("day")}`, heureParis: Number(v("hour")) };
}

export interface AnomaliesDossier { dossier: DossierAnomalie; anomalies: Anomalie[] }

/** Anomalies des fiches demandées. Une lecture impossible est signalée telle quelle, jamais remplacée par « aucune anomalie ». */
export async function chargerAnomaliesInscription(ids: string[], now = new Date()): Promise<AnomaliesDossier[]> {
  const uniques = [...new Set(ids.filter(Boolean))];
  if (!uniques.length) return [];
  const lire = async <T,>(p: PromiseLike<{ data: T[] | null; error: any }>): Promise<T[]> => { const { data, error } = await p; if (error) throw error; return data ?? []; };
  const sb: any = supabase;

  const dossiers: DossierAnomalie[] = [];
  for (const l of lots(uniques, 100)) dossiers.push(...await lire<DossierAnomalie>(sb.from("apprenants").select(CHAMPS).in("id", l)));
  const racine = (d: DossierAnomalie) => d.dossier_principal_id ?? d.id;
  const racines = [...new Set(dossiers.map(racine))];

  // Groupe de la personne (dossiers regroupés).
  const groupe: DossierAnomalie[] = [];
  for (const l of lots(racines, 100)) {
    groupe.push(...await lire<DossierAnomalie>(sb.from("apprenants").select(CHAMPS).in("id", l)));
    groupe.push(...await lire<DossierAnomalie>(sb.from("apprenants").select(CHAMPS).in("dossier_principal_id", l)));
  }
  const parRacine = new Map<string, DossierAnomalie[]>();
  for (const g of [...dossiers, ...groupe]) {
    if (g.deleted_at) continue;
    const liste = parRacine.get(racine(g)) ?? [];
    if (!liste.some(x => x.id === g.id)) liste.push(g);
    parRacine.set(racine(g), liste);
  }
  const idsGroupe = [...new Set([...parRacine.values()].flat().map(g => g.id))];

  // Inscriptions et sessions.
  const liens: { apprenant_id: string; sessions: SessionRattachement | null }[] = [];
  for (const l of lots(uniques, 100)) liens.push(...await lire<any>(sb.from("session_apprenants").select(`apprenant_id, sessions(${CHAMPS_SESSION})`).in("apprenant_id", l).limit(1000)));
  const limite = new Date(now.getTime() - 400 * 86400000).toISOString().slice(0, 10);
  const sessions = await lire<SessionRattachement>(sb.from("sessions").select(CHAMPS_SESSION).gte("date_fin", limite).order("date_debut", { ascending: true }).limit(1000));

  // Mails d'identifiants de la personne.
  const avecMail = new Set<string>();
  for (const l of lots(idsGroupe, 50)) {
    for (let de = 0; ; de += 1000) {
      const page = await lire<{ id: string; apprenant_id: string }>(sb.from("emails").select("id, apprenant_id").in("apprenant_id", l).eq("type", "sent").ilike("subject", "%identifiant%").order("id", { ascending: true }).range(de, de + 999));
      page.forEach(m => avecMail.add(m.apprenant_id));
      if (page.length < 1000) break;
    }
  }

  // Journal des essais automatiques (60 jours).
  const depuis = new Date(now.getTime() - 60 * 86400000).toISOString();
  const journal = await lire<{ created_at: string; details: string | null }>(sb.from("alertes_systeme").select("created_at, details").eq("type", "auto_credentials").gte("created_at", depuis).order("created_at", { ascending: false }).limit(500));
  const essais = new Map<string, EssaiCompte>();
  for (const j of journal) {
    let lignes: any[] = [];
    try { lignes = JSON.parse(j.details ?? "[]"); } catch { continue; }
    for (const r of Array.isArray(lignes) ? lignes : []) {
      if (r?.id && !essais.has(r.id)) essais.set(r.id, { date: j.created_at, succes: r.success === true, ignore: r.ignore === true, erreur: r.error ?? null });
    }
  }

  // Doublons : autres fiches actives avec la même adresse, ou les mêmes nom + prénom + date de naissance.
  const autres: DossierAnomalie[] = [];
  const emails = [...new Set(dossiers.map(d => (d.email ?? "").trim()).filter(Boolean))];
  for (const l of lots(emails, 20)) {
    const filtre = l.map(e => `email.ilike."${e.replace(/["\\]/g, "").replace(/[%_]/g, m => `\\${m}`)}"`).join(",");
    autres.push(...await lire<DossierAnomalie>(sb.from("apprenants").select(CHAMPS).or(filtre).is("deleted_at", null).limit(1000)));
  }
  const noms = [...new Set(dossiers.filter(d => d.nom && d.date_naissance).map(d => d.date_naissance as string))];
  for (const l of lots(noms, 100)) autres.push(...await lire<DossierAnomalie>(sb.from("apprenants").select(CHAMPS).in("date_naissance", l).is("deleted_at", null).limit(1000)));

  const nomsTel = [...new Set(dossiers.filter(d => numero(d.telephone)).map(d => (d.nom ?? "").trim()).filter(Boolean))];
  for (const l of lots(nomsTel, 20)) {
    const filtre = l.map(n => `nom.ilike."${n.replace(/["\\]/g, "").replace(/[%_]/g, m => `\\${m}`)}"`).join(",");
    autres.push(...await lire<DossierAnomalie>(sb.from("apprenants").select(CHAMPS).or(filtre).not("telephone", "is", null).is("deleted_at", null).limit(1000)));
  }

  const { aujourdhui, heureParis } = maintenantParisAnomalies(now);
  return dossiers.map(d => {
    const membres = parRacine.get(racine(d)) ?? [d];
    const idsMembres = new Set(membres.map(m => m.id));
    const vus = new Set<string>();
    const doublons: ContexteAnomalies["doublons"] = [];
    for (const a of autres) {
      if (idsMembres.has(a.id) || vus.has(a.id) || (a.statut ?? "").toLowerCase() === "fournisseur") continue;
      const memeEmail = !!d.email && norm(a.email) === norm(d.email);
      const memeIdentite = !!d.date_naissance && a.date_naissance === d.date_naissance && norm(a.nom) === norm(d.nom) && norm(a.prenom) === norm(d.prenom) && !!norm(d.nom);
      const memeTel = memePersonneProbable(d, a);
      if (memeEmail || memeIdentite || memeTel) { vus.add(a.id); doublons.push({ id: a.id, nom: a.nom, prenom: a.prenom, motif: memeEmail ? "email" : memeIdentite ? "identite" : "telephone" }); }
    }
    const p = periodeAcces(d);
    const doublonsInscription = membres.filter(m => m.id !== d.id && norm(m.formation_choisie) === norm(d.formation_choisie) && !!p.debut && periodeAcces(m).debut === p.debut && periodeAcces(m).fin === p.fin).length;
    return {
      dossier: d,
      anomalies: detecterAnomalies(d, {
        aujourdhui, heureParis, sessions,
        inscriptions: liens.filter(l => l.apprenant_id === d.id && l.sessions).map(l => l.sessions as SessionRattachement),
        compteDansGroupe: membres.some(m => !!m.auth_user_id),
        mailIdentifiants: membres.some(m => avecMail.has(m.id)),
        dernierEssai: essais.get(d.id) ?? null,
        doublons, doublonsInscription,
      }),
    };
  });
}
