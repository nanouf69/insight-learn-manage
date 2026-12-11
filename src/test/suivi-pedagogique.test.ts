import { describe, expect, it } from "vitest";
import { cleLigneSuivi, lignesNonTraitees, texteMessageSuivi, texteScoreSuivi, type LigneSuiviSemaine } from "@/lib/suiviPedagogique";

const ligne = (p: Partial<LigneSuiviSemaine>): LigneSuiviSemaine => ({ apprenant_id: "a", nom: "FICTIF", prenom: "Test", exercice_id: "module_2_exo_1", module_id: 2, ref: "tentative:2",
  tentative: 2, bonnes: 11, total: 20, corrigees: null, fausses: null, echec_le: "2026-12-10T10:00:00Z", nb_echecs: 2, message_auto_le: null, nb_questions: 0, derniere_question: null, traite_le: null, traite_par: null,
  resolu_automatiquement: false, resolu_le: null, resolution_ref: null, resolution_bonnes: null, resolution_total: null, resolution_corrigees: null, resolution_fausses: null, ...p });

describe("suivi pédagogique par exercice", () => {
  it("message à l'apprenant : module, exercice, score, rappel de refaire les fausses, question au formateur", () => {
    const t = texteMessageSuivi({ bonnes: 11, total: 20, corrigees: 5, fausses: 14 }, "Module fictif", "Exercice fictif");
    expect(t).toContain("Module fictif — Exercice fictif");
    expect(t).toContain("11/20 (55 %)");
    expect(t).toContain("sous le seuil de 80 %");
    expect(t).toContain("vous avez corrigé 5 questions sur 14");
    expect(t).toContain("refaites les questions fausses");
    expect(t).toContain("posez votre question au formateur");
    expect(texteMessageSuivi({ bonnes: 3, total: 10, corrigees: null, fausses: null }, "M", "E")).not.toContain("reprise");
  });
  it("score absent jamais présenté comme zéro", () => {
    expect(texteScoreSuivi(null, 20)).toBe("score non enregistré");
    expect(texteScoreSuivi(18, 20)).toBe("18/20 (90 %)");
  });
  it("« Tout marquer vu » ne reprend que les lignes non traitées", () => {
    const lignes = [ligne({}), ligne({ ref: "reprise:x", traite_le: "2026-12-11T08:00:00Z", traite_par: "Formateur" })];
    expect(lignesNonTraitees(lignes).map(cleLigneSuivi)).toEqual(["a|module_2_exo_1|tentative:2"]);
  });
  it("une reprise à 80 % résolue par le serveur sort des lignes à traiter sans traitement manuel", () => {
    const resolue = ligne({ resolu_automatiquement: true, resolu_le: "2026-12-11T10:00:00Z", resolution_ref: "reprise:ok", resolution_bonnes: 16, resolution_total: 20, resolution_corrigees: 10, resolution_fausses: 14 });
    expect(resolue.traite_le).toBeNull();
    expect(lignesNonTraitees([resolue])).toEqual([]);
    expect(lignesNonTraitees([ligne({}), resolue]).map(cleLigneSuivi)).toEqual(["a|module_2_exo_1|tentative:2"]);
  });
});
