/**
 * Compactage SÛR des copies locales de réponses déjà enregistrées.
 *
 * Chaque envoi de réponse laisse dans le navigateur un enregistrement
 * `answer_save_item_v2:<id>` qui n'était jamais retiré : à la longue le stockage
 * du navigateur se remplit et la connexion ne peut plus être enregistrée.
 *
 * Seul cas de suppression (un enregistrement à la fois, jamais de vidage global) :
 *  1. l'enregistrement porte un accusé local (il n'est plus dans la file) ;
 *  2. il appartient au compte connecté et à son dossier ;
 *  3. il n'est ni bloqué, ni refusé, ni en conflit, et aucun envoi du même
 *     exercice n'est encore en attente ;
 *  4. une LECTURE serveur faite maintenant, sous ce compte, prouve une à une ses
 *     réponses : ligne du même dossier/exercice, numéro d'écriture au moins égal
 *     à celui que la copie connaissait, et pour chaque question soit la même
 *     valeur dans la ligne, soit son propre événement (identifiant, question,
 *     tentative, valeur) relu dans le journal serveur ; tous ses événements
 *     doivent être dans le journal ;
 *  5. juste avant la suppression, la copie locale est relue : identique octet
 *     pour octet à celle vérifiée, accusé toujours présent, même compte.
 * L'accusé local seul ne prouve rien (il sert aussi aux remplacements locaux).
 * Toute lecture impossible, ambiguë ou en erreur = rien n'est supprimé.
 * Les accusés (quelques caractères) sont conservés : un autre onglet qui
 * réécrirait la copie ne peut pas la remettre en file.
 */
export const PREFIXE_ELEMENT = "answer_save_item_v2:";
export const PREFIXE_ACCUSE = "answer_save_ack_v2:";
export const CLE_FILE_HISTORIQUE = "answer_save_queue_v1";

export interface StockageCompactable {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  removeItem(key: string): void;
}

export interface LigneServeur {
  apprenant_id: string;
  user_id: string | null;
  exercice_id: string;
  reponses: unknown;
  write_seq: number | string | null;
  tentative: number | null;
  completed: boolean | null;
  score: number | string | null;
}

export interface EvenementServeur {
  event_id: string;
  apprenant_id: string;
  exercice_id: string;
  question_id: string;
  valeur: unknown;
  tentative: number | null;
}

export interface LecteurServeur {
  lignes(apprenantId: string, exerciceIds: string[]): Promise<LigneServeur[]>;
  evenements(apprenantId: string, eventIds: string[]): Promise<EvenementServeur[]>;
}

export type MotifConservation =
  | "illisible" | "en_file" | "autre_compte" | "autre_dossier" | "conflit"
  | "exercice_en_cours" | "non_verifiable" | "absent_serveur" | "identite"
  | "version" | "evenement_non_confirme" | "contenu_different" | "cloture_non_confirmee"
  | "modifie_depuis" | "erreur_suppression";

export interface ResultatCompactage {
  /** Copies locales portant un accusé, examinées pendant ce passage. */
  examines: number;
  supprimes: number;
  caracteresLiberes: number;
  conserves: Partial<Record<MotifConservation, number>>;
  /** Passage arrêté avant la fin (lecture serveur impossible, compte changé…). */
  interrompu?: "lecture_serveur" | "contexte_change" | "file_illisible";
  /** D'autres copies restent à examiner au prochain passage. */
  reste: boolean;
}

export interface ContexteCompactage {
  stockage: StockageCompactable;
  /** Compte authentifié pour lequel la lecture serveur est faite. */
  userId: string;
  /** Dossiers apprenant rattachés à ce compte. */
  apprenantIds: ReadonlySet<string>;
  lecteur: LecteurServeur;
  /** Élément encore suivi en mémoire (file de secours, envoi en cours). */
  estActif?: (id: string) => boolean;
  /** Un envoi du même dossier/exercice est encore suivi en mémoire. */
  exerciceActif?: (apprenantId: string, exerciceId: string) => boolean;
  /** Même compte, même dossier, en ligne : revérifié avant chaque suppression. */
  toujoursValide?: () => boolean;
  maxElements?: number;
}

