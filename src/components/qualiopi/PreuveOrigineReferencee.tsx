import { useEffect, useState } from "react";
import { Download, FileWarning, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import {
  peutResoudreOrigine,
  resoudreOrigineReference,
  telechargerOrigineReference,
  type OrigineFichier,
} from "@/lib/qualiopi/origineReference";
import type { QualiopiPreuve } from "@/lib/qualiopi/data";

/**
 * Original rangé dans un autre module du CRM (agrément, documents à signer, fournisseur) :
 * bouton de téléchargement en lecture en place, sans copie dans l'espace Qualiopi.
 */
export function PreuveOrigineReferencee({ preuve }: { preuve: QualiopiPreuve }) {
  const [etat, setEtat] = useState<{ charg: boolean; erreur: string; fichiers: OrigineFichier[] }>({
    charg: false,
    erreur: "",
    fichiers: [],
  });
  const [envoi, setEnvoi] = useState<string>("");

  useEffect(() => {
    let vif = true;
    setEtat({ charg: false, erreur: "", fichiers: [] });
    if (!peutResoudreOrigine(preuve)) return;
    resoudreOrigineReference(preuve)
      .then((f) => vif && setEtat({ charg: true, erreur: "", fichiers: f }))
      .catch((e) => vif && setEtat({ charg: true, erreur: e?.message || "Lecture impossible", fichiers: [] }));
    return () => { vif = false; };
  }, [preuve.id, preuve.source_table, preuve.source_id, preuve.fichiers?.length]);

  if (!peutResoudreOrigine(preuve)) return null;
  if (!etat.charg && !etat.erreur) return <span className="text-[11px] text-muted-foreground">Recherche de l'original référencé…</span>;
  if (etat.erreur) return <span className="text-[11px] text-destructive inline-flex items-center gap-1"><FileWarning className="w-3 h-3" />Original référencé illisible : {etat.erreur}</span>;
  if (!etat.fichiers.length) return null;

  return (
    <div className="mt-1 space-y-0.5">
      {etat.fichiers.map((f) => (
        <button
          key={f.kind === "public" ? f.url : f.path}
          type="button"
          className="block text-xs text-primary underline text-left inline-flex items-center gap-1"
          disabled={envoi === f.nom}
          onClick={async () => {
            setEnvoi(f.nom);
            try { await telechargerOrigineReference(f); }
            catch (e) { toast.error(e instanceof Error ? e.message : "Téléchargement impossible"); }
            finally { setEnvoi(""); }
          }}
        >
          <Download className="w-3 h-3" />
          {envoi === f.nom ? "Téléchargement…" : `Télécharger l'original référencé : ${f.nom}`}
          <span className="text-muted-foreground no-print">(rangé dans un autre module, lu en place)</span>
        </button>
      ))}
      <span className="block text-[10px] text-muted-foreground">
        <ExternalLink className="w-3 h-3 inline mr-1" />Aucune copie n'est créée dans l'espace Qualiopi.
      </span>
    </div>
  );
}
