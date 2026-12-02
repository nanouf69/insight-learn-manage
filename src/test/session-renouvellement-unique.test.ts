import { describe, it, expect, vi, beforeEach } from "vitest";

type Res = { data: { session: any }; error: any };
let session: any;
let refreshImpl: () => Promise<Res>;
const refresh = vi.fn(() => refreshImpl());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {
  getSession: async () => ({ data: { session } }),
  refreshSession: () => refresh(),
} } }));

const jwt = (sub: string, n: string) => `e30.${btoa(JSON.stringify({ sub }))}.${n}`;
const expire = () => Math.floor(Date.now() / 1000);
const frais = () => Math.floor(Date.now() / 1000) + 3600;
const sess = (sub: string, n: string, exp: number, rt = `rt-${sub}`) => ({ refresh_token: rt, access_token: jwt(sub, n), expires_at: exp, user: { id: sub } });
function controle() { let resolve!: (v: Res) => void, reject!: (e: any) => void;
  const p = new Promise<Res>((a, b) => { resolve = a; reject = b; }); return { p, resolve, reject }; }

let mod: typeof import("@/lib/sessionExpiree");
beforeEach(async () => {
  vi.useFakeTimers(); vi.resetModules(); refresh.mockClear();
  session = sess("A", "ancien", expire());
  mod = await import("@/lib/sessionExpiree");
});
const avance = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const appel = async () => { const p = mod.assurerSessionFraiche(); await avance(mod.RENOUVELLEMENT_DELAI_MS + 1); const r = await p; await avance(1); return r; };

describe("assurerSessionFraiche", () => {
  it("attente bornée, plusieurs appelants, un seul refresh ; succès tardif servi ensuite", async () => {
    const c = controle(); refreshImpl = () => c.p;
    const a = mod.assurerSessionFraiche(), b = mod.assurerSessionFraiche();
    await avance(mod.RENOUVELLEMENT_DELAI_MS + 1);
    expect(await a).toBeNull(); expect(await b).toBeNull(); await avance(1);
    const suivant = mod.assurerSessionFraiche(); await avance(10);
    expect(refresh).toHaveBeenCalledTimes(1);
    session = sess("A", "neuf", frais());
    c.resolve({ data: { session }, error: null });
    expect(await suivant).toBe(session.access_token);
  });
  it("SDK bloqué > 45 s : aucun second appel après plusieurs délais, état « durablement bloqué » exposé", async () => {
    refreshImpl = () => new Promise(() => {});
    for (let i = 0; i < 8; i++) expect(await appel()).toBeNull();
    await avance(mod.RENOUVELLEMENT_PLAFOND_MS);
    expect(await appel()).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(mod.renouvellementDurablementBloque()).toBe(true);
  });
  it("SDK bloqué mais nouvelle session valide (autre onglet) : déblocage sans nouvel appel", async () => {
    refreshImpl = () => new Promise(() => {});
    expect(await appel()).toBeNull();
    session = sess("A", "autre-onglet", frais(), "rt-A2");
    expect(await appel()).toBe(session.access_token);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it("rejet du SDK : null, aucun rejet non géré", async () => {
    refreshImpl = () => Promise.reject(new Error("réseau"));
    expect(await appel()).toBeNull();
  });
  it("changement de compte pendant le vol : aucun jeton de l'ancien compte", async () => {
    const c = controle(); refreshImpl = () => c.p;
    const a = mod.assurerSessionFraiche(); await avance(1);
    session = sess("B", "b", frais());
    c.resolve({ data: { session: sess("A", "tardif", frais()) }, error: null });
    expect(await a).toBeNull();
    await avance(1);
    expect(await appel()).toBe(jwt("B", "b"));
  });
  it("même avec invalidation côté file, le résultat tardif est refusé", async () => {
    const c = controle(); refreshImpl = () => c.p;
    const a = mod.assurerSessionFraiche();
    mod.invaliderRenouvellementSession();
    c.resolve({ data: { session: sess("A", "x", frais()) }, error: null });
    expect(await a).toBeNull();
  });
  it("déconnexion puis reconnexion autre compte expiré : refresh propre à ce compte, l'ancien vol bloqué n'empêche rien", async () => {
    refreshImpl = () => new Promise(() => {});
    expect(await appel()).toBeNull();
    session = null; expect(await appel()).toBeNull();
    session = sess("C", "c", expire());
    const c = controle(); refreshImpl = () => c.p;
    const p = mod.assurerSessionFraiche(); await avance(1);
    session = sess("C", "c2", frais());
    c.resolve({ data: { session }, error: null });
    expect(await p).toBe(jwt("C", "c2"));
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
