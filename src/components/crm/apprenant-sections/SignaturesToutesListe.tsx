import { aImageSignatureEmargement } from '@/lib/preuveSignatureEmargement';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/supabase/fetch-all-rows';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { uploadInscriptionDocument } from '@/lib/documentUpload';
import { ouvrirOngletPdf, afficherPdfDansOnglet } from '@/lib/ouvrirPdfPrive';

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
      const [rows, decisions, justifs] = await Promise.all([
        fetchAllRows<any>((a, z) => supabase.from('emargements_fc').select('id,date_emargement,demi_journee,signature_data_url,signed_at,absent,motif_absence,masque,masque_motif').eq('apprenant_id', apprenantId).order('date_emargement').order('id').range(a, z)),
        fetchAllRows<any>((a, z) => supabase.from('emargement_decisions' as any).select('emargement_id,decision,raison,created_at').eq('apprenant_id', apprenantId).order('created_at').order('id').range(a, z)),
        supabase.from('documents_inscription').select('id,titre,nom_fichier,url,type_document,created_at').eq('apprenant_id', apprenantId).like('type_document', 'libre_justif_sig_%').order('created_at').then(r => { if (r.error) throw r.error; return r.data ?? []; }),
      ]);
      return rows.filter(r => r.absent || (r.signature_data_url ?? '').trim()).map(r => {
        const d = decisions.filter((x: any) => x.emargement_id === r.id);
        const dernier = d[d.length - 1];
        return { ...r, refuseeAdmin: r.masque && dernier?.decision === 'refus', historique: d, justifs: justifs.filter((j: any) => j.type_document.startsWith(`libre_justif_sig_${r.id}_`)) };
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
  const [depot, setDepot] = useState<string | null>(null);
  const deposer = async (r: any, file?: File) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { toast.error('Fichier trop volumineux (max 4 Mo)'); return; }
    setDepot(r.id);
    try {
      const fd = new FormData();
      fd.append('file', file); fd.append('apprenant_id', apprenantId);
      fd.append('titre', `Justificatif — ${dateFr(r.date_emargement)} ${CRENEAUX[r.demi_journee] ?? r.demi_journee}`);
      fd.append('type_document', `libre_justif_sig_${r.id}_${Date.now()}`);
      const res: any = await uploadInscriptionDocument(fd);
      if (!res?.success) throw new Error(res?.error || 'Envoi échoué');
      toast.success('Justificatif ajouté au dossier');
      void qc.invalidateQueries({ queryKey: ['signatures-toutes', apprenantId] });
    } catch (e: any) { toast.error(`Justificatif : ${e?.message || 'erreur'}`); }
    finally { setDepot(null); }
  };
  const voir = async (j: any) => {
    const win = ouvrirOngletPdf();
    const path = j.url?.includes('/documents-inscription/') ? j.url.split('/documents-inscription/')[1] : j.url;
    const { data: s, error } = await supabase.storage.from('documents-inscription').createSignedUrl(path, 3600);
    if (error || !s?.signedUrl) { win?.close(); toast.error("Impossible d'ouvrir le justificatif"); return; }
    if (/\.pdf(\?|$)/i.test(j.nom_fichier || path)) { try { await afficherPdfDansOnglet(win, s.signedUrl); } catch { win?.close(); } }
    else if (win) win.location.href = s.signedUrl; else window.open(s.signedUrl, '_blank');
  };
  const comptees = data?.filter(r => !r.masque && !r.absent && aImageSignatureEmargement(r)).length ?? 0;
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
                  : !aImageSignatureEmargement(r) ? <p className="rounded bg-amber-50 p-2 text-xs font-medium text-amber-900">Feuille enregistrée sans signature valide (image vide) — non comptée, créneau à signer par l’élève</p>
                  : <img src={r.signature_data_url} alt="Signature" className={`h-16 w-full object-contain bg-white ${r.masque ? 'opacity-40' : ''}`} />}
                <p className="text-xs text-muted-foreground">Signée le {heureFr(r.signed_at)}</p>
                {r.masque
                  ? <p className="text-xs font-medium text-destructive">{r.refuseeAdmin ? 'Refusée — non comptée' : 'Masquée — non comptée'}{r.masque_motif ? ` : ${r.masque_motif.replace(/^Refusée : /, '')}` : ''}</p>
                  : !r.absent && <p className="text-xs font-medium text-primary">Comptée</p>}
                {!r.absent && !r.masque && <Button size="sm" variant="destructive" onClick={() => { setAction({ id: r.id, type: 'refus' }); setRaison(''); }}>Refuser</Button>}
                {r.refuseeAdmin && <Button size="sm" variant="outline" onClick={() => { setAction({ id: r.id, type: 'annulation' }); setRaison(''); }}>Annuler le refus</Button>}
                {(r.masque || r.absent) && <div className="space-y-1">
                  {r.justifs.map((j: any) => <button key={j.id} type="button" className="block text-xs text-primary underline" onClick={() => voir(j)}>📎 {j.nom_fichier || j.titre}</button>)}
                  <label className="inline-flex cursor-pointer items-center rounded border px-2 py-1 text-xs hover:bg-muted">
                    {depot === r.id ? 'Envoi…' : 'Ajouter un justificatif'}
                    <input type="file" accept=".pdf,image/*" className="hidden" disabled={depot === r.id} onChange={e => { void deposer(r, e.target.files?.[0]); e.target.value = ''; }} />
                  </label>
                </div>}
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
