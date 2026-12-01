import { describe, it, expect, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/onboardingInvitation", () => ({ callOnboardingInvitation: vi.fn() }));
import { toutesReglesCochees, figerRegles, type VersionRegles } from "./bienvenueRegles";

const v: VersionRegles = { id: "v2", version: 2, created_at: "", regles: [
  { id: "a", texte: "Règle A", actif: true },
  { id: "b", texte: "Règle B", actif: false },
  { id: "c", texte: "Règle C", actif: true },
] };

describe("règles du dossier de bienvenue", () => {
  it("bloque la finalisation tant qu'une règle active n'est pas cochée", () => {
    expect(toutesReglesCochees(v, { a: true })).toBe(false);
  });
  it("ignore les règles désactivées", () => {
    expect(toutesReglesCochees(v, { a: true, c: true })).toBe(true);
  });
  it("aucune règle = rien à cocher", () => {
    expect(toutesReglesCochees(null, {})).toBe(true);
  });
  it("le récapitulatif fige version, règles actives et état coché", () => {
    const f = figerRegles(v, { a: true, c: true }, new Date("2026-12-01T10:00:00Z"))!;
    expect(f.version).toBe(2);
    expect(f.regles.map((r) => r.id)).toEqual(["a", "c"]);
    expect(f.confirme_le).toBe("2026-12-01T10:00:00.000Z");
  });
});
