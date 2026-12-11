import { describe, expect, it } from "vitest";
import { construireRemediation, texteReprise, type LigneReponseModule } from "@/lib/remediationModules";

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

  it("alerte par EXERCICE : 2 échecs sur des exercices différents du même module ne déclenchent rien", () => {
    const r = construireRemediation({ reponses: [exo(5, 1, 1, 5, "2026-12-01T10:00:00Z"), exo(5, 2, 2, 5, "2026-12-02T10:00:00Z")] });
    expect(r[0].echecs).toHaveLength(2);
    expect(r[0].alerte).toBe(false);
    expect(r[0].exercices.map((x) => x.nbEchecs)).toEqual([1, 1]);
  });

  it("2 échecs sur le même exercice (quiz puis reprise restant sous 80 %) = alerte, levée par « Vu, traité », relancée par un nouvel échec", () => {
    const reponses = [exo(5, 1, 6, 20, "2026-12-01T10:00:00Z")];
    const reprise = { id: "r1", exercice_id: "module_5_exo_1", type: "reprise", tentative: 1, corrigees: 5, fausses: 14, bonnes: 11, total: 20, created_at: "2026-12-02T10:00:00Z" };
    const sans = construireRemediation({ reponses, evenements: [reprise] });
    expect(sans[0].exercices[0]).toMatchObject({ nbEchecs: 2, alerte: true, dernierEchecRef: "reprise:r1" });
    expect(sans[0].echecs[0].repriseNotee).toMatchObject({ corrigees: 5, fausses: 14, bonnes: 11, total: 20, reussi: false });
    expect(texteReprise(sans[0].echecs[0].repriseNotee!)).toBe("5/14 questions corrigées — résultat après reprise 11/20 (55 %)");
    const message = { id: "m1", exercice_id: "module_5_exo_1", type: "message_auto", echec_ref: "reprise:r1", bonnes: 11, total: 20, created_at: "2026-12-02T10:00:01Z" };
    const vu = { id: "v1", exercice_id: "module_5_exo_1", type: "vu_traite", echec_ref: "reprise:r1", auteur_nom: "Formateur Fictif", created_at: "2026-12-03T08:00:00Z" };
    const traite = construireRemediation({ reponses, evenements: [reprise, message, vu] });
    expect(traite[0].alerte).toBe(false);
    expect(traite[0].exercices[0].messages).toHaveLength(1);
    expect(traite[0].exercices[0].traitements[0].auteur_nom).toBe("Formateur Fictif");
    const reprise2 = { ...reprise, id: "r2", corrigees: 6, bonnes: 12, created_at: "2026-12-04T10:00:00Z" };
    expect(construireRemediation({ reponses, evenements: [reprise, message, vu, reprise2] })[0].exercices[0]).toMatchObject({ nbEchecs: 3, alerte: true });
  });

  it("reprise réussie : 12/14 corrigées = nouveau résultat, pas un 2e échec ; un contact reste facultatif mais lève aussi l'alerte", () => {
    const reponses = [exo(5, 1, 6, 20, "2026-12-01T10:00:00Z")];
    const ok = construireRemediation({ reponses, evenements: [{ id: "r1", exercice_id: "module_5_exo_1", type: "reprise", tentative: 1, corrigees: 12, fausses: 14, bonnes: 18, total: 20, created_at: "2026-12-02T10:00:00Z" }] });
    expect(ok[0].exercices[0]).toMatchObject({ nbEchecs: 1, alerte: false });
    expect(texteReprise(ok[0].echecs[0].repriseNotee!)).toBe("12/14 questions corrigées — résultat après reprise 18/20 (90 %)");
    const deux = [exo(5, 1, 1, 5, "2026-12-01T10:00:00Z", 1)];
    const hist = [{ ...exo(5, 1, 2, 5, "2026-11-20T10:00:00Z", 0) }];
    expect(construireRemediation({ reponses: deux, historique: hist })[0].alerte).toBe(true);
    const contact = { id: "c1", module_id: 5, type_contact: "appel", contact_le: "2026-12-03T08:00:00Z" };
    const avec = construireRemediation({ reponses: deux, historique: hist, contacts: [contact] });
    expect(avec[0].alerte).toBe(false);
    expect(avec[0].contacts).toHaveLength(1);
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
