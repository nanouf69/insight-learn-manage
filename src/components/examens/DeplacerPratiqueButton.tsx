import { useRef, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { deplacerCandidatsPratique, type ReservationDeplacement } from '@/lib/pratiqueDeplacementSession';

export type CandidatDeplacement = { id: string; nom: string; prenom: string };

export function DeplacerPratiqueButton({
  candidats, sourceExamen, sourcePeriode, cibleExamen, onConfirmed, onBusyChange, groupe = false, reservations = [],
}: {
  candidats: CandidatDeplacement[];
  sourceExamen: string;
  sourcePeriode: string;
  cibleExamen: string | null;
  onConfirmed: (ids: string[]) => void | Promise<void>;
  onBusyChange?: (busy: boolean) => void;
  groupe?: boolean;
  reservations?: ReservationDeplacement[];
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const operationRef = useRef<string | null>(null);
  const plusieurs = candidats.length > 1;
  const noms = candidats.map(c => `${c.prenom} ${c.nom}`).join(', ');

  const changeBusy = (value: boolean) => { setBusy(value); onBusyChange?.(value); };
  const confirmer = async () => {
    if (busy || !cibleExamen || candidats.length === 0) return;
    if (!operationRef.current) operationRef.current = crypto.randomUUID();
    changeBusy(true);
    try {
      const result = await deplacerCandidatsPratique({
        operationId: operationRef.current,
        apprenantIds: candidats.map(c => c.id),
        sourceExamen, sourcePeriode, cibleExamen, reservations,
      });
      await onConfirmed(result.ids);
      toast.success(`${result.deplaces} candidat${result.deplaces > 1 ? 's' : ''} déplacé${result.deplaces > 1 ? 's' : ''} à la session du ${cibleExamen}. Aucun e-mail envoyé.`);
      operationRef.current = null;
      setOpen(false);
    } catch (error) {
      toast.error(`Report refusé : ${error instanceof Error ? error.message : 'réessayez'}. Aucun candidat du groupe n’a été déplacé.`);
    } finally {
      changeBusy(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={value => { if (!busy) { setOpen(value); if (!value) operationRef.current = null; } }}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={groupe ? 'outline' : 'ghost'}
          size={groupe ? 'sm' : 'icon'}
          disabled={!cibleExamen || candidats.length === 0 || busy}
          className={groupe ? 'h-8 gap-1.5 text-xs' : 'h-8 w-8 shrink-0 text-primary'}
          title={cibleExamen ? `Déplacer à la session du ${cibleExamen}` : 'Aucune session suivante connue'}
          aria-label={groupe ? `Déplacer ${candidats.length} candidat${candidats.length > 1 ? 's' : ''} à la session suivante` : `Déplacer ${noms} à la session suivante`}
        >
          <CalendarClock className="h-4 w-4" />
          {groupe && `Déplacer la sélection (${candidats.length})`}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Déplacer {plusieurs ? `${candidats.length} candidats` : noms} à la session suivante ?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm">
              <p><strong>Session actuelle :</strong> {sourceExamen}</p>
              <p><strong>Nouvelle session :</strong> {cibleExamen}</p>
              {plusieurs && <p className="max-h-36 overflow-y-auto rounded border p-2">{noms}</p>}
              <p>La fiche, les réponses, les notes et les documents sont conservés. Le candidat est retiré des listes de cette session et marqué pour la suivante.</p>
              {reservations.length > 0 && <p>Places à libérer : {reservations.map(r => `${r.date_choisie.split('-').reverse().join('/')} · ${r.type_formation.toUpperCase()} · ${r.creneau}`).join(', ')}.</p>}
              <p className="font-medium">Aucun e-mail n’est envoyé. La place actuelle est libérée ; la réservation originale et toutes les signatures restent consultables dans l’historique. Aucune nouvelle journée n’est réservée automatiquement.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
          <Button onClick={confirmer} disabled={busy}>{busy ? 'Déplacement…' : 'Confirmer le déplacement'}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