const estObjet = (v: unknown): v is Record<string, any> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const trier = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(trier);
  if (estObjet(v)) return Object.keys(v).sort().reduce<Record<string, unknown>>((r, k) => { r[k] = trier(v[k]); return r; }, {});
  return v;
};
/** Égalité stricte de contenu (ordre des clés indifférent, ordre des listes conservé). */
export const valeursIdentiques = (a: unknown, b: unknown): boolean =>
  a !== undefined && b !== undefined && JSON.stringify(trier(a)) === JSON.stringify(trier(b));

const cleExercice = (apprenantId: string, exerciceId: string) => `${apprenantId}\u0001${exerciceId}`;
const lots = <T,>(liste: T[], taille: number): T[][] => {
  const r: T[][] = [];
  for (let i = 0; i < liste.length; i += taille) r.push(liste.slice(i, i + taille));
  return r;
};

interface Candidat {
  cle: string;
  id: string;
  brut: string;
  apprenantId: string;
  exerciceId: string;
  reponses: Record<string, unknown>;
  evenements: Array<{ event_id: string; question_id: string; valeur: unknown; tentative?: number }>;
  baseSeq: number;
  seqConfirme: number;
  completed: boolean;
  score: unknown;
  queuedAt: string;
}

const elementValide = (v: unknown): v is Record<string, any> =>
  estObjet(v) && typeof v.id === "string" && typeof v.queued_at === "string" && estObjet(v.payload) &&
  typeof v.payload.apprenant_id === "string" && typeof v.payload.exercice_id === "string";

