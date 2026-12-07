/**
 * Validation serveur d'une signature manuscrite PNG ou JPEG (data URL).
 * Le tracé est réellement décodé en pixels : une image vide, blanche,
 * transparente, uniforme ou tronquée ne constitue jamais une preuve.
 */
import jpeg from "npm:jpeg-js@0.4.4";

export const MAX_SIGNATURE_OCTETS = 400_000;
export type ResultatSignature = { ok: true; largeur: number; hauteur: number } | { ok: false; raison: string };
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function decoderBase64(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(s) || s.length % 4 !== 0) return null;
  try {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch { return null; }
}
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
async function inflate(data: Uint8Array): Promise<Uint8Array | null> {
  try {
    const src = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(data); c.close(); } });
    const reader = src.pipeThrough(new DecompressionStream("deflate") as any).getReader();
    const parts: Uint8Array[] = []; let n = 0;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      const v = value as Uint8Array;
      n += v.length; if (n > 30_000_000) return null; parts.push(v);
    }
    const out = new Uint8Array(n); let k = 0; for (const p of parts) { out.set(p, k); k += p.length; }
    return out;
  } catch { return null; }
}
const paeth = (a: number, b: number, c: number) => {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};
async function decoderPng(bytes: Uint8Array): Promise<{ width: number; height: number; data: Uint8Array } | null> {
  for (let i = 0; i < 8; i++) if (bytes[i] !== PNG_SIG[i]) return null;
  if (u32(bytes, 8) !== 13 || String.fromCharCode(...bytes.slice(12, 16)) !== "IHDR") return null;
  const width = u32(bytes, 16), height = u32(bytes, 20), profondeur = bytes[24], couleur = bytes[25], entrelace = bytes[28];
  if (profondeur !== 8 || ![2, 6].includes(couleur) || entrelace !== 0) return null;
  const parts: Uint8Array[] = []; let o = 8, fin = false;
  while (o + 12 <= bytes.length) {
    const len = u32(bytes, o), type = String.fromCharCode(...bytes.slice(o + 4, o + 8));
    if (o + 12 + len > bytes.length) return null;
    if (type === "IDAT") parts.push(bytes.slice(o + 8, o + 8 + len));
    o += 12 + len; if (type === "IEND") { fin = true; break; }
  }
  if (!fin || !parts.length) return null;
  const idat = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let k = 0;
  for (const p of parts) { idat.set(p, k); k += p.length; }
  const raw = await inflate(idat); if (!raw) return null;
  const bpp = couleur === 6 ? 4 : 3, stride = width * bpp, ligne = stride + 1;
  if (raw.length !== ligne * height) return null;
  const rgba = new Uint8Array(width * height * 4); let precedent = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const base = y * ligne, filtre = raw[base], courante = new Uint8Array(stride);
    if (filtre > 4) return null;
    for (let x = 0; x < stride; x++) {
      const gauche = x >= bpp ? courante[x - bpp] : 0, haut = precedent[x], hautGauche = x >= bpp ? precedent[x - bpp] : 0;
      const v = raw[base + 1 + x];
      courante[x] = (v + (filtre === 1 ? gauche : filtre === 2 ? haut : filtre === 3 ? Math.floor((gauche + haut) / 2) : filtre === 4 ? paeth(gauche, haut, hautGauche) : 0)) & 255;
    }
    for (let x = 0; x < width; x++) {
      const src = x * bpp, dst = (y * width + x) * 4;
      rgba[dst] = courante[src]; rgba[dst + 1] = courante[src + 1]; rgba[dst + 2] = courante[src + 2]; rgba[dst + 3] = bpp === 4 ? courante[src + 3] : 255;
    }
    precedent = courante;
  }
  return { width, height, data: rgba };
}
function tracePresent(pixels: Uint8Array, largeur: number, hauteur: number): boolean {
  let encre = 0, minX = largeur, minY = hauteur, maxX = -1, maxY = -1;
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) {
    const o = (y * largeur + x) * 4, alpha = pixels[o + 3];
    const luminance = 0.2126 * pixels[o] + 0.7152 * pixels[o + 1] + 0.0722 * pixels[o + 2];
    if (alpha > 30 && luminance < 245) {
      encre++; minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
  }
  return encre >= 40 && encre / (largeur * hauteur) < 0.85 && maxX - minX + 1 >= 10 && maxY - minY + 1 >= 5;
}

/** Accepte les signatures historiques PNG/JPEG et les nouvelles signatures PNG. */
export async function validerSignatureImage(dataUrl: unknown): Promise<ResultatSignature> {
  if (typeof dataUrl !== "string") return { ok: false, raison: "format" };
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) return { ok: false, raison: "format" };
  if (dataUrl.length > Math.ceil(MAX_SIGNATURE_OCTETS * 4 / 3) + 40) return { ok: false, raison: "taille" };
  const bytes = decoderBase64(match[2]);
  if (!bytes || bytes.length < 60 || bytes.length > MAX_SIGNATURE_OCTETS) return { ok: false, raison: "taille" };
  try {
    const decoded = match[1] === "png" ? await decoderPng(bytes) : jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 32 });
    if (!decoded) return { ok: false, raison: "decodage" };
    const largeur = decoded.width, hauteur = decoded.height;
    if (largeur < 50 || hauteur < 30 || largeur > 3000 || hauteur > 2000) return { ok: false, raison: "dimensions" };
    if (!decoded.data || decoded.data.length !== largeur * hauteur * 4) return { ok: false, raison: "donnees" };
    if (!tracePresent(decoded.data, largeur, hauteur)) return { ok: false, raison: "vide" };
    return { ok: true, largeur, hauteur };
  } catch { return { ok: false, raison: "decodage" }; }
}

/** Compatibilité avec les autres transports : ce point d'entrée reste strictement PNG. */
export async function validerSignaturePng(dataUrl: unknown): Promise<ResultatSignature> {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/png;base64,")) return { ok: false, raison: "format" };
  return validerSignatureImage(dataUrl);
}
