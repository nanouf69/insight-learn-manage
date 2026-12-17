// @vitest-environment node
/**
 * Données entièrement fictives. Vérifie que seules les copies locales prouvées
 * une à une par le serveur sont retirées, et que tout le reste est conservé.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

/** Stockage fictif avec quota (en caractères), comme un navigateur plein. */
class StockageQuota {
  private donnees = new Map<string, string>();
  constructor(public capacite = Number.POSITIVE_INFINITY) {}
  get length() { return this.donnees.size; }
  key(i: number) { return [...this.donnees.keys()][i] ?? null; }
  getItem(k: string) { return this.donnees.has(k) ? this.donnees.get(k)! : null; }
  taille() { let t = 0; for (const [k, v] of this.donnees) t += k.length + v.length; return t; }
  setItem(k: string, v: string) {
    const avant = this.donnees.has(k) ? k.length + this.donnees.get(k)!.length : 0;
    if (this.taille() - avant + k.length + v.length > this.capacite) {
      const e = new Error("quota dépassé"); e.name = "QuotaExceededError"; throw e;
    }
    this.donnees.set(k, v);
  }
  removeItem(k: string) { this.donnees.delete(k); }
  clear() { throw new Error("vidage global interdit"); }
  cles() { return [...this.donnees.keys()]; }
  vider() { this.donnees.clear(); }
}
const stockage = new StockageQuota();
(globalThis as any).localStorage = stockage;

import {
  compacterCopiesConfirmees, lecteurServeurRest, PREFIXE_ACCUSE, PREFIXE_ELEMENT,
  type EvenementServeur, type LecteurServeur, type LigneServeur,
} from "@/lib/compactageReponsesLocales";
import { libererStockagePourConnexion } from "@/lib/recuperationConnexionStockagePlein";
import {
  enqueueAnswerSave, getPendingAnswerSaves, setAnswerSaveAuthToken, setAnswerSaveOwnership,
  contexteCompactageReponses, compactageToujoursValide, isAnswerStorageSaturated, repersisterFileApresLiberation,
} from "@/lib/answerPersistence";

const ELEVE = "aaaaaaaa-0000-4000-8000-000000000001";
const COMPTE = "bbbbbbbb-0000-4000-8000-000000000001";
const AUTRE_COMPTE = "bbbbbbbb-0000-4000-8000-000000000002";
const EXO = "module_7_exo_1";
const ev = (n: number) => `cccccccc-0000-4000-8000-${String(n).padStart(12, "0")}`;

const element = (id: string, surcharge: Record<string, any> = {}, charge: Record<string, any> = {}) => ({
  id, queued_at: `2026-12-01T10:00:${id.slice(-2).padStart(2, "0")}.000Z`, attempts: 0, owner_user_id: COMPTE,
  payload: {
    apprenant_id: ELEVE, user_id: COMPTE, exercice_id: EXO, exercice_type: "quiz", base_seq: 1,
    reponses: { "1-1": ["A"] }, events: [{ event_id: ev(1), question_id: "1-1", valeur: ["A"], tentative: 1 }],
    ...charge,
  },
  ...surcharge,
});
const poser = (el: any, accuse = true) => {
  stockage.setItem(PREFIXE_ELEMENT + el.id, JSON.stringify(el));
  if (accuse) stockage.setItem(PREFIXE_ACCUSE + el.id, "1");
};
const ligne = (s: Partial<LigneServeur> = {}): LigneServeur => ({
  apprenant_id: ELEVE, user_id: COMPTE, exercice_id: EXO, reponses: { "1-1": ["A"] }, write_seq: 5, tentative: 1, completed: false, score: null, ...s,
});
const evenement = (n: number, s: Partial<EvenementServeur> = {}): EvenementServeur => ({
  event_id: ev(n), apprenant_id: ELEVE, exercice_id: EXO, question_id: "1-1", valeur: ["A"], tentative: 1, ...s,
});
const lecteur = (lignes: LigneServeur[], evenements: EvenementServeur[]): LecteurServeur & { appels: number } => {
  const l = {
    appels: 0,
    lignes: async (a: string, ids: string[]) => { l.appels += 1; return lignes.filter((x) => x.apprenant_id === a && ids.includes(x.exercice_id)); },
    evenements: async (a: string, ids: string[]) => { l.appels += 1; return evenements.filter((x) => x.apprenant_id === a && ids.includes(x.event_id)); },
  };
  return l;
};
const compacter = (lec: LecteurServeur, s: Record<string, any> = {}) =>
  compacterCopiesConfirmees({ stockage, userId: COMPTE, apprenantIds: new Set([ELEVE]), lecteur: lec, ...s });
