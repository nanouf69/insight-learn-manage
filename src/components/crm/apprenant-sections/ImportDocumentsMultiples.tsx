import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, FileText, Loader2, Upload, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { LocationPdfPreview } from '@/components/crm/apprenant-sections/LocationPdfPreview';
import {
  CATEGORIES_IMPORT_MULTIPLE,
  IMPORT_DOCUMENT_ACCEPT,
  IMPORT_DOCUMENT_MAX_MB,
  empreinteSha256,
  nomFichierImportMultiple,
  proposerCategorieDocument,
  validerDocumentImport,
} from '@/lib/documentsInscriptionImport';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apprenantId: string;
  onDocumentEnregistre: () => Promise<void>;
}

type StatutLigne = 'attente' | 'enregistrement' | 'succes' | 'erreur';
interface LigneImport {
  id: string;
  file: File;
  apercu: string;
  empreinte: string;
  categorie: string | null;
  statut: StatutLigne;
  message?: string;
}

const libelleCategorie = (id: string | null) => CATEGORIES_IMPORT_MULTIPLE.find(c => c.id === id)?.title ?? 'À classer';

export function ImportDocumentsMultiples({ open, onOpenChange, apprenantId, onDocumentEnregistre }: Props) {
  const [lignes, setLignes] = useState<LigneImport[]>([]);
  const [survol, setSurvol] = useState(false);
  const [apercuId, setApercuId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const apercusRef = useRef(new Set<string>());

  useEffect(() => () => {
    apercusRef.current.forEach(url => URL.revokeObjectURL(url));
    apercusRef.current.clear();
  }, []);

  const maj = (id: string, patch: Partial<LigneImport>) => {
    setLignes(previous => previous.map(ligne => ligne.id === id ? { ...ligne, ...patch } : ligne));
  };

  const retirer = (ligne: LigneImport) => {
    if (ligne.statut === 'enregistrement') return;
    if (apercuId === ligne.id) setApercuId(null);
    URL.revokeObjectURL(ligne.apercu);
    apercusRef.current.delete(ligne.apercu);
    setLignes(previous => previous.filter(item => item.id !== ligne.id));
  };

  const ajouter = async (files: File[]) => {
    for (const file of files) {
      const id = crypto.randomUUID();
      const apercu = URL.createObjectURL(file);
      apercusRef.current.add(apercu);
      const categorie = proposerCategorieDocument(file.name);
      const erreur = validerDocumentImport(file);
      setLignes(previous => [...previous, { id, file, apercu, empreinte: '', categorie, statut: erreur ? 'erreur' : 'attente', message: erreur ?? undefined }]);
      if (erreur) continue;
      try {
        const empreinte = await empreinteSha256(file);
        maj(id, { empreinte });
      } catch {
        maj(id, { statut: 'erreur', message: 'Lecture du fichier impossible ; retirez-le puis rajoutez-le.' });
      }
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  const enregistrer = async (ligne: LigneImport) => {
    if (!ligne.categorie) {
      maj(ligne.id, { statut: 'erreur', message: 'Choisissez une catégorie avant l’enregistrement.' });
      return;
    }
    const erreurValidation = validerDocumentImport(ligne.file, ligne.categorie);
    if (erreurValidation || !ligne.empreinte) {
      maj(ligne.id, { statut: 'erreur', message: erreurValidation ?? 'Empreinte du fichier indisponible.' });
      return;
    }
    maj(ligne.id, { statut: 'enregistrement', message: undefined });
    const categorie = CATEGORIES_IMPORT_MULTIPLE.find(item => item.id === ligne.categorie)!;
    const nomFichier = nomFichierImportMultiple(ligne.categorie, ligne.empreinte, ligne.file.name);
    const chemin = `${apprenantId}/${nomFichier}`;
    try {
      const { data: existants, error: lectureError } = await supabase
        .from('documents_inscription')
        .select('id')
        .eq('apprenant_id', apprenantId)
        .eq('nom_fichier', nomFichier)
        .limit(1);
      if (lectureError) throw lectureError;

      if (!existants?.length) {
        const stockage = supabase.storage.from('documents-inscription');
        const { error: uploadError } = await stockage.upload(chemin, ligne.file, { cacheControl: '3600', upsert: false, contentType: ligne.file.type || undefined });
        if (uploadError) {
          const { data: present } = await stockage.download(chemin);
          if (!present || await empreinteSha256(present) !== ligne.empreinte) throw uploadError;
        }
        const titre = ligne.categorie === 'custom' ? ligne.file.name.replace(/\.[^.]+$/, '') : categorie.title;
        const { data: insere, error: insertError } = await supabase
          .from('documents_inscription')
          .insert({
            apprenant_id: apprenantId,
            type_document: ligne.categorie,
            titre,
            description: categorie.description,
            url: stockage.getPublicUrl(chemin).data.publicUrl,
            nom_fichier: nomFichier,
            statut: 'valid',
          })
          .select('id')
          .single();
        if (insertError || !insere?.id) throw insertError ?? new Error('Confirmation du document absente');
      }

      maj(ligne.id, { statut: 'succes', message: existants?.length ? 'Déjà enregistré — aucun doublon créé.' : 'Document enregistré et dossier actualisé.' });
      await onDocumentEnregistre();
      toast.success(`« ${ligne.file.name} » enregistré dans ${libelleCategorie(ligne.categorie)}`);
    } catch (error: any) {
      maj(ligne.id, { statut: 'erreur', message: error?.message || 'Échec de l’enregistrement. Le fichier reste dans la file ; réessayez.' });
    }
  };

  const enAttente = lignes.filter(ligne => ligne.statut !== 'succes').length;
  const reussis = lignes.length - enAttente;
  const apercuOuvert = lignes.find(ligne => ligne.id === apercuId) ?? null;
  const changerOuverture = (value: boolean) => {
    if (!value) setApercuId(null);
    onOpenChange(value);
  };

  return (
    <Dialog open={open} onOpenChange={changerOuverture}>
      <DialogContent className={apercuOuvert
        ? 'w-[calc(100vw-1rem)] max-w-6xl h-[92dvh] overflow-hidden flex flex-col p-4 sm:p-6'
        : 'w-[calc(100vw-1rem)] max-w-4xl max-h-[92vh] overflow-y-auto p-4 sm:p-6'}>
        {apercuOuvert ? (
          <>
            <DialogHeader className="pr-8 shrink-0">
              <DialogTitle className="break-words">Aperçu : {apercuOuvert.file.name}</DialogTitle>
              <DialogDescription>Lecture locale du fichier sélectionné, sans enregistrement ni nouvel onglet.</DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-auto rounded-lg border bg-muted/30 flex items-center justify-center">
              {apercuOuvert.file.type.startsWith('image/') ? (
                <img src={apercuOuvert.apercu} alt={`Aperçu du document ${apercuOuvert.file.name}`} className="max-w-full max-h-full object-contain" />
              ) : (
                <section aria-label={`Aperçu du document ${apercuOuvert.file.name}`} className="w-full h-full min-h-0 flex">
                  <LocationPdfPreview url={apercuOuvert.apercu} />
                </section>
              )}
            </div>
            <Button type="button" variant="outline" className="w-full shrink-0" onClick={() => setApercuId(null)}>
              <ArrowLeft className="w-4 h-4 mr-2" />Retour aux documents
            </Button>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Importer plusieurs documents</DialogTitle>
              <DialogDescription>Chaque fichier est classé et confirmé séparément. Les documents existants ne sont jamais remplacés.</DialogDescription>
            </DialogHeader>

            <input ref={inputRef} aria-label="Sélectionner plusieurs documents" type="file" multiple accept={IMPORT_DOCUMENT_ACCEPT} className="hidden" onChange={event => void ajouter(Array.from(event.target.files ?? []))} />
            <div
              role="button"
              tabIndex={0}
              aria-label="Déposer plusieurs documents"
              onClick={() => inputRef.current?.click()}
              onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click(); }}
              onDragOver={event => { event.preventDefault(); setSurvol(true); }}
              onDragLeave={() => setSurvol(false)}
              onDrop={event => { event.preventDefault(); setSurvol(false); void ajouter(Array.from(event.dataTransfer.files)); }}
              className={`rounded-lg border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${survol ? 'border-primary bg-primary/10' : 'border-border bg-muted/30'}`}
            >
              <Upload className="w-7 h-7 mx-auto mb-2 text-primary" />
              <p className="font-medium">Glissez-déposez vos fichiers ici</p>
              <p className="text-sm text-muted-foreground mt-1">ou cliquez pour les sélectionner sur votre appareil</p>
              <p className="text-xs text-muted-foreground mt-2">PDF ou images · {IMPORT_DOCUMENT_MAX_MB} Mo maximum par fichier</p>
            </div>

            {lignes.length > 0 && (
              <div className="space-y-3 mt-4" aria-label="File d’attente des documents">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium">{lignes.length} fichier(s) · {reussis} enregistré(s)</p>
                  <Badge variant="outline">{enAttente} à traiter</Badge>
                </div>
                {lignes.map((ligne, index) => (
                  <div key={ligne.id} className={`rounded-lg p-3 space-y-3 ${ligne.statut === 'succes' ? 'border-2 border-destructive bg-destructive/5' : 'border'}`} data-testid={`ligne-import-${index}`} data-pret={Boolean(ligne.empreinte)}>
                    <div className="flex items-start gap-3">
                      {ligne.file.type.startsWith('image/') ? (
                        <img src={ligne.apercu} alt={`Aperçu de ${ligne.file.name}`} className="w-16 h-16 rounded object-cover border shrink-0" />
                      ) : (
                        <div className="w-16 h-16 rounded border bg-muted flex items-center justify-center shrink-0"><FileText className="w-7 h-7 text-muted-foreground" /></div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-medium break-words">{ligne.file.name}</p>
                        <p className="text-xs text-muted-foreground">{(ligne.file.size / 1024 / 1024).toFixed(2)} Mo</p>
                        <Button type="button" variant="ghost" size="sm" className="px-0 h-7" onClick={() => setApercuId(ligne.id)}><Eye className="w-4 h-4 mr-1" />Aperçu</Button>
                      </div>
                      <Button type="button" aria-label={`Retirer ${ligne.file.name}`} variant="ghost" size="icon" disabled={ligne.statut === 'enregistrement'} onClick={() => retirer(ligne)}><X className="w-4 h-4" /></Button>
                    </div>

                    <div className="space-y-1">
                      <label className="text-sm font-medium" htmlFor={`categorie-${ligne.id}`}>Catégorie du document</label>
                      <Select value={ligne.categorie ?? ''} disabled={ligne.statut === 'enregistrement' || ligne.statut === 'succes'} onValueChange={value => maj(ligne.id, { categorie: value, statut: 'attente', message: undefined })}>
                        <SelectTrigger id={`categorie-${ligne.id}`} aria-label={`Catégorie pour ${ligne.file.name}`}><SelectValue placeholder="Choisir manuellement une catégorie" /></SelectTrigger>
                        <SelectContent>
                          {CATEGORIES_IMPORT_MULTIPLE.map(categorie => <SelectItem key={categorie.id} value={categorie.id}>{categorie.title}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">Proposition fondée uniquement sur le nom du fichier ; vérifiez-la avant confirmation.</p>
                    </div>

                    {ligne.message && (
                      <div className={`flex items-start gap-2 text-sm ${ligne.statut === 'erreur' ? 'text-destructive' : ligne.statut === 'succes' ? 'text-destructive font-semibold' : 'text-muted-foreground'}`}>
                        {ligne.statut === 'erreur' ? <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> : ligne.statut === 'succes' ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : null}
                        <span>{ligne.message}</span>
                      </div>
                    )}
                    {ligne.categorie === 'signature' && ligne.statut !== 'succes' && <p className="text-xs text-warning">Confirmez uniquement si le fichier contient la signature manuscrite réelle du stagiaire.</p>}

                    <Button type="button" className="w-full" disabled={!ligne.categorie || !ligne.empreinte || ligne.statut === 'enregistrement' || ligne.statut === 'succes'} onClick={() => void enregistrer(ligne)}>
                      {ligne.statut === 'enregistrement' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : ligne.statut === 'succes' ? <CheckCircle2 className="w-4 h-4 mr-2" /> : ligne.statut === 'erreur' ? <Upload className="w-4 h-4 mr-2" /> : <Upload className="w-4 h-4 mr-2" />}
                      {ligne.statut === 'enregistrement' ? 'Enregistrement…' : ligne.statut === 'succes' ? 'Enregistré' : ligne.statut === 'erreur' ? 'Réessayer ce document' : 'Valider le classement et enregistrer'}
                    </Button>
                    {ligne.statut === 'succes' && (
                      <Button type="button" variant="outline" className="w-full" onClick={() => maj(ligne.id, { statut: 'attente', message: 'Choisissez la catégorie puis validez de nouveau. L’enregistrement précédent est conservé.' })}>
                        <Upload className="w-4 h-4 mr-2" />Réimporter ce document
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
