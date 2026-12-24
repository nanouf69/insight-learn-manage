import { describe, it, expect, vi, beforeEach } from "vitest";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

import {
  CATALOGUE_FORMATIONS, ajouterInscription, basculerVersFormation, blocVide, blocsEnDouble, donneesInscription,
  erreurBloc, estFormationPassee, libelleFormation, messageErreurInscription, periodeLisible,
} from "@/lib/inscriptionsMultiples";

beforeEach(() => rpc.mockReset());

describe("formations multiples — règles communes", () => {
  it("le catalogue couvre TAXI, VTC, passerelles et formations continues, sans clé en double", () => {
    const cles = CATALOGUE_FORMATIONS.flatMap((g) => g.formations.map((f) => f.value));
    expect(new Set(cles).size).toBe(cles.length);
    for (const c of ["vtc", "taxi", "taxi-elearning", "passerelle-taxi", "passerelle-vtc-elearning", "continue-vtc", "continue-taxi"]) expect(cles).toContain(c);
  });

  it("formation continue VTC : type vtc, 200 €, session et dates transmises telles quelles", () => {
    const b = { ...blocVide(), formation: "continue-vtc", sessionId: "s1", dateDebut: "2027-01-12", dateFin: "2027-01-13", montant: "200" };
    expect(donneesInscription(b)).toMatchObject({
      formation_choisie: "continue-vtc", type_apprenant: "vtc", statut: "inscrit", session_id: "s1",
      date_debut_formation: "2027-01-12", date_fin_formation: "2027-01-13", montant_ttc: "200",
      date_debut_cours_en_ligne: null, date_fin_cours_en_ligne: null,
    });
  });

  it("aucune date d'accès ni montant inventés quand ils ne sont pas saisis", () => {
    const d = donneesInscription({ ...blocVide(), formation: "location-vehicule" });
    expect(d.type_apprenant).toBeNull();
    expect(d.montant_ttc).toBeNull();
    expect(d.date_debut_cours_en_ligne).toBeNull();
    expect(d).not.toHaveProperty("modules_autorises");
  });

  it("refuse une saisie incomplète ou incohérente avant tout envoi", () => {
    expect(erreurBloc(blocVide())).toBe("Choisissez une formation.");
    expect(erreurBloc({ ...blocVide(), formation: "vtc", dateDebut: "2027-02-01", dateFin: "2027-01-01" })).toMatch(/précède/);
    expect(erreurBloc({ ...blocVide(), formation: "vtc", heures: "-3" })).toBe("Durée invalide.");
    expect(erreurBloc({ ...blocVide(), formation: "vtc", dateDebut: "2027-01-01", dateFin: "2027-02-01" })).toBeNull();
  });

  it("même formation et même session deux fois dans la saisie = doublon ; autre session = permis", () => {
    const a = { ...blocVide(), formation: "continue-vtc", sessionId: "s1" };
    expect(blocsEnDouble([a, { ...blocVide(), formation: "continue-vtc", sessionId: "s1" }])).toBe(true);
    expect(blocsEnDouble([a, { ...blocVide(), formation: "continue-vtc", sessionId: "s2" }])).toBe(false);
    expect(blocsEnDouble([a, { ...blocVide(), formation: "continue-taxi", sessionId: "s1" }])).toBe(false);
  });

  it("chaque ligne garde sa clé d'opération : un nouvel essai envoie la même clé", async () => {
    const b = { ...blocVide(), formation: "taxi" };
    rpc.mockResolvedValueOnce({ data: null, error: { code: "57014", message: "timeout" } });
    await expect(ajouterInscription("src", b)).rejects.toThrow(/non confirmé/);
    rpc.mockResolvedValueOnce({ data: { etat: "deja_cree", apprenant_id: "n1" }, error: null });
    await expect(ajouterInscription("src", b)).resolves.toMatchObject({ etat: "deja_cree", apprenant_id: "n1" });
    expect(rpc.mock.calls[0][1].p_operation_id).toBe(rpc.mock.calls[1][1].p_operation_id);
    expect(rpc.mock.calls[0][0]).toBe("ajouter_inscription_formation");
    expect(blocVide().operationId).not.toBe(b.operationId);
  });

  it("une réponse sans dossier n'est jamais un succès", async () => {
    rpc.mockResolvedValueOnce({ data: {}, error: null });
    await expect(ajouterInscription("src", { ...blocVide(), formation: "taxi" })).rejects.toThrow(/incomplète/);
  });

  it("les refus du serveur sont affichés tels quels, les autres erreurs restent prudentes", async () => {
    expect(messageErreurInscription({ code: "P0631", message: "Déjà inscrite." })).toBe("Déjà inscrite.");
    expect(messageErreurInscription({ code: "42501", message: "x" })).toBe("Action réservée aux administrateurs.");
    rpc.mockResolvedValueOnce({ data: null, error: { code: "P0633", message: "Un examen blanc est en cours." } });
    await expect(basculerVersFormation("d2")).rejects.toThrow("Un examen blanc est en cours.");
  });

  it("formation passée seulement quand toutes ses dates de fin connues sont dépassées", () => {
    expect(estFormationPassee({ date_fin: "2026-12-01", acces_fin: "2026-12-31" }, "2026-12-24")).toBe(false);
    expect(estFormationPassee({ date_fin: "2026-12-01", acces_fin: null }, "2026-12-24")).toBe(true);
    expect(estFormationPassee({ date_fin: null, acces_fin: null }, "2026-12-24")).toBe(false);
    expect(estFormationPassee({ date_fin_formation: "2026-12-24" }, "2026-12-24")).toBe(false);
  });

  it("libellés lisibles", () => {
    expect(libelleFormation("continue-vtc")).toBe("Formation continue VTC");
    expect(libelleFormation("vtc + taxi")).toBe("Formation VTC + Formation TAXI");
    expect(libelleFormation(null)).toBe("Formation non précisée");
    expect(periodeLisible("2027-01-12", "2027-01-13")).toBe("du 12/01/2027 au 13/01/2027");
    expect(periodeLisible(null, null)).toBe("Dates non renseignées");
  });
});
