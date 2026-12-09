import { Button } from "@/components/ui/button";
import { Copy } from "lucide-react";
import { toast } from "sonner";

/** Uses the existing admin CRM navigation; never edits the reservation. */
export function PratiqueApprenantLink({ apprenant, onOuvrir }: {
  apprenant: { id: string; nom?: string | null; prenom?: string | null };
  onOuvrir?: (id: string) => void;
}) {
  const nom = `${apprenant.nom?.toUpperCase() ?? ""} ${apprenant.prenom ?? ""}`.trim();
  return (
    <div className="flex min-w-0 flex-1 items-start gap-1">
    {!onOuvrir || !apprenant.id ? <span className="min-w-0 flex-1 select-text break-words text-sm font-semibold leading-tight lg:text-[11px]">{nom}</span> : (
    <Button type="button" variant="link" title="Ouvrir la fiche CRM"
      aria-label={`Ouvrir la fiche CRM de ${nom}`}
      onClick={() => onOuvrir(apprenant.id)}
      className="block h-auto min-w-0 flex-1 whitespace-normal break-words p-0 text-left text-sm font-semibold leading-tight lg:text-[11px]">
      {nom}
    </Button>
    )}
    <Button type="button" variant="ghost" size="icon"
      className="h-8 w-8 shrink-0 text-primary lg:h-4 lg:w-4"
      title="Copier le nom de famille" aria-label={`Copier le nom de famille de ${nom}`}
      disabled={!apprenant.nom?.trim()}
      onClick={async (event) => {
        event.stopPropagation();
        try {
          await navigator.clipboard.writeText(apprenant.nom?.trim() ?? "");
          toast.success("Nom de famille copié");
        } catch {
          toast.error("Copie impossible : sélectionnez le nom pour le copier.");
        }
      }}>
      <Copy className="h-3 w-3" />
    </Button>
    </div>
  );
}