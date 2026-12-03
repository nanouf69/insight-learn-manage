import { supabase } from "@/integrations/supabase/client";
import type { QualiopiPreuve } from "./data";

/**
 * Original conservé dans son propre module (agrément, documents à signer, dossier fournisseur) :
 * il est lu en place, jamais copié ni déplacé vers l'espace Qualiopi.
 */
export type OrigineFichier =
  | { kind: "prive"; bucket: string; path: string; nom: string }
  | { kind: "public"; url: string; nom: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const basename = (p: string) => decodeURIComponent(p.split("/").pop() || p);

/** Tables whose rows really hold a stored file. Anything else stays a constat with nothing to download. */
type TableFichiers = "agrement_pieces_fichiers" | "documents_a_signer" | "fournisseur_documents";

export function estTableFichiers(t: string | null | undefined): t is TableFichiers {
  return t === "agrement_pieces_fichiers" || t === "documents_a_signer" || t === "fournisseur_documents";
}

/** Projection d'une ligne déjà lue : table inconnue = aucun original, jamais une supposition. */
export function fichiersDepuisSource(table: string, row: any): OrigineFichier[] {
  if (!row) return [];
  if (table === "agrement_pieces_fichiers") {
    return row.masque || !row.storage_path ? [] : [{ kind: "prive", bucket: "agrements", path: row.storage_path, nom: row.nom_fichier || basename(row.storage_path) }];
  }
  if (table === "documents_a_signer") {
    return row.file_path ? [{ kind: "prive", bucket: "documents-a-signer", path: row.file_path, nom: basename(row.file_path) }] : [];
  }
  if (table === "fournisseur_documents") {
    if (!row.url) return [];
    const nom = row.nom_fichier || basename(row.url);
    // Le bucket fournisseur-documents est privé : une ancienne URL « public » renvoie 400, on lit l'objet en place.
    const m = /\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/([^?#]+)/.exec(row.url);
    if (m) return [{ kind: "prive", bucket: m[1], path: decodeURIComponent(m[2]), nom }];
    return [{ kind: "public", url: row.url, nom }];
  }
  return [];
}

export function sourceFichiersConnue(p: Pick<QualiopiPreuve, "source_table" | "source_id">): boolean {
  return estTableFichiers(p.source_table) && !!p.source_id && UUID.test(p.source_id);
}

/** Réservé aux preuves sans fichier archivé : l'original reste dans son dossier d'origine. */
export function peutResoudreOrigine(p: Pick<QualiopiPreuve, "fichiers" | "source_table" | "source_id">): boolean {
  return (p.fichiers?.length ?? 0) === 0 && sourceFichiersConnue(p);
}

/** Lecture d'une ligne source : une erreur de lecture est une erreur, jamais une absence de fichier. */
async function lireLigneSource(table: TableFichiers, id: string): Promise<any | null> {
  if (table === "agrement_pieces_fichiers") {
    const { data, error } = await supabase.from("agrement_pieces_fichiers").select("storage_path,nom_fichier,masque").eq("id", id).maybeSingle();
    if (error) throw error;
    return data;
  }
  if (table === "documents_a_signer") {
    const { data, error } = await supabase.from("documents_a_signer").select("file_path,nom").eq("id", id).maybeSingle();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase.from("fournisseur_documents").select("url,nom_fichier").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

const cache = new Map<string, OrigineFichier[]>();

export async function resoudreOrigineReference(p: QualiopiPreuve): Promise<OrigineFichier[]> {
  if (!peutResoudreOrigine(p)) return [];
  const table = p.source_table as TableFichiers;
  const cle = `${table}:${p.source_id}`;
  const dejaVu = cache.get(cle);
  if (dejaVu) return dejaVu;
  const ligne = await lireLigneSource(table, p.source_id as string);
  const fichiers = fichiersDepuisSource(table, ligne);
  cache.set(cle, fichiers);
  return fichiers;
}

export async function blobOrigineReference(o: OrigineFichier): Promise<Blob> {
  if (o.kind === "public") {
    const res = await fetch(o.url);
    if (!res.ok) throw new Error(`Lecture impossible (${res.status})`);
    return res.blob();
  }
  const { data, error } = await supabase.storage.from(o.bucket).download(o.path);
  if (error || !data) throw error || new Error("Lecture impossible");
  return data;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function telechargerOrigineReference(o: OrigineFichier) {
  downloadBlob(await blobOrigineReference(o), o.nom);
}
