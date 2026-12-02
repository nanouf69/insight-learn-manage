import { describe, it, expect, vi } from "vitest";
const refresh = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {
  getSession: async () => ({ data: { session: { refresh_token: "r", access_token: "old", expires_at: Math.floor(Date.now()/1000) } } }),
  refreshSession: () => { refresh(); return new Promise(() => {}); },
} } }));
describe("renouvellement de session", () => {
  it("ne relance jamais un second renouvellement pendant qu'un premier bloqué est en cours", async () => {
    vi.useFakeTimers();
    const { assurerSessionFraiche, RENOUVELLEMENT_DELAI_MS } = await import("@/lib/sessionExpiree");
    const p1 = assurerSessionFraiche(); await vi.advanceTimersByTimeAsync(RENOUVELLEMENT_DELAI_MS + 10);
    expect(await p1).toBeNull();
    const p2 = assurerSessionFraiche(); await vi.advanceTimersByTimeAsync(RENOUVELLEMENT_DELAI_MS + 10);
    expect(await p2).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
