import { useEffect, useState } from "react";
import { Document, Page } from "react-pdf";
import { Download, ImageOff, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ensurePdfWorker } from "@/lib/pdfWorker";
import { ajouterApercuManuel, blobPreuve, masquerApercu, openPreuveFichier, type PreuveApercu, type PreuveFichier, type QualiopiPreuve } from "@/lib/qualiopi/data";

ensurePdfWorker();

type Vignette =
  | { kind: "image"; path: string; titre: string; date: string; mention: string; fichier?: PreuveFichier; apercu?: boolean }
  | { kind: "pdf"; path: string; titre: string; date: string; mention: string; fichier: PreuveFichier; apercu?: boolean };

const estImage = (f: PreuveFichier) => /^image\//.test(f.type || "") || /\.(png|jpe?g|webp)$/i.test(f.path);
const estPdf = (f: PreuveFichier) => f.type === "application/pdf" || /\.pdf$/i.test(f.path);

/** Only authentic sources: stored dated thumbnails, the original image itself, or page 1 of the original PDF rendered live. */
export function vignettesPreuve(p: QualiopiPreuve): { vignettes: Vignette[]; sansApercu: PreuveFichier[] } {
  const apercus: PreuveApercu[] = (p.apercus || []).filter((a) => !a.masque);
  const vignettes: Vignette[] = [];
  const sansApercu: PreuveFichier[] = [];
  for (const f of p.fichiers || []) {
    const ap = apercus.filter((a) => a.source_path === f.path);
    if (ap.length) ap.forEach((a) => vignettes.push({ kind: "image", path: a.path, titre: f.nom, date: a.date_capture, mention: `${a.libelle || "Aperçu"} · ${a.origine === "manuel" ? "ajout manuel" : "généré depuis l'original"}`, fichier: f, apercu: true }));
    else if (estImage(f)) vignettes.push({ kind: "image", path: f.path, titre: f.nom, date: p.date_preuve || p.created_at.slice(0, 10), mention: "Image originale", fichier: f });
    else if (estPdf(f)) vignettes.push({ kind: "pdf", path: f.path, titre: f.nom, date: p.date_preuve || p.created_at.slice(0, 10), mention: "Page 1 de l'original (rendu à l'affichage)", fichier: f });
    else sansApercu.push(f);
  }
  apercus.filter((a) => !a.source_path).forEach((a) => vignettes.push({ kind: "image", path: a.path, titre: a.libelle || p.titre, date: a.date_capture, mention: a.origine === "manuel" ? "Capture ajoutée manuellement" : "Capture générée", apercu: true }));
  return { vignettes, sansApercu };
}

function useBlobUrl(path: string) {
  const [url, setUrl] = useState<string>("");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let u = ""; let vivant = true;
    blobPreuve(path).then((b) => { if (!vivant) return; u = URL.createObjectURL(b); setBlob(b); setUrl(u); }).catch(() => vivant && setErr(true));
    return () => { vivant = false; if (u) URL.revokeObjectURL(u); };
  }, [path]);
  return { url, blob, err };
}

function Miniature({ v, large }: { v: Vignette; large?: boolean }) {
  const { url, blob, err } = useBlobUrl(v.path);
  const w = large ? 760 : 150;
  if (err) return <div className="flex flex-col items-center justify-center text-xs text-muted-foreground" style={{ width: w, height: large ? 200 : 110 }}><ImageOff className="w-4 h-4" />Aperçu indisponible (lecture refusée)</div>;
  if (!url) return <div className="bg-muted animate-pulse" style={{ width: w, height: large ? 400 : 110 }} />;
  if (v.kind === "pdf") return <Document file={blob} loading="" error={<span className="text-xs">Aperçu indisponible</span>}><Page pageNumber={1} width={w} renderTextLayer={false} renderAnnotationLayer={false} /></Document>;
  return <img src={url} alt={`Aperçu : ${v.titre}`} style={{ width: w, maxHeight: large ? "none" : 200, objectFit: "cover", objectPosition: "top" }} />;
}

