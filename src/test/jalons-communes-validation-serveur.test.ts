import { describe, expect, it } from "vitest";
import { assemblerCalculJalons } from "@/lib/jalonsCalculCore";

function calcul(preuve: boolean | null | undefined, live = true, status = "completed", gelId?: string) {
  return assemblerCalculJalons({
    key: "ta-e", filiere: "ta", parcours: [7], parcoursInitial: [7],
    modulesAttribues: [7], editorRows: [], examens: [{ type: "TA", numero: 1, matieres: [{ questions: [{ id: 1 }] }] }], gelId,
    initialDe: () => ({ cours: [], exercices: [{ id: 7021, titre: "ZUPC", questions: [{ id: 1, enonce: "Question" }] }] } as any),
    pratiqueDetails: [], emargements: [], heuresValidees: [],
    completions: [{ module_id: 7, status, progress: 100, completed_at: "2026-11-13T11:55:58Z", preuve_serveur: preuve } as any],
    jeuxTermines: ["quiz_m7_58_communes_metropole_v1"], preuvesHistoriquesLive: live,
  });
}

describe("communes : même validation serveur que le compteur de modules", () => {
  it("module 7 confirmé complet : jalon 100 %, sans fabriquer une réalisation ZUPC", () => {
    const r = calcul(true);
    expect(r.resultat.lignes.find(l => l.moduleId === 7)?.progression).toBe(100);
    expect(r.completions.find(l => l.module_id === 7)?.status).toBe("completed");
    expect(r.activites[0].termines).not.toContain("quiz_m7_communes_zupc_v1");
  });
  it.each([false, null, undefined])("preuve %s : aucune validation inventée", preuve => {
    expect(calcul(preuve).resultat.lignes.find(l => l.moduleId === 7)?.progression).toBeLessThan(100);
  });
  it("ne valide pas un module encore en cours", () => {
    expect(calcul(true, true, "in_progress").completions.find(l => l.module_id === 7)?.status).toBe("in_progress");
  });
  it("conserve strictement le calcul figé antérieur", () => {
    expect(calcul(true, false).resultat.lignes.find(l => l.moduleId === 7)?.progression).toBeLessThan(100);
    expect(calcul(true, true, "completed", "gel-fictif").resultat.lignes.find(l => l.moduleId === 7)?.progression).toBeLessThan(100);
  });
});