import { describe, it, expect } from "vitest";
import { progressionExamensBlancs } from "@/lib/examensBlancsProgression";

// 6 examens VTC fictifs : matières A (45 min) et B (15 min) => 360 min au total.
const ex = (type: string, suffix = "") => Array.from({ length: 6 }, (_, i) => ({ id: `EB${i + 1}${suffix}`, type, numero: i + 1, matieres: [{ id: "t3p", duree: 45 }, { id: "anglais", duree: 15 }] }));
const r = (quiz_id: string, matiere_id: string, completed_at: string | null = "2026-11-01T10:00:00Z") => ({ quiz_type: "examen_blanc", quiz_id, matiere_id, completed_at });

describe("jalon examens blancs = matières remises pondérées par durée", () => {
  it("EB partiel : une matière remise compte sa durée, l'autre 0", () => {
    expect(progressionExamensBlancs(ex("VTC"), "VTC", [r("EB2", "t3p")]).progress).toBeCloseTo(45 / 360 * 100, 6);
  });
  it("EB complet + publication en attente / échec : remis compte, sans dépendre de la note", () => {
    const p = progressionExamensBlancs(ex("VTC"), "VTC", [r("EB1", "t3p"), r("EB1", "anglais"), r("EB2", "t3p"), r("EB2", "anglais")]);
    expect(p.minutesRemises).toBe(120);
  });
  it("répétition / reprise : plusieurs tentatives de la même matière comptent une fois ; non remise (sans date) = 0", () => {
    const p = progressionExamensBlancs(ex("VTC"), "VTC", [r("EB3", "t3p"), r("EB3", "t3p__2"), r("EB3", "t3p"), r("EB3", "anglais", null)]);
    expect(p.minutesRemises).toBe(45);
  });
  it("6/6 remis plafonné à 99,9 : seul le statut serveur 6/6 donne 100 %", () => {
    const tout = ex("VTC").flatMap((e) => [r(e.id, "t3p"), r(e.id, "anglais")]);
    expect(progressionExamensBlancs(ex("VTC"), "VTC", tout).progress).toBe(99.9);
  });
  it("TAXI isolé du VTC, tentative v2 terminée compte l'examen, import historique et test exclus", () => {
    const e = ex("TAXI", "-TAXI");
    const p = progressionExamensBlancs(e, "TAXI", [r("EB1", "t3p")], [
      { exam_id: "EB2-TAXI", etat: "terminee" }, { exam_id: "EB3-TAXI", etat: "terminee", origine: "import-historique" },
      { exam_id: "EB4-TAXI", etat: "terminee", is_test: true }, { exam_id: "EB5-TAXI", etat: "en_cours" }]);
    expect(p.minutesRemises).toBe(60);
  });
  it("gel : seules les remises antérieures à l'instant du gel comptent", () => {
    const p = progressionExamensBlancs(ex("VTC"), "VTC", [r("EB1", "t3p", "2026-11-29T10:00:00Z"), r("EB2", "t3p", "2026-12-02T10:00:00Z")], [], "2026-12-01T00:07:00.000Z");
    expect(p.minutesRemises).toBe(45);
  });
});
