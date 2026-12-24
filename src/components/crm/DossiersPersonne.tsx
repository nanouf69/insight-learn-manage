import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { KeyRound } from "lucide-react";
import { activerDossierCompte, estFormationPassee, libelleFormation, lireDossiersPersonne, periodeLisible } from "@/lib/inscriptionsMultiples";
import { anciensNoms, compteSurAutreDossier, lireRacinesAvecCompte, lireRegroupementsActifs, nomComplet, separerFiches } from "@/lib/regroupementFiches";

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
  const racine = principalId ?? apprenantId;
  const [separation, setSeparation] = useState<string | null>(null);
  const regroupements = useQuery({
    queryKey: ["regroupements-actifs", racine],
    enabled: (data?.length ?? 0) > 1,
    queryFn: () => lireRegroupementsActifs(racine),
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

  const principale = data.find((d) => d.id === racine) ?? null;
  const separer = async (id: string) => {
    if (separation) return;
    const motif = window.prompt("Séparer ces fiches ? Les dossiers rattachés redeviennent une fiche indépendante, sans rien supprimer. Indiquez le motif (obligatoire) :");
    if (motif === null) return;
    if (motif.trim().length < 3) { toast.error("Motif obligatoire : séparation non effectuée."); return; }
    setSeparation(id);
    try {
      await separerFiches(id, motif.trim());
      toast.success("Fiches séparées : chaque fiche retrouve son état d'avant le regroupement");
      await Promise.all(["dossiers-personne", "regroupements-actifs", "racines-avec-compte", "apprenant-detail", "apprenants-crm"]
        .map((k) => queryClient.invalidateQueries({ queryKey: [k] })));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Séparation non confirmée");
    } finally { setSeparation(null); }
  };
  const dateFr = (d: string) => { const m = d.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : d; };

  return (
    <section aria-label="Formations de cette personne" data-testid="dossiers-personne" className="rounded-lg border bg-card p-4 space-y-3">
      <div>
        <h3 className="text-sm font-semibold">Formations de cette personne ({data.length})</h3>
        <p className="text-xs text-muted-foreground">Un seul compte et une seule adresse e-mail ; chaque formation a son propre dossier.</p>
        {principale && (
          <p className="text-sm" data-testid="identite-principale">
            {apprenantId === racine ? "Fiche principale" : "Dossier rattaché à la fiche principale"} : <span className="font-semibold">{nomComplet(principale)}</span>.
            {" "}Ce nom est celui de la personne sur tous ses dossiers, écrans et nouveaux documents ; il se corrige sur la fiche principale.
          </p>
        )}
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
              {d.id === racine && <Badge variant="outline">Fiche principale</Badge>}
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
      {regroupements.isError && <p role="alert" className="text-xs text-destructive">Les regroupements de fiches n'ont pas pu être lus.</p>}
      {(regroupements.data ?? []).map((r) => (
        <div key={r.id} data-testid="regroupement-actif" className="flex flex-wrap items-center gap-2 rounded-md border border-dashed p-2 text-xs">
          <p className="min-w-0 flex-1">
            Fiche en double regroupée le {dateFr(r.created_at)} ({r.dossiers.length} dossier{r.dossiers.length > 1 ? "s" : ""} rattaché{r.dossiers.length > 1 ? "s" : ""}).
            {anciensNoms(r, principale).length > 0 && <> Ancien nom de la fiche rattachée, conservé à l'historique : {anciensNoms(r, principale).join(", ")}.</>}
            {" "}En cas d'erreur, la séparation remet les fiches dans leur état d'avant, ancien nom compris.
          </p>
          <Button size="sm" variant="outline" disabled={!!separation} onClick={() => separer(r.id)}>
            {separation === r.id ? "Séparation…" : "Séparer ces fiches"}
          </Button>
        </div>
      ))}
    </section>
  );
}

interface BoutonCompteProps {
  apprenant: { id: string; auth_user_id?: string | null; dossier_principal_id?: string | null };
  onConfigurer: () => void;
  onActive?: () => void;
  className?: string;
  compact?: boolean;
}
/**
 * « Créer un compte » n'est proposé que si la personne n'a aucun compte. Quand son compte existe sur un
 * autre de ses dossiers, le bouton devient « Activer le compte ici » : un seul compte par personne.
 */
export function BoutonCompteDossier({ apprenant, onConfigurer, onActive, className, compact }: BoutonCompteProps) {
  const queryClient = useQueryClient();
  const [activation, setActivation] = useState(false);
  const racines = useQuery({ queryKey: ["racines-avec-compte"], queryFn: lireRacinesAvecCompte, staleTime: 30_000 });
  const ailleurs = compteSurAutreDossier(apprenant, racines.data);
  const activer = async () => {
    if (activation) return;
    if (!window.confirm("Cette personne a déjà un compte de connexion sur une autre de ses formations. Rendre ce compte actif sur cette formation ? Aucun nouveau compte n'est créé, aucun e-mail n'est envoyé, aucune donnée n'est modifiée.")) return;
    setActivation(true);
    try {
      await activerDossierCompte(apprenant.id);
      toast.success("Compte actif sur cette formation");
      await Promise.all(["dossiers-personne", "racines-avec-compte", "apprenant-detail"].map((k) => queryClient.invalidateQueries({ queryKey: [k] })));
      onActive?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Changement non confirmé");
    } finally { setActivation(false); }
  };
  return (
    <Button size="sm" variant={apprenant.auth_user_id || ailleurs ? "outline" : "default"} className={className} disabled={activation}
      onClick={(e) => { e.stopPropagation(); if (ailleurs) void activer(); else onConfigurer(); }}>
      <KeyRound className={compact ? "w-3.5 h-3.5" : "w-4 h-4 mr-2"} />
      {apprenant.auth_user_id ? "Configurer l'accès" : ailleurs ? "Activer le compte ici" : "Créer un compte"}
    </Button>
  );
}
