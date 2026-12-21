import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { FILTRES_VIDES, couvertureReleves, rechercherOperations, totauxRecherche, type OperationReleve } from "@/lib/comptabilite/rechercheReleves";

const op = (id: string, date: string, montant: number, libelle: string, extra: Partial<OperationReleve> = {}): OperationReleve => ({
  id, date_operation: date, libelle, montant, banque: "Banque Fictive A", reference: null, categorie: null, fournisseur_client: null, notes: null, justificatif_id: null, source: "import_csv", ...extra });
const ops = [
  op("a", "2026-03-11", -19927.8, "VIR SEPA EMIS /BEN ACADÉMIE FICTIVE LTD /MOTIF PRESTATIONS"),
  op("b", "2026-03-12", -240, "PRLV NETTOYAGE FICTIF", { banque: "Banque Fictive B" }),
  op("c", "2026-04-02", 240.5, "VIR RECU DUPONT FICTIF", { reference: "REF-778" }),
  op("d", "2026-04-02", 240.5, "VIR RECU DUPONT FICTIF", { reference: "REF-778" }), // deux vraies opérations identiques : jamais fusionnées
  op("e", "2025-12-30", -12, "CB BOULANGERIE 240 RUE FICTIVE", { categorie: "repas" }),
];
const ids = (f: Partial<typeof FILTRES_VIDES>) => rechercherOperations(ops, { ...FILTRES_VIDES, ...f }).map(o => o.id);

describe("recherche dans tous les relevés", () => {
  it("sans mot : toutes les opérations, les plus récentes d'abord, doublons réels conservés", () => expect(ids({})).toEqual(["c", "d", "b", "a", "e"]));
  it("mots sans accents ni majuscules, tous exigés", () => {
    expect(ids({ texte: "academie prestations" })).toEqual(["a"]);
    expect(ids({ texte: "academie nettoyage" })).toEqual([]);
    expect(ids({ texte: "ref-778" })).toEqual(["c", "d"]);
    expect(ids({ texte: "repas" })).toEqual(["e"]); // nom de la catégorie
  });
  it("montant : entier = partie entière, décimales = exact ; un nombre est aussi cherché dans le libellé", () => {
    expect(ids({ texte: "240" })).toEqual(["c", "d", "b", "e"]);
    expect(ids({ texte: "240,50" })).toEqual(["c", "d"]);
    expect(ids({ texte: "19927.8" })).toEqual(["a"]);
    expect(ids({ texte: "19927,81" })).toEqual([]);
  });
  it("date, banque, sens et période", () => {
    expect(ids({ texte: "11/03/2026" })).toEqual(["a"]);
    expect(ids({ texte: "03/2026" })).toEqual(["b", "a"]);
    expect(ids({ banque: "Banque Fictive B" })).toEqual(["b"]);
    expect(ids({ sens: "entrees" })).toEqual(["c", "d"]);
    expect(ids({ sens: "sorties", du: "2026-01-01", au: "2026-03-11" })).toEqual(["a"]);
  });
  it("totaux et couverture affichés", () => {
    expect(totauxRecherche(rechercherOperations(ops, FILTRES_VIDES))).toEqual({ entrees: 48100, sorties: 2017980 });
    expect(couvertureReleves(ops)).toEqual([
      { banque: "Banque Fictive A", nombre: 4, du: "2025-12-30", au: "2026-04-02" },
      { banque: "Banque Fictive B", nombre: 1, du: "2026-03-12", au: "2026-03-12" },
    ]);
  });
});
