import JSZip from "jszip";
import { blobPreuve } from "./data";
import { blobOrigineReference, peutResoudreOrigine, resoudreOrigineReference } from "./origineReference";
import type { QualiopiPreuve } from "./data";

const sur = (s: string) => s.replace(/[^\w.\-() ]+/g, "_").replace(/\s+/g, " ").trim().slice(0, 80) || "document";

/**
 * ZIP des originaux réellement lisibles d'un indicateur + manifest daté.
 * Un fichier illisible est déclaré dans le manifest, jamais remplacé ni inventé.
 */
export async function construireZipPreuves(indicateur: number, preuves: QualiopiPreuve[]): Promise<Blob> {
  const zip = new JSZip();
  const lignes: string[] = [
    `Indicateur ${indicateur} — originaux réellement lisibles`,
    `Généré le ${new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}`,
    `Preuves enregistrées : ${preuves.length}`,
    "",
  ];
  let ajoutes = 0;
  let lus = 0;

  for (const [i, p] of preuves.entries()) {
    const entete = `${String(i + 1).padStart(3, "0")} — ${p.titre}${p.date_preuve ? ` (${p.date_preuve})` : ""}`;
    const fichiers = p.fichiers || [];
    const refs = peutResoudreOrigine(p) ? await resoudreOrigineReference(p).catch(() => null) : [];
    lignes.push(entete, `  Emplacement : ${p.emplacement || "—"}`, `  Source : ${p.source_type}`);

    if (!fichiers.length && !refs?.length) {
      lignes.push("  Aucun fichier archivé ni original référencé : constat ou référence seule.");
      continue;
    }

    for (const f of fichiers) {
      try {
        const blob = await blobPreuve(f.path);
        zip.file(`${sur(entete)}/${sur(f.nom)}`, blob);
        ajoutes++;
        lignes.push(`  Original archivé : ${f.nom} (${blob.size} octets)`);
      } catch {
        lus++;
        lignes.push(`  Original archivé ILLISIBLE : ${f.nom} — chemin ${f.path}`);
      }
    }

    for (const o of refs || []) {
      try {
        const blob = await blobOrigineReference(o);
        zip.file(`${sur(entete)}/${sur(o.nom)}`, blob);
        ajoutes++;
        lignes.push(`  Original référencé : ${o.nom} (${blob.size} octets)`);
      } catch {
        lus++;
        lignes.push(`  Original référencé ILLISIBLE : ${o.nom}`);
      }
    }
    lignes.push("");
  }

  lignes.push(`Fichiers ajoutés à l'archive : ${ajoutes}`, `Fichiers illisibles non ajoutés : ${lus}`,
    "Un fichier illisible n'est jamais remplacé par une capture ni une reconstitution.");
  zip.file("manifest.txt", lignes.join("\n"));
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}
