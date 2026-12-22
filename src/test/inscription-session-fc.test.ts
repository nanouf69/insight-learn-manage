import { beforeEach, describe, expect, it, vi } from "vitest";

// Données fictives uniquement.
const etat = vi.hoisted(() => ({ sessions: [] as any[], liens: [] as any[], occupants: [] as any[], ajouts: [] as any[], erreurAjout: null as any, erreurLecture: null as any, attente: false, sansRetour: false }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      let parSession = false;
      const q: any = {
        insert: (p: any) => { if (!etat.erreurAjout) etat.ajouts.push(p); return { select: () => Promise.resolve({ data: etat.erreurAjout || etat.sansRetour ? [] : [{ id: "lien", liste_attente: etat.attente }], error: etat.erreurAjout }) }; },
        eq: (c: string) => { if (c === "session_id") parSession = true; return q; },
        then: (ok: any, ko: any) => Promise.resolve(etat.erreurLecture ? { data: null, error: etat.erreurLecture } : { data: table === "sessions" ? etat.sessions : parSession ? etat.occupants : etat.liens, error: null }).then(ok, ko),
      };
      for (const m of ["select", "ilike", "limit"]) q[m] = () => q;
      return q;
    },
  },
}));
import { datesFCRetenues, filiereFC, inscrireDansSessionFC, messageInscriptionFC, PLACES_SESSION_FC, sessionsFCPourDates } from "@/lib/inscriptionSessionFC";

const s = (id: string, nom: string) => ({ id, nom, date_debut: "2026-12-23", date_fin: "2026-12-24" });
const sessions = [
  s("dec-vtc", "Formation Continue VTC - 23 et 24 décembre 2026"), s("dec-taxi", "Formation Continue TAXI - 23 et 24 décembre 2026"),
  s("nov-vtc", "Formation Continue VTC - 17 et 18 novembre 2026"), s("autre", "VTC Journée décembre"),
];
const demande = { apprenantId: "ap1", formation: "continue-vtc", dates: "23 et 24 décembre 2026", modeFinancement: "personnel", montant: 200 };

describe("Formation continue : dates renseignées → session concernée", () => {
  beforeEach(() => { etat.sessions = sessions; etat.liens = []; etat.ajouts = []; etat.erreurAjout = null; etat.erreurLecture = null; etat.occupants = []; etat.attente = false; etat.sansRetour = false; });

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

  it("hors formation continue : rien ; sans date : aucun rattachement, avertissement explicite", async () => {
    expect((await inscrireDansSessionFC({ ...demande, formation: "vtc" })).etat).toBe("sans_objet");
    for (const dates of ["pas_encore_choisi", "", null]) {
      const r = await inscrireDansSessionFC({ ...demande, dates });
      expect(r.etat).toBe("sans_date");
      expect(messageInscriptionFC(r)).toMatchObject({ type: "warning", texte: expect.stringContaining("rattaché à aucune session") });
    }
    // Déjà placé à la main dans une session de formation continue : pas d'avertissement.
    etat.liens = [{ session_id: "nov-vtc" }];
    expect((await inscrireDansSessionFC({ ...demande, dates: "" })).etat).toBe("sans_objet");
    expect(etat.ajouts).toEqual([]);
  });

  it("22/12 : champ « Dates de formation continue » resté vide, date de formation préremplie → inscrit dans la session de cette date", async () => {
    expect(datesFCRetenues("", "23 et 24 décembre 2026")).toEqual({ dates: "23 et 24 décembre 2026", source: "catalogue" });
    expect(datesFCRetenues(null, null)).toEqual({ dates: null, source: "aucune" });
    expect(datesFCRetenues("17 et 18 novembre 2026", "23 et 24 décembre 2026")).toEqual({ dates: "17 et 18 novembre 2026", source: "fc" });
    // « Pas de date choisie encore » choisi explicitement : jamais de repli sur l'autre champ.
    expect(datesFCRetenues("pas_encore_choisi", "23 et 24 décembre 2026").dates).toBeNull();
    expect(datesFCRetenues("", "manuel").dates).toBeNull();
    const r = await inscrireDansSessionFC({ ...demande, formation: "continue-taxi", dates: null, datesCatalogue: "23 et 24 décembre 2026" });
    expect(r).toMatchObject({ etat: "inscrit", session: { id: "dec-taxi" } });
    expect(etat.ajouts).toHaveLength(1);
    expect((await inscrireDansSessionFC({ ...demande, dates: "pas_encore_choisi", datesCatalogue: "23 et 24 décembre 2026" })).etat).toBe("sans_date");
    expect(etat.ajouts).toHaveLength(1);
  });

  it("prospect ou devis non accepté : aucune place prise, message explicite ; fiche issue d'un devis reconnue", async () => {
    const r = await inscrireDansSessionFC({ ...demande, statut: "prospect" });
    expect(r.etat).toBe("prospect");
    expect(messageInscriptionFC(r)).toMatchObject({ type: "warning", texte: expect.stringContaining("aucune place n'est prise") });
    expect((await inscrireDansSessionFC({ ...demande, dates: "", statut: "prospect" })).etat).toBe("sans_objet");
    expect(etat.ajouts).toEqual([]);
    expect([filiereFC("Formation continue TAXI"), filiereFC("Formation continue VTC"), filiereFC("formation-continue-vtc")]).toEqual(["taxi", "vtc", "vtc"]);
    expect((await inscrireDansSessionFC({ ...demande, statut: "inscrit" })).etat).toBe("inscrit");
  });

  it("session complète : non rattaché et à traiter ; liste d'attente ou ajout non confirmé jamais présentés comme une inscription", async () => {
    etat.occupants = Array.from({ length: PLACES_SESSION_FC }, () => ({ session_id: "dec-vtc", liste_attente: false }));
    const plein = await inscrireDansSessionFC(demande);
    expect(plein.etat).toBe("session_complete");
    expect(messageInscriptionFC(plein)).toMatchObject({ type: "error", texte: expect.stringContaining("16/16") });
    expect(etat.ajouts).toEqual([]);
    // Les personnes en liste d'attente ne prennent pas de place.
    etat.occupants = etat.occupants.map((o, i) => (i === 0 ? { ...o, liste_attente: true } : o));
    expect((await inscrireDansSessionFC(demande)).etat).toBe("inscrit");
    etat.attente = true;
    const attente = await inscrireDansSessionFC(demande);
    expect(attente.etat).toBe("liste_attente");
    expect(messageInscriptionFC(attente)).toMatchObject({ type: "warning" });
    etat.attente = false; etat.sansRetour = true;
    expect(await inscrireDansSessionFC(demande)).toMatchObject({ etat: "erreur", message: expect.stringContaining("pas été confirmée") });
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
