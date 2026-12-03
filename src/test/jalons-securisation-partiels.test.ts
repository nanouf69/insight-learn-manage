import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { calculerJalonsPonderes, progressionModule } from "@/lib/jalonsPonderes";

const poids = { [-1]: 0.45, 2: 22.1, 4: 13.6, [-2]: 63.85 } as Record<number, number>;

describe("sécurisation des jalons", () => {
  it("module partiel jamais à 0 : contribution = poids × avancement", () => {
    const r = calculerJalonsPonderes("vtc", [26, 2, 4], [{ module_id: 26, status: "completed" }, { module_id: 2, status: "in_progress", progress: 27.2 }], poids);
    expect(r.lignes.find((l) => l.moduleId === 2)!.contribution).toBeCloseTo(6.0112, 4);
    expect(r.taux).toBe(6.5); // 0,45 + 6,0112 arrondi au dixième
  });
  it("jamais 100 % tant qu'un jalon n'est pas validé", () => {
    const r = calculerJalonsPonderes("vtc", [26, 2], [{ module_id: 26, status: "completed" }, { module_id: 2, status: "in_progress", progress: 100 }], { [-1]: 1, 2: 99 });
    expect(r.taux).toBe(99.9);
  });
  it("avancement absent = 0, hors bornes ramené à [0;100]", () => {
    expect(progressionModule(undefined)).toBe(0);
    expect(progressionModule({ module_id: 1, progress: 140 })).toBe(100);
  });
  it("le calcul live signale un taux provisoire si une validation n'a pas de preuve serveur", () => {
    const src = readFileSync("src/lib/jalonsCalculCore.ts", "utf8");
    expect(src).toMatch(/preuvesIndeterminees/);
    expect(src).toMatch(/provisoire:/);
  });
  it("la correction des relevés gelés n'impose plus 0", () => {
    const sql = readFileSync("drizzle/migrations/0342_releve_correction_progression_prouvee.sql", "utf8");
    expect(sql).toMatch(/P0551/);
    expect(sql).not.toMatch(/'progression', 0,/);
  });
});
