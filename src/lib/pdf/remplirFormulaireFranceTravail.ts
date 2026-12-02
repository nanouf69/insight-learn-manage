import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import tamponImage from '@/assets/tampon-entreprise.png';

export const EN_FORMATION = 'En formation';

const jourParis = (v: string | number | Date | null | undefined): string | null => {
  if (v == null || v === '') return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(d);
};
export const formatFr = (iso: string) => iso.split('-').reverse().join(' / ');

export function estElearning(a: any): boolean {
  const t = String(a?.type_apprenant || a?.formation_choisie || '').toLowerCase().trim();
  if (t.includes('presentiel')) return false;
  return t.includes('elearning') || t.includes('e-learning') || /-e$/.test(t);
}

/**
 * Règle FTRANSPORT (02/12/2026) :
 * - présentiel : début = date de début CPF (date_debut_formation), fin = journée d'entraînement pratique ;
 * - e-learning : début/fin = première/dernière activité pédagogique prouvée, jamais après la fin de formation CRM ;
 * - tant qu'aucune journée d'entraînement n'a eu lieu : fin = « En formation ».
 * Aucune date inventée : valeur absente = null (ligne laissée vide).
 */
export function datesStageFranceTravail(p: {
  apprenant: any; premiereActivite?: string | null; derniereActivite?: string | null;
  datesPratique: (string | null)[]; aujourdhui: string;
}): { debut: string | null; fin: string | null } {
  const finCrm = jourParis(p.apprenant?.date_fin_formation);
  const pratiquesPassees = p.datesPratique.map(jourParis).filter((d): d is string => !!d && d <= p.aujourdhui).sort();
  const pratique = pratiquesPassees.at(-1) ?? null;
  const borne = (d: string | null) => (d && finCrm && d > finCrm ? finCrm : d);
  if (estElearning(p.apprenant)) {
    const debut = borne(jourParis(p.premiereActivite));
    if (!pratique) return { debut, fin: EN_FORMATION };
    return { debut, fin: borne(jourParis(p.derniereActivite)) };
  }
  const debut = jourParis(p.apprenant?.date_debut_formation);
  return { debut, fin: pratique ?? EN_FORMATION };
}

/** Remplit le formulaire officiel France Travail reçu par l'élève (dernière page) : 3 premières lignes, date du jour, cachet. */
export async function remplirFormulaireFranceTravail(fichier: ArrayBuffer, v: {
  debut: string | null; fin: string | null; heures: number | null; aujourdhui: string;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(fichier);
  const page = pdf.getPages().at(-1)!;
  const H = page.getHeight();
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ecrire = (texte: string, x: number, haut: number, largeurBlanc: number) => {
    page.drawRectangle({ x: x - 1, y: H - haut - 10.5, width: largeurBlanc, height: 11, color: rgb(1, 1, 1) });
    page.drawText(texte, { x, y: H - haut - 8, size: 10, font, color: rgb(0, 0, 0.55) });
  };
  const val = (d: string | null) => (d === EN_FORMATION ? EN_FORMATION : d ? formatFr(d) : null);
  const deb = val(v.debut); const fin = val(v.fin);
  if (deb) ecrire(deb, 171.75, 155.38, 62);
  if (fin) ecrire(fin, 171.75, 178.66, 62);
  if (v.heures != null) ecrire(String(v.heures), 171.63, 201.94, 24);
  ecrire(formatFr(v.aujourdhui), 70.89, 388.18, 66);
  const png = await (await fetch(tamponImage)).arrayBuffer();
  const img = await pdf.embedPng(png);
  const w = 140; const h = (img.height / img.width) * w;
  page.drawImage(img, { x: 345, y: H - 452 - h, width: w, height: h });
  return pdf.save();
}
