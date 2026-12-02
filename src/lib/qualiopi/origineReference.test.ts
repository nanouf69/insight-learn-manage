import { describe, it, expect } from "vitest";
import { peutResoudreOrigine, sourceFichiersConnue, fichiersDepuisSource } from "./origineReference";

const UUID = "24539da8-d159-458a-9d02-16af214e6654";
const sansFichier = { fichiers: [], source_table: "agrement_pieces_fichiers", source_id: UUID };

describe("original référencé d'une preuve Qualiopi", () => {
  it("ne cherche un original que pour une preuve sans fichier archivé", () => {
    expect(peutResoudreOrigine(sansFichier)).toBe(true);
    expect(peutResoudreOrigine({ ...sansFichier, fichiers: [{ nom: "a.pdf", path: "x/a.pdf" }] })).toBe(false);
  });
  it("refuse une table non listée ou un identifiant qui n'est pas un uuid", () => {
    expect(sourceFichiersConnue({ source_table: "emails", source_id: UUID })).toBe(false);
    expect(sourceFichiersConnue({ source_table: "agrement_pieces_fichiers", source_id: "bloc-12" })).toBe(false);
    expect(sourceFichiersConnue({ source_table: null, source_id: UUID })).toBe(false);
  });
  it("un pièce d'agrément masquée ou sans chemin n'est pas un original téléchargeable", () => {
    expect(fichiersDepuisSource("agrement_pieces_fichiers", { storage_path: "opto/commun/5.1/x-bail.pdf", nom_fichier: "bail.pdf", masque: true })).toEqual([]);
    expect(fichiersDepuisSource("agrement_pieces_fichiers", { storage_path: null, nom_fichier: "bail.pdf", masque: false })).toEqual([]);
    expect(fichiersDepuisSource("agrement_pieces_fichiers", { storage_path: "opto/commun/5.1/x-bail.pdf", nom_fichier: "bail commercial.pdf", masque: false }))
      .toEqual([{ kind: "prive", bucket: "agrements", path: "opto/commun/5.1/x-bail.pdf", nom: "bail commercial.pdf" }]);
  });
  it("documents à signer et dossier fournisseur pointent vers leur propre source", () => {
    expect(fichiersDepuisSource("documents_a_signer", { file_path: "competences/8b94/x.pdf", nom: "Albert AKONO" }))
      .toEqual([{ kind: "prive", bucket: "documents-a-signer", path: "competences/8b94/x.pdf", nom: "x.pdf" }]);
    expect(fichiersDepuisSource("fournisseur_documents", { url: "https://h/public/q.pdf", nom_fichier: "Questionnaire.pdf" }))
      .toEqual([{ kind: "public", url: "https://h/public/q.pdf", nom: "Questionnaire.pdf" }]);
  });
  it("une table listée mais une ligne sans chemin ne produit aucun original", () => {
    expect(fichiersDepuisSource("documents_a_signer", { file_path: null, nom: "x" })).toEqual([]);
    expect(fichiersDepuisSource("table_inconnue", { storage_path: "a/b.pdf" })).toEqual([]);
  });
});
