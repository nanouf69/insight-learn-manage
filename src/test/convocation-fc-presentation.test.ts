import { describe, expect, it } from "vitest";
import { presentationConvocation } from "@/lib/convocationFormation";
import { isFormationContinueValue } from "@/lib/emargementHours";

describe("règles de présentation FC du 12 novembre", () => {
  it.each(["continue-vtc", "continue-taxi"])("%s : convocation à 8h45, horaires affichés sans 9h", (type) => {
    expect(presentationConvocation(isFormationContinueValue(type), "13h–17h").horaires).toBe("8h45–12h / 13h–17h");
  });
  it.each(["continue-vtc", "continue-taxi"])("%s : aucun accès cours dans la convocation", (type) => {
    expect(presentationConvocation(isFormationContinueValue(type)).afficherAccesCours).toBe(false);
  });
  it("préserve la présentation des formations initiales", () => {
    expect(presentationConvocation(false, "17h–21h")).toEqual({ horaires: "17h–21h", afficherAccesCours: true });
  });
});