export async function compacterCopiesConfirmees(ctx: ContexteCompactage): Promise<ResultatCompactage> {
  const { stockage, userId, apprenantIds, lecteur } = ctx;
  const max = ctx.maxElements ?? 200;
  const resultat: ResultatCompactage = { examines: 0, supprimes: 0, caracteresLiberes: 0, conserves: {}, reste: false };
  const garder = (motif: MotifConservation) => { resultat.conserves[motif] = (resultat.conserves[motif] ?? 0) + 1; };
  if (!userId || apprenantIds.size === 0) return resultat;

  // 1. Inventaire local, sans rien modifier.
  const exercicesEnFile = new Set<string>();
  const avecAccuse: Array<{ cle: string; id: string; brut: string }> = [];
  try {
    const historique = stockage.getItem(CLE_FILE_HISTORIQUE);
    if (historique) {
      const liste = JSON.parse(historique);
      if (!Array.isArray(liste)) throw new Error("file illisible");
      for (const el of liste) {
        if (!elementValide(el)) throw new Error("file illisible");
        if (!stockage.getItem(PREFIXE_ACCUSE + el.id)) exercicesEnFile.add(cleExercice(el.payload.apprenant_id, el.payload.exercice_id));
      }
    }
    for (let i = 0; i < stockage.length; i += 1) {
      const cle = stockage.key(i);
      if (!cle?.startsWith(PREFIXE_ELEMENT)) continue;
      const brut = stockage.getItem(cle);
      if (brut === null) continue;
      const id = cle.slice(PREFIXE_ELEMENT.length);
      if (stockage.getItem(PREFIXE_ACCUSE + id)) { avecAccuse.push({ cle, id, brut }); continue; }
      // Encore en file : jamais candidat, et son exercice est gelé.
      try {
        const el = JSON.parse(brut);
        if (elementValide(el)) exercicesEnFile.add(cleExercice(el.payload.apprenant_id, el.payload.exercice_id));
      } catch { /* illisible et en file : laissé tel quel */ }
    }
  } catch {
    resultat.interrompu = "file_illisible";
    return resultat;
  }

  const candidats: Candidat[] = [];
  for (const { cle, id, brut } of avecAccuse) {
    resultat.examines += 1;
    let el: unknown;
    try { el = JSON.parse(brut); } catch { garder("illisible"); continue; }
    if (!elementValide(el) || el.id !== id) { garder("illisible"); continue; }
    if (ctx.estActif?.(id)) { garder("en_file"); continue; }
    if (typeof el.owner_user_id !== "string" || el.owner_user_id !== userId) { garder("autre_compte"); continue; }
    const p = el.payload;
    if (!apprenantIds.has(p.apprenant_id) || (p.user_id != null && p.user_id !== userId)) { garder("autre_dossier"); continue; }
    if (el.blocked || el.rejection || el.superseded_by || el.confirmees_serveur) { garder("conflit"); continue; }
    if (exercicesEnFile.has(cleExercice(p.apprenant_id, p.exercice_id)) || ctx.exerciceActif?.(p.apprenant_id, p.exercice_id)) {
      garder("exercice_en_cours"); continue;
    }
    const evenements = Array.isArray(p.events) ? p.events : [];
    if (!estObjet(p.reponses) ||
        evenements.some((e: any) => !estObjet(e) || typeof e.event_id !== "string" || !UUID.test(e.event_id) || typeof e.question_id !== "string")) {
      garder("non_verifiable"); continue;
    }
    candidats.push({
      cle, id, brut, apprenantId: p.apprenant_id, exerciceId: p.exercice_id, reponses: p.reponses,
      evenements, baseSeq: Number(p.base_seq ?? 0), seqConfirme: Number(el.confirmed_write_seq ?? 0),
      completed: p.completed === true, score: p.score, queuedAt: el.queued_at,
    });
  }
  candidats.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
  if (candidats.length > max) { resultat.reste = true; candidats.length = max; }
  if (candidats.length === 0) return resultat;

  // 2. Lecture serveur fraîche. La moindre erreur arrête tout : rien n'est supprimé.
  const lignes = new Map<string, LigneServeur>();
  const journal = new Map<string, EvenementServeur>();
  try {
    for (const apprenantId of new Set(candidats.map((c) => c.apprenantId))) {
      const duDossier = candidats.filter((c) => c.apprenantId === apprenantId);
      for (const lot of lots([...new Set(duDossier.map((c) => c.exerciceId))], 20)) {
        for (const l of await lecteur.lignes(apprenantId, lot)) {
          const k = cleExercice(l.apprenant_id, l.exercice_id);
          // Deux lignes pour un même exercice : ambigu, donc aucune preuve.
          if (lignes.has(k)) throw new Error("ligne en double");
          lignes.set(k, l);
        }
      }
      for (const lot of lots([...new Set(duDossier.flatMap((c) => c.evenements.map((e) => e.event_id.toLowerCase())))], 60)) {
        for (const e of await lecteur.evenements(apprenantId, lot)) {
          if (typeof e?.event_id === "string") journal.set(e.event_id.toLowerCase(), e);
        }
      }
    }
  } catch {
    resultat.interrompu = "lecture_serveur";
    return resultat;
  }

  // 3. Vérification individuelle puis suppression relue.
  for (const c of candidats) {
    const ligne = lignes.get(cleExercice(c.apprenantId, c.exerciceId));
    if (!ligne) { garder("absent_serveur"); continue; }
    if (ligne.apprenant_id !== c.apprenantId || ligne.exercice_id !== c.exerciceId || (ligne.user_id != null && ligne.user_id !== userId)) {
      garder("identite"); continue;
    }
    const seq = Number(ligne.write_seq);
    if (!Number.isFinite(seq) || !Number.isFinite(c.baseSeq) || !Number.isFinite(c.seqConfirme) || seq < c.baseSeq || seq < c.seqConfirme) {
      garder("version"); continue;
    }
    const evenementProuve = (e: Candidat["evenements"][number]): boolean => {
      const s = journal.get(e.event_id.toLowerCase());
      return !!s && s.apprenant_id === c.apprenantId && s.exercice_id === c.exerciceId && s.question_id === e.question_id &&
        valeursIdentiques(s.valeur, e.valeur) && (e.tentative == null || Number(s.tentative) === Number(e.tentative));
    };
    if (!c.evenements.every(evenementProuve)) { garder("evenement_non_confirme"); continue; }
    const stockees = estObjet(ligne.reponses) ? ligne.reponses : {};
    const reponseProuvee = (question: string): boolean => {
      const locale = c.reponses[question];
      if (Object.prototype.hasOwnProperty.call(stockees, question) && valeursIdentiques(stockees[question], locale)) return true;
      // Valeur remplacée depuis : prouvée seulement par son propre événement relu dans le journal.
      return c.evenements.some((e) => e.question_id === question && valeursIdentiques(e.valeur, locale));
    };
    if (!Object.keys(c.reponses).every(reponseProuvee)) { garder("contenu_different"); continue; }
    if (c.completed && (ligne.completed !== true ||
        (typeof c.score === "number" && !(ligne.score != null && Number(ligne.score) === c.score)))) {
      garder("cloture_non_confirmee"); continue;
    }

    if (ctx.toujoursValide && !ctx.toujoursValide()) { resultat.interrompu = "contexte_change"; return resultat; }
    try {
      if (stockage.getItem(c.cle) !== c.brut || !stockage.getItem(PREFIXE_ACCUSE + c.id) ||
          ctx.estActif?.(c.id) || ctx.exerciceActif?.(c.apprenantId, c.exerciceId)) {
        garder("modifie_depuis"); continue;
      }
      stockage.removeItem(c.cle);
      resultat.supprimes += 1;
      resultat.caracteresLiberes += c.cle.length + c.brut.length;
    } catch { garder("erreur_suppression"); }
  }
  return resultat;
}

