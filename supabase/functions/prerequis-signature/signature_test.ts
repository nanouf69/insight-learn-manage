import { assertEquals } from "jsr:@std/assert@1";
import { validerSignaturePng } from "../_shared/signaturePng.ts";
// PNG RGBA réels générés hors ligne (aucune donnée élève) : toile vide 300x100 et toile avec un trait.
async function png(trace: boolean): Promise<string> {
  const w = 300, h = 100, ligne = 1 + w * 4, raw = new Uint8Array(ligne * h);
  if (trace) for (let y = 40; y < 46; y++) for (let x = 20; x < 200; x++) { const o = y * ligne + 1 + x * 4; raw[o + 3] = 255; }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const chunk = (t: string, d: Uint8Array) => { const b = new Uint8Array(12 + d.length), v = new DataView(b.buffer); v.setUint32(0, d.length); b.set([...t].map(c => c.charCodeAt(0)), 4); b.set(d, 8);
    let c = 0xffffffff; for (const x of b.slice(4, 8 + d.length)) c = crcT[(c ^ x) & 255] ^ (c >>> 8); v.setUint32(8 + d.length, (c ^ 0xffffffff) >>> 0); return b; };
  const ihdr = new Uint8Array(13); const v = new DataView(ihdr.buffer); v.setUint32(0, w); v.setUint32(4, h); ihdr.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array())];
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  return "data:image/png;base64," + btoa(String.fromCharCode(...all));
}
Deno.test("signature vide refusée", async () => assertEquals((await validerSignaturePng(await png(false))).ok, false));
Deno.test("signature tracée acceptée", async () => assertEquals((await validerSignaturePng(await png(true))).ok, true));
Deno.test("texte « Non signé » refusé", async () => assertEquals((await validerSignaturePng("Non signé")).ok, false));
