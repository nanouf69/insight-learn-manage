import { clicLienPreuve, ouvrirLienPreuve } from "@/lib/qualiopi/lienStockage";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ExternalLink, Eye } from "lucide-react";
import { toast } from "sonner";
import { openPreuveFichier, type QualiopiPreuve } from "@/lib/qualiopi/data";
import { PreuveVignettes } from "./PreuveVignettes";
import { lienCliquable } from "./PreparationAuditDiscours";
import { PreuveOrigineReferencee } from "./PreuveOrigineReferencee";

/** Consultation only: never writes or reconstructs the referenced evidence. */
export function PreuveConsultation({ preuve }: { preuve: QualiopiPreuve }) {
  const lien = preuve.lien_url;
  const url = lien && !lien.startsWith("//") ? lienCliquable(lien) : null;
  const champs = [
    ["Description", preuve.description],
    ["Ce que démontre la preuve", preuve.ce_que_demontre],
    ["Emplacement", preuve.emplacement],
    ["Source", preuve.source_libelle],
    ["Remarque enregistrée", preuve.remarque_interne],
  ];
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="link" className="h-auto p-0 text-left whitespace-normal inline font-semibold text-foreground underline decoration-dotted underline-offset-4 hover:text-primary" aria-label={`Consulter : ${preuve.titre}`}>
          {preuve.titre}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[85dvh] overflow-y-auto break-words">
        <DialogHeader>
          <DialogTitle className="pr-6 leading-snug">{preuve.titre}</DialogTitle>
          <DialogDescription>
            {preuve.fichiers.length ? "Preuve avec original joint" : "Constat / référence — fiche enregistrée"}
            {preuve.date_preuve ? ` · ${preuve.date_preuve}` : ""}
          </DialogDescription>
        </DialogHeader>
        <dl className="space-y-4 text-sm">
          {champs.map(([label, valeur]) => valeur ? <div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap mt-1">{valeur}</dd></div> : null)}
        </dl>
        {url && <Button asChild variant="outline" className="w-fit max-w-full"><a href={url} target="_blank" rel="noreferrer" onClick={(e) => clicLienPreuve(e, url, (e) => toast.error((e as Error)?.message || "Ouverture impossible"))}><ExternalLink className="w-4 h-4 mr-2 shrink-0" />Ouvrir la source référencée</a></Button>}
        <div className="space-y-2">
          {preuve.fichiers.map((f) => <Button key={f.path} variant="outline" className="h-auto py-2 whitespace-normal text-left max-w-full" onClick={() => openPreuveFichier(f).catch((e) => toast.error(e instanceof Error ? e.message : "Ouverture impossible"))}><Eye className="w-4 h-4 mr-2 shrink-0" />{f.nom}</Button>)}
          <PreuveOrigineReferencee preuve={preuve} />
          <PreuveVignettes preuve={preuve} lectureSeule />
        </div>
      </DialogContent>
    </Dialog>
  );
}