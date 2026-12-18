import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Eye, Mail, RefreshCw, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { LOCATION_SIGNATURE_ACTIVE } from '@/lib/locationSignature';
import { EXAMENS_LOCATION, OPTIONS_REMISE, type ResumeEnvoiLocation, type ZoneSignature } from '@/lib/contratLocationClauses';
import { locationApi, type ContratLocationLigne, type LocationApi } from '@/lib/locationEnvoiApi';
import { LocationPdfPreview } from './LocationPdfPreview';

const dateHeure = (iso: string | null) => iso ? new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }) : '';
const frDate = (iso: string) => iso.split('-').reverse().join('/');

export function etatLigne(l: ContratLocationLigne): string {
  if (l.statut === 'signe') return `Signé par le client le ${dateHeure(l.signed_at)}`;
  if (l.envoi_etat === 'indetermine') return 'Envoi à vérifier dans la boîte d’envoi (résultat inconnu) — aucun renvoi automatique';
  if (l.envoi_etat === 'envoi_en_cours' || l.envoi_etat === 'renvoi_en_cours') return 'Envoi en cours…';
  if (l.statut === 'envoye') return `Envoyé le ${dateHeure(l.envoye_le)} — en attente de signature`;
  return 'Préparé, non envoyé';
}

/**
 * Envoi du contrat pour signature : l'adresse du destinataire est affichée et confirmée avant CHAQUE envoi.
 * Le PDF est figé au moment de la confirmation ; le contrat signé reste consultable ici, dans la fiche.
 */
