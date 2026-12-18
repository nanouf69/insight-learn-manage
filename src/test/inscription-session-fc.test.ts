import { beforeEach, describe, expect, it, vi } from "vitest";

// Données fictives uniquement.
const etat = vi.hoisted(() => ({ sessions: [] as any[], liens: [] as any[], ajouts: [] as any[], erreurAjout: null as any, erreurLecture: null as any }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const q: any = {
        insert: (p: any) => { if (!etat.erreurAjout) etat.ajouts.push(p); return Promise.resolve({ error: etat.erreurAjout }); },
        then: (ok: any, ko: any) => Promise.resolve(etat.erreurLecture ? { data: null, error: etat.erreurLecture } : { data: table === "sessions" ? etat.sessions : etat.liens, error: null }).then(ok, ko),
      };
      for (const m of ["select", "ilike", "limit", "eq"]) q[m] = () => q;
      return q;
    },
  },
}));
import { filiereFC, inscrireDansSessionFC, messageInscriptionFC, sessionsFCPourDates } from "@/lib/inscriptionSessionFC";

const s = (id: string, nom: string) => ({ id, nom, date_debut: "2026-12-23", date_fin: "2026-12-24" });
const sessions = [
  s("dec-vtc", "Formation Continue VTC - 23 et 24 décembre 2026"), s("dec-taxi", "Formation Continue TAXI - 23 et 24 décembre 2026"),
  s("nov-vtc", "Formation Continue VTC - 17 et 18 novembre 2026"), s("autre", "VTC Journée décembre"),
];
const demande = { apprenantId: "ap1", formation: "continue-vtc", dates: "23 et 24 décembre 2026", modeFinancement: "personnel", montant: 200 };

describe("Formation continue : dates renseignées → session concernée", () => {
  beforeEach(() => { etat.sessions = sessions; etat.liens = []; etat.ajouts = []; etat.erreurAjout = null; etat.erreurLecture = null; });

  it("reconnaît la filière et la session par ses dates exactes, sans confondre VTC et TAXI", () => {
    expect([filiereFC("continue-vtc"), filiereFC("continue-taxi + vtc"), filiereFC("vtc"), filiereFC(null)]).toEqual(["vtc", "taxi", null, null]);
    expect(sessionsFCPourDates(sessions, "vtc", "23 et 24 décembre 2026").map(x => x.id)).toEqual(["dec-vtc"]);
    expect(sessionsFCPourDates(sessions, "taxi", "23 et 24 DECEMBRE 2026").map(x => x.id)).toEqual(["dec-taxi"]);
    expect(sessionsFCPourDates(sessions, "vtc", "3 et 24 décembre 2026")).toEqual([]);
  });

  it("ajoute l'apprenant à la session avec ses dates, une seule fois", async () => {
    const r = await inscrireDansSessionFC(demande);
    expect(r).toMatchObject({ etat: "inscrit", session: { id: "dec-vtc" }, autresSessions: [] });
    expect(etat.ajouts).toEqual([{ session_id: "dec-vtc", apprenant_id: "ap1", date_debut: "2026-12-23", date_fin: "2026-12-24", mode_financement: "personnel", montant_total: 200 }]);
    expect(messageInscriptionFC(r)).toEqual({ type: "success", texte: "Ajouté à la session « Formation Continue VTC - 23 et 24 décembre 2026 »." });
    etat.liens = [{ session_id: "dec-vtc" }];
    const encore = await inscrireDansSessionFC(demande);
    expect(encore.etat).toBe("deja_inscrit");
    expect(etat.ajouts).toHaveLength(1);
    expect(messageInscriptionFC(encore)).toBeNull();
  });

  it("ne fait rien hors formation continue ou sans date choisie", async () => {
    expect((await inscrireDansSessionFC({ ...demande, formation: "vtc" })).etat).toBe("sans_objet");
    expect((await inscrireDansSessionFC({ ...demande, dates: "pas_encore_choisi" })).etat).toBe("sans_objet");
    expect((await inscrireDansSessionFC({ ...demande, dates: "" })).etat).toBe("sans_objet");
    expect(etat.ajouts).toEqual([]);
  });

  it("changement de dates : ajoute à la nouvelle session sans retirer l'ancienne, et le signale", async () => {
    etat.liens = [{ session_id: "nov-vtc" }];
    const r = await inscrireDansSessionFC(demande);
    expect(r).toMatchObject({ etat: "inscrit", autresSessions: ["Formation Continue VTC - 17 et 18 novembre 2026"] });
    expect(messageInscriptionFC(r)).toMatchObject({ type: "warning" });
  });

  it("session absente, en double, complète ou lecture impossible : aucun ajout silencieux, message clair", async () => {
    expect(await inscrireDansSessionFC({ ...demande, dates: "28 et 29 octobre 2026" })).toMatchObject({ etat: "session_introuvable" });
    etat.sessions = [...sessions, s("dec-vtc-2", "Formation Continue VTC - 23 et 24 décembre 2026")];
    expect((await inscrireDansSessionFC(demande)).etat).toBe("plusieurs_sessions");
    etat.sessions = sessions; etat.erreurAjout = { message: "Session complète" };
    const plein = await inscrireDansSessionFC(demande);
    expect(messageInscriptionFC(plein)).toEqual({ type: "error", texte: "Dates enregistrées, mais l'ajout à la session a échoué : Session complète" });
    etat.erreurAjout = { code: "23505", message: "duplicate" };
    expect((await inscrireDansSessionFC(demande)).etat).toBe("deja_inscrit");
    etat.erreurAjout = null; etat.erreurLecture = { message: "lecture refusée" };
    expect((await inscrireDansSessionFC(demande)).etat).toBe("erreur");
    expect(etat.ajouts).toEqual([]);
  });
});
