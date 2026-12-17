import { describe, expect, it } from "vitest";
import {
  dateJourFr,
  datesEntrainementPratique,
  indexerDatesEntrainement,
  libelleEntrainementPratique,
  libellePeriodeFormation,
} from "@/lib/datesFormationApprenant";

describe("Dates affichées à côté du nom dans la liste des formations à 100 %", () => {
  it("formate une date enregistrée au format français et refuse le reste", () => {
    expect(dateJourFr("2026-12-05")).toBe("05/12/2026");
    expect(dateJourFr("2026-12-05T10:00:00Z")).toBe("05/12/2026");
    expect(dateJourFr(null)).toBeNull();
    expect(dateJourFr("17 et 18 novembre 2026")).toBeNull();
  });

  it("ne retient que les dates choisies par la personne, triées et sans doublon", () => {
    const reservations = [
      { apprenant_id: "a", date_choisie: "2026-12-12" },
      { apprenant_id: "a", date_choisie: "2026-12-05" },
      { apprenant_id: "a", date_choisie: "2026-12-05" },
      { apprenant_id: "a", date_choisie: null },
      { apprenant_id: "b", date_choisie: "2026-12-06" },
    ];
    expect(datesEntrainementPratique(reservations, "a")).toEqual(["2026-12-05", "2026-12-12"]);
    expect(datesEntrainementPratique(reservations, "b")).toEqual(["2026-12-06"]);
    expect(datesEntrainementPratique(reservations, "c")).toEqual([]);
  });

  it("dit « non réservée » quand aucune date d'entraînement n'est enregistrée", () => {
    expect(libelleEntrainementPratique([])).toBe("non réservée");
    expect(libelleEntrainementPratique(["2026-12-05"])).toBe("05/12/2026");
    expect(libelleEntrainementPratique(["2026-12-05", "2026-12-12"])).toBe("05/12/2026 · 12/12/2026");
  });

  it("écrit la période de formation avec ses deux bornes réelles", () => {
    expect(libellePeriodeFormation("2026-11-02", "2026-11-15")).toBe("du 02/11/2026 au 15/11/2026");
    expect(libellePeriodeFormation("2026-11-02", "2026-11-02")).toBe("02/11/2026");
    expect(libellePeriodeFormation("2026-11-02", null)).toBe("à partir du 02/11/2026");
    expect(libellePeriodeFormation(null, "2026-11-15")).toBe("jusqu'au 15/11/2026");
    expect(libellePeriodeFormation(null, null)).toBe("non renseignée");
    expect(libellePeriodeFormation("17 et 18 novembre 2026", "")).toBe("non renseignée");
  });

  it("regroupe les dates par apprenant en une seule passe", () => {
    const index = indexerDatesEntrainement([
      { apprenant_id: "a", date_choisie: "2026-12-12" },
      { apprenant_id: "a", date_choisie: "2026-12-05" },
      { apprenant_id: "b", date_choisie: "pas une date" },
      { apprenant_id: "c", date_choisie: null },
    ]);
    expect(index.get("a")).toEqual(["2026-12-05", "2026-12-12"]);
    expect(index.has("b")).toBe(false);
    expect(index.has("c")).toBe(false);
  });
});
