// @vitest-environment node
/** Données fictives : réserve de connexion, niveaux de quota, ordre de récupération. */
import { describe, it, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {} } }));
import {
  assurerReserveConnexion, libererReserveConnexion, placeDisponible, preparerPlaceConnexion, reservePresente,
  CLE_RESERVE_CONNEXION, CLE_SONDE_STOCKAGE, PLACE_SESSION,
} from "@/lib/reserveConnexion";
import { evaluerQuota, passageSurveillance, MARGE_ATTENTION, MARGE_CRITIQUE, SEUIL_SONDE } from "@/lib/surveillanceQuotaStockage";
import { reessayerConnexionStockagePlein } from "@/lib/recuperationConnexionStockagePlein";

class Stockage {
  d = new Map<string, string>();
  constructor(public capacite = Number.POSITIVE_INFINITY) {}
  get length() { return this.d.size; }
  key(i: number) { return [...this.d.keys()][i] ?? null; }
  getItem(k: string) { return this.d.get(k) ?? null; }
  taille() { let t = 0; for (const [k, v] of this.d) t += k.length + v.length; return t; }
  setItem(k: string, v: string) {
    const avant = this.d.has(k) ? k.length + this.d.get(k)!.length : 0;
    if (this.taille() - avant + k.length + v.length > this.capacite) { const e = new Error("quota"); e.name = "QuotaExceededError"; throw e; }
    this.d.set(k, v);
  }
  removeItem(k: string) { this.d.delete(k); }
  /** Remplit jusqu'à ne laisser que `marge` caractères. */
  remplir(marge: number) { this.capacite = Number.POSITIVE_INFINITY; this.d.set("donnees_eleve_fictives", "d".repeat(SEUIL_SONDE + 1000)); this.capacite = this.taille() + marge; }
}
const quota = () => { const e = new Error("quota"); e.name = "QuotaExceededError"; return e; };
const actions = (s: Partial<Parameters<typeof passageSurveillance>[1]> = {}) => ({
  compacter: vi.fn(async () => ({ supprimes: 0 })), fileSaturee: () => false, repersister: vi.fn(), signaler: vi.fn(), ...s,
});

describe("réserve de connexion", () => {
  it("se crée quand la place existe et se libère sans toucher aux autres clés", () => {
    const s = new Stockage();
    s.setItem("autosave_pending_x_projet", "brouillon"); s.setItem("answer_save_item_v2:a", "{}");
    expect(assurerReserveConnexion(s)).toBe("creee");
    expect(assurerReserveConnexion(s)).toBe("presente");
    expect(reservePresente(s)).toBe(true);
    expect(libererReserveConnexion(s)).toBe(true);
    expect(libererReserveConnexion(s)).toBe(false);
    expect([...s.d.keys()].sort()).toEqual(["answer_save_item_v2:a", "autosave_pending_x_projet"]);
  });
  it("taille réduite ou abandon quand la place manque, sans erreur ni autre écriture", () => {
    const s = new Stockage(); s.remplir(10_000);
    expect(assurerReserveConnexion(s)).toBe("creee");
    expect(s.getItem(CLE_RESERVE_CONNEXION)!.length).toBe(8192);
    const plein = new Stockage(); plein.remplir(100);
    expect(assurerReserveConnexion(plein)).toBe("impossible");
    expect(plein.length).toBe(1);
  });
  it("la sonde ne laisse aucune trace, même en échec", () => {
    const s = new Stockage(); s.remplir(5000);
    expect(placeDisponible(4000, s)).toBe(true);
    expect(placeDisponible(6000, s)).toBe(false);
    expect(s.getItem(CLE_SONDE_STOCKAGE)).toBeNull();
    expect(s.length).toBe(1);
  });
  it("au démarrage sans session : stockage plein → la réserve rend la place d'une connexion", () => {
    const s = new Stockage();
    assurerReserveConnexion(s);
    s.remplir(100);
    expect(placeDisponible(PLACE_SESSION, s)).toBe(false);
    expect(preparerPlaceConnexion(s)).toBe("reserve_liberee");
    expect(() => s.setItem("sb-fictif-auth-token", "j".repeat(6000))).not.toThrow();
    expect(s.getItem("donnees_eleve_fictives")!.length).toBe(SEUIL_SONDE + 1000);
  });
  it("au démarrage : session présente → réserve gardée ; sans réserve et plein → signalé saturé, rien retiré", () => {
    const s = new Stockage(); assurerReserveConnexion(s); s.setItem("sb-fictif-auth-token", "j"); s.remplir(100);
    expect(preparerPlaceConnexion(s)).toBe("connecte");
    expect(reservePresente(s)).toBe(true);
    const sans = new Stockage(); sans.remplir(100);
    expect(preparerPlaceConnexion(sans)).toBe("sature");
    expect(sans.length).toBe(1);
    expect(preparerPlaceConnexion(new Stockage())).toBe("place_suffisante");
  });
});

