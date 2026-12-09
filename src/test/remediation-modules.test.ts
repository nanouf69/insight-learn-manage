import { describe, expect, it } from "vitest";
import { construireRemediation, type LigneReponseModule } from "@/lib/remediationModules";

const exo = (m: number, e: number, b: number, t: number, date: string, tentative = 1): LigneReponseModule =>
  ({ exercice_id: `module_${m}_exo_${e}`, status: "submitted", submitted_at: date, tentative, bonnes_reponses: b, total_questions: t });

describe("historique de remédiation par module", () => {
  it("échec → questions refaites → nouveau résultat", () => {
    const r = construireRemediation({
      historique: [exo(8, 1, 3, 10, "2026-12-01T10:00:00Z", 1)],
      reponses: [
        exo(8, 1, 9, 10, "2026-12-03T10:00:00Z", 2),
        { exercice_id: "module_8_revision_exo_1", status: "in_progress", reponses: { "1-1": ["A"], "1-2": [], "1-3": ["B"] }, reponses_meta: { "1-1": { at: "2026-12-02T09:00:00Z" } } },
      ],
      nomModule: (id) => `M${id}`,
    });
    expect(r).toHaveLength(1);
    expect(r[0].nom).toBe("M8");
    expect(r[0].echecs[0].echec).toMatchObject({ bonnes: 3, total: 10, pourcent: 30, date: "2026-12-01T10:00:00Z" });
    expect(r[0].echecs[0].refaites).toEqual({ nbReponses: 2, date: "2026-12-02T09:00:00.000Z" });
    expect(r[0].echecs[0].nouveau).toMatchObject({ bonnes: 9, total: 10, reussi: true });
    expect(r[0].alerte).toBe(false);
  });

  it("80 % exactement n'est pas un échec ; total inconnu ou quiz non validé jamais compté", () => {
    const r = construireRemediation({ reponses: [
      exo(2, 1, 4, 5, "2026-12-01T10:00:00Z"),
      { ...exo(2, 2, 0, 0, "2026-12-01T10:00:00Z"), bonnes_reponses: null, total_questions: null },
      { ...exo(2, 3, 1, 5, "2026-12-01T10:00:00Z"), status: "in_progress", submitted_at: null },
    ] });
    expect(r).toEqual([]);
  });

  it("2 échecs sur le même module = alerte, levée par un contact postérieur, relancée par un nouvel échec", () => {
    const reponses = [exo(5, 1, 1, 5, "2026-12-01T10:00:00Z"), exo(5, 2, 2, 5, "2026-12-02T10:00:00Z"), exo(6, 1, 1, 5, "2026-12-02T10:00:00Z")];
    const sans = construireRemediation({ reponses });
    expect(sans.find((m) => m.moduleId === 5)!.alerte).toBe(true);
    expect(sans.find((m) => m.moduleId === 6)!.alerte).toBe(false);
    const contact = { id: "c1", module_id: 5, type_contact: "appel", contact_le: "2026-12-03T08:00:00Z" };
    const avec = construireRemediation({ reponses, contacts: [contact] });
    expect(avec[0].alerte).toBe(false);
    expect(avec[0].contacts).toHaveLength(1);
    const relance = construireRemediation({ reponses: [...reponses, exo(5, 3, 0, 5, "2026-12-04T10:00:00Z")], contacts: [contact] });
    expect(relance[0].alerte).toBe(true);
    expect(relance[0].contacts).toHaveLength(1);
  });

  it("une reprise antérieure à l'échec n'est pas présentée comme refaite après lui", () => {
    const r = construireRemediation({ reponses: [
      exo(7, 1, 1, 5, "2026-12-05T10:00:00Z"),
      { exercice_id: "module_7_revision_exo_1", reponses: { a: ["A"] }, updated_at: "2026-12-01T10:00:00Z" },
    ] });
    expect(r[0].echecs[0].refaites).toBeNull();
    expect(r[0].echecs[0].nouveau).toBeNull();
  });
});
