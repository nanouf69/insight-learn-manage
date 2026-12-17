import { describe, expect, it } from "vitest";
import { estErreurStockagePlein, familleCle, resumerStockage } from "@/lib/diagnosticStockageLocal";

const faux = (contenu: Record<string, string>) => {
  const cles = Object.keys(contenu);
  return { length: cles.length, key: (i: number) => cles[i] ?? null, getItem: (k: string) => contenu[k] ?? null };
};

describe("diagnostic du stockage du navigateur", () => {
  it("reconnaît un stockage plein, pas un mauvais mot de passe", () => {
    expect(estErreurStockagePlein({ name: "QuotaExceededError" })).toBe(true);
    expect(estErreurStockagePlein({ code: 22 })).toBe(true);
    expect(estErreurStockagePlein(new Error("The quota has been exceeded."))).toBe(true);
    expect(estErreurStockagePlein(new Error("Invalid login credentials"))).toBe(false);
    expect(estErreurStockagePlein(null)).toBe(false);
  });

  it("regroupe les clés par famille sans garder d'identifiant", () => {
    expect(familleCle("answer_save_item_v2:1797371937229__sq5jzb")).toBe("answer_save_item_v2:*");
    expect(familleCle("autosave_81f7873a-7b46-46bb-9977-b7428ed2727b_projet")).toBe("autosave_*");
    expect(familleCle("onboarding_nom")).toBe("onboarding_nom");
  });

  it("compte les tailles sans exposer ni modifier le contenu", () => {
    const contenu = {
      "answer_save_item_v2:1797371937229__a": "x".repeat(1000),
      "answer_save_item_v2:1797371937230__b": "x".repeat(500),
      onboarding_nom: "secret",
    };
    const copie = JSON.stringify(contenu);
    const r = resumerStockage(faux(contenu));
    expect(r.cles).toBe(3);
    expect(r.principales[0]).toMatchObject({ famille: "answer_save_item_v2:*", cles: 2 });
    expect(r.principales[0].caracteres).toBeGreaterThan(1500);
    expect(JSON.stringify(r)).not.toContain("secret");
    expect(JSON.stringify(contenu)).toBe(copie);
  });
});