describe("niveaux de quota et passage de surveillance", () => {
  it("peu de données : normal sans sonde ; marge réduite : attention puis critique", () => {
    const petit = new Stockage(1000); petit.setItem("a", "b");
    expect(evaluerQuota(petit).niveau).toBe("normal");
    const s = new Stockage();
    s.remplir(MARGE_ATTENTION + 1000); expect(evaluerQuota(s).niveau).toBe("normal");
    s.remplir(MARGE_ATTENTION - 1000); expect(evaluerQuota(s).niveau).toBe("attention");
    s.remplir(MARGE_CRITIQUE - 1000); expect(evaluerQuota(s).niveau).toBe("critique");
    const e = evaluerQuota(s);
    expect(e.principales[0]).toMatchObject({ famille: "donnees_eleve_fictives" });
    expect(JSON.stringify(e)).not.toContain("ddd");
  });
  it("critique : compactage lancé, centre prévenu, aucune clé retirée par la surveillance", async () => {
    const s = new Stockage(); s.remplir(1000);
    const a = actions();
    const e = await passageSurveillance(s, a);
    expect(e.niveau).toBe("critique");
    expect(a.compacter).toHaveBeenCalledTimes(1);
    expect(a.signaler).toHaveBeenCalledTimes(1);
    expect([...s.d.keys()]).toEqual(["donnees_eleve_fictives"]);
  });
  it("réponses en attente non écrites et rien à compacter : la réserve leur est cédée", async () => {
    const s = new Stockage(); assurerReserveConnexion(s); s.setItem("sb-fictif-auth-token", "j"); s.remplir(100);
    let saturee = true;
    const a = actions({ fileSaturee: () => saturee, repersister: vi.fn(() => { saturee = false; }) });
    await passageSurveillance(s, a);
    expect(reservePresente(s)).toBe(false);
    expect(a.repersister).toHaveBeenCalledTimes(1);
    expect(s.getItem("donnees_eleve_fictives")).not.toBeNull();
  });
  it("place revenue et élève connecté : la réserve est recréée ; déconnecté : non", async () => {
    const s = new Stockage(); s.setItem("sb-fictif-auth-token", "j");
    expect((await passageSurveillance(s, actions())).reserve).toBe(true);
    const anonyme = new Stockage();
    expect((await passageSurveillance(anonyme, actions())).reserve).toBe(false);
  });
});

describe("ordre de récupération à la connexion", () => {
  it("la réserve suffit : aucune lecture serveur, aucune copie retirée", async () => {
    const liberer = vi.fn();
    const connecter = vi.fn(async () => {});
    const r = await reessayerConnexionStockagePlein({ email: "f@exemple.invalid", password: "x", connecter, liberer: liberer as never, libererReserve: () => true });
    expect(r).toMatchObject({ connecte: true, moyen: "reserve" });
    expect(liberer).not.toHaveBeenCalled();
  });
  it("réserve insuffisante : copies prouvées ensuite ; rien de prouvé : pas de nouvel essai", async () => {
    let essais = 0;
    const connecter = vi.fn(async () => { essais += 1; if (essais === 1) throw quota(); });
    const liberer = vi.fn(async () => ({ identifie: true, compactage: { examines: 1, supprimes: 1, caracteresLiberes: 9, conserves: {}, reste: false } }));
    expect(await reessayerConnexionStockagePlein({ email: "f", password: "x", connecter, liberer, libererReserve: () => true })).toMatchObject({ connecte: true, moyen: "copies_prouvees" });
    const rien = vi.fn(async () => ({ identifie: true, compactage: { examines: 1, supprimes: 0, caracteresLiberes: 0, conserves: {}, reste: false } }));
    const jamais = vi.fn(async () => {});
    expect(await reessayerConnexionStockagePlein({ email: "f", password: "x", connecter: jamais, liberer: rien, libererReserve: () => false })).toMatchObject({ connecte: false });
    expect(jamais).not.toHaveBeenCalled();
  });
  it("mauvais mot de passe après libération de la réserve : arrêt, aucune copie examinée", async () => {
    const liberer = vi.fn();
    const r = await reessayerConnexionStockagePlein({ email: "f", password: "x", connecter: async () => { throw new Error("Invalid login credentials"); }, liberer: liberer as never, libererReserve: () => true });
    expect(r.connecte).toBe(false);
    expect(liberer).not.toHaveBeenCalled();
  });
});
