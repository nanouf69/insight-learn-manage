import { assertEquals } from "jsr:@std/assert@1";
import jpeg from "npm:jpeg-js@0.4.4";
import { validerSignatureImage, validerSignaturePng } from "../_shared/signaturePng.ts";

const dataUrl = (type: string, bytes: Uint8Array) => `data:image/${type};base64,${btoa(String.fromCharCode(...bytes))}`;
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function chunk(t: string, d: Uint8Array) {
  const b = new Uint8Array(12 + d.length), v = new DataView(b.buffer); v.setUint32(0, d.length); b.set([...t].map(c => c.charCodeAt(0)), 4); b.set(d, 8);
  let c = 0xffffffff; for (const x of b.slice(4, 8 + d.length)) c = crcT[(c ^ x) & 255] ^ (c >>> 8); v.setUint32(8 + d.length, (c ^ 0xffffffff) >>> 0); return b;
}
async function png(raw: Uint8Array, width: number, height: number): Promise<string> {
  const filtered = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y++) filtered.set(raw.subarray(y * width * 4, (y + 1) * width * 4), y * (1 + width * 4) + 1);
  const z = new Uint8Array(await new Response(new Blob([filtered]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const ihdr = new Uint8Array(13), v = new DataView(ihdr.buffer); v.setUint32(0, width); v.setUint32(4, height); ihdr.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array())];
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  return dataUrl("png", all);
}
async function image(type: "png" | "jpeg", trace: "trait" | "blanc" | "transparent" | "plein" = "trait"): Promise<string> {
  const width = 300, height = 100, raw = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4; raw[o] = raw[o + 1] = raw[o + 2] = trace === "plein" ? 0 : 255; raw[o + 3] = trace === "transparent" ? 0 : 255;
  }
  if (trace === "trait") for (let y = 40; y < 46; y++) for (let x = 20; x < 200; x++) {
    const o = (y * width + x) * 4; raw[o] = raw[o + 1] = raw[o + 2] = 0; raw[o + 3] = 255;
  }
  if (type === "png") return png(raw, width, height);
  return dataUrl("jpeg", jpeg.encode({ data: raw, width, height }, 90).data);
}

Deno.test("PNG vide blanc refusé", async () => assertEquals((await validerSignaturePng(await image("png", "blanc"))).ok, false));
Deno.test("PNG transparent refusé", async () => assertEquals((await validerSignaturePng(await image("png", "transparent"))).ok, false));
Deno.test("rectangle uniforme refusé", async () => assertEquals((await validerSignatureImage(await image("png", "plein"))).ok, false));
Deno.test("PNG tracé accepté", async () => assertEquals((await validerSignaturePng(await image("png"))).ok, true));
Deno.test("JPEG historique tracé accepté", async () => assertEquals((await validerSignatureImage(await image("jpeg"))).ok, true));
Deno.test("JPEG historique blanc refusé", async () => assertEquals((await validerSignatureImage(await image("jpeg", "blanc"))).ok, false));
Deno.test("JPEG refusé par le point d'entrée strictement PNG", async () => assertEquals((await validerSignaturePng(await image("jpeg"))).ok, false));
Deno.test("texte « Non signé » refusé", async () => assertEquals((await validerSignatureImage("Non signé")).ok, false));
Deno.test("image tronquée refusée", async () => assertEquals((await validerSignatureImage((await image("jpeg")).slice(0, 180))).ok, false));
