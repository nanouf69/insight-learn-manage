import { describe, expect, it } from "vitest";
import { dateFichierValide, dateVersionSupport } from "./FileLastModified";
import t3p from "@/assets/cours-vtc/T3P_1SUR2_corrige_3.pptx.asset.json";
import { courseDisplaySupport } from "@/lib/courseDisplaySupport";

describe("dates des versions de supports", () => {
  it("utilise la date enregistrée du vrai T3P partie 1 affiché", () => {
    const support = courseDisplaySupport("/cours/vtc/A_T3P_partie_1.pptx");
    expect(support.url).toBe(t3p.url);
    expect(dateVersionSupport(support.url)).toBe("2026-11-19T14:46:08.000Z");
  });
  it("ne déduit aucune date d’un nom de fichier ni de la date actuelle", () => {
    expect(dateVersionSupport("/cours/inconnu_20261202.pptx")).toBeNull();
    expect(dateFichierValide(undefined)).toBeNull();
    expect(dateFichierValide("date inconnue")).toBeNull();
  });
  it("conserve l’instant de modification communiqué par le serveur", () => {
    expect(dateFichierValide("Thu, 19 Nov 2026 14:46:08 GMT")).toBe("2026-11-19T14:46:08.000Z");
  });
});