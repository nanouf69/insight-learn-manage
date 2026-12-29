import { supabase } from "@/integrations/supabase/client";
import { factureToDraftShape, generateDraftPDF } from "@/lib/pdf/draft-facture";

function enregistrer(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Lecture seule des factures demandées ; une seule manquante = erreur, jamais un lot incomplet en silence. */
async function lireFactures(ids: string[]) {
  const parId = new Map<string, any>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from("factures").select("*").in("id", ids.slice(i, i + 100));
    if (error) throw new Error("Lecture des factures impossible, réessayez.");
    for (const f of data ?? []) parId.set(f.id, f);
  }
  const manquantes = ids.filter(id => !parId.has(id)).length;
  if (manquantes) throw new Error(`${manquantes} facture(s) introuvable(s) : aucun téléchargement effectué.`);
  return ids.map(id => parId.get(id));
}
const pdf = (f: any) => generateDraftPDF(factureToDraftShape(f), { final: f.statut !== "brouillon", download: false });

/** Une facture = un PDF ; plusieurs = un seul fichier ZIP. Même PDF que dans « Toutes les factures ». */
export async function telechargerFactures(factureIds: string[], onAvance?: (faites: number) => void): Promise<number> {
  const factures = await lireFactures([...new Set(factureIds)]);
  if (!factures.length) throw new Error("Aucune facture à télécharger.");
  if (factures.length === 1) {
    const { blob, fileName } = await pdf(factures[0]);
    enregistrer(blob, fileName.replace(/[\\/:*?"<>|]/g, "-"));
    return 1;
  }
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const [i, f] of factures.entries()) {
    const { blob, fileName } = await pdf(f);
    const base = fileName.replace(/[\\/:*?"<>|]/g, "-").replace(/\.pdf$/i, "");
    let nom = `${base}.pdf`;
    for (let n = 2; zip.file(nom); n++) nom = `${base} (${n}).pdf`;
    zip.file(nom, blob);
    onAvance?.(i + 1);
    if (i % 5 === 4) await new Promise(r => setTimeout(r)); // l'écran reste utilisable pendant un gros lot
  }
  enregistrer(await zip.generateAsync({ type: "blob" }), `Factures_${factures.length}.zip`);
  return factures.length;
}
