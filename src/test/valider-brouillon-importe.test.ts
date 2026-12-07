import { beforeEach, describe, expect, it, vi } from "vitest";

// Transport fictif : aucune requête réelle. On enregistre chaque mise à jour demandée.
const etat = vi.hoisted(() => ({ numeros: [] as string[], maj: [] as { valeurs: any; filtres: [string, string, unknown][] }[], reponses: [] as any[] }));
vi.mock("@/integrations/supabase/client", () => {
  const lecture = () => {
    const filtres: [string, string, unknown][] = [];
    const q: any = {
      select: () => q, not: () => q, order: () => q,
      eq: (c: string, v: unknown) => { filtres.push(["eq", c, v]); return q; },
      limit: () => Promise.resolve({ data: filtres.length ? (etat.numeros.includes(String(filtres[0][2])) ? [{ id: "x" }] : []) : etat.numeros.map((numero) => ({ numero })), error: null }),
    };
    return q;
  };
  return {
    supabase: {
      from: () => ({
        ...lecture(),
        update: (valeurs: any) => {
          const filtres: [string, string, unknown][] = [];
          const q: any = {
            eq: (c: string, v: unknown) => { filtres.push(["eq", c, v]); return q; },
            not: (c: string, o: string, v: unknown) => { filtres.push([`not.${o}`, c, v]); return q; },
            select: () => { etat.maj.push({ valeurs, filtres }); return Promise.resolve(etat.reponses.shift()); },
          };
          return q;
        },
      }),
    },
  };
});
import { validerBrouillonImporte } from "@/lib/comptabilite/numeroFacture";

beforeEach(() => { etat.numeros = ["20261120015", "20261120014"]; etat.maj = []; etat.reponses = []; localStorage.clear(); });

describe("validation d'un brouillon importé", () => {
  it("attribue le numéro suivant de la série existante et ne vise qu'un brouillon importé inchangé", async () => {
    etat.reponses = [{ data: [{ id: "b1", numero: "20261120016", statut: "en_attente" }], error: null }];
    const r = await validerBrouillonImporte({ id: "b1", numero: "BR-1-001", updated_at: "2026-12-07T10:00:00Z" });
    expect(r).toEqual({ id: "b1", numero: "20261120016" });
    expect(etat.maj).toHaveLength(1);
    expect(etat.maj[0].valeurs).toEqual({ statut: "en_attente", numero: "20261120016" });
    expect(etat.maj[0].filtres).toEqual([["eq", "id", "b1"], ["eq", "statut", "brouillon"], ["not.is", "numero_dossier_cpf", null], ["eq", "updated_at", "2026-12-07T10:00:00Z"]]);
  });
  it("refuse sans rien inventer si le brouillon a déjà été validé ou modifié", async () => {
    etat.reponses = [{ data: [], error: null }];
    await expect(validerBrouillonImporte({ id: "b1", numero: "BR-1-001" })).rejects.toThrow(/déjà été validé/);
    expect(etat.maj).toHaveLength(1);
  });
  it("prend un autre numéro si celui-ci vient d'être utilisé", async () => {
    etat.reponses = [{ data: null, error: { code: "23505", message: "duplicate key" } }, { data: [{ id: "b1", numero: "20261120017", statut: "en_attente" }], error: null }];
    const r = await validerBrouillonImporte({ id: "b1", numero: "BR-1-001" });
    expect(r.numero).toBe("20261120017");
    expect(etat.maj.map((m) => m.valeurs.numero)).toEqual(["20261120016", "20261120017"]);
  });
});
