import { describe, expect, it } from "vitest";
import { planEnregistrementJour } from "@/components/planning/dayConfigPlan";

const s = (id: string, heure: string) => ({ apprenant_id: id, nom: "N", prenom: "P", heure });

describe("Configurer une journée du planning", () => {
  it("ajouter un candidat ne retire ni ne réécrit les autres candidats du jour", () => {
    const initial = [s("a", "14:30"), s("b", "15:15"), s("c", "15:45")];
    const plan = planEnregistrementJour(initial, [...initial, s("d", "08:30")]);
    expect(plan.aRetirer).toEqual([]);
    expect(plan.aEcrire.map((x) => x.apprenant_id)).toEqual(["d"]);
  });

  it("seul un retrait explicite retire un candidat", () => {
    const plan = planEnregistrementJour([s("a", "14:30"), s("b", "15:15")], [s("a", "14:30")]);
    expect(plan.aRetirer).toEqual(["b"]);
    expect(plan.aEcrire).toEqual([]);
  });

  it("une heure modifiée est écrite, une ligne vide est ignorée", () => {
    const plan = planEnregistrementJour([s("a", "14:30:00")], [s("a", "14:30"), s("", "10:00"), s("b", "09:00"), s("b", "11:00")]);
    expect(plan.aEcrire).toEqual([s("b", "09:00")]);
    expect(planEnregistrementJour([s("a", "14:30")], [s("a", "16:00")]).aEcrire).toEqual([s("a", "16:00")]);
  });
});
