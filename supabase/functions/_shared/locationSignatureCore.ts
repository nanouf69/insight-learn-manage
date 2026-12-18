/** Rental signing circuit (frozen PDF, personal link, client signature). Dependencies are injected: testable without network. */
import { blocagesEnvoiLocation, EXAMENS_LOCATION, type ResumeEnvoiLocation } from './contratLocationEnvoi.ts';
import { validerSignaturePng } from './signaturePng.ts';

export { LOCATION_SIGNATURE_ACTIVE } from './locationSignatureFlag.ts';
export const LOCATION_MODEL = 'contrat_location';
export interface LocationFrozen {
  id: string; learnerId: string; recipient: string; fingerprint: string;
  pdfPath: string; status: 'prepare' | 'envoye' | 'signe';
  delivery: 'prepare' | 'envoye' | 'en_cours' | 'indetermine';
  signature?: string; signedAt?: string;
}
export interface LocationSigningDeps {
  read(id: string): Promise<LocationFrozen | null>;
  verify(doc: LocationFrozen): Promise<boolean>;
  claim(id: string, expected: LocationFrozen['delivery']): Promise<boolean>;
  mail(doc: LocationFrozen, operation: string): Promise<'accepted' | 'refused' | 'unknown'>;
  finishMail(id: string, result: 'accepted' | 'refused' | 'unknown', previous: 'prepare' | 'envoye'): Promise<boolean>;
  /** Atomic append-only receipt + compare-and-set on unsigned document; preserves original bytes. */
  sign(id: string, fingerprint: string, png: string, operation: string): Promise<boolean>;
}
export async function sendLocation(deps: LocationSigningDeps, id: string, operation: string, resend = false) {
  const d = await deps.read(id);
  if (!d || d.status === 'signe' || !operation || !(await deps.verify(d))) return { state: 'blocked' };
  const expected = resend ? 'envoye' : 'prepare';
  if (d.delivery !== expected || (resend && d.status !== 'envoye')) return { state: 'blocked' };
  if (!(await deps.claim(id, expected))) return { state: 'busy' };
  let result: 'accepted' | 'refused' | 'unknown';
  try { result = await deps.mail(d, operation); } catch { result = 'unknown'; }
  const confirmed = await deps.finishMail(id, result, expected);
  return { state: confirmed ? result : 'unknown' };
}
export async function signLocation(deps: LocationSigningDeps, id: string, p: {
  fingerprint: string; signature: string; consent: boolean; operation: string;
}) {
  const d = await deps.read(id);
  if (!d || !(await deps.verify(d)) || d.fingerprint !== p.fingerprint) return { state: 'blocked' };
  if (d.status === 'signe') return { state: 'already_signed' };
  if (d.status !== 'envoye' || !p.consent || !p.operation) return { state: 'blocked' };
  const png = await validerSignaturePng(p.signature);
  if (!png.ok) return { state: 'invalid_signature' };
  return { state: await deps.sign(d.id, d.fingerprint, p.signature, p.operation) ? 'signed' : 'unconfirmed' };
}

// ---------- Stored row <-> circuit state ----------
export interface LocationRow {
  id: string; token: string; statut: string; apprenant_id: string | null; modele_code: string | null; modele_version: string | null;
  texte_fige: string | null; texte_empreinte: string | null; identite_figee: { nom?: string; email?: string; reference?: string } | null;
  mail_objet_fige: string | null; mail_html_fige: string | null; envoi_etat: string | null; envoi_tente_le: string | null;
  envoye_le: string | null; envoi_erreur: string | null; signed_at: string | null; signe_le_paris: string | null;
  reponses: Record<string, unknown> | null; file_path: string; destinataire_nom: string | null; destinataire_email: string | null;
}
/** The link opens only once a send was attempted or confirmed, or after signature. */
export const locationLinkActive = (r: LocationRow) => r.modele_code === LOCATION_MODEL && (r.statut === 'signe' || !!r.envoye_le || !!r.envoi_tente_le);
export function rowToFrozen(r: LocationRow): LocationFrozen {
  const delivery = r.envoi_etat === 'envoye' ? 'envoye' : r.envoi_etat === 'prepare' ? 'prepare' : r.envoi_etat === 'indetermine' ? 'indetermine' : 'en_cours';
  // A mail with an unknown outcome may have arrived: the recipient can still sign through the link.
  const status = r.statut === 'signe' ? 'signe' : r.statut === 'envoye' || r.envoi_etat === 'indetermine' ? 'envoye' : 'prepare';
  return { id: r.id, learnerId: r.apprenant_id ?? '', recipient: r.destinataire_email ?? '', fingerprint: r.texte_empreinte ?? '', pdfPath: r.file_path, status, delivery };
}

