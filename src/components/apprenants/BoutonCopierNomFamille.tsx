import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Copie uniquement le nom de famille, jamais le prénom ni la civilité
 * (règle du 09/12). Affichage seul : aucune écriture, aucune navigation.
 */
export function BoutonCopierNomFamille({
  nom,
  prenom,
  className,
}: {
  nom: string | null | undefined;
  prenom?: string | null;
  className?: string;
}) {
  const nomFamille = nom?.trim() ?? "";
  const identite = [prenom, nom].filter(Boolean).join(" ").trim() || nomFamille;

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={className ?? "shrink-0 text-primary"}
      disabled={!nomFamille}
      title="Copier le nom de famille"
      aria-label={`Copier le nom de famille de ${identite}`}
      onClick={async (event) => {
        event.stopPropagation();
        try {
          await navigator.clipboard.writeText(nomFamille);
          toast.success("Nom de famille copié");
        } catch {
          toast.error("Copie impossible : sélectionnez le nom pour le copier.");
        }
      }}
    >
      <Copy className="h-4 w-4" />
    </Button>
  );
}
