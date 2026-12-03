import { describe, expect, it } from "vitest";
import { erreurDemandeAnnulationEdof } from "@/components/crm/apprenant-sections/edofAnnulation";

describe("annulation administrative EDOF", () => {
  it("exige une confirmation explicite de la situation sur le portail", () => {
    expect(erreurDemandeAnnulationEdof("Statut saisi par erreur", "")).toMatch(/Confirmez/);
  });

  it("exige un motif même après confirmation", () => {
    expect(erreurDemandeAnnulationEdof("   ", "jamais_declaree")).toMatch(/motif/i);
  });

  it("refuse une confirmation inconnue", () => {
    expect(erreurDemandeAnnulationEdof("Statut saisi par erreur", "autre")).toMatch(/non reconnue/);
  });

  it.each(["jamais_declaree", "annulee_sur_edof"])("accepte %s avec un motif renseigné", (confirmation) => {
    expect(erreurDemandeAnnulationEdof("Statut saisi par erreur", confirmation)).toBeNull();
  });
});