export function LocationMailSignature({ apprenantId, resume, blockers, alerteAssurance, genererPdf, api = locationApi, active = LOCATION_SIGNATURE_ACTIVE }: {
  apprenantId: string;
  resume: ResumeEnvoiLocation;
  blockers: string[];
  /** Alerte visible mais non bloquante (accord écrit de l'assureur non renseigné). */
  alerteAssurance: string | null;
  genererPdf(): { pdf: Blob; zoneSignature: ZoneSignature | null };
  api?: LocationApi;
  active?: boolean;
}) {
  const [lignes, setLignes] = useState<ContratLocationLigne[]>([]);
  const [lecture, setLecture] = useState<'chargement' | 'ok' | 'erreur'>('chargement');
  const [confirmation, setConfirmation] = useState<{ type: 'envoi' } | { type: 'renvoi' | 'premier'; ligne: ContratLocationLigne } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [apercu, setApercu] = useState<{ url: string; titre: string } | null>(null);
  const enVol = useRef(false);
  const email = resume.client.email.trim();

  const relire = useCallback(async () => {
    setLecture('chargement');
    try { setLignes(await api.lister(apprenantId)); setLecture('ok'); }
    catch { setLecture('erreur'); }
  }, [api, apprenantId]);
  useEffect(() => { void relire(); }, [relire]);

  const message = (r: Record<string, unknown>, destinataire: string) => {
    const s = r.state;
    if (s === 'accepted') toast.success(`Contrat envoyé à ${destinataire}.`);
    else if (s === 'unknown') toast.warning('Résultat de l’envoi inconnu : vérifiez la boîte d’envoi avant toute nouvelle action. Aucun renvoi automatique.');
    else if (s === 'refused') toast.error('La messagerie a refusé l’envoi : le contrat reste préparé, vous pouvez réessayer.');
    else if (s === 'busy') toast.error('Un envoi est déjà en cours pour ce contrat.');
    else toast.error(`Envoi impossible${typeof r.raison === 'string' ? ` : ${r.raison}` : typeof r.error === 'string' ? ` : ${r.error}` : '.'}`);
  };

  const confirmer = async () => {
    if (!confirmation || enVol.current) return;
    enVol.current = true; setOccupe(true);
    try {
      if (confirmation.type === 'envoi') {
        if (blockers.length || !active) return;
        const { pdf, zoneSignature } = genererPdf();
        const path = `location/${apprenantId}/${crypto.randomUUID()}.pdf`;
        await api.televerser(path, pdf);
        const p = await api.appeler({ action: 'preparer', apprenantId, pdfPath: path, resume: { ...resume, zoneSignature } });
        if ((p.etat !== 'prepare' && p.etat !== 'existant') || typeof p.docId !== 'string') {
          toast.error(`Contrat non préparé${Array.isArray(p.raisons) ? ` : ${p.raisons.join(' ; ')}` : typeof p.error === 'string' ? ` : ${p.error}` : '.'}`);
          return;
        }
        message(await api.appeler({ action: 'envoyer', docId: p.docId, confirmation: true, destinataire: email }), email);
      } else {
        const l = confirmation.ligne;
        message(await api.appeler({ action: confirmation.type === 'renvoi' ? 'renvoyer' : 'envoyer', docId: l.id, confirmation: true, destinataire: l.destinataire_email }), l.destinataire_email ?? '');
      }
    } catch (e) {
      toast.error(`Envoi non confirmé : ${e instanceof Error ? e.message : 'erreur'}. Vérifiez la liste ci-dessous avant de réessayer.`);
    } finally {
      enVol.current = false; setOccupe(false); setConfirmation(null);
      await relire();
    }
  };

  const voir = async (path: string, titre: string) => {
    try { setApercu({ url: await api.lien(path), titre }); }
    catch { toast.error('Lecture du contrat impossible pour le moment.'); }
  };

  const destinataireConfirme = confirmation?.type === 'envoi' ? email : confirmation?.ligne.destinataire_email ?? '';
  return <section className="space-y-3 border-t border-border pt-5" aria-label="Signature du contrat par mail">
    <h3 className="font-semibold flex items-center gap-2"><Mail className="h-4 w-4" />Signature du client par mail</h3>
    <p className="text-sm break-words">Destinataire : <strong>{email || 'Adresse à renseigner'}</strong></p>
    {alerteAssurance && <p role="alert" className="flex items-start gap-2 rounded-md border border-destructive bg-destructive/10 p-3 text-sm font-semibold text-destructive"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />{alerteAssurance}</p>}
    {!active && <p className="text-sm text-muted-foreground">Envoi par mail non activé.</p>}
    {blockers.length > 0 && <div role="status" aria-label="Champs à compléter avant l'envoi" className="text-sm text-destructive">
      <p className="font-medium">À compléter avant l’envoi :</p>
      <ul className="list-disc pl-5 space-y-1">{blockers.map(b => <li key={b}>{b}</li>)}</ul>
    </div>}
    <Button disabled={blockers.length > 0 || !active || occupe} onClick={() => setConfirmation({ type: 'envoi' })} className="w-full gap-2"><Send className="h-4 w-4" />Envoyer par mail pour signature</Button>

    <div className="space-y-2" aria-label="Contrats de location de cette fiche">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Contrats envoyés et signés</h4>
        <Button variant="ghost" size="sm" onClick={() => void relire()} disabled={lecture === 'chargement'} className="gap-2"><RefreshCw className="h-4 w-4" />Actualiser</Button>
      </div>
      {lecture === 'erreur' && <p role="alert" className="text-sm text-destructive">Lecture des contrats impossible : réessayez. Aucun contrat n’est considéré comme absent.</p>}
      {lecture === 'ok' && lignes.length === 0 && <p className="text-sm text-muted-foreground">Aucun contrat envoyé pour cette fiche.</p>}
      {lignes.map(l => <div key={l.id} className="rounded-md border border-border p-3 space-y-2 text-sm">
        <p className="font-medium break-words flex items-center gap-2">{l.statut === 'signe' && <CheckCircle2 className="h-4 w-4 text-success shrink-0" />}{l.reference ?? 'Contrat'} — {l.destinataire_email}</p>
        <p className="text-muted-foreground">{etatLigne(l)}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="gap-2" onClick={() => void voir(l.file_path, `Contrat envoyé — ${l.reference ?? ''}`)}><Eye className="h-4 w-4" />Voir le contrat envoyé</Button>
          {l.statut === 'signe' && l.signed_pdf_path && <Button size="sm" className="gap-2" onClick={() => void voir(l.signed_pdf_path!, `Contrat signé — ${l.reference ?? ''}`)}><Download className="h-4 w-4" />Contrat signé (PDF)</Button>}
          {l.statut === 'envoye' && l.envoi_etat === 'envoye' && <Button variant="outline" size="sm" className="gap-2" disabled={occupe || !active} onClick={() => setConfirmation({ type: 'renvoi', ligne: l })}><Send className="h-4 w-4" />Renvoyer le lien</Button>}
          {l.statut === 'prepare' && l.envoi_etat === 'prepare' && <Button variant="outline" size="sm" className="gap-2" disabled={occupe || !active} onClick={() => setConfirmation({ type: 'premier', ligne: l })}><Send className="h-4 w-4" />Envoyer ce contrat</Button>}
        </div>
      </div>)}
    </div>

    <Dialog open={!!confirmation} onOpenChange={o => { if (!o && !occupe) setConfirmation(null); }}>
      <DialogContent className="max-w-lg max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{confirmation?.type === 'renvoi' ? 'Renvoyer le lien de signature ?' : 'Envoyer le contrat pour signature ?'}</DialogTitle>
          <DialogDescription>Un mail réel part à cette adresse. Vérifiez-la avant de confirmer.</DialogDescription>
        </DialogHeader>
        <p className="text-base break-words">Destinataire : <strong data-testid="destinataire-confirme">{destinataireConfirme}</strong></p>
        {confirmation?.type === 'envoi' && <ul className="text-sm space-y-1">
          <li>Client : {resume.client.nom}</li>
          <li>Examen : {resume.examen ? EXAMENS_LOCATION[resume.examen].libelle : ''} — {resume.prixTtc} € TTC</li>
          <li>Date de l’examen : {frDate(resume.dateExamen)} à {resume.heureExamen}</li>
          <li>{resume.option ? OPTIONS_REMISE[resume.option].titre : ''}{resume.option ? `, ${OPTIONS_REMISE[resume.option].adresse}` : ''}</li>
          <li>Véhicule : {resume.vehicule.libelle}</li>
          <li>Dépôt de garantie : {resume.depotGarantie} €</li>
        </ul>}
        {confirmation?.type === 'envoi' && alerteAssurance && <p role="alert" className="flex items-start gap-2 rounded-md border border-destructive bg-destructive/10 p-3 text-sm font-semibold text-destructive"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />{alerteAssurance}</p>}
        <div className="rounded-md border border-border p-3 text-sm space-y-2">
          <p className="font-medium">Votre contrat de location à signer — FTRANSPORT</p>
          <p>Merci de lire votre contrat de location et ses annexes, puis de le signer électroniquement depuis votre lien personnel. Après confirmation de votre signature, vous pourrez télécharger votre contrat signé depuis ce même lien.</p>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={occupe} onClick={() => setConfirmation(null)}>Annuler</Button>
          <Button disabled={occupe || !destinataireConfirme} onClick={() => void confirmer()} className="gap-2"><Send className="h-4 w-4" />{occupe ? 'Envoi en cours…' : `Confirmer l’envoi à ${destinataireConfirme}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={!!apercu} onOpenChange={o => { if (!o) setApercu(null); }}>
      <DialogContent className="max-w-5xl h-[90dvh] flex flex-col">
        <DialogHeader><DialogTitle>{apercu?.titre}</DialogTitle></DialogHeader>
        {apercu && <><Button asChild variant="outline" className="self-start gap-2"><a href={apercu.url} target="_blank" rel="noopener noreferrer" download><Download className="h-4 w-4" />Télécharger le PDF</a></Button><LocationPdfPreview url={apercu.url} /></>}
      </DialogContent>
    </Dialog>
  </section>;
}