export function PreuveVignettes({ preuve, onChanged, lectureSeule }: { preuve: QualiopiPreuve; onChanged?: () => void; lectureSeule?: boolean }) {
  const { vignettes, sansApercu } = vignettesPreuve(preuve);
  const [agrandie, setAgrandie] = useState<Vignette | null>(null);
  const [dateCap, setDateCap] = useState(new Date().toISOString().slice(0, 10));
  const [envoi, setEnvoi] = useState(false);
  const manquant = vignettes.length === 0;
  if (lectureSeule && manquant) return <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1"><ImageOff className="w-3 h-3" />Aperçu indisponible{sansApercu.length ? "" : " (constat sans fichier ni capture archivé)"}</span>;
  return (
    <div className="preuve-vignettes flex flex-wrap gap-2 items-start">
      {vignettes.map((v) => (
        <figure key={v.path + v.date} className="border rounded bg-white overflow-hidden" style={{ width: 152, breakInside: "avoid" }}>
          <button type="button" className="block" title="Agrandir" onClick={() => setAgrandie(v)}><Miniature v={v} /></button>
          <figcaption className="text-[10px] leading-tight p-1">
            <span className="block font-medium truncate" title={v.titre}>{v.titre}</span>
            <span className="block">Daté : {v.date}</span>
            <span className="block text-muted-foreground">{v.mention}</span>
            {v.fichier && <button type="button" className="no-print text-primary underline inline-flex items-center gap-0.5" onClick={() => openPreuveFichier(v.fichier!).catch(() => toast.error("Ouverture impossible"))}><Download className="w-3 h-3" />Original</button>}
            {!lectureSeule && v.apercu && <button type="button" className="no-print text-destructive underline inline-flex items-center gap-0.5 ml-2" onClick={async () => {
              if (!window.confirm("Retirer cette image de l'affichage ? Elle reste conservée dans l'historique.")) return;
              try { await masquerApercu(preuve.id, v.path); toast.success("Image retirée de l'affichage (conservée)"); onChanged?.(); } catch (err) { toast.error(err instanceof Error ? err.message : "Retrait impossible"); }
            }}><Trash2 className="w-3 h-3" />Retirer</button>}
          </figcaption>
        </figure>
      ))}
      {(!lectureSeule || manquant || sansApercu.length > 0) && (
        <div className="border border-dashed rounded p-2 text-[11px] text-muted-foreground" style={{ width: 152, breakInside: "avoid" }}>
          {(manquant || sansApercu.length > 0) && <><ImageOff className="w-4 h-4 mb-1" />
          Aperçu indisponible{sansApercu.length ? ` pour : ${sansApercu.map((f) => f.nom).join(", ")}` : " (aucun fichier ni capture archivé)"}</>}
          {!lectureSeule && <div className="no-print mt-1 space-y-1">
            <label className="block">Date de la capture<Input type="date" className="h-7 text-xs" value={dateCap} onChange={(e) => setDateCap(e.target.value)} /></label>
            <label className="inline-flex items-center gap-1 text-primary cursor-pointer"><Upload className="w-3 h-3" />{envoi ? "Envoi…" : "Ajouter une image"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={envoi} onChange={async (e) => {
                const file = e.currentTarget.files?.[0]; const input = e.currentTarget; if (!file) return;
                setEnvoi(true);
                try { await ajouterApercuManuel(preuve.id, file, dateCap, "Capture ajoutée manuellement", sansApercu[0]?.path ?? null); toast.success("Capture datée ajoutée (original inchangé)"); onChanged?.(); }
                catch (err) { toast.error(err instanceof Error ? err.message : "Ajout impossible"); }
                finally { setEnvoi(false); input.value = ""; }
              }} />
            </label>
          </div>}
        </div>
      )}
      <Dialog open={!!agrandie} onOpenChange={(o) => !o && setAgrandie(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-auto">
          <DialogHeader><DialogTitle>{agrandie?.titre}</DialogTitle><DialogDescription>Daté : {agrandie?.date} · {agrandie?.mention}</DialogDescription></DialogHeader>
          {agrandie && <Miniature v={agrandie} large />}
          {agrandie?.fichier && <button type="button" className="text-sm text-primary underline inline-flex items-center gap-1" onClick={() => openPreuveFichier(agrandie.fichier!).catch(() => toast.error("Ouverture impossible"))}><Download className="w-4 h-4" />Ouvrir / télécharger l'original</button>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
