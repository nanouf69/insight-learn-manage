import { Button } from "@/components/ui/button";

/** Uses the existing admin CRM navigation; never edits the reservation. */
export function PratiqueApprenantLink({ apprenant, onOuvrir }: {
  apprenant: { id: string; nom?: string | null; prenom?: string | null };
  onOuvrir?: (id: string) => void;
}) {
  const nom = `${apprenant.nom?.toUpperCase() ?? ""} ${apprenant.prenom ?? ""}`.trim();
  if (!onOuvrir || !apprenant.id) return <span className="min-w-0 flex-1 break-words text-sm font-semibold leading-tight lg:text-[11px]">{nom}</span>;
  return (
    <Button type="button" variant="link" title="Ouvrir la fiche CRM"
      aria-label={`Ouvrir la fiche CRM de ${nom}`}
      onClick={() => onOuvrir(apprenant.id)}
      className="block h-auto min-w-0 flex-1 whitespace-normal break-words p-0 text-left text-sm font-semibold leading-tight lg:text-[11px]">
      {nom}
    </Button>
  );
}