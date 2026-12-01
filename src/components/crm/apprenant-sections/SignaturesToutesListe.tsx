import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/supabase/fetch-all-rows';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';

const CRENEAUX: Record<string, string> = { matin: 'Matin', apres_midi: 'Après-midi', soir: 'Soir', soir_1: 'Soir 1', soir_2: 'Soir 2' };
const dateFr = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
const heureFr = (t?: string | null) => t ? new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }) : '—';

/** Liste admin de toutes les signatures (comptées, refusées, masquées). Le refus garde la signature, la retire des décomptes. */
export function SignaturesToutesListe({ apprenantId }: { apprenantId: string }) {
  const qc = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const [action, setAction] = useState<{ id: string; type: 'refus' | 'annulation' } | null>(null);
  const [raison, setRaison] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const { data, isError, isLoading } = useQuery({
    queryKey: ['signatures-toutes', apprenantId], enabled: ouvert,
    queryFn: async () => {
      const [rows, decisions] = await Promise.all([
        fetchAllRows<any>((a, z) => supabase.from('emargements_fc').select('id,date_emargement,demi_journee,signature_data_url,signed_at,absent,motif_absence,masque,masque_motif').eq('apprenant_id', apprenantId).order('date_emargement').order('id').range(a, z)),
        fetchAllRows<any>((a, z) => supabase.from('emargement_decisions' as any).select('emargement_id,decision,raison,created_at').eq('apprenant_id', apprenantId).order('created_at').order('id').range(a, z)),
      ]);
      return rows.filter(r => r.absent || (r.signature_data_url ?? '').trim()).map(r => {
        const d = decisions.filter((x: any) => x.emargement_id === r.id);
        const dernier = d[d.length - 1];
        return { ...r, refuseeAdmin: r.masque && dernier?.decision === 'refus', historique: d };
      });
    },
  });
  const valider = async () => {
    if (!action || raison.trim().length < 3 || envoi) return;
    setEnvoi(true);
    const { error } = action.type === 'refus'
      ? await supabase.rpc('emargement_refuser' as any, { p_emargement_id: action.id, p_raison: raison.trim() })
      : await supabase.rpc('emargement_annuler_refus' as any, { p_emargement_id: action.id, p_raison: raison.trim() });
    setEnvoi(false);
    if (error) { toast.error(`Échec : ${error.message}`); return; }
    toast.success(action.type === 'refus' ? 'Signature refusée : elle ne compte plus.' : 'Refus annulé : la signature compte de nouveau.');
    setAction(null); setRaison('');
    void qc.invalidateQueries({ predicate: q => q.queryKey.includes(apprenantId) });
  };
  const comptees = data?.filter(r => !r.masque && !r.absent).length ?? 0;
  return (
    <div className="rounded-lg border p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Toutes les signatures</p>
        <Button size="sm" variant="outline" onClick={() => setOuvert(o => !o)}>{ouvert ? 'Masquer la liste' : 'Afficher toutes les signatures'}</Button>
      </div>
      {ouvert && (isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p>
        : isError ? <p role="alert" className="text-sm text-destructive">Lecture des signatures impossible.</p>
        : !data?.length ? <p className="text-sm text-muted-foreground">Aucune signature enregistrée.</p>
        : <>
          <p className="text-xs text-muted-foreground">{data.length} ligne(s) — {comptees} signature(s) comptée(s)</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.map(r => (
              <div key={r.id} className={`rounded border p-2 text-sm space-y-1 ${r.masque ? 'border-destructive/50 bg-destructive/5' : ''}`}>
                <div className="flex justify-between gap-2"><strong>{dateFr(r.date_emargement)}</strong><span>{CRENEAUX[r.demi_journee] ?? r.demi_journee}</span></div>
                {r.absent ? <p className="text-muted-foreground">Absent{r.motif_absence ? ` — ${r.motif_absence}` : ''}</p>
                  : <img src={r.signature_data_url} alt="Signature" className={`h-16 w-full object-contain bg-white ${r.masque ? 'opacity-40' : ''}`} />}
                <p className="text-xs text-muted-foreground">Signée le {heureFr(r.signed_at)}</p>
                {r.masque
                  ? <p className="text-xs font-medium text-destructive">{r.refuseeAdmin ? 'Refusée — non comptée' : 'Masquée — non comptée'}{r.masque_motif ? ` : ${r.masque_motif.replace(/^Refusée : /, '')}` : ''}</p>
                  : !r.absent && <p className="text-xs font-medium text-primary">Comptée</p>}
                {!r.absent && !r.masque && <Button size="sm" variant="destructive" onClick={() => { setAction({ id: r.id, type: 'refus' }); setRaison(''); }}>Refuser</Button>}
                {r.refuseeAdmin && <Button size="sm" variant="outline" onClick={() => { setAction({ id: r.id, type: 'annulation' }); setRaison(''); }}>Annuler le refus</Button>}
              </div>
            ))}
          </div>
        </>)}
      <Dialog open={!!action} onOpenChange={o => { if (!o && !envoi) setAction(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{action?.type === 'refus' ? 'Refuser cette signature' : 'Annuler le refus'}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">{action?.type === 'refus' ? 'La signature reste visible mais ne sera plus comptée dans les heures et les signatures.' : 'La signature sera de nouveau comptée.'}</p>
          <Textarea aria-label="Raison" placeholder="Écrivez la raison (obligatoire)" value={raison} onChange={e => setRaison(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)} disabled={envoi}>Annuler</Button>
            <Button onClick={valider} disabled={envoi || raison.trim().length < 3}>{envoi ? 'Enregistrement…' : 'Confirmer'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
