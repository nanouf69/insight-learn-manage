import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Power, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { desactiverCompte, lireStatutCompte, reactiverCompte } from './desactiverCompte';

interface Props {
  apprenantId: string;
  authUserId: string;
  nom: string;
  onDesactive: () => void;
}

export function DesactiverCompteButton({ apprenantId, authUserId, nom, onDesactive }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const statut = useQuery({
    queryKey: ['compte-desactivation', apprenantId, authUserId],
    queryFn: () => lireStatutCompte(authUserId),
    retry: false,
    staleTime: 0,
  });
  const bloque = statut.data?.banned === true;

  const confirmer = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await desactiverCompte(apprenantId, authUserId);
      await statut.refetch();
      onDesactive();
      setOpen(false);
      toast.success('Compte désactivé — dossier et données conservés');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Désactivation non confirmée');
      await statut.refetch();
      onDesactive();
    } finally {
      setBusy(false);
    }
  };

  const reactiver = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await reactiverCompte(apprenantId, authUserId);
      toast.success('Compte réactivé — l’élève peut de nouveau se connecter. Aucun e-mail envoyé.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Réactivation non confirmée');
    } finally {
      await statut.refetch();
      onDesactive();
      setBusy(false);
    }
  };

  if (bloque) {
    return <Button variant="outline" size="sm" className="border-primary/50 text-primary hover:bg-primary/10" disabled={busy} onClick={reactiver} data-testid="reactiver-compte">
      {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Unlock className="w-4 h-4 mr-2" />}
      Réactiver le compte
    </Button>;
  }

  return <>
    <Button variant="outline" size="sm" className="text-destructive border-destructive/40 hover:bg-destructive/10"
      disabled={busy || statut.isPending || statut.isError || !statut.data?.found}
      title={statut.isError ? 'Statut du compte non vérifiable' : undefined}
      onClick={() => setOpen(true)}>
      {busy || statut.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Power className="w-4 h-4 mr-2" />}
      Désactiver le compte
    </Button>
    <AlertDialog open={open} onOpenChange={(value) => { if (!busy) setOpen(value); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Désactiver le compte de {nom} ?</AlertDialogTitle>
          <AlertDialogDescription>
            La connexion aux cours sera bloquée. Le dossier, l’inscription, les dates, les réponses, les notes et les signatures seront conservés. Aucun e-mail ne sera envoyé.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Annuler</Button>
          <Button variant="destructive" disabled={busy} onClick={confirmer}>
            {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Power className="w-4 h-4 mr-2" />}
            Confirmer la désactivation
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}