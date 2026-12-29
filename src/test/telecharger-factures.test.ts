import { beforeEach, expect, it, vi } from "vitest";
import JSZip from "jszip";

let lignes: any[] = [];
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ in: async (_: string, ids: string[]) => ({ data: lignes.filter(f => ids.includes(f.id)), error: null }) }) }) },
}));
import { telechargerFactures } from "@/lib/comptabilite/telechargerFactures";

const f = (id: string, numero: string) => ({ id, numero, statut: "en_attente", date_emission: "2026-01-02", client_nom: "Client fictif", montant_ht: 200, tva_taux: 0 });
let blobs: Blob[]; let noms: string[];
beforeEach(() => {
  blobs = []; noms = [];
  URL.createObjectURL = vi.fn((b: Blob) => { blobs.push(b); return "blob:x"; }) as any; URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { noms.push(this.download); });
  lignes = [f("a", "202601005"), f("b", "202601005"), f("c", "C2026/03")];
});

it("une facture donne un PDF portant son numéro", async () => {
  expect(await telechargerFactures(["a"])).toBe(1);
  expect(noms).toEqual(["Facture_202601005.pdf"]);
});
it("plusieurs factures donnent un ZIP complet, sans doublon ni écrasement de même numéro", async () => {
  expect(await telechargerFactures(["a", "b", "c", "a"])).toBe(3);
  const buf = await new Promise<ArrayBuffer>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as ArrayBuffer); r.readAsArrayBuffer(blobs[0]); });
  expect(Object.keys((await JSZip.loadAsync(buf)).files)).toEqual(["Facture_202601005.pdf", "Facture_202601005 (2).pdf", "Facture_C2026-03.pdf"]);
});
it("une facture introuvable arrête le lot au lieu de l'omettre", async () => {
  await expect(telechargerFactures(["a", "zz"])).rejects.toThrow("introuvable");
  expect(noms).toEqual([]);
});