const present = (id: string) => stockage.getItem(PREFIXE_ELEMENT + id) !== null;

beforeEach(() => { stockage.vider(); stockage.capacite = Number.POSITIVE_INFINITY; });

describe("compactage sûr des copies locales de réponses", () => {
  it("stockage plein : retire la copie prouvée, libère la place, garde l'accusé et les autres clés", async () => {
    poser(element("op-01"));
    stockage.setItem("sb-session-autre", "x".repeat(50));
    stockage.setItem("answer_write_seq_v1", "{}");
    stockage.capacite = stockage.taille() + 10;
    expect(() => stockage.setItem("sb-auth-token", "y".repeat(200))).toThrow(/quota/);
    const r = await compacter(lecteur([ligne()], [evenement(1)]));
    expect(r).toMatchObject({ examines: 1, supprimes: 1, conserves: {} });
    expect(r.caracteresLiberes).toBeGreaterThan(200);
    expect(present("op-01")).toBe(false);
    expect(stockage.getItem(PREFIXE_ACCUSE + "op-01")).toBe("1");
    expect(stockage.getItem("sb-session-autre")).toBe("x".repeat(50));
    expect(stockage.getItem("answer_write_seq_v1")).toBe("{}");
    expect(() => stockage.setItem("sb-auth-token", "y".repeat(200))).not.toThrow();
  });

  it("accusé obsolète ou ambigu : sans preuve serveur, rien n'est retiré", async () => {
    poser(element("op-01"));
    const cas: Array<[string, LecteurServeur]> = [
      ["absent_serveur", lecteur([], [evenement(1)])],
      ["version", lecteur([ligne({ write_seq: 0 })], [evenement(1)])],
      ["identite", lecteur([ligne({ user_id: AUTRE_COMPTE })], [evenement(1)])],
      ["evenement_non_confirme", lecteur([ligne()], [])],
      ["evenement_non_confirme", lecteur([ligne()], [evenement(1, { tentative: 2 })])],
      ["evenement_non_confirme", lecteur([ligne()], [evenement(1, { question_id: "1-2" })])],
      ["evenement_non_confirme", lecteur([ligne()], [evenement(1, { valeur: ["B"] })])],
    ];
    for (const [motif, lec] of cas) {
      const r = await compacter(lec);
      expect(r.supprimes).toBe(0);
      expect(r.conserves).toEqual({ [motif]: 1 });
      expect(present("op-01")).toBe(true);
    }
  });

  it("copie sans accusé (en attente), bloquée, en conflit ou d'un autre compte : jamais retirée", async () => {
    poser(element("op-01"), false);
    poser(element("op-02", { blocked: true }, { exercice_id: "exo_b" }));
    poser(element("op-03", { superseded_by: { operation_id: "x", write_seq: 2, at: "" } }, { exercice_id: "exo_c" }));
    poser(element("op-04", { owner_user_id: AUTRE_COMPTE }, { exercice_id: "exo_d" }));
    poser(element("op-05", { owner_user_id: undefined }, { exercice_id: "exo_e" }));
    poser(element("op-06", {}, { apprenant_id: "aaaaaaaa-0000-4000-8000-000000000009", exercice_id: "exo_f" }));
    poser(element("op-07")); // même exercice qu'un envoi encore en attente (op-01)
    stockage.setItem(PREFIXE_ELEMENT + "op-08", "{illisible"); stockage.setItem(PREFIXE_ACCUSE + "op-08", "1");
    const tout = ["exo_b", "exo_c", "exo_d", "exo_e", "exo_f", EXO].map((e) => ligne({ exercice_id: e }));
    const lec = lecteur(tout, [evenement(1)]);
    const r = await compacter(lec);
    expect(r.supprimes).toBe(0);
    expect(r.conserves).toEqual({ conflit: 2, autre_compte: 2, autre_dossier: 1, exercice_en_cours: 1, illisible: 1 });
    expect(lec.appels).toBe(0);
    for (const id of ["op-01", "op-02", "op-03", "op-04", "op-05", "op-06", "op-07", "op-08"]) expect(present(id)).toBe(true);
  });

  it("réponse modifiée : l'ancienne valeur n'est retirée que prouvée par son propre événement du journal", async () => {
    // Le serveur porte maintenant B. Ancienne copie A sans événement : aucune preuve, conservée.
    poser(element("op-01", {}, { events: [] }));
    let r = await compacter(lecteur([ligne({ reponses: { "1-1": ["B"] } })], []));
    expect(r.conserves).toEqual({ contenu_different: 1 });
    expect(present("op-01")).toBe(true);
    // Ancienne copie A avec son événement relu dans le journal + copie B égale à la ligne : prouvées toutes deux.
    poser(element("op-02"));
    poser(element("op-03", {}, { reponses: { "1-1": ["B"] }, events: [{ event_id: ev(2), question_id: "1-1", valeur: ["B"], tentative: 1 }] }));
    r = await compacter(lecteur([ligne({ reponses: { "1-1": ["B"] } })], [evenement(1), evenement(2, { valeur: ["B"] })]));
    expect(r.supprimes).toBe(2);
    expect(present("op-01")).toBe(true);
    expect(present("op-02")).toBe(false);
    expect(present("op-03")).toBe(false);
  });

  it("réponse modifiée localement et pas encore envoyée : la nouvelle version et les anciennes copies du même exercice restent", async () => {
    poser(element("op-01"));
    poser(element("op-02", {}, { reponses: { "1-1": ["C"] }, events: [{ event_id: ev(3), question_id: "1-1", valeur: ["C"], tentative: 1 }] }), false);
    const r = await compacter(lecteur([ligne()], [evenement(1)]));
    expect(r.supprimes).toBe(0);
    expect(present("op-01")).toBe(true);
    expect(JSON.parse(stockage.getItem(PREFIXE_ELEMENT + "op-02")!).payload.reponses).toEqual({ "1-1": ["C"] });
  });

  it("clôture : la copie d'un envoi final reste tant que le serveur ne porte pas la même clôture et la même note", async () => {
    poser(element("op-01", {}, { completed: true, score: 80 }));
    let r = await compacter(lecteur([ligne({ completed: false })], [evenement(1)]));
    expect(r.conserves).toEqual({ cloture_non_confirmee: 1 });
    r = await compacter(lecteur([ligne({ completed: true, score: 60 })], [evenement(1)]));
    expect(r.conserves).toEqual({ cloture_non_confirmee: 1 });
    r = await compacter(lecteur([ligne({ completed: true, score: "80" })], [evenement(1)]));
    expect(r.supprimes).toBe(1);
  });

  it("échec serveur ou réseau : aucune suppression, même pour les copies déjà lues", async () => {
    poser(element("op-01"));
    poser(element("op-02", {}, { exercice_id: "exo_b" }));
    const enPanne: LecteurServeur = { lignes: async () => [ligne(), ligne({ exercice_id: "exo_b" })], evenements: async () => { throw new Error("réseau"); } };
    const r = await compacter(enPanne);
    expect(r).toMatchObject({ supprimes: 0, interrompu: "lecture_serveur" });
    expect(present("op-01") && present("op-02")).toBe(true);
    const refus = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })) as any;
    const r2 = await compacter(lecteurServeurRest({ baseUrl: "https://exemple.invalid", apikey: "k", jeton: "j", fetchImpl: refus }));
    expect(r2).toMatchObject({ supprimes: 0, interrompu: "lecture_serveur" });
    expect(present("op-01") && present("op-02")).toBe(true);
  });

  it("plusieurs onglets : copie réécrite, remise en file ou compte changé pendant la vérification = conservée", async () => {
    poser(element("op-01"));
    const lec = lecteur([ligne()], [evenement(1)]);
    // Un autre onglet réécrit la copie pendant la lecture serveur.
    const reecrit: LecteurServeur = { ...lec, evenements: async (a, ids) => { stockage.setItem(PREFIXE_ELEMENT + "op-01", JSON.stringify(element("op-01", { attempts: 3 }))); return lec.evenements(a, ids); } };
    expect((await compacter(reecrit)).conserves).toEqual({ modifie_depuis: 1 });
    // Un nouvel envoi du même exercice apparaît entre la vérification et la suppression.
    let actif = false;
    const remis: LecteurServeur = { ...lec, evenements: async (a, ids) => { actif = true; return lec.evenements(a, ids); } };
    expect((await compacter(remis, { exerciceActif: () => actif })).conserves).toEqual({ modifie_depuis: 1 });
    // Le compte change (tablette partagée) : arrêt immédiat.
    expect(await compacter(lec, { toujoursValide: () => false })).toMatchObject({ supprimes: 0, interrompu: "contexte_change" });
    expect(present("op-01")).toBe(true);
  });

  it("file historique illisible : arrêt sans rien retirer", async () => {
    poser(element("op-01"));
    stockage.setItem("answer_save_queue_v1", "{pas une liste");
    const lec = lecteur([ligne()], [evenement(1)]);
    expect(await compacter(lec)).toMatchObject({ supprimes: 0, interrompu: "file_illisible" });
    expect(lec.appels).toBe(0);
    expect(present("op-01")).toBe(true);
  });

  it("passage borné : le reste est signalé pour un passage suivant", async () => {
    for (let i = 1; i <= 5; i += 1) poser(element(`op-0${i}`));
    const r = await compacter(lecteur([ligne()], [evenement(1)]), { maxElements: 2 });
    expect(r).toMatchObject({ supprimes: 2, reste: true });
    expect(stockage.cles().filter((k) => k.startsWith(PREFIXE_ELEMENT))).toHaveLength(3);
  });
});