// ---------- Preparation (admin) ----------
export interface LocationPrepareDeps {
  now(): Date;
  newToken(): string;
  publicLink(token: string): string;
  /** Original PDF bytes from private storage, or null. */
  download(path: string): Promise<Uint8Array | null>;
  sha256(bytes: Uint8Array): Promise<string>;
  /** Insert-only; returns null when the same frozen PDF already exists for this learner. */
  insert(row: Record<string, unknown>): Promise<{ id: string } | null>;
  findByFingerprint(learnerId: string, fingerprint: string): Promise<{ id: string } | null>;
  journal(operation: string, docId: string | null, learnerId: string, after: unknown): Promise<void>;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const frDate = (iso: string) => iso.split('-').reverse().join('/');
export const MAX_PDF_LOCATION = 5_000_000;

export async function prepareLocation(deps: LocationPrepareDeps, p: {
  learnerId: string; adminId: string; pdfPath: string; resume: ResumeEnvoiLocation; active: boolean;
}): Promise<{ etat: 'prepare' | 'existant'; docId: string } | { etat: 'bloque'; raisons: string[] }> {
  const bloque = (...raisons: string[]) => ({ etat: 'bloque' as const, raisons });
  if (!p.active) return bloque('Envoi par mail non activé.');
  const raisons = blocagesEnvoiLocation(p.resume);
  if (raisons.length) return bloque(...raisons);
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(p.resume.version)) return bloque('Version du contrat illisible.');
  // The frozen file must live in this learner's private folder: no other dossier's document can be attached.
  if (!new RegExp(`^location/${p.learnerId}/[0-9a-f-]{36}\\.pdf$`, 'i').test(p.pdfPath)) return bloque('Emplacement du contrat refusé.');
  const bytes = await deps.download(p.pdfPath);
  if (!bytes || bytes.length < 1000 || bytes.length > MAX_PDF_LOCATION || String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') return bloque('Contrat PDF illisible : rien n\'est préparé.');
  const fingerprint = await deps.sha256(bytes);
  const existing = await deps.findByFingerprint(p.learnerId, fingerprint);
  if (existing) return { etat: 'existant', docId: existing.id };
  const now = deps.now();
  const reference = `LOC-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${fingerprint.slice(0, 8).toUpperCase()}`;
  const nom = p.resume.client.nom.trim(), email = p.resume.client.email.trim();
  const examen = EXAMENS_LOCATION[p.resume.examen as 'taxi' | 'vtc'].libelle;
  const token = deps.newToken();
  const objet = 'Votre contrat de location à signer — FTRANSPORT';
  const html = `<p>Bonjour ${esc(nom)},</p><p>Merci de lire votre contrat de location de véhicule pour votre examen ${esc(examen)} du ${esc(frDate(p.resume.dateExamen))} (référence ${esc(reference)}) et ses annexes, puis de le signer électroniquement depuis votre lien personnel :</p><p><a href="${deps.publicLink(token)}">Lire et signer mon contrat</a></p><p>Après confirmation de votre signature, vous pourrez consulter et télécharger votre contrat signé depuis ce même lien.</p>`;
  const texte = JSON.stringify({ resume: p.resume, zoneSignature: p.resume.zoneSignature ?? null, pdf: { chemin: p.pdfPath, sha256: fingerprint, octets: bytes.length }, prepare_le: now.toISOString() });
  const inserted = await deps.insert({
    nom: `Contrat de location – ${nom}`, file_path: p.pdfPath, champs: [], destinataire_nom: nom, destinataire_email: email,
    statut: 'prepare', envoi_etat: 'prepare', modele_code: LOCATION_MODEL, modele_version: p.resume.version, cle_envoi: fingerprint,
    texte_fige: texte, texte_empreinte: fingerprint, identite_figee: { nom, email, reference },
    mail_objet_fige: objet, mail_html_fige: html, apprenant_id: p.learnerId, token, created_by: p.adminId,
  });
  if (!inserted) {
    const winner = await deps.findByFingerprint(p.learnerId, fingerprint);
    return winner ? { etat: 'existant', docId: winner.id } : bloque('Enregistrement impossible.');
  }
  await deps.journal('contrat_location.prepare', inserted.id, p.learnerId, { reference, empreinte: fingerprint, version: p.resume.version, destinataire: email, accord_ecrit_assureur: p.resume.accordEcritAssureur });
  return { etat: 'prepare', docId: inserted.id };
}
