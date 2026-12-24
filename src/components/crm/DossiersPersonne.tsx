import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { activerDossierCompte, estFormationPassee, libelleFormation, lireDossiersPersonne, periodeLisible } from "@/lib/inscriptionsMultiples";

interface Props {
  apprenantId: string;
  principalId: string | null;
  onOuvrirDossier?: (id: string) => void;
}

/** Sélecteur des formations d'une même personne sur la fiche CRM. Rien ne s'affiche pour une seule formation. */
export function DossiersPersonne({ apprenantId, principalId, onOuvrirDossier }: Props) {
  const queryClient = useQueryClient();
  const [activation, setActivation] = useState<string | null>(null);
  const { data, isError } = useQuery({
    queryKey: ["dossiers-personne", principalId ?? apprenantId],
    queryFn: () => lireDossiersPersonne(apprenantId, principalId),
  });
  if (isError) return <p role="alert" className="text-sm text-destructive">Les autres formations de cette personne n'ont pas pu être lues.</p>;
  if (!data || data.length < 2) return null;
  const aujourdhui = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const compte = data.some((d) => d.auth_user_id);

  const activer = async (id: string) => {
    if (activation) return;
    if (!window.confirm("Rendre le compte de connexion actif sur cette formation ? L'élève ouvrira cette formation à sa prochaine connexion. Aucune donnée n'est modifiée ni supprimée.")) return;
    setActivation(id);
    try {
      await activerDossierCompte(id);
      toast.success("Compte actif sur cette formation");
      await queryClient.invalidateQueries({ queryKey: ["dossiers-personne"] });
      await queryClient.invalidateQueries({ queryKey: ["apprenant-detail"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Changement non confirmé");
    } finally { setActivation(null); }
  };

  return (
    <section aria-label="Formations de cette personne" data-testid="dossiers-personne" className="rounded-lg border bg-card p-4 space-y-3">
      <div>
        <h3 className="text-sm font-semibold">Formations de cette personne ({data.length})</h3>
        <p className="text-xs text-muted-foreground">Un seul compte et une seule adresse e-mail ; chaque formation a son propre dossier.</p>
      </div>
      <ul className="space-y-2">
        {data.map((d) => {
          const courant = d.id === apprenantId;
          const passee = estFormationPassee(d, aujourdhui);
          return (
            <li key={d.id} className={`flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm ${courant ? "border-primary bg-primary/5" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{libelleFormation(d.formation_choisie)}</p>
                <p className="text-xs text-muted-foreground">{periodeLisible(d.date_debut_formation, d.date_fin_formation)}</p>
              </div>
              {courant && <Badge>Dossier affiché</Badge>}
              {d.auth_user_id && <Badge variant="secondary">Compte actif ici</Badge>}
              {d.statut === "prospect" && <Badge variant="outline">Prospect</Badge>}
              {d.abandonnee && <Badge variant="outline">Inscription annulée</Badge>}
              {passee && <Badge variant="outline">Terminée</Badge>}
              {!courant && onOuvrirDossier && (
                <Button size="sm" variant="outline" onClick={() => onOuvrirDossier(d.id)}>Ouvrir ce dossier</Button>
              )}
              {compte && !d.auth_user_id && d.statut !== "prospect" && !d.abandonnee && (
                <Button size="sm" variant="ghost" disabled={!!activation} onClick={() => activer(d.id)}>
                  {activation === d.id ? "Activation…" : "Activer le compte ici"}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