/**
 * Lecteur serveur par requêtes directes, avec le jeton fourni (jamais stocké) :
 * utilisable même quand le navigateur ne peut plus enregistrer de session.
 * Toute réponse non réussie lève une erreur (donc : aucune suppression).
 */
export function lecteurServeurRest(options: {
  baseUrl: string; apikey: string; jeton: string; fetchImpl?: typeof fetch; delaiMs?: number;
}): LecteurServeur {
  const { baseUrl, apikey, jeton } = options;
  const f = options.fetchImpl ?? fetch;
  const liste = (valeurs: string[]) => `(${valeurs.map((v) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")})`;
  const lire = async <T,>(table: string, params: Record<string, string>): Promise<T[]> => {
    const controleur = typeof AbortController !== "undefined" ? new AbortController() : null;
    const minuterie = controleur ? setTimeout(() => controleur.abort(), options.delaiMs ?? 15000) : undefined;
    try {
      const res = await f(`${baseUrl}/rest/v1/${table}?${new URLSearchParams(params).toString()}`, {
        method: "GET",
        headers: { apikey, Authorization: `Bearer ${jeton}`, Accept: "application/json" },
        signal: controleur?.signal,
      });
      if (!res.ok) throw new Error(`lecture ${table} ${res.status}`);
      const corps = await res.json();
      if (!Array.isArray(corps)) throw new Error(`lecture ${table} illisible`);
      return corps as T[];
    } finally {
      if (minuterie) clearTimeout(minuterie);
    }
  };
  return {
    lignes: (apprenantId, exerciceIds) => lire<LigneServeur>("reponses_apprenants", {
      select: "apprenant_id,user_id,exercice_id,reponses,write_seq,tentative,completed,score",
      apprenant_id: `eq.${apprenantId}`,
      exercice_id: `in.${liste(exerciceIds)}`,
      order: "id",
    }),
    evenements: (apprenantId, eventIds) => eventIds.length === 0 ? Promise.resolve([]) : lire<EvenementServeur>("reponses_apprenants_journal", {
      select: "event_id,apprenant_id,exercice_id,question_id,valeur,tentative",
      apprenant_id: `eq.${apprenantId}`,
      event_id: `in.${liste(eventIds)}`,
      order: "id",
    }),
  };
}
