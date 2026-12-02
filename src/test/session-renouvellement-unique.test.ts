import { describe, it, expect, vi, beforeEach } from "vitest";

type Res = { data: { session: any }; error: any };
let session: any;
let refreshImpl: () => Promise<Res>;
const refresh = vi.fn(() => refreshImpl());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {
  getSession: async () => ({ data: { session } }),
  refreshSession: () => refresh(),
} } }));

const expire = () => Math.floor(Date.now() / 1000); // expire maintenant
const frais = () => Math.floor(Date.now() / 1000) + 3600;
function controle() { let resolve!: (v: Res) => void, reject!: (e: any) => void;
  const p = new Promise<Res>((a, b) => { resolve = a; reject = b; }); return { p, resolve, reject }; }

let mod: typeof import("@/lib/sessionExpiree");
beforeEach(async () => {
  vi.useFakeTimers(); vi.resetModules(); refresh.mockClear();
  session = { refresh_token: "r", access_token: "ancien", expires_at: expire() };
  mod = await import("@/lib/sessionExpiree");
});
const avance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("assurerSessionFraiche", () => {
  it("attente bornée à 8 s, un seul refresh SDK, puis succès tardif servi à l'appel suivant", async () => {
    const c = controle(); refreshImpl = () => c.p;
    const a = mod.assurerSessionFraiche(), b = mod.assurerSessionFraiche();
    await avance(mod.RENOUVELLEMENT_DELAI_MS + 1);
    expect(await a).toBeNull(); expect(await b).toBeNull();
    const c2 = mod.assurerSessionFraiche(); await avance(1000);
    expect(refresh).toHaveBeenCalledTimes(1);
    c.resolve({ data: { session: { access_token: "neuf" } }, error: null });
    expect(await c2).toBe("neuf");
  });
  it("SDK bloqué : jamais de blocage éternel, nouveau refresh après le plafond", async () => {
    refreshImpl = () => new Promise(() => {});
    const a = mod.assurerSessionFraiche(); await avance(mod.RENOUVELLEMENT_DELAI_MS + 1); expect(await a).toBeNull();
    await avance(mod.RENOUVELLEMENT_PLAFOND_MS);
    const b = mod.assurerSessionFraiche(); await avance(mod.RENOUVELLEMENT_DELAI_MS + 1); expect(await b).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(2);
  });
  it("rejet du SDK : null sans rejet non géré, la relecture de session partagée est utilisée", async () => {
    refreshImpl = () => Promise.reject(new Error("réseau"));
    expect(await mod.assurerSessionFraiche()).toBeNull();
    await avance(1);
    const c = controle(); refreshImpl = () => c.p;
    const p = mod.assurerSessionFraiche(); await avance(1);
    session = { ...session, access_token: "autre-onglet", expires_at: frais() };
    c.resolve({ data: { session: null }, error: { message: "refresh_token_already_used" } });
    // la relecture voit la session renouvelée par un autre onglet
    expect(await p).toBe("autre-onglet");
  });
  it("changement de compte pendant l'attente : le résultat tardif de l'ancien compte est ignoré", async () => {
    const c = controle(); refreshImpl = () => c.p;
    const a = mod.assurerSessionFraiche();
    mod.invaliderRenouvellementSession();
    c.resolve({ data: { session: { access_token: "jeton-ancien-compte" } }, error: null });
    expect(await a).toBeNull();
    session = { refresh_token: "r2", access_token: "compte-b", expires_at: frais() };
    expect(await mod.assurerSessionFraiche()).toBe("compte-b");
  });
  it("déconnexion : aucune session = null (reconnexion demandée)", async () => {
    session = null;
    expect(await mod.assurerSessionFraiche()).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });
});
