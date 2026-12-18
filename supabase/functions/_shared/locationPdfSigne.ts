import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
import type { ZoneSignature } from "./contratLocationEnvoi.ts";

/** Texte limité au jeu de caractères des polices PDF standard (jamais d'exception sur un nom accentué ou non latin). */
const winAnsi = (s: string) => s.normalize("NFC").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");

function octets(dataUrl: string): { bytes: Uint8Array; png: boolean } {
  const m = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new Error("signature illisible");
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, png: m[1] === "png" };
}

/**
 * Produit un NOUVEAU PDF : le contrat figé (octets d'origine conservés ailleurs, jamais réécrits) avec la
 * signature du locataire posée dans le cadre prévu et la preuve (date, nom, empreinte du contrat lu).
 */
export async function apposerSignatureLocataire(
  original: Uint8Array, signature: string, zone: ZoneSignature | null | undefined,
  preuve: { nom: string; signeLe: string; empreinte: string; reference: string },
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(original, { updateMetadata: false });
  const { bytes, png } = octets(signature);
  const img = png ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const mm = 72 / 25.4;
  const pages = pdf.getPages();
  const lignes = [
    winAnsi(`Signé électroniquement par ${preuve.nom} le ${preuve.signeLe}`),
    winAnsi(`Contrat ${preuve.reference} - empreinte SHA-256 du document lu :`),
    winAnsi(preuve.empreinte),
  ];
  let page = zone ? pages[zone.page - 1] : undefined;
  let z = zone ?? null;
  if (!page || !z) {
    // Cadre introuvable : page de signature ajoutée en fin de document, jamais de superposition au hasard.
    page = pdf.addPage([595.28, 841.89]);
    z = { page: pdf.getPageCount(), x: 20, y: 40, w: 80, h: 30 };
    page.drawText("Signature du locataire", { x: 20 * mm, y: page.getHeight() - 30 * mm, size: 12, font });
  }
  const H = page.getHeight();
  const r = Math.min((z.w * mm) / img.width, (z.h * mm) / img.height);
  const iw = img.width * r, ih = img.height * r;
  page.drawImage(img, { x: z.x * mm + (z.w * mm - iw) / 2, y: H - (z.y + z.h) * mm + (z.h * mm - ih) / 2, width: iw, height: ih });
  lignes.forEach((t, i) => page!.drawText(t, { x: z!.x * mm, y: H - (z!.y + z!.h) * mm - 8 - i * 6.5, size: 5, font, color: rgb(0.25, 0.25, 0.25) }));
  return await pdf.save();
}
