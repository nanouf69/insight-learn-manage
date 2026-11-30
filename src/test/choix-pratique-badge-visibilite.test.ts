import { describe, expect, it } from "vitest";
import { afficherChoixPratiqueSansReponse } from "@/components/crm/apprenant-sections/choixPratiqueBadgeVisibilite";

describe("choix pratique sans réponse après théorie", () => {
  it("masque l'absence de choix après réussite théorique enregistrée", () => {
    expect(afficherChoixPratiqueSansReponse("oui")).toBe(false);
    expect(afficherChoixPratiqueSansReponse("OUI")).toBe(false);
  });
  it.each(["non", "absent", "deplace", "", null, undefined])("conserve l'indication sans réussite confirmée : %s", (resultat) => {
    expect(afficherChoixPratiqueSansReponse(resultat)).toBe(true);
  });
});