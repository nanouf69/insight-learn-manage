import { describe, it, expect } from "vitest";
import { mentionGel } from "@/lib/releveJalonsGel";

const gel = (nature: string, version: number) => ({ etat: "gele", finAcces: "2026-11-30", gel: { version, nature, historique_prouve: true, fin_acces: "2026-11-30", created_at: "2026-12-01T00:07:00Z", modules_modifies_apres_fin: 0, methode_version: "gel-v3" } }) as never;

describe("mention du relevé gelé", () => {
  it("version corrigée pour bug démontré annoncée comme telle", () => {
    const t = mentionGel(gel("correction_bug_demontre", 2));
    expect(t).toContain("correction exceptionnelle d’un bug démontré");
    expect(t).not.toContain("heures de pratique");
  });
  it("version d'ajout de pratique inchangée", () => {
    expect(mentionGel(gel("ajout_pratique_admin", 2))).toContain("heures de pratique ajoutées");
  });
});
