export interface CategorieDocumentInscription {
  id: string;
  title: string;
  description: string;
  required: boolean;
  needsValidation: boolean;
}

export const DOCUMENT_CATEGORIES: CategorieDocumentInscription[] = [
  { id: 'piece_identite', title: "Pièce d'identité", description: "Carte d'identité ou passeport en cours de validité", required: true, needsValidation: true },
  { id: 'piece_identite_recto', title: "Pièce d'identité — Recto", description: "Face avant de la carte d'identité ou passeport", required: true, needsValidation: true },
  { id: 'piece_identite_verso', title: "Pièce d'identité — Verso", description: "Face arrière de la carte d'identité ou passeport", required: true, needsValidation: true },
  { id: 'permis_conduire', title: 'Permis de conduire', description: 'Hors période probatoire', required: true, needsValidation: true },
  { id: 'justificatif_domicile', title: 'Justificatif de domicile', description: 'De moins de 3 mois (facture EDF, eau, téléphone...)', required: true, needsValidation: true },
  { id: 'photo_identite', title: "Photo d'identité", description: 'Fond clair obligatoire — uniquement la tête', required: true, needsValidation: false },
  { id: 'signature', title: 'Signature', description: 'Signature manuscrite réelle du stagiaire sur papier blanc', required: true, needsValidation: false },
];

export const CATEGORIES_IMPORT_MULTIPLE: CategorieDocumentInscription[] = [
  ...DOCUMENT_CATEGORIES,
  { id: 'custom', title: 'Autre document', description: 'Document supplémentaire', required: false, needsValidation: false },
];

export const IMPORT_DOCUMENT_ACCEPT = '.pdf,.jpg,.jpeg,.png,.heic,.heif,.webp,.bmp,.tiff,.tif,.gif';
export const IMPORT_DOCUMENT_MAX_MB = 10;
export const IMPORT_DOCUMENT_MAX_BYTES = IMPORT_DOCUMENT_MAX_MB * 1024 * 1024;
const EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'bmp', 'tiff', 'tif', 'gif'];
const MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp', 'image/bmp', 'image/tiff', 'image/gif'];

export function extensionDocument(nom: string): string {
  return nom.toLowerCase().split('.').pop() ?? '';
}

export function validerDocumentImport(file: { name: string; size: number; type: string }, categorie?: string | null): string | null {
  if (file.size > IMPORT_DOCUMENT_MAX_BYTES) return `Fichier trop volumineux (max ${IMPORT_DOCUMENT_MAX_MB} Mo)`;
  const ext = extensionDocument(file.name);
  if (!EXTENSIONS.includes(ext) || (!MIME_TYPES.includes(file.type) && !EXTENSIONS.includes(ext))) return 'Format non accepté : PDF, JPG, PNG, HEIC, WebP, BMP, GIF ou TIFF requis';
  if (categorie === 'photo_identite' && ext === 'pdf') return "La photo d'identité doit être une image, pas un PDF";
  return null;
}

const normaliser = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Filename-only hint. Ambiguous or generic names deliberately return null. */
export function proposerCategorieDocument(nomFichier: string): string | null {
  const nom = normaliser(nomFichier.replace(/\.[^.]+$/, ''));
  const candidats = new Set<string>();
  if (/\b(recto|face avant)\b/.test(nom)) candidats.add('piece_identite_recto');
  if (/\b(verso|face arriere)\b/.test(nom)) candidats.add('piece_identite_verso');
  if (/\bpermis\b/.test(nom)) candidats.add('permis_conduire');
  if (/\b(domicile|edf|electricite|facture eau|facture telephone)\b/.test(nom)) candidats.add('justificatif_domicile');
  if (/\bphoto(?: d | )identite\b/.test(nom)) candidats.add('photo_identite');
  if (/\bsignature\b/.test(nom)) candidats.add('signature');
  if (!candidats.has('piece_identite_recto') && !candidats.has('piece_identite_verso') && /\b(cni|passeport|carte identite|piece identite)\b/.test(nom)) candidats.add('piece_identite');
  return candidats.size === 1 ? [...candidats][0] : null;
}

export function nomFichierImportMultiple(categorie: string, empreinte: string, nomOriginal: string): string {
  const ext = extensionDocument(nomOriginal).replace(/[^a-z0-9]/g, '');
  return `multi_${categorie}_${empreinte}.${ext}`;
}

export function choisirDocumentPrincipal<T extends { statut?: string | null; created_at?: string | null }>(rows: T[]): T | undefined {
  return [...rows].sort((a, b) => {
    if ((a.statut === 'valid') !== (b.statut === 'valid')) return a.statut === 'valid' ? -1 : 1;
    return String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''));
  })[0];
}

async function bytesDuFichier(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => reader.result instanceof ArrayBuffer ? resolve(reader.result) : reject(new Error('Lecture binaire impossible'));
    reader.onerror = () => reject(reader.error ?? new Error('Lecture binaire impossible'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function empreinteSha256(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await bytesDuFichier(blob));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/** Une pièce d'identité complète valide dispense du recto et du verso séparés (affichage/compteur seulement). */
export function appliquerDispenseRectoVerso<T extends { id: string; required: boolean; uploaded: boolean; status?: string }>(docs: T[]): T[] {
  const entiere = docs.find(d => d.id === 'piece_identite');
  if (!(entiere?.uploaded && entiere.status === 'valid')) return docs;
  return docs.map(d => (d.id === 'piece_identite_recto' || d.id === 'piece_identite_verso') ? { ...d, required: false } : d);
}
