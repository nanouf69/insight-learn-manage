import { describe, expect, it } from "vitest";
import { csvCollecte, dansPeriode } from "./collecte";

describe("période d'audit de la collecte", () => {
  it("filtre sur la date de l'événement, pas de collecte", () => {
    expect(dansPeriode({ date_evenement: "2026-03-10T10:00:00Z" }, "2026-01-01", "2026-06-30")).toBe(true);
    expect(dansPeriode({ date_evenement: "2025-12-31T10:00:00Z" }, "2026-01-01", "")).toBe(false);
  });
  it("date inconnue exclue d'une période, jamais supposée", () => {
    expect(dansPeriode({ date_evenement: null }, "2026-01-01", "")).toBe(false);
    expect(dansPeriode({ date_evenement: null }, "", "")).toBe(true);
  });
  it("export avec empreinte et indicateurs", () => {
    const csv = csvCollecte([{ id: "1", titre: 'a"b', collecte_regle: "x", collecte_empreinte: "ab", date_evenement: "d", collectee_le: "c", source_table: "t", source_id: "s", lien_url: null, fichiers: [], remplace_preuve_id: null }], () => [9, 12]);
    expect(csv).toContain('"9 12"');
    expect(csv).toContain('"a""b"');
  });
});