describe("récupération de la connexion quand le stockage est plein", () => {
  const reponse = (corps: unknown, ok = true) => ({ ok, status: ok ? 200 : 400, json: async () => corps });
  it("retire les copies prouvées du compte, referme la session temporaire, ne touche à rien d'autre", async () => {
    poser(element("op-01"));
    poser(element("op-02", { owner_user_id: AUTRE_COMPTE }, { exercice_id: "exo_b" }));
    const appels: string[] = [];
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      appels.push(`${init?.method ?? "GET"} ${url.split("?")[0].replace("https://exemple.invalid", "")}`);
      if (url.includes("/auth/v1/token")) return reponse({ access_token: "jeton-temporaire", user: { id: COMPTE } });
      if (url.includes("/rest/v1/apprenants")) return reponse([{ id: ELEVE }]);
      if (url.includes("/rest/v1/reponses_apprenants_journal")) return reponse([evenement(1)]);
      if (url.includes("/rest/v1/reponses_apprenants")) return reponse([ligne()]);
      return reponse({});
    }) as any;
    const r = await libererStockagePourConnexion({ email: "fictif@exemple.invalid", password: "x", stockage, baseUrl: "https://exemple.invalid", apikey: "k", fetchImpl: f });
    expect(r.identifie).toBe(true);
    expect(r.compactage).toMatchObject({ supprimes: 1, conserves: { autre_compte: 1 } });
    expect(present("op-01")).toBe(false);
    expect(present("op-02")).toBe(true);
    expect(appels[0]).toBe("POST /auth/v1/token");
    expect(appels[appels.length - 1]).toBe("POST /auth/v1/logout");
    expect(appels.filter((a) => !a.startsWith("GET") && !a.includes("/auth/v1/"))).toEqual([]);
    expect(JSON.stringify(stockage.cles())).not.toContain("jeton-temporaire");
  });
  it("identifiants refusés ou lecture impossible : rien n'est retiré", async () => {
    poser(element("op-01"));
    const refuse = vi.fn(async () => reponse({}, false)) as any;
    expect(await libererStockagePourConnexion({ email: "a", password: "b", stockage, baseUrl: "https://exemple.invalid", apikey: "k", fetchImpl: refuse }))
      .toEqual({ identifie: false, compactage: null });
    const panne = vi.fn(async (url: string) => url.includes("/auth/v1/token") ? reponse({ access_token: "j", user: { id: COMPTE } }) : url.includes("/auth/v1/logout") ? reponse({}) : reponse({}, false)) as any;
    const r = await libererStockagePourConnexion({ email: "a", password: "b", stockage, baseUrl: "https://exemple.invalid", apikey: "k", fetchImpl: panne });
    expect(r.compactage?.supprimes ?? 0).toBe(0);
    expect(present("op-01")).toBe(true);
  });
});

