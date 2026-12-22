import { describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: () => getSession() } } }));
import { exigerSessionActive, MESSAGE_SESSION_EXPIREE } from "./sessionRequise";

describe("exigerSessionActive", () => {
  it("refuse la lecture sans connexion active (jamais de zéros affichés)", async () => {
    getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    await expect(exigerSessionActive()).rejects.toThrow(MESSAGE_SESSION_EXPIREE);
  });
  it("refuse si la lecture de la connexion échoue", async () => {
    getSession.mockResolvedValueOnce({ data: { session: null }, error: new Error("x") });
    await expect(exigerSessionActive()).rejects.toThrow(MESSAGE_SESSION_EXPIREE);
  });
  it("laisse passer avec une connexion active", async () => {
    getSession.mockResolvedValueOnce({ data: { session: { access_token: "t" } }, error: null });
    await expect(exigerSessionActive()).resolves.toBeUndefined();
  });
});
