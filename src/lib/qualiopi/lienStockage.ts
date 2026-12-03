import type { MouseEvent } from "react";
import { supabase } from "@/integrations/supabase/client";

const STOCKAGE = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/([^?#]+)/;

/** URL d'objet de stockage (ancienne URL « public » d'un bucket devenu privé) → bucket + chemin. */
export function objetStockage(url: string | null | undefined): { bucket: string; path: string } | null {
  const m = url ? STOCKAGE.exec(url) : null;
  return m ? { bucket: m[1], path: decodeURIComponent(m[2]) } : null;
}

/** Ouvre un lien de preuve : un objet de stockage est relu en place par lien signé (jamais copié). */
export async function ouvrirLienPreuve(url: string): Promise<void> {
  const objet = objetStockage(url);
  if (!objet) { window.open(url, "_blank", "noopener"); return; }
  const fenetre = window.open("", "_blank");
  const { data, error } = await supabase.storage.from(objet.bucket).createSignedUrl(objet.path, 600);
  if (error || !data?.signedUrl) { fenetre?.close(); throw error ?? new Error("Lecture impossible"); }
  if (fenetre) fenetre.location.href = data.signedUrl; else window.location.assign(data.signedUrl);
}

/** onClick pour <a href> : intercepte seulement les liens de stockage. */
export function clicLienPreuve(event: MouseEvent<HTMLAnchorElement>, url: string, onErreur: (e: unknown) => void) {
  if (!objetStockage(url)) return;
  event.preventDefault();
  ouvrirLienPreuve(url).catch(onErreur);
}