describe("avec la vraie file de réponses (compte fictif)", () => {
  const jeton = `x.${Buffer.from(JSON.stringify({ sub: COMPTE })).toString("base64")}.y`;
  const charge = (reponses: Record<string, unknown>, n: number) => ({
    apprenant_id: ELEVE, user_id: COMPTE, module_id: 7, exercice_id: EXO, exercice_type: "quiz", reponses,
    events: Object.entries(reponses).map(([question_id, valeur]) => ({ event_id: ev(n), question_id, valeur, tentative: 1 })),
  });
  const contexte = () => {
    const c = contexteCompactageReponses()!;
    return { estActif: c.estActif, exerciceActif: c.exerciceActif, toujoursValide: () => compactageToujoursValide(c.userId, c.apprenantId) };
  };
  beforeEach(() => {
    vi.useFakeTimers();
    setAnswerSaveAuthToken(jeton, COMPTE);
    setAnswerSaveOwnership({ apprenantId: ELEVE });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); setAnswerSaveOwnership({ apprenantId: null }); });
  const avancer = async (ms = 0) => { await vi.advanceTimersByTimeAsync(ms); await Promise.resolve(); };
  const serveurOk = () => vi.fn(async (_u: string, init: RequestInit) => {
    const corps = JSON.parse(String(init.body));
    return { ok: true, json: async () => ({ success: true, confirmed: true, write_seq: 4, accepted_event_ids: corps.events.map((e: any) => e.event_id) }), text: async () => "" };
  });

  it("reprise hors ligne : la réponse en attente survit au compactage, puis sa copie est retirée une fois prouvée", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("hors ligne"); }));
    enqueueAnswerSave(charge({ "1-1": ["A"] }, 1));
    await avancer();
    expect(getPendingAnswerSaves()).toBe(1);
    const lec = lecteur([ligne()], [evenement(1)]);
    // Même si le serveur portait déjà la même valeur, un envoi non confirmé n'est jamais retiré.
    expect((await compacter(lec, contexte())).supprimes).toBe(0);
    expect(getPendingAnswerSaves()).toBe(1);
    // Retour du réseau : envoi confirmé, puis preuve serveur, puis retrait de la copie.
    vi.stubGlobal("fetch", serveurOk());
    await avancer(120_000);
    expect(getPendingAnswerSaves()).toBe(0);
    expect(stockage.cles().filter((k) => k.startsWith(PREFIXE_ELEMENT))).toHaveLength(1);
    const r = await compacter(lec, contexte());
    expect(r.supprimes).toBe(1);
    expect(stockage.cles().filter((k) => k.startsWith(PREFIXE_ELEMENT))).toHaveLength(0);
    expect(getPendingAnswerSaves()).toBe(0);
  });

  it("quota atteint pendant le travail : la file passe en mémoire, le compactage libère, la file redevient durable", async () => {
    vi.stubGlobal("fetch", serveurOk());
    enqueueAnswerSave(charge({ "1-1": ["A"] }, 1));
    await avancer(1000);
    expect(getPendingAnswerSaves()).toBe(0);
    // Ancienne copie déjà confirmée d'un autre exercice (comme après des semaines d'usage).
    poser(element("op-90", {}, { exercice_id: "exo_z", events: [], reponses: { "9-1": ["D"], "9-2": "x".repeat(600) } }));
    // Plus aucune place : la nouvelle réponse (autre exercice) ne peut pas être écrite.
    stockage.capacite = stockage.taille();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("hors ligne"); }));
    enqueueAnswerSave({ ...charge({ "2-1": ["B"] }, 2), exercice_id: "module_7_exo_2" });
    await avancer();
    expect(isAnswerStorageSaturated()).toBe(true);
    expect(getPendingAnswerSaves()).toBe(1);
    const r = await compacter(lecteur([ligne(), ligne({ exercice_id: "exo_z", reponses: { "9-1": ["D"], "9-2": "x".repeat(600) } })], [evenement(1)]), contexte());
    expect(r.supprimes).toBe(2);
    repersisterFileApresLiberation();
    expect(isAnswerStorageSaturated()).toBe(false);
    expect(getPendingAnswerSaves()).toBe(1);
    const durables = stockage.cles().filter((k) => k.startsWith(PREFIXE_ELEMENT)).map((k) => JSON.parse(stockage.getItem(k)!).payload.exercice_id);
    expect(durables).toEqual(["module_7_exo_2"]);
  });

  it("aperçu ou session sans dossier : aucun contexte de compactage", () => {
    setAnswerSaveOwnership({ apprenantId: ELEVE, previewReadOnly: true });
    expect(contexteCompactageReponses()).toBeNull();
    setAnswerSaveOwnership({ apprenantId: null });
    expect(contexteCompactageReponses()).toBeNull();
  });
});
