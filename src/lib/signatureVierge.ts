import { decode } from 'fast-png';
import { aImageSignatureEmargement } from '@/lib/preuveSignatureEmargement';

/**
 * Image de signature VIERGE : PNG entièrement transparent (aucun pixel tracé).
 * Règle stricte et prudente : une image illisible, opaque ou portant le moindre trait
 * n'est jamais considérée comme vierge (une preuve existante n'est jamais requalifiée à tort).
 * Même règle que supabase/functions/save-emargement-apprenant/signatureVide.ts (signatureVierge).
 */
const cache = new Map<string, boolean>();

export function signatureTransparente(dataUrl?: string | null): boolean {
  const s = (dataUrl ?? '').trim();
  if (!s) return false;
  const connu = cache.get(s);
  if (connu !== undefined) return connu;
  let vierge = false;
  const m = /^data:image\/png;base64,([a-z0-9+/=\s]+)$/i.exec(s);
  if (m) {
    try {
      const bin = Uint8Array.from(atob(m[1].replace(/\s/g, '')), c => c.charCodeAt(0));
      const img = decode(bin);
      if (img.channels === 4 && img.data.length > 0) {
        vierge = true;
        for (let i = 3; i < img.data.length; i += 4) if (img.data[i] > 0) { vierge = false; break; }
      }
    } catch { vierge = false; }
  }
  if (cache.size > 500) cache.clear();
  cache.set(s, vierge);
  return vierge;
}

/**
 * Feuille enregistrée SANS signature valide : texte présent mais refusé par le validateur du centre
 * (même règle que public.presentiel_signature_valide : format image + images vides connues), ou PNG
 * entièrement transparent. Ce créneau reste « à signer » ; une absence se lit séparément (absent = true).
 */
export function signatureVierge(dataUrl?: string | null): boolean {
  const s = dataUrl ?? '';
  if (!s.trim()) return false;
  return !aImageSignatureEmargement({ signature_data_url: s }) || signatureTransparente(s);
}

/** Signature valide : texte présent, acceptée par le validateur du centre et portant au moins un trait. */
export const signatureTracee = (dataUrl?: string | null): boolean => Boolean((dataUrl ?? '').trim()) && !signatureVierge(dataUrl);
