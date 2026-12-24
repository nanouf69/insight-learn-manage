import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { GraduationCap, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  basculerVersFormation, estFormationPassee, libelleFormation, lireMesFormations, periodeLisible, type MaFormation,
} from "@/lib/inscriptionsMultiples";

interface Props {
  apprenantId: string;
  /** Envoie les réponses en attente avant de quitter la formation ; false = envoi non confirmé. */
  avantBascule?: () => Promise<boolean>;
  /** Recharge l'espace élève sur la formation choisie. */
  apresBascule?: () => void;
}

/** « Mes formations » : visible seulement pour un élève inscrit à plusieurs formations. */
export function MesFormations({ apprenantId, avantBascule, apresBascule }: Props) {
  const [cible, setCible] = useState<MaFormation | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const { data } = useQuery({ queryKey: ["mes-formations", apprenantId], queryFn: lireMesFormations, staleTime: 60_000 });
  if (!data || data.length < 2) return null;
  const aujourdhui = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const actuelles = data.filter((f) => !estFormationPassee(f, aujourdhui));
  const passees = data.filter((f) => estFormationPassee(f, aujourdhui));

  const basculer = async () => {
    if (!cible || enCours) return;
    setEnCours(true); setErreur(null);
    try {
      if (avantBascule && !(await avantBascule())) {
        setErreur("Vos dernières réponses n'ont pas encore été enregistrées. Vérifiez votre connexion puis réessayez : rien n'a été changé.");
        return;
      }
      await basculerVersFormation(cible.apprenant_id);
      (apresBascule ?? (() => window.location.reload()))();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Changement de formation non confirmé.");
    } finally { setEnCours(false); }
  };

  const ligne = (f: MaFormation) => (
    <li key={f.apprenant_id} className={`flex flex-wrap items-center gap-2 rounded-md border p-3 ${f.actif ? "border-primary bg-primary/5" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{libelleFormation(f.formation_choisie)}</p>
        <p className="text-sm text-muted-foreground">
          {periodeLisible(f.date_debut ?? f.acces_debut, f.date_fin ?? f.acces_fin)}{f.sessions ? ` · ${f.sessions}` : ""}
        </p>
      </div>
      {f.actif ? <Badge>Formation ouverte</Badge>
        : f.ouvrable ? <Button size="sm" variant="outline" onClick={() => { setErreur(null); setCible(f); }}>Ouvrir cette formation</Button>
        : <Badge variant="outline">Non disponible</Badge>}
    </li>
  );

  return (
    <section aria-label="Mes formations" data-testid="mes-formations" className="rounded-lg border bg-card p-4 space-y-3">
      <h2 className="flex items-center gap-2 text-base font-semibold"><GraduationCap className="w-5 h-5" /> Mes formations</h2>
      <p className="text-sm text-muted-foreground">Vos cours, notes, documents et signatures sont séparés pour chaque formation.</p>
      {actuelles.length > 0 && <ul className="space-y-2" aria-label="Formations en cours">{actuelles.map(ligne)}</ul>}
      {passees.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground">Formations passées</h3>
          <ul className="space-y-2" aria-label="Formations passées">{passees.map(ligne)}</ul>
        </div>
      )}
      {erreur && !cible && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      <AlertDialog open={!!cible} onOpenChange={(o) => { if (!o && !enCours) setCible(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ouvrir « {libelleFormation(cible?.formation_choisie)} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              Vous quittez la formation ouverte ; rien n'y est effacé et vous pourrez y revenir à tout moment depuis « Mes formations ».
            </AlertDialogDescription>
          </AlertDialogHeader>
          {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={enCours}>Annuler</AlertDialogCancel>
            <AlertDialogAction disabled={enCours} onClick={(e) => { e.preventDefault(); void basculer(); }}>
              {enCours && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Ouvrir cette formation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
