import { useState } from 'react';
import { CheckCircle2, KeyRound, Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { confirmerDatesAttestationFC, listeDatesFr } from '@/lib/attestationFcVerrou';
import { SignaturesPapierFC } from './SignaturesPapierFC';

export function DebloquerAttestationFC({ inscription, sessionId, raison, eligible, datesAConfirmer, onDownload, onRefresh }: { inscription: any; sessionId: string; raison: string; eligible: boolean; datesAConfirmer?: string[]; onDownload: () => void; onRefresh: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const confirmer = async () => {
    if (envoi || !datesAConfirmer?.length) return;
    setEnvoi(true);
    try {
      await confirmerDatesAttestationFC(inscription.apprenant.id, datesAConfirmer);
      await onRefresh();
      toast.success('Dates de présence confirmées');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Dates non confirmées, réessayez.'); }
    finally { setEnvoi(false); }
  };
  if (!inscription?.id || !inscription.apprenant) return null;
  return <>
    <Button size="sm" variant="outline" onClick={() => setOpen(true)} className="shrink-0 gap-2">
      <KeyRound className="h-4 w-4" />Débloquer
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Débloquer — {inscription.apprenant.prenom} {inscription.apprenant.nom}</DialogTitle></DialogHeader>
        <p role="status" className="text-sm text-muted-foreground">{eligible ? 'Présence confirmée et facture acquittée : attestation disponible.' : raison}</p>
        {!!datesAConfirmer?.length && <div className="rounded-lg border p-3 space-y-2 text-sm">
          <p>Les signatures ont été faites le {listeDatesFr(datesAConfirmer)}. L’attestation portera ces dates ; les feuilles signées ne changent pas.</p>
          <Button disabled={envoi} onClick={() => void confirmer()}><CheckCircle2 className="mr-2 h-4 w-4" />Oui, présent le {listeDatesFr(datesAConfirmer)}</Button>
        </div>}
        <SignaturesPapierFC inscriptions={[inscription]} sessionId={sessionId} initialInscriptionId={inscription.id} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void onRefresh()}><RefreshCw className="mr-2 h-4 w-4" />Actualiser les droits</Button>
          <Button disabled={!eligible} onClick={onDownload}><Download className="mr-2 h-4 w-4" />Télécharger l’attestation</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}