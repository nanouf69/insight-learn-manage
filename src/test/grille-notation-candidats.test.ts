import { describe, expect, it } from "vitest";
import { candidatsGrilleConduite } from "@/components/sessions/candidatsGrilleConduite";

const origine = { id: "a", nom: "Alpha", prenom: "Alice" };
const inscription = (id: string, session_id = "meme-date", type_apprenant = "vtc") => ({ session_id, apprenants: { id, nom: id, prenom: "Test", type_apprenant } });
describe("Candidats de la grille conduite", () => {
  it("propose les autres apprenants de la même session, donc des mêmes dates", () => {
    expect(candidatsGrilleConduite([inscription("b"), inscription("c", "autre-date")], "meme-date", "vtc", origine).map(c => c.id)).toEqual(["a", "b"]);
  });
  it("sépare les formations VTC et TAXI", () => {
    expect(candidatsGrilleConduite([inscription("b"), inscription("taxi", "meme-date", "taxi")], "meme-date", "vtc", origine).map(c => c.id)).toEqual(["a", "b"]);
  });
  it("inclut les parcours TAXI/TA, sans doublonner les inscriptions", () => {
    expect(candidatsGrilleConduite([inscription("b", "meme-date", "TA"), inscription("b", "meme-date", "TA")], "meme-date", "taxi", origine).map(c => c.id)).toEqual(["a", "b"]);
  });
  it("ne propose pas les dossiers supprimés, absents ou de formation inconnue", () => {
    expect(candidatsGrilleConduite([{ session_id: "meme-date", apprenants: null }, inscription("inconnu", "meme-date", ""), { session_id: "meme-date", apprenants: { ...origine, id: "archive", deleted_at: "2026-12-09", type_apprenant: "vtc" } }], "meme-date", "vtc", origine)).toEqual([origine]);
  });
});