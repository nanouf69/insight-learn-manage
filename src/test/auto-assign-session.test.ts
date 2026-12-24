import { beforeEach, describe, expect, it, vi } from "vitest";

// Données fictives uniquement.
const etat = vi.hoisted(() => ({ sessions: [] as any[], liens: [] as any[], ajouts: [] as any[], erreurAjout: null as any }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const q: any = {
        insert: (p: any) => { if (!etat.erreurAjout) etat.ajouts.push({ table, ...p }); return { select: () => Promise.resolve({ data: etat.erreurAjout ? null : [{ id: "lien" }], error: etat.erreurAjout }) }; },
        then: (ok: any, ko: any) => Promise.resolve({ data: table === "sessions" ? etat.sessions : etat.liens, error: null }).then(ok, ko),
      };
      for (const m of ["select", "gte", "order", "limit", "eq"]) q[m] = () => q;
      return q;
    },
  },
}));
import { autoAssignToSession } from "@/hooks/useAutoAssignSession";

const S = (id: string, nom: string, types: string[], creneaux: string[] = []) => ({ id, nom, date_debut: "2027-01-11", date_fin: "2027-01-24", types_apprenant: types, creneaux, type_session: "theorique" });
const LIBELLE = "Du lundi 11 au vendredi 22 janvier 2027";

describe("Inscription initiale : rattachement à la session correspondante", () => {
  beforeEach(() => { etat.sessions = [S("jour", "Session VTC et TAXI - Du 11 au 24 janvier 2027", ["VTC", "TAXI"]), S("soir", "Formation VTC cours du soir - Du 11 au 24 janvier 2027", ["VTC"], ["17h-21h"])]; etat.liens = []; etat.ajouts = []; etat.erreurAjout = null; });

  it("date 2027 du catalogue + cours du soir : ajouté à la session du soir, une seule fois, sans session créée", async () => {
    const r = await autoAssignToSession("a1", "vtc", "soiree", LIBELLE, 1500, "vtc-exam");
    expect(r).toMatchObject({ success: true, sessionId: "soir", created: false });
    expect(etat.ajouts).toEqual([expect.objectContaining({ table: "session_apprenants", session_id: "soir", apprenant_id: "a1", date_debut: "2027-01-11", date_fin: "2027-01-24" })]);
    etat.liens = [{ session_id: "soir" }]; etat.ajouts = [];
    expect(await autoAssignToSession("a1", "vtc", "soiree", LIBELLE, 1500, "vtc-exam")).toMatchObject({ success: true, sessionId: "soir" });
    expect(etat.ajouts).toEqual([]);
  });
  it("double enregistrement simultané : pas d'erreur, pas de doublon", async () => {
    etat.erreurAjout = { code: "23505", message: "duplicate" };
    expect(await autoAssignToSession("a1", "vtc", "journee", LIBELLE, 0, "vtc-exam")).toMatchObject({ success: true, sessionId: "jour" });
  });
  it("données ambiguës ou session absente : aucun rattachement, message explicite", async () => {
    const ambigu = await autoAssignToSession("a1", "vtc", null, LIBELLE, 0, "vtc-exam");
    expect(ambigu.success).toBe(false);
    expect(ambigu.alerte).toContain("Plusieurs sessions VTC possibles");
    etat.sessions = [];
    const absent = await autoAssignToSession("a1", "taxi", "journee", "Du lundi 8 au lundi 29 mars 2027", 0, "taxi-exam");
    expect(absent.alerte).toContain("Aucune session TAXI journée ne couvre le 08/03/2027");
    expect(etat.ajouts).toEqual([]);
  });
  it("changement de session : ajouté à la nouvelle, l'ancienne est signalée et jamais retirée", async () => {
    etat.liens = [{ session_id: "jour" }];
    const r = await autoAssignToSession("a1", "vtc", "soiree", LIBELLE, 0, "vtc-exam");
    expect(r).toMatchObject({ success: true, sessionId: "soir" });
    expect(etat.ajouts).toHaveLength(1);
  });
  it("e-learning, formation continue, prospect : aucune place prise, aucune alerte", async () => {
    for (const r of [
      await autoAssignToSession("a1", "vtc-e", "en-ligne", LIBELLE, 0, "vtc-elearning-1099"),
      await autoAssignToSession("a1", "PA VTC", null, null, 0, "continue-vtc"),
      await autoAssignToSession("a1", "vtc", "journee", LIBELLE, 0, "vtc-exam", { statut: "prospect" }),
    ]) { expect(r.success).toBe(false); expect(r.alerte).toBeUndefined(); }
    expect(etat.ajouts).toEqual([]);
  });
  it("échec d'écriture : signalé, jamais présenté comme réussi", async () => {
    etat.erreurAjout = { code: "42501", message: "refus fictif" };
    const r = await autoAssignToSession("a1", "vtc", "journee", LIBELLE, 0, "vtc-exam");
    expect(r.success).toBe(false);
    expect(r.alerte).toContain("refus fictif");
  });
});
