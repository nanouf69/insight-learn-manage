import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import EtatsFinanciers from "./etats/EtatsFinanciers";
import RechercheReleves from "./RechercheReleves";
import DepotReleves from "./DepotReleves";
import { LIBELLE_TYPE, compterLignesPersonnelles, importerLignesPersonnelles, type TypeCompte } from "@/lib/comptabilite/relevesPersonnels";
import { useSearchParams } from "react-router-dom";
import { JustificatifsTab } from "./JustificatifsTab";
import { NotesFraisTab } from "./NotesFraisTab";
import { RapprochementBancaire } from "./RapprochementBancaire";
import { FacturationElectroniqueTab } from "./FacturationElectroniqueTab";
import { PrelevementsTab } from "./PrelevementsTab";
import { ControleExportCpf } from "./ControleExportCpf";
import { PaiementsPersonnelsTab } from "./PaiementsPersonnelsTab";
import { ImportDossiersFacturationTab } from "./ImportDossiersFacturationTab";
import { validerBrouillonImporte, lireProchainNumeroFacture, numerosPrevisionnels } from "@/lib/comptabilite/numeroFacture";
import VueEnsembleComptable from "./VueEnsembleComptable";
import { useQuery } from "@tanstack/react-query";
import { identifierFacturesCpfAbsentes, type ArchiveCpf } from "@/lib/comptabilite/controleCpf";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import BandeauConnexionExpiree from "./BandeauConnexionExpiree";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { supabase } from "@/integrations/supabase/client";
import { filterAndSortApprenants } from "@/lib/apprenantSearch";
import { generateDraftPDF, factureToDraftShape } from "@/lib/pdf/draft-facture";
import { ouvrirPdfPriveUrl } from "@/lib/ouvrirPdfPrive";
import { 
  Search, Euro, TrendingUp, Clock, CheckCircle, AlertTriangle,
  Download, Filter, Receipt, CreditCard, Banknote, BarChart3,
  Building2, RefreshCw, Link2, ExternalLink, ArrowDownLeft, ArrowUpRight,
  CalendarIcon, CheckCheck, FileText, Upload, Trash2, Eye, FolderOpen,
  Pencil, Check, X, Copy
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { dateEmissionFactureFournisseur } from "@/lib/comptabilite/factureFournisseur";
import { lignesFactureCommune } from "@/lib/comptabilite/factureCommune";
import { apprenantsRattachesFacture, type RattachementFacture } from "@/lib/comptabilite/rattachementsFacture";
import { RattachementsFacture } from "./RattachementsFacture";
import { DestinataireSuppressionFacture } from "./DestinataireSuppressionFacture";
import { PRESTATIONS_FACTURE, notificationFacture, seulDestinataireChange } from '@/lib/comptabilite/prestationsFacture';
import { lireDestinataireFacture } from '@/lib/comptabilite/destinataireFacture';
import { lignesDestinataireBrouillon } from '@/lib/comptabilite/adresseFacture';
import { evenementCorbeille, snapshotCorbeille, suppressionsActives, type TraceCorbeilleFacture } from '@/lib/comptabilite/corbeilleFactures';
import { destinataireAvisSuppression, metaAvis, statutAvisSuppression } from '../../../supabase/functions/_shared/factureSuppressionAvis';

interface Releve {
  id: string;
  nom_fichier: string;
  url: string;
  mois_annee: string;
  banque: string;
  notes: string | null;
  created_at: string;
  type_compte: TypeCompte;
}

interface Facture {
  id: string;
  numero: string;
  client_nom: string;
  client_adresse?: string | null;
  type_financement: string;
  montant_ht: number;
  montant_tva: number;
  montant_ttc: number;
  statut: string | null;
  date_emission: string;
  date_echeance: string | null;
  date_paiement: string | null;
  client_opco: string | null;
  apprenant_id?: string | null;
  lignes_apprenants?: unknown;
  rattachements?: RattachementFacture[];
  type_prestation?: string | null;
  client_email?: string | null;
  updated_at?: string;
  numero_dossier_cpf?: string | null;
  import_dossier?: { stagiaire?: string | null; intitule?: string | null } | null;
  _draftRaw?: any;
}

interface BankAccount {
  id: string;
  name: string;
  balance: number;
  iban: string;
  currency: string;
}

interface BankTransaction {
  id: string;
  description: string;
  amount: number;
  currency: string;
  date: string;
  creditor: string;
  debtor: string;
}

interface Paiement {
  id: string;
  facture_id: string;
  montant: number;
  date_paiement: string;
  moyen_paiement: string;
  notes: string | null;
  created_at: string;
}

// Unified "à payer" item
interface APayer {
  id: string;
  type: "apprenant" | "fournisseur";
  nom: string;
  description: string;
  montant: number;
  date_emission: string;
  statut: string;
  date_paiement: string | null;
  moyen_paiement: string | null;
  source_id: string;
  url: string | null;
}

const statutConfig: Record<string, { label: string; color: string }> = {
  brouillon: { label: "Brouillon", color: "bg-slate-200 text-slate-700" },
  payee: { label: "Payée", color: "bg-emerald-100 text-emerald-700" },
  paye: { label: "Payé", color: "bg-emerald-100 text-emerald-700" },
  en_attente: { label: "En attente", color: "bg-amber-100 text-amber-700" },
  en_retard: { label: "En retard", color: "bg-destructive/10 text-destructive" },
  annulee: { label: "Annulée", color: "bg-muted text-muted-foreground" },
};

const financementLabels: Record<string, string> = {
  particulier: "Particulier",
  professionnel: "Professionnel",
  opco: "OPCO",
  france_travail: "France Travail",
  cpf: "CPF",
  fournisseur: "Fournisseur",
};

const moyensPaiement = ["Virement", "Chèque", "Espèces", "Carte bancaire", "Prélèvement"];

const GC_REQUISITION_KEY = "ftransport_gc_requisition";

/** Copie le nom de l'apprenant seul, sans ouvrir la facture. */
function CopierNom({ nom }: { nom: string }) {
  const texte = String(nom ?? "").trim();
  if (!texte) return null;
  return (
    <button
      type="button"
      className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded align-middle text-muted-foreground hover:bg-primary/10 hover:text-primary"
      title="Copier le nom"
      aria-label={`Copier le nom ${texte}`}
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(texte)
          .then(() => toast.success(`Nom « ${texte} » copié`))
          .catch(() => toast.error("Copie impossible : sélectionnez le nom à la main"));
      }}
    >
      <Copy className="h-3 w-3" />
    </button>
  );
}

// Adresse proposée quand aucun mail de destinataire n'est connu (demande du dirigeant, 08/12) ; reste modifiable avant enregistrement.
const EMAIL_FACTURE_PAR_DEFAUT = "naoufal.guenichi@yahoo.fr";

export function ComptabilitePage() {
  const [controleCpfOpen, setControleCpfOpen] = useState(false);
  const [archivesCpfListe, setArchivesCpfListe] = useState<ArchiveCpf[] | null>(null);
  const [erreurLectureCpfListe, setErreurLectureCpfListe] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const factureCibleId = searchParams.get("facture");
  const factureCibleRef = useRef<HTMLTableRowElement>(null);
  const [factures, setFactures] = useState<Facture[]>([]);
  const [apprenantNames, setApprenantNames] = useState<Record<string, string>>({});
  const [fournisseurFactures, setFournisseurFactures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterStatut, setFilterStatut] = useState<string>("all");
  const [filterFinancement, setFilterFinancement] = useState<string>("all");
  const [filterAnnee, setFilterAnnee] = useState<string>("all");
  const [filterTypeFlux, setFilterTypeFlux] = useState<"all" | "ventes" | "achats">("all");
  const [filterDoublons, setFilterDoublons] = useState(false);
  const [activeTab, setActiveTab] = useState(factureCibleId ? "factures" : ["paiements-personnels", "rapprochement", "justificatifs", "import-dossiers", "etats-financiers", "recherche-releves"].includes(searchParams.get("onglet") ?? "") ? searchParams.get("onglet") ?? "overview" : "overview");
  useEffect(() => {
    if (!factureCibleId) return;
    setActiveTab("factures");
    setSearch("");
    setFilterStatut("all");
    setFilterFinancement("all");
    setFilterAnnee("all");
    setFilterTypeFlux("all");
    setFilterDoublons(false);
  }, [factureCibleId]);
  const [draftPreview, setDraftPreview] = useState<Facture | null>(null);
  const [factureLecture, setFactureLecture] = useState<Facture | null>(null);
  const [validatingDraft, setValidatingDraft] = useState(false);
  const [editingFacture, setEditingFacture] = useState<Facture | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<Facture | null>(null);
  const [deleteMotif, setDeleteMotif] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [facturesSupprimees, setFacturesSupprimees] = useState<TraceCorbeilleFacture[]>([]);
  const [trashLoading, setTrashLoading] = useState(false);
  const [trashError, setTrashError] = useState(false);
  const [trashTab, setTrashTab] = useState('remettre');
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [avisSuppressionBusy, setAvisSuppressionBusy] = useState<string | null>(null);
  const corbeilleBusy = useRef(false);
  const suppressionsEnCours = useMemo(() => suppressionsActives(facturesSupprimees), [facturesSupprimees]);
  const facturesMasquees = useMemo(() => new Set(suppressionsEnCours.map(t => t.facture_id)), [suppressionsEnCours]);
  const historiqueCorbeille = useMemo(() => facturesSupprimees.filter(t => !String(metaAvis(t)?.action ?? '').startsWith('avis_suppression_')), [facturesSupprimees]);
  const [editFactureForm, setEditFactureForm] = useState<{
    numero: string;
    client_nom: string;
    type_financement: string;
    montant_ht: string;
    tva_taux: string;
    statut: string;
    date_emission: string;
    date_echeance: string;
    date_paiement: string;
    numero_engagement: string;
    numero_convention: string;
    apprenant_id: string;
    type_prestation: string;
    client_email: string;
  }>({
    numero: "", client_nom: "", type_financement: "particulier",
    montant_ht: "0", tva_taux: "20", statut: "en_attente",
    date_emission: "", date_echeance: "", date_paiement: "",
    numero_engagement: "",
    numero_convention: "",
    apprenant_id: "",
    type_prestation: "",
    client_email: "",
  });
  const factureEditOperation = useRef<string>(crypto.randomUUID());
  const emailFactureModifie = useRef(false);
  const [emailFactureLoading, setEmailFactureLoading] = useState(false);
  const [emailFactureErreur, setEmailFactureErreur] = useState(false);
  const [emailFactureRelance, setEmailFactureRelance] = useState(0);
  useEffect(() => {
    let actif = true;
    const id = editingFacture?.apprenant_id;
    const avisId = `facture-coordonnees-${editingFacture?.id ?? ''}`;
    setEmailFactureErreur(false);
    if (!id) { setEmailFactureLoading(false); return; }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      if (actif) {
        setEmailFactureLoading(false);
        if (!emailFactureModifie.current) setEmailFactureErreur(true);
      }
    }, 10000);
    setEmailFactureLoading(true);
    void (async () => {
      try {
        const email = await lireDestinataireFacture(
          async () => {
            const lecture = await supabase.from('financeurs_fc').select('type_financeur,email_facturation,contact_email').eq('apprenant_id', id).abortSignal(controller.signal).maybeSingle();
            if (lecture.error) throw lecture.error;
            return lecture.data;
          },
          async () => {
            const lecture = await supabase.from('apprenants').select('email,facture_contact_email,societe_nom,organisme_financeur').eq('id', id).abortSignal(controller.signal).single();
            if (lecture.error) throw lecture.error;
            return lecture.data;
          },
          editingFacture?.type_financement ?? 'particulier',
        );
        if (!actif || controller.signal.aborted) return;
        if (email) toast.dismiss(avisId);
        if (!emailFactureModifie.current) {
          setEditFactureForm(form => ({ ...form, client_email: email || EMAIL_FACTURE_PAR_DEFAUT }));
          setEmailFactureErreur(false);
        }
      } catch {
        if (actif && !controller.signal.aborted) {
          if (!emailFactureModifie.current) {
            setEmailFactureErreur(true);
            toast.error('Impossible de lire les coordonnées du financeur ou du stagiaire. Vérifiez le destinataire avant l’envoi.', { id: avisId });
          }
        }
      } finally {
        window.clearTimeout(timeout);
        if (actif) setEmailFactureLoading(false);
      }
    })();
    return () => { actif = false; window.clearTimeout(timeout); controller.abort(); toast.dismiss(avisId); };
  }, [editingFacture?.id, editingFacture?.apprenant_id, emailFactureRelance]);
  const [revisionsFacture, setRevisionsFacture] = useState<any[]>([]);
  const [revisionBusy, setRevisionBusy] = useState<string | null>(null);
  const [revisionsError, setRevisionsError] = useState(false);
  const lireRevisions = useCallback(async (id: string) => {
    const {data,error} = await supabase.from('facture_revisions').select('*').eq('facture_id',id).order('created_at',{ascending:false});
    setRevisionsError(!!error);
    if(!error) setRevisionsFacture(data ?? []);
  },[]);
  useEffect(() => {
    setRevisionsFacture([]); setRevisionsError(false);
    if(editingFacture?.id) void lireRevisions(editingFacture.id);
  },[editingFacture?.id,lireRevisions]);

  const envoyerRevision = async (revision: any) => {
    setRevisionBusy(revision.id);
    try {
      const notice = notificationFacture(revision.avant,revision.apres);
      let pdfBase64: string | undefined;
      if(!notice.annulation){
        const {blob} = await generateDraftPDF(factureToDraftShape(revision.apres),{final:true,download:false});
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = '';
        for(let i=0;i<bytes.length;i+=32768) binary += String.fromCharCode(...bytes.subarray(i,i+32768));
        pdfBase64 = btoa(binary);
      }
      const {data,error} = await supabase.functions.invoke('facture-notifier-revision',{body:{revisionId:revision.id,pdfBase64}});
      if(error){
        let details = 'La facture est conservée, mais le mail n’a pas été confirmé.';
        try { const result = await (error as any).context?.json(); if(result?.error) details=result.error; } catch { /* Never claim delivery from a transport error. */ }
        throw new Error(details);
      }
      if(data?.envoye!==true) throw new Error(data?.error || 'Envoi non confirmé.');
      toast.success(notice.annulation ? 'Mail d’annulation envoyé au destinataire' : 'Nouvelle facture envoyée au destinataire');
    } catch(error){
      toast.error(error instanceof Error?error.message:'Facture conservée, envoi non confirmé.');
    } finally {
      setRevisionBusy(null);
      if(editingFacture?.id===revision.facture_id) await lireRevisions(revision.facture_id);
    }
  };
  const [savingFactureEdit, setSavingFactureEdit] = useState(false);
  const [creatingAvoir, setCreatingAvoir] = useState<string | null>(null);
  const [apprenantOptions, setApprenantOptions] = useState<any[]>([]);
  const [apprenantsLoading, setApprenantsLoading] = useState(false);
  const [apprenantSearch, setApprenantSearch] = useState("");

  const loadApprenantOptions = useCallback(async () => {
    if (apprenantOptions.length > 0 || apprenantsLoading) return;
    setApprenantsLoading(true);
    try {
      const pageSize = 1000;
      let from = 0;
      const rows: any[] = [];
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { data, error } = await supabase
          .from("apprenants")
          .select("id, nom, prenom, email, telephone, ville, code_postal, numero_dossier_cma, formation_choisie, type_apprenant")
          .is("deleted_at" as any, null)
          .order("nom", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        rows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      setApprenantOptions(rows);
    } catch (e) {
      console.error(e);
      toast.error("Erreur lors du chargement des apprenants");
    } finally {
      setApprenantsLoading(false);
    }
  }, [apprenantOptions.length, apprenantsLoading]);

  const filteredApprenantOptions = useMemo(() => {
    const q = apprenantSearch.trim();
    if (q.length < 2) return apprenantOptions.slice(0, 30);
    return filterAndSortApprenants(apprenantOptions, q).slice(0, 30);
  }, [apprenantOptions, apprenantSearch]);

  const openEditFacture = (f: Facture) => {
    if (String(f.id).startsWith("draft-")) {
      toast.info("Ouvrez le brouillon pour le modifier");
      return;
    }
    const ht = Number(f.montant_ht) || 0;
    const tva = Number(f.montant_tva) || 0;
    const taux = ht > 0 ? Math.round((tva / ht) * 100) : 20;
    setEditingFacture(f);
    emailFactureModifie.current = false;
    factureEditOperation.current = crypto.randomUUID();
    setEditFactureForm({
      numero: f.numero,
      client_nom: f.client_nom,
      type_financement: f.type_financement,
      montant_ht: String(ht),
      tva_taux: String(taux),
      statut: f.statut || "en_attente",
      date_emission: f.date_emission || "",
      date_echeance: f.date_echeance || "",
      date_paiement: f.date_paiement || "",
      numero_engagement: (f as any).numero_engagement || "",
      numero_convention: (f as any).numero_convention || "",
      apprenant_id: (f as any).apprenant_id || "",
      type_prestation: f.type_prestation || "",
      client_email: f.client_email || EMAIL_FACTURE_PAR_DEFAUT,
    });
    setApprenantSearch("");
    loadApprenantOptions();
  };

  const saveFactureEdit = async () => {
    if (!editingFacture || emailFactureLoading) return;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editFactureForm.client_email.trim())) {
      toast.error('Confirmez l’adresse email du destinataire de la facture.'); return;
    }
    setSavingFactureEdit(true);
    try {
      const ht = Number(editFactureForm.montant_ht) || 0;
      const taux = Number(editFactureForm.tva_taux) || 0;
      const tva = +(ht * (taux / 100)).toFixed(2);
      const ttc = +(ht + tva).toFixed(2);
      const payload: any = {
        numero: editFactureForm.numero,
        client_nom: editFactureForm.client_nom,
        type_financement: editFactureForm.type_financement,
        montant_ht: ht,
        tva_taux: taux,
        montant_tva: tva,
        montant_ttc: ttc,
        statut: editFactureForm.statut,
        date_emission: editFactureForm.date_emission || null,
        date_echeance: editFactureForm.date_echeance || null,
        date_paiement: editFactureForm.date_paiement || null,
        numero_engagement: editFactureForm.numero_engagement?.trim() || null,
        numero_convention: editFactureForm.numero_convention?.trim() || null,
        apprenant_id: editFactureForm.apprenant_id || null,
        type_prestation: editFactureForm.type_prestation || null,
      };
      const {data:revision,error} = await supabase.rpc('facture_modifier_version',{
        _id:editingFacture.id,_operation:factureEditOperation.current,_expected:editingFacture.updated_at ?? null,
        _patch:payload,_email:editFactureForm.client_email.trim(),
      });
      if (error) throw error;
      if(!revision) throw new Error('Confirmation de la modification non reçue.');
      const {data:confirmation,error:readError}=await supabase.from('facture_revisions').select('*').eq('id',factureEditOperation.current).single();
      if(readError || !confirmation || confirmation.facture_id!==editingFacture.id) throw new Error('La facture peut être enregistrée ; confirmation impossible. Rouvrez-la avant de réessayer.');
      toast.success("Facture mise à jour — ancienne version conservée");
      setEditingFacture(null);
      await fetchFactures();
      // Adresse seule modifiée : la facture est inchangée, aucun mail « remplace l’ancienne » ne part tout seul.
      if(confirmation.statut_envoi !== 'sans_envoi') {
        if(seulDestinataireChange(confirmation.avant, confirmation.apres)) toast.info('Adresse du destinataire enregistrée — aucun mail envoyé, la facture n’a pas changé.');
        else await envoyerRevision(confirmation);
      }
    } catch (e: any) {
      console.error(e);
      toast.error(`Erreur : ${e.message ?? e}`);
    } finally {
      setSavingFactureEdit(false);
    }
  };

  const createAvoir = async (f: Facture) => {
    if (String(f.id).startsWith("draft-")) {
      toast.error("Impossible de créer un avoir sur un brouillon");
      return;
    }
    if (!confirm(`Créer un avoir pour la facture ${f.numero} (montants négatifs) ?`)) return;
    setCreatingAvoir(f.id);
    try {
      const today = new Date().toISOString().split("T")[0];
      const avoirNumero = `AV-${f.numero}-${Date.now().toString().slice(-5)}`;
      const ht = -Math.abs(Number(f.montant_ht) || 0);
      const tva = -Math.abs(Number(f.montant_tva) || 0);
      const ttc = -Math.abs(Number(f.montant_ttc) || 0);
      const taux = (Number(f.montant_ht) || 0) > 0
        ? Math.round((Number(f.montant_tva) / Number(f.montant_ht)) * 100)
        : 0;
      const payload: any = {
        numero: avoirNumero,
        client_nom: f.client_nom,
        type_financement: f.type_financement,
        montant_ht: ht,
        tva_taux: taux,
        montant_tva: tva,
        montant_ttc: ttc,
        statut: "payee",
        date_emission: today,
        date_echeance: today,
        date_paiement: today,
      };
      const { error } = await supabase.from("factures").insert(payload);
      if (error) throw error;
      toast.success(`Avoir ${avoirNumero} créé`);
      await fetchFactures();
    } catch (e: any) {
      console.error(e);
      toast.error(`Erreur : ${e.message ?? e}`);
    } finally {
      setCreatingAvoir(null);
    }
  };

  // À payer state
  const [payerFilter, setPayerFilter] = useState<"tous" | "en_attente" | "paye">("tous");
  const [payerSearch, setPayerSearch] = useState("");
  // Per-row payment form state
  const [paymentDates, setPaymentDates] = useState<Record<string, Date | undefined>>({});
  const [paymentMoyens, setPaymentMoyens] = useState<Record<string, string>>({});
  const [savingPayment, setSavingPayment] = useState<Record<string, boolean>>({});
  // Partial payments state
  const [paiements, setPaiements] = useState<Paiement[]>([]);
  const [expandedFacture, setExpandedFacture] = useState<string | null>(null);
  const [partialAmounts, setPartialAmounts] = useState<Record<string, string>>({});

  // GoCardless state
  const [gcRequisitionId, setGcRequisitionId] = useState<string | null>(null);
  const [gcAccounts, setGcAccounts] = useState<BankAccount[]>([]);
  const [gcSelectedAccountId, setGcSelectedAccountId] = useState<string | null>(null);
  const [gcTransactions, setGcTransactions] = useState<BankTransaction[]>([]);
  const [bridgeLoading, setBridgeLoading] = useState(false);
  const [bridgeConnected, setBridgeConnected] = useState(false);

  // Relevés de comptes state
  const [releves, setReleves] = useState<Releve[]>([]);
  const [relevesLoading, setRelevesLoading] = useState(false);
  const [uploadingReleve, setUploadingReleve] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [releveForm, setReleveForm] = useState({ mois_annee: format(new Date(), "yyyy-MM"), banque: "Revolut Bank UAB", notes: "" });
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Filtres relevés archivés
  const [releveFilterSearch, setReleveFilterSearch] = useState("");
  const [releveFilterBanque, setReleveFilterBanque] = useState("tous");
  const [releveFilterAnnee, setReleveFilterAnnee] = useState("tous");
  const [releveFilterMois, setReleveFilterMois] = useState("tous");
  const [releveFilterType, setReleveFilterType] = useState("tous");
  // Lignes personnelles déjà importées par relevé ; null = lecture impossible (jamais affiché comme « aucune ligne »).
  const [lignesPerso, setLignesPerso] = useState<Map<string, number> | null>(null);
  const [importLignesId, setImportLignesId] = useState<string | null>(null);

  const filteredReleves = useMemo(() => {
    return releves.filter(r => {
      if (releveFilterType !== "tous" && r.type_compte !== releveFilterType) return false;
      if (releveFilterBanque !== "tous" && r.banque !== releveFilterBanque) return false;
      if (releveFilterAnnee !== "tous" && (!r.mois_annee || !r.mois_annee.startsWith(releveFilterAnnee))) return false;
      if (releveFilterMois !== "tous" && (!r.mois_annee || r.mois_annee.split("-")[1] !== releveFilterMois)) return false;
      if (releveFilterSearch.trim()) {
        const q = releveFilterSearch.toLowerCase();
        const hay = `${r.nom_fichier ?? ""} ${r.notes ?? ""} ${r.banque ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [releves, releveFilterSearch, releveFilterBanque, releveFilterAnnee, releveFilterMois, releveFilterType]);

  const releveAnnees = useMemo(() => {
    const set = new Set<string>();
    releves.forEach(r => { if (r.mois_annee) set.add(r.mois_annee.split("-")[0]); });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [releves]);
  const releveBanques = useMemo(() => {
    const set = new Set<string>();
    releves.forEach(r => { if (r.banque) set.add(r.banque); });
    return Array.from(set).sort();
  }, [releves]);

  const fetchFournisseurFactures = async () => {
    const { data, error } = await supabase
      .from("fournisseur_factures")
      .select("*, fournisseurs!inner(nom)")
      .order("created_at", { ascending: false });
    if (!error && data) setFournisseurFactures(data);
  };

  const fetchPaiements = async () => {
    const { data, error } = await supabase
      .from("fournisseur_paiements")
      .select("*")
      .order("date_paiement", { ascending: false });
    if (!error && data) setPaiements(data as Paiement[]);
  };

  const getPaiementsForFacture = (factureId: string) => {
    return paiements.filter(p => p.facture_id === factureId);
  };

  const getTotalPayeForFacture = (factureId: string) => {
    return getPaiementsForFacture(factureId).reduce((s, p) => s + Number(p.montant), 0);
  };

  const handleAjouterPaiement = async (item: APayer) => {
    const date = paymentDates[item.id];
    const moyen = paymentMoyens[item.id];
    const montantStr = partialAmounts[item.id];
    const montant = parseFloat(montantStr);
    if (!date) { toast.error("Sélectionnez une date de paiement"); return; }
    if (!moyen) { toast.error("Sélectionnez un moyen de paiement"); return; }
    if (!montant || montant <= 0) { toast.error("Saisissez un montant valide"); return; }
    const reste = item.montant - getTotalPayeForFacture(item.source_id);
    if (montant > reste + 0.01) { toast.error(`Le montant dépasse le reste à payer (${formatMontant(reste)})`); return; }
    
    setSavingPayment(prev => ({ ...prev, [item.id]: true }));
    try {
      const dateStr = format(date, "yyyy-MM-dd");
      const { error } = await supabase.from("fournisseur_paiements").insert({
        facture_id: item.source_id,
        montant,
        date_paiement: dateStr,
        moyen_paiement: moyen,
      });
      if (error) throw error;

      // Check if fully paid
      const newTotalPaye = getTotalPayeForFacture(item.source_id) + montant;
      if (newTotalPaye >= item.montant - 0.01) {
        await supabase.from("fournisseur_factures").update({ 
          statut: "paye", 
          date_paiement: dateStr, 
          moyen_paiement: moyen 
        }).eq("id", item.source_id);
      } else {
        // Update with partial info
        await supabase.from("fournisseur_factures").update({ 
          statut: "en_attente",
          date_paiement: dateStr, 
          moyen_paiement: moyen 
        }).eq("id", item.source_id);
      }

      toast.success(`Paiement de ${formatMontant(montant)} enregistré pour ${item.nom}`);
      setPartialAmounts(prev => ({ ...prev, [item.id]: "" }));
      setPaymentDates(prev => ({ ...prev, [item.id]: undefined }));
      setPaymentMoyens(prev => ({ ...prev, [item.id]: "" }));
      await Promise.all([fetchFournisseurFactures(), fetchPaiements()]);
    } catch (err) {
      toast.error("Erreur lors de l'enregistrement du paiement");
    }
    setSavingPayment(prev => ({ ...prev, [item.id]: false }));
  };

  const handleSupprimerPaiement = async (paiementId: string, factureId: string) => {
    const { error } = await supabase.from("fournisseur_paiements").delete().eq("id", paiementId);
    if (error) { toast.error("Erreur lors de la suppression"); return; }
    // Recalculate status
    const remaining = paiements.filter(p => p.id !== paiementId && p.facture_id === factureId);
    const totalPaye = remaining.reduce((s, p) => s + Number(p.montant), 0);
    const facture = fournisseurFactures.find((f: any) => f.id === factureId);
    const montantFacture = facture ? Number(facture.montant) : 0;
    if (totalPaye >= montantFacture - 0.01 && montantFacture > 0) {
      // still fully paid
    } else {
      await supabase.from("fournisseur_factures").update({ statut: "en_attente" }).eq("id", factureId);
    }
    toast.success("Paiement supprimé");
    await Promise.all([fetchFournisseurFactures(), fetchPaiements()]);
  };

  const loadDrafts = (): Facture[] => {
    try {
      const drafts: Facture[] = [];
      // Brouillon courant (clé legacy)
      const raw = localStorage.getItem("facture_draft_v1");
      if (raw) {
        const d = JSON.parse(raw);
        const lignes: any[] = Array.isArray(d.lignes) ? d.lignes : [];
        const montantHT = lignes.reduce((s, l) => s + (Number(l.prixUnitaire) || 0) * (Number(l.quantite) || 1) * (1 - (Number(l.remise) || 0) / 100), 0);
        const montantTVA = lignes.reduce((s, l) => {
          const ht = (Number(l.prixUnitaire) || 0) * (Number(l.quantite) || 1) * (1 - (Number(l.remise) || 0) / 100);
          const taux = l.tvaType === "EXO" ? 0 : (Number(l.tvaTaux) || 20);
          return s + ht * (taux / 100);
        }, 0);
        drafts.push({
          id: `draft-${d.numeroInterne || "current"}`,
          numero: d.numeroInterne || d.numero || "BROUILLON",
          client_nom: d.client_nom ?? d.refDossier ?? "(client non défini)",
          client_adresse: d.client_adresse ?? null,
          type_financement: d.typeFinanceur === "particulier" ? "particulier" : "professionnel",
          montant_ht: montantHT,
          montant_tva: montantTVA,
          montant_ttc: montantHT + montantTVA,
          statut: "brouillon",
          date_emission: d.date || new Date().toISOString().split("T")[0],
          date_echeance: d.dateEcheance || null,
          date_paiement: null,
          client_opco: null,
          _draftRaw: d,
        });
      }
      return drafts;
    } catch (e) {
      console.warn("Erreur chargement brouillons", e);
      return [];
    }
  };

  const generateDraftHTML = (d: any, final = false): string => {
    const fmtDate = (s?: string) => {
      if (!s) return "";
      try { return new Date(s).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }); } catch { return s; }
    };
    const lignes: any[] = Array.isArray(d?.lignes) ? d.lignes : [];
    const calcLigneHT = (l: any) => (Number(l.prixUnitaire) || 0) * (Number(l.quantite) || 1) * (1 - (Number(l.remise) || 0) / 100);
    const totalHT = lignes.reduce((s, l) => s + calcLigneHT(l), 0);
    const totalTVA = lignes.reduce((s, l) => {
      const taux = l.tvaType === "EXO" ? 0 : (Number(l.tvaTaux) || 20);
      return s + calcLigneHT(l) * (taux / 100);
    }, 0);
    const totalTTC = totalHT + totalTVA;

    const lignesHTML = lignes.map((l: any) => `
      <tr>
        <td style="padding:8px;border:1px solid #ddd;">${l.stagiaire || ""}</td>
        <td style="padding:8px;border:1px solid #ddd;">${l.designation || ""}${l.dateDebut ? `<br><small>Du ${fmtDate(l.dateDebut)} au ${fmtDate(l.dateFin)}</small>` : ""}${l.lieu ? `<br><small>Lieu : ${l.lieu}</small>` : ""}</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:center;">${l.tvaType || ""}</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:right;">${(Number(l.prixUnitaire)||0).toFixed(2)}</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:center;">${(Number(l.quantite)||1).toFixed(2)}</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:center;">${l.remise || ""}</td>
        <td style="padding:8px;border:1px solid #ddd;text-align:right;">${calcLigneHT(l).toFixed(2)}</td>
      </tr>
    `).join("");

    const echapper = (valeur: string) => valeur.replace(/[&<>"']/g, caractere => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[caractere] ?? caractere));
    const clientHTML = lignesDestinataireBrouillon(d).map(echapper).join('<br>') || "(client non défini)";

    return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Facture ${d?.numeroInterne || ""}</title><style>body{font-family:Arial,sans-serif;font-size:12px;margin:20px;color:#111}.header{display:flex;justify-content:space-between;margin-bottom:30px}.logo{font-size:24px;font-weight:bold;color:#2563eb}.title{text-align:right}.title h1{font-size:18px;margin:0}.info-row{display:flex;justify-content:space-between;margin-bottom:20px}.info-box{width:48%}table{width:100%;border-collapse:collapse;margin:20px 0}th{background:#f3f4f6;padding:10px;border:1px solid #ddd;text-align:left}.totals{text-align:right;margin-top:20px}.bank-info{margin-top:30px;padding:15px;background:#f9fafb;border:1px solid #e5e7eb}.conditions{margin-top:20px;padding:15px;background:#fefce8;border:1px solid #fde68a;font-size:11px;line-height:1.5}.conditions h4{margin:0 0 8px 0;font-size:12px;color:#92400e}.footer{margin-top:30px;font-size:10px;color:#666;text-align:center;border-top:1px solid #ddd;padding-top:15px}.draft-banner{background:#fde68a;color:#92400e;padding:8px 12px;text-align:center;font-weight:bold;margin-bottom:12px;border-radius:4px}</style></head><body>
      ${final ? "" : '<div class="draft-banner">⚠ BROUILLON — Facture non validée</div>'}
      <div class="header"><div><div class="logo">🚌 FTRANSPORT</div><div>Spécialiste Formations Transport</div></div><div class="title"><h1>FACTURE ${d?.duplicata ? "DUPLICATA " : ""}N°${d?.numero || ""}</h1><p>Numéro : ${d?.numeroInterne || ""}</p><p>Date de facturation : ${fmtDate(d?.date)}</p><p>Date d'échéance : ${fmtDate(d?.dateEcheance)}</p></div></div>
      <div class="info-row"><div class="info-box"><strong>Émetteur :</strong><br>FTRANSPORT<br>86 route de genas<br>69003 Lyon<br>SIRET : 82346156100016<br>Tél.: 0428296091<br>Email: contact@ftransport.fr</div><div class="info-box"><strong>Adressée à :</strong><br>${clientHTML}${d?.refConvention ? `<br>Réf à rappeler : ${d.refConvention}` : ""}</div></div>
      <h3>Désignation</h3>
      <table><thead><tr><th>Stagiaire</th><th>Désignation</th><th>TVA</th><th>P.U. HT</th><th>Qté</th><th>Rem</th><th>Total HT</th></tr></thead><tbody>${lignesHTML || `<tr><td colspan="7" style="padding:12px;text-align:center;color:#888;border:1px solid #ddd;">Aucune prestation</td></tr>`}</tbody></table>
      <div class="totals"><p><strong>Total HT :</strong> ${totalHT.toFixed(2)} €</p><p><strong>Total TVA :</strong> ${totalTVA.toFixed(2)} €</p><p style="font-size:16px;"><strong>Total TTC :</strong> ${totalTTC.toFixed(2)} €</p></div>
      <div class="bank-info"><h4>Règlement par virement :</h4><p>Banque : Revolut Bank UAB | IBAN : FR76 2823 3000 0185 7527 9099 426 | BIC : REVOFRP2</p></div>
      <div class="conditions"><h4>Conditions de règlement</h4><p>Paiement par virement bancaire ou en espèces à réception de facture. Date d'échéance : ${fmtDate(d?.dateEcheance)}. Aucun escompte accordé pour paiement anticipé. En cas de retard de paiement, des pénalités de retard au taux de 3 fois le taux d'intérêt légal en vigueur seront appliquées, ainsi qu'une indemnité forfaitaire de recouvrement de 40,00 €, conformément aux articles L441-10 et D441-5 du Code de commerce.</p></div>
      <div class="footer"><p>SASU FTRANSPORT - SIRET : 82346156100016 - TVA non applicable - article 293 B du CGI</p></div>
    </body></html>`;
  };

  const validateDraft = async (draft: Facture) => {
    if (lignesFactureCommune(draft).length > 0) {
      setValidatingDraft(true);
      try {
        const { data, error } = await supabase.from('factures').update({ statut: 'en_attente' })
          .eq('id', draft.id).eq('statut', 'brouillon').select('*').single();
        if (error) throw error;
        if (data.statut !== 'en_attente') throw new Error('Validation non confirmée.');
        toast.success('Facture commune validée');
        setDraftPreview(null);
        await fetchFactures();
      } catch (e) { toast.error(e instanceof Error ? e.message : 'Impossible de valider cette facture.'); }
      finally { setValidatingDraft(false); }
      return;
    }
    // Brouillon issu d'un import de dossiers : numéro définitif réservé maintenant, même facture conservée.
    if (draft.numero_dossier_cpf && !String(draft.id).startsWith("draft-")) {
      setValidatingDraft(true);
      try {
        const { numero } = await validerBrouillonImporte(draft);
        toast.success(`Facture N°${numero} validée`);
        setDraftPreview(null);
        await fetchFactures();
      } catch (e) { toast.error(e instanceof Error ? e.message : 'Impossible de valider cette facture.'); }
      finally { setValidatingDraft(false); }
      return;
    }
    const d = draft._draftRaw;
    if (!d) {
      toast.error("Brouillon introuvable");
      return;
    }
    const lignes: any[] = Array.isArray(d.lignes) ? d.lignes : [];
    if (lignes.length === 0) {
      toast.error("Le brouillon ne contient aucune prestation");
      return;
    }
    setValidatingDraft(true);
    try {
      const calcLigneHT = (l: any) => (Number(l.prixUnitaire) || 0) * (Number(l.quantite) || 1) * (1 - (Number(l.remise) || 0) / 100);
      const montantHT = lignes.reduce((s, l) => s + calcLigneHT(l), 0);
      const montantTVA = lignes.reduce((s, l) => {
        const taux = l.tvaType === "EXO" ? 0 : (Number(l.tvaTaux) || 20);
        return s + calcLigneHT(l) * (taux / 100);
      }, 0);
      const montantTTC = montantHT + montantTVA;
      const tvaTaux = montantHT > 0 ? Math.round((montantTVA / montantHT) * 100) : 0;
      const sessionLine: any = lignes.find((l: any) => l.type === "session" && l.sessionId);

      const payload: any = {
        numero: d.numeroInterne || d.numero,
        date_emission: d.date,
        date_echeance: d.dateEcheance || null,
        type_financement: d.typeFinanceur === "particulier" ? "particulier" : "professionnel",
        client_nom: d.client_nom ?? d.refDossier ?? "(client non défini)",
        client_adresse: d.client_adresse ?? null,
        client_siret: d.client_siret ?? null,
        montant_ht: montantHT,
        tva_taux: tvaTaux,
        montant_tva: montantTVA,
        montant_ttc: montantTTC,
        statut: "en_attente",
        apprenant_id: d.selectedApprenantId || null,
        session_id: sessionLine?.sessionId || null,
      };

      const { error } = await supabase.from("factures").insert(payload);
      if (error) throw error;

      try { localStorage.removeItem("facture_draft_v1"); } catch {}
      toast.success("Facture validée et enregistrée définitivement");
      setDraftPreview(null);
      await fetchFactures();
    } catch (e: any) {
      console.error(e);
      toast.error(`Erreur lors de la validation : ${e.message ?? e}`);
    } finally {
      setValidatingDraft(false);
    }
  };

  const fetchFactures = async () => {
    setLoading(true);
    // Pagination : sans elle, la lecture s'arrêtait silencieusement à 1000 factures.
    let data: any[] = [];
    let error: any = null;
    for (let from = 0; ; from += 1000) {
      const page = await supabase
        .from("factures")
        .select("*")
        .order("date_emission", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + 999);
      if (page.error) { error = page.error; break; }
      data = data.concat(page.data || []);
      if (!page.data || page.data.length < 1000) break;
    }
    if (error) {
      toast.error("Erreur lors du chargement des factures");
    } else {
      const traces = await fetchFacturesSupprimees();
      if (!traces) { setLoading(false); return; }
      const liens: (RattachementFacture & { facture_id: string })[] = [];
      for (let from = 0; ; from += 1000) {
        const pageLiens = await supabase.from("facture_apprenants_rattachements")
          .select("facture_id,apprenant_id,nom_apprenant").order("id").range(from, from + 999);
        if (pageLiens.error) {
          toast.error("Impossible de lire les apprenants supplémentaires des factures");
          setLoading(false);
          return;
        }
        liens.push(...(pageLiens.data ?? []));
        if ((pageLiens.data?.length ?? 0) < 1000) break;
      }
      const parFacture = new Map<string, RattachementFacture[]>();
      for (const lien of liens) parFacture.set(lien.facture_id, [...(parFacture.get(lien.facture_id) ?? []), lien]);
      data = data.map(f => ({ ...f, rattachements: parFacture.get(f.id) ?? [] }));
      const drafts = loadDrafts();
      setFactures([...drafts, ...(data || [])]);
      const ids = Array.from(
        new Set((data || []).map((f: any) => f.apprenant_id).filter(Boolean)),
      ) as string[];
      if (ids.length) {
        const apprs: any[] = [];
        for (let i = 0; i < ids.length; i += 200) {
          const { data: part } = await supabase
            .from("apprenants")
            .select("id, nom, prenom")
            .in("id", ids.slice(i, i + 200));
          apprs.push(...(part || []));
        }
        const map: Record<string, string> = {};
        (apprs || []).forEach((a: any) => {
          map[a.id] = `${a.prenom || ""} ${a.nom || ""}`.trim();
        });
        setApprenantNames(map);
      }
    }
    setLoading(false);
  };

  const fetchFacturesSupprimees = useCallback(async () => {
    setTrashLoading(true);
    setTrashError(false);
    try {
      const traces: TraceCorbeilleFacture[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from('factures_supprimees').select('*')
          .order('deleted_at', { ascending: false }).order('id', { ascending: false }).range(from, from + 999);
        if (error) throw error;
        traces.push(...(data ?? []));
        if ((data?.length ?? 0) < 1000) break;
      }
      setFacturesSupprimees(traces);
      return traces;
    } catch (error) {
      console.error(error);
      setTrashError(true);
      toast.error('Impossible de vérifier la corbeille. Aucune suppression ou remise ne sera effectuée.');
      return null;
    } finally {
      setTrashLoading(false);
    }
  }, []);

  const enregistrerCorbeille = async (factureId: string, action: 'supprimer' | 'remettre', motif: string | null, suppressionId?: string, attendu?: Facture) => {
    const { data: f, error: readError } = await supabase.from('factures').select('*').eq('id', factureId).single();
    if (readError || !f) throw new Error('La facture originale est introuvable. Aucune facture ni aucun paiement ne sera reconstitué.');
    if (action === 'supprimer' && (!destinataireAvisSuppression(f) || (attendu && (f.updated_at !== attendu.updated_at || f.client_email !== attendu.client_email)))) {
      throw new Error('Le destinataire est absent ou la facture a changé. Rouvrez la confirmation après vérification de la facture.');
    }
    const { data: userData, error: authError } = await supabase.auth.getUser();
    if (authError || !userData.user) throw new Error('Veuillez vous reconnecter.');
    const id = crypto.randomUUID();
    const { data, error } = await supabase.from('factures_supprimees').insert({
      id, facture_id: f.id, numero: f.numero, client_nom: f.client_nom,
      type_financement: f.type_financement, montant_ttc: f.montant_ttc,
      date_emission: f.date_emission, statut: f.statut, motif,
      snapshot: snapshotCorbeille(f, action, suppressionId),
      deleted_by: userData.user.id, deleted_by_email: userData.user.email ?? null,
    }).select('id').single();
    if (error || data?.id !== id) throw new Error(error?.message ?? 'Enregistrement non confirmé : vérifiez la corbeille avant de réessayer.');
    return id;
  };

  const envoyerAvisFactureSupprimee = async (suppressionId: string) => {
    setAvisSuppressionBusy(suppressionId);
    try {
      const { data, error } = await supabase.functions.invoke('facture-notifier-revision', { body: { suppressionId } });
      if (error || data?.envoye !== true) {
        let detail = data?.error ?? 'Facture dans la corbeille, mais avis non confirmé. Vérifiez l’historique avant tout renvoi.';
        try { const body = await (error as { context?: Response } | null)?.context?.json(); if (body?.error) detail = body.error; } catch { /* Transport outcomes remain unknown. */ }
        toast.error(detail);
        return;
      }
      toast.success('Facture dans la corbeille — avis envoyé au destinataire');
    } catch {
      toast.error('Facture dans la corbeille, mais avis non confirmé. Vérifiez l’historique avant tout renvoi.');
    } finally {
      await fetchFacturesSupprimees();
      setAvisSuppressionBusy(null);
    }
  };

  const handleDeleteFacture = async () => {
    if (!deletingTarget || corbeilleBusy.current) return;
    corbeilleBusy.current = true;
    setDeleteBusy(true);
    try {
      const f = deletingTarget;
      const traces = await fetchFacturesSupprimees();
      if (!traces) return;
      let suppressionId = suppressionsActives(traces).find(t => t.facture_id === f.id)?.id;
      if (!suppressionsActives(traces).some(t => t.facture_id === f.id)) {
        suppressionId = await enregistrerCorbeille(f.id, 'supprimer', deleteMotif.trim() || null, undefined, f);
      }
      const confirmation = await fetchFacturesSupprimees();
      if (!confirmation || !suppressionsActives(confirmation).some(t => t.facture_id === f.id)) {
        throw new Error('Placement non confirmé : vérifiez la corbeille avant de réessayer.');
      }
      setDeletingTarget(null);
      setDeleteMotif("");
      await fetchFactures();
      toast.success(`Facture ${f.numero} placée dans la corbeille — paiements conservés`);
      if (suppressionId) await envoyerAvisFactureSupprimee(suppressionId);
    } catch (e: any) {
      console.error(e);
      toast.error(`Suppression impossible : ${e.message ?? e}`);
    } finally {
      corbeilleBusy.current = false;
      setDeleteBusy(false);
    }
  };

  const handleRemettreFacture = async (trace: TraceCorbeilleFacture) => {
    if (!trace.facture_id || corbeilleBusy.current || avisSuppressionBusy) return;
    corbeilleBusy.current = true;
    setRestoringId(trace.id);
    try {
      const traces = await fetchFacturesSupprimees();
      if (!traces) return;
      if (suppressionsActives(traces).some(t => t.id === trace.id)) {
        await enregistrerCorbeille(trace.facture_id, 'remettre', 'Remise depuis la corbeille', trace.id);
      }
      const confirmation = await fetchFacturesSupprimees();
      if (!confirmation) throw new Error('Remise enregistrée mais relecture impossible. Vérifiez la corbeille avant de réessayer.');
      if (suppressionsActives(confirmation).some(t => t.facture_id === trace.facture_id)) {
        throw new Error('Une autre suppression de cette facture reste active dans la corbeille.');
      }
      await fetchFactures();
      toast.success(`Facture ${trace.numero} remise — original et paiements inchangés`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Remise non confirmée.');
    } finally {
      corbeilleBusy.current = false;
      setRestoringId(null);
    }
  };


  const fetchReleves = useCallback(async () => {
    setRelevesLoading(true);
    const { data, error } = await supabase
      .from("releves_bancaires")
      .select("*")
      .order("mois_annee", { ascending: false });
    if (!error && data) setReleves(data as Releve[]);
    try { setLignesPerso(await compterLignesPersonnelles()); } catch { setLignesPerso(null); }
    setRelevesLoading(false);
  }, []);

  /** Importe les lignes d'un relevé PERSONNEL déjà déposé, dans la liste séparée : jamais dans les opérations de la société. */
  const importerLignesReleve = async (r: Releve) => {
    if (r.type_compte !== "personnel" || importLignesId) return;
    setImportLignesId(r.id);
    try {
      toast.info("Lecture du relevé en cours… (jusqu'à 30 secondes)");
      const reponse = await fetch(r.url);
      if (!reponse.ok) throw new Error("Le fichier du relevé n'a pas pu être relu.");
      const bilan = await importerLignesPersonnelles(r, await reponse.blob());
      toast.success(`${bilan.nombre} ligne(s) personnelle(s) importée(s) — hors comptabilité de la société.`);
      await fetchReleves();
    } catch (err) {
      toast.error("Lignes non importées : " + (err instanceof Error ? err.message : "erreur"));
    }
    setImportLignesId(null);
  };

  const fetchArchivesCpfListe = useCallback(async () => {
    setErreurLectureCpfListe(false);
    try {
      const archives: ArchiveCpf[] = [];
      for (let from = 0; ; from += 500) {
        const page = await supabase.from("cpf_exports")
          .select("id,societe,siret,periode_debut,periode_fin,nom_fichier,csv_original,created_at")
          .order("id").range(from, from + 499);
        if (page.error) throw page.error;
        archives.push(...(page.data ?? []));
        if ((page.data?.length ?? 0) < 500) break;
      }
      setArchivesCpfListe(archives);
    } catch {
      setArchivesCpfListe(null);
      setErreurLectureCpfListe(true);
    }
  }, []);

  useEffect(() => {
    fetchFactures();
    fetchFournisseurFactures();
    fetchPaiements();
    fetchReleves();
    fetchArchivesCpfListe();
    const savedRequisition = localStorage.getItem(GC_REQUISITION_KEY);
    if (savedRequisition) {
      setGcRequisitionId(savedRequisition);
      setBridgeConnected(true);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReleveUpload = async (file: File) => {
    if (!file) return;
    setUploadingReleve(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from("releves-bancaires")
        .upload(path, file, { contentType: file.type });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from("releves-bancaires").getPublicUrl(path);
      // Use signed URL for private bucket
      const { data: signedData } = await supabase.storage.from("releves-bancaires").createSignedUrl(path, 60 * 60 * 24 * 365);
      const url = signedData?.signedUrl || urlData.publicUrl;

      const { error: dbError } = await supabase.from("releves_bancaires").insert({
        nom_fichier: file.name,
        url,
        mois_annee: releveForm.mois_annee,
        banque: releveForm.banque,
        notes: releveForm.notes || null,
      });
      if (dbError) throw dbError;

      toast.success("Relevé déposé avec succès !");
      setReleveForm({ mois_annee: format(new Date(), "yyyy-MM"), banque: "Revolut Bank UAB", notes: "" });
      await fetchReleves();
    } catch (err) {
      toast.error("Erreur lors du dépôt : " + (err instanceof Error ? err.message : "Erreur inconnue"));
    }
    setUploadingReleve(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleReleveUpload(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleReleveUpload(file);
  };

  const handleDeleteReleve = async (releve: Releve) => {
    if (!confirm(`Supprimer le relevé "${releve.nom_fichier}" ?`)) return;
    const { error } = await supabase.from("releves_bancaires").delete().eq("id", releve.id);
    if (error) {
      toast.error(/operations_personnelles/.test(error.message) ? "Relevé conservé : des lignes personnelles importées lui sont rattachées." : "Relevé non supprimé : " + error.message);
      return;
    }
    toast.success("Relevé supprimé");
    await fetchReleves();
  };

  // Édition inline d'un relevé (nom + banque)
  const [editingReleveId, setEditingReleveId] = useState<string | null>(null);
  const [editReleveForm, setEditReleveForm] = useState<{ nom_fichier: string; banque: string; mois_annee: string; type_compte: TypeCompte }>({ nom_fichier: "", banque: "", mois_annee: "", type_compte: "societe" });

  const startEditReleve = (r: Releve) => {
    setEditingReleveId(r.id);
    setEditReleveForm({ nom_fichier: r.nom_fichier, banque: r.banque, mois_annee: r.mois_annee || "", type_compte: r.type_compte });
  };

  const cancelEditReleve = () => {
    setEditingReleveId(null);
    setEditReleveForm({ nom_fichier: "", banque: "", mois_annee: "", type_compte: "societe" });
  };

  const saveEditReleve = async (id: string) => {
    const nom = editReleveForm.nom_fichier.trim();
    const banque = editReleveForm.banque.trim();
    const moisAnnee = editReleveForm.mois_annee.trim();
    if (!nom || !banque) {
      toast.error("Le nom et la banque sont obligatoires");
      return;
    }
    if (moisAnnee && !/^\d{4}-\d{2}$/.test(moisAnnee)) {
      toast.error("La période doit être au format AAAA-MM");
      return;
    }
    // Le type de compte n'est écrit que s'il change, après confirmation ; le serveur refuse si des lignes sont déjà rattachées.
    const actuel = releves.find(r => r.id === id);
    const typeChange = !!actuel && actuel.type_compte !== editReleveForm.type_compte;
    if (typeChange && !confirm(`Passer ce relevé de « ${LIBELLE_TYPE[actuel!.type_compte]} » à « ${LIBELLE_TYPE[editReleveForm.type_compte]} » ?`)) return;
    const { error } = await (supabase
      .from("releves_bancaires") as any)
      .update({ nom_fichier: nom, banque, mois_annee: moisAnnee || null, ...(typeChange ? { type_compte: editReleveForm.type_compte } : {}) })
      .eq("id", id);
    if (error) {
      toast.error(/P0582|ne peut pas devenir/.test(`${error.code} ${error.message}`) ? error.message : "Erreur lors de la mise à jour");
      return;
    }
    toast.success("Relevé mis à jour");
    cancelEditReleve();
    await fetchReleves();
  };




  const callGC = async (action: string, extra: Record<string, string> = {}) => {
    const res = await supabase.functions.invoke("bridge-bank", {
      body: { action, ...extra },
    });
    if (res.error) throw new Error(res.error.message);
    if (res.data?.available === false) throw new Error(res.data.error || "GoCardless non configuré");
    if (res.data?.error) throw new Error(res.data.error);
    return res.data;
  };

  const handleConnectBank = async () => {
    setBridgeLoading(true);
    try {
      const data = await callGC("create_requisition");
      const reqId = data.id;
      const linkUrl = data.link;
      setGcRequisitionId(reqId);
      localStorage.setItem(GC_REQUISITION_KEY, reqId);
      if (linkUrl) {
        window.open(linkUrl, "_blank");
        toast.info("Connectez votre banque dans la fenêtre qui s'ouvre, puis revenez ici et cliquez sur 'Synchroniser les comptes'");
        setBridgeConnected(true);
      }
    } catch (err) {
      toast.error("Erreur connexion banque: " + (err instanceof Error ? err.message : "Erreur inconnue"));
    }
    setBridgeLoading(false);
  };

  const handleFetchAccounts = async () => {
    if (!gcRequisitionId) return;
    setBridgeLoading(true);
    try {
      const data = await callGC("list_accounts", { requisition_id: gcRequisitionId });
      const accounts: BankAccount[] = data.accounts || [];
      setGcAccounts(accounts);
      if (accounts.length > 0) setGcSelectedAccountId(accounts[0].id);
      toast.success(`${accounts.length} compte(s) récupéré(s)`);
    } catch (err) {
      toast.error("Erreur: " + (err instanceof Error ? err.message : "Erreur inconnue"));
    }
    setBridgeLoading(false);
  };

  const handleFetchTransactions = async () => {
    const accountId = gcSelectedAccountId;
    if (!accountId) { toast.error("Sélectionnez un compte"); return; }
    setBridgeLoading(true);
    try {
      const data = await callGC("list_transactions", { account_id: accountId });
      setGcTransactions(data.transactions || []);
      toast.success(`${(data.transactions || []).length} transaction(s) récupérée(s)`);
    } catch (err) {
      toast.error("Erreur: " + (err instanceof Error ? err.message : "Erreur inconnue"));
    }
    setBridgeLoading(false);
  };

  const handleDisconnect = () => {
    localStorage.removeItem(GC_REQUISITION_KEY);
    setGcRequisitionId(null);
    setGcAccounts([]);
    setGcTransactions([]);
    setGcSelectedAccountId(null);
    setBridgeConnected(false);
    toast.success("Déconnecté du compte bancaire");
  };

  const fournisseurFacturesAsFactures = useMemo<Facture[]>(() => {
    return (fournisseurFactures || []).map((f: any) => {
      const ttc = Number(f.montant) || 0;
      return {
        id: `fournisseur-${f.id}`,
        numero: f.numero_facture || f.reference || `FOURN-${String(f.id).slice(0, 8)}`,
        client_nom: f.fournisseurs?.nom || "Fournisseur",
        type_financement: "fournisseur",
        montant_ht: ttc,
        montant_tva: 0,
        montant_ttc: ttc,
        statut: f.statut === "paye" ? "payee" : (f.statut || "en_attente"),
        date_emission: (f.date_emission || f.created_at || "").toString().split("T")[0],
        date_echeance: f.date_echeance || null,
        date_paiement: f.date_paiement || null,
        client_opco: null,
      };
    });
  }, [fournisseurFactures]);

  const allFactures = useMemo<Facture[]>(() => {
    return [...factures, ...fournisseurFacturesAsFactures];
  }, [factures, fournisseurFacturesAsFactures]);

  // Doublons probables : même élève (ou même client si pas d'élève) + même montant TTC,
  // hors factures annulées, brouillons non enregistrés, avoirs et achats. Affichage uniquement.
  const doublonsParId = useMemo(() => {
    const groupes = new Map<string, Facture[]>();
    for (const f of allFactures) {
      if (f.type_financement === "fournisseur" || f.statut === "annulee" || f.statut === "brouillon") continue;
      if (String(f.id).startsWith("draft-") || Number(f.montant_ttc) <= 0) continue;
      const qui = f.apprenant_id ? `a:${f.apprenant_id}` : `c:${(f.client_nom || "").trim().toLowerCase()}`;
      const key = `${qui}|${Number(f.montant_ttc).toFixed(2)}`;
      const list = groupes.get(key) ?? [];
      list.push(f);
      groupes.set(key, list);
    }
    const map = new Map<string, Facture[]>();
    groupes.forEach((list) => {
      if (list.length < 2) return;
      for (const f of list) map.set(f.id, list.filter((o) => o.id !== f.id));
    });
    return map;
  }, [allFactures]);

  // Brouillons créés par l'import de dossiers, encore à valider (hors corbeille).
  const brouillonsImportes = useMemo(
    () => factures.filter((f) => f.statut === "brouillon" && !!f.numero_dossier_cpf && !facturesMasquees.has(f.id)),
    [factures, facturesMasquees],
  );

  // Numéros prévus des brouillons importés (lecture seule), à la suite de la dernière facture.
  const prochainNumeroFacture = useQuery({ queryKey: ["prochain-numero-facture", brouillonsImportes.length], queryFn: lireProchainNumeroFacture, staleTime: 0, enabled: brouillonsImportes.length > 0 });
  const numerosPrevusBrouillons = useMemo(
    () => numerosPrevisionnels(prochainNumeroFacture.data, brouillonsImportes.map((b) => b.id)),
    [prochainNumeroFacture.data, brouillonsImportes],
  );

  const controleAbsencesCpfListe = useMemo(() => {
    if (!archivesCpfListe) return { ids: new Set<string>(), erreur: erreurLectureCpfListe };
    try {
      return { ids: identifierFacturesCpfAbsentes(factures, archivesCpfListe), erreur: false };
    } catch {
      return { ids: new Set<string>(), erreur: true };
    }
  }, [factures, archivesCpfListe, erreurLectureCpfListe]);

  const factureCible = useMemo(
    () => factureCibleId
      ? allFactures.find((f) => f.id === factureCibleId && !facturesMasquees.has(f.id)) ?? null
      : null,
    [allFactures, factureCibleId, facturesMasquees],
  );

  useEffect(() => {
    setFactureLecture(null);
    if (!loading && factureCible) setFactureLecture(factureCible);
  }, [loading, factureCible]);

  const voirToutesLesFactures = () => {
    setFactureLecture(null);
    setSearchParams((params) => {
      const suivants = new URLSearchParams(params);
      suivants.delete("facture");
      suivants.set("section", "comptabilite");
      suivants.set("onglet", "factures");
      return suivants;
    }, { replace: true });
  };

  const filteredFactures = useMemo(() => {
    const sansAccents = (t: string) => (t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const motsRecherche = sansAccents(search).split(/\s+/).filter(Boolean);
    return allFactures.filter((f) => {
      if (facturesMasquees.has(f.id)) return false;
      if (factureCibleId) return f.id === factureCibleId;
      const texteFacture = sansAccents([
        ...lignesFactureCommune(f).map(l => l.stagiaire),
        ...(f.rattachements ?? []).map(l => l.nom_apprenant),
        f.numero, f.client_nom,
        f.apprenant_id ? (apprenantNames[f.apprenant_id] || "") : "",
      ].join(" "));
      const matchSearch = motsRecherche.every((mot) => texteFacture.includes(mot));
      const matchStatut = filterStatut === "all" || f.statut === filterStatut;
      const matchFinancement = filterFinancement === "all" || f.type_financement === filterFinancement;
      const isAchat = f.type_financement === "fournisseur";
      const matchTypeFlux =
        filterTypeFlux === "all" ||
        (filterTypeFlux === "achats" && isAchat) ||
        (filterTypeFlux === "ventes" && !isAchat);
      const matchAnnee = filterAnnee === "all" || (f.date_emission ?? "").slice(0, 4) === filterAnnee;
      const matchDoublon = !filterDoublons || doublonsParId.has(f.id);
      return matchSearch && matchStatut && matchFinancement && matchTypeFlux && matchAnnee && matchDoublon;
    });
  }, [allFactures, facturesMasquees, factureCibleId, search, filterStatut, filterFinancement, filterTypeFlux, filterAnnee, apprenantNames, filterDoublons, doublonsParId]);

  // Affichage progressif : la liste complète (2 000+ lignes) figeait l'écran. Recherche, filtres,
  // compteurs, totaux et export portent toujours sur toutes les factures.
  const PAS_LISTE_FACTURES = 100;
  const [limiteListeFactures, setLimiteListeFactures] = useState(PAS_LISTE_FACTURES);
  useEffect(() => { setLimiteListeFactures(PAS_LISTE_FACTURES); }, [search, filterStatut, filterFinancement, filterTypeFlux, filterAnnee, filterDoublons]);
  const portionAffichee = (list: Facture[]) => {
    const cible = factureCibleId ? list.findIndex((f) => f.id === factureCibleId) : -1;
    return list.slice(0, Math.max(limiteListeFactures, cible + 1));
  };
  const suiteListe = (list: Facture[]) => {
    const affichees = portionAffichee(list).length;
    if (affichees >= list.length) return null;
    return (
      <div className="flex flex-wrap items-center justify-center gap-2 border-t p-3 text-sm text-muted-foreground">
        <span>{affichees} affichées sur {list.length}</span>
        <Button size="sm" variant="outline" onClick={() => setLimiteListeFactures((n) => Math.max(n, affichees) + PAS_LISTE_FACTURES)}>Afficher {Math.min(PAS_LISTE_FACTURES, list.length - affichees)} de plus</Button>
        <Button size="sm" variant="ghost" onClick={() => setLimiteListeFactures(Number.MAX_SAFE_INTEGER)}>Tout afficher</Button>
      </div>
    );
  };

  useEffect(() => {
    if (loading || activeTab !== "factures" || !factureCibleId) return;
    const frame = requestAnimationFrame(() => {
      factureCibleRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, activeTab, factureCibleId, filteredFactures]);

  const parFinancement = useMemo(() => {
    const map: Record<string, { count: number; total: number }> = {};
    factures.forEach((f) => {
      if (f.statut === "annulee") return;
      const key = f.type_financement || "particulier";
      if (!map[key]) map[key] = { count: 0, total: 0 };
      map[key].count++;
      map[key].total += Number(f.montant_ttc);
    });
    return map;
  }, [factures]);

  const formatMontant = (n: number) =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);

  const formatDate = (d: string | null) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("fr-FR");
  };

  const getStatutBadge = (statut: string | null) => {
    const s = statut || "en_attente";
    const config = statutConfig[s] || statutConfig.en_attente;
    return <Badge className={`${config.color} hover:${config.color}`}>{config.label}</Badge>;
  };

  const handleExportCSV = () => {
    const headers = ["Numéro", "Client", "Financement", "Montant HT", "TVA", "Montant TTC", "Statut", "Date émission", "Échéance", "Date paiement"];
    const rows = filteredFactures.map((f) => [
      f.numero, f.client_nom, financementLabels[f.type_financement] || f.type_financement,
      f.montant_ht, f.montant_tva, f.montant_ttc,
      statutConfig[f.statut || "en_attente"]?.label || f.statut,
      f.date_emission, f.date_echeance || "", f.date_paiement || "",
    ]);
    const csv = [headers.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `comptabilite_export_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Export CSV téléchargé");
  };

  const aPayerItems = fournisseurFactures.map((f: any) => ({
    id: `fournisseur-${f.id}`,
    type: "fournisseur" as const,
    nom: f.fournisseurs?.nom || "Fournisseur",
    description: f.description || f.nom_fichier,
    montant: Number(f.montant) || 0,
    date_emission: dateEmissionFactureFournisseur(f),
    statut: f.statut || "en_attente",
    date_paiement: f.date_paiement || null,
    moyen_paiement: f.moyen_paiement || null,
    source_id: f.id,
    url: f.url || null,
  })).sort((a: APayer, b: APayer) => new Date(b.date_emission).getTime() - new Date(a.date_emission).getTime());

  const filteredAPayerItems = aPayerItems.filter((item: APayer) => {
    const matchSearch =
      item.nom.toLowerCase().includes(payerSearch.toLowerCase()) ||
      item.description.toLowerCase().includes(payerSearch.toLowerCase());
    const matchFilter =
      payerFilter === "tous" ||
      (payerFilter === "paye" && item.statut === "paye") ||
      (payerFilter === "en_attente" && item.statut !== "paye");
    return matchSearch && matchFilter;
  });

  const totalAPayer = aPayerItems.filter((i: APayer) => i.statut !== "paye").reduce((s: number, i: APayer) => s + i.montant, 0);
  const totalPaye2 = aPayerItems.filter((i: APayer) => i.statut === "paye").reduce((s: number, i: APayer) => s + i.montant, 0);

  // handleMarquerPaye removed - using handleAjouterPaiement instead

  const nbAPayer = aPayerItems.filter((i: APayer) => i.statut !== "paye").length;

  return (
    <div className="space-y-6 animate-fade-in">
      <BandeauConnexionExpiree />
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="flex-wrap h-auto gap-1">
          <TabsTrigger value="overview" className="gap-2">
            <BarChart3 className="h-4 w-4" /> Vue d'ensemble
          </TabsTrigger>
          <TabsTrigger value="etats-financiers" className="gap-2 whitespace-normal text-left">
            <BarChart3 className="h-4 w-4" /> Compte de résultat et bilan
          </TabsTrigger>
          <TabsTrigger value="a-payer" className="gap-2 relative">
            <CheckCheck className="h-4 w-4" /> À payer / Payé
            {nbAPayer > 0 && (
              <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] flex items-center justify-center font-bold">
                {nbAPayer > 9 ? "9+" : nbAPayer}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="factures" className="gap-2">
            <Receipt className="h-4 w-4" /> Toutes les factures
          </TabsTrigger>
          <TabsTrigger value="paiements-personnels" className="gap-2 whitespace-normal text-left">
            <Banknote className="h-4 w-4 shrink-0" /> Paiements personnels et autres financements
          </TabsTrigger>
          <TabsTrigger value="import-dossiers" className="gap-2 whitespace-normal text-left">
            <Upload className="h-4 w-4 shrink-0" /> Importer des dossiers Excel/CSV
          </TabsTrigger>
          <TabsTrigger value="categories" className="gap-2">
            <Filter className="h-4 w-4" /> Par catégorie
          </TabsTrigger>
          <TabsTrigger value="banque" className="gap-2">
            <Building2 className="h-4 w-4" /> Compte bancaire
          </TabsTrigger>
          <TabsTrigger value="fournisseurs" className="gap-2">
            <Receipt className="h-4 w-4" /> Factures fournisseurs
          </TabsTrigger>
          <TabsTrigger value="releves" className="gap-2">
            <FolderOpen className="h-4 w-4" /> Relevés de comptes
            <Badge className="ml-1 h-5 px-1.5 text-[10px]">{releves.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="recherche-releves" className="gap-2 whitespace-normal text-left">
            <Search className="h-4 w-4 shrink-0" /> Rechercher dans les relevés
          </TabsTrigger>
          <TabsTrigger value="justificatifs" className="gap-2">
            <Receipt className="h-4 w-4" /> Justificatifs
          </TabsTrigger>
          <TabsTrigger value="notes-frais" className="gap-2">
            <Euro className="h-4 w-4" /> Notes de frais
          </TabsTrigger>
          <TabsTrigger value="rapprochement" className="gap-2 relative">
            <Link2 className="h-4 w-4" /> Rapprochement bancaire
          </TabsTrigger>
          <TabsTrigger value="prelevements" className="gap-2">
            <RefreshCw className="h-4 w-4" /> Prélèvements
          </TabsTrigger>
          <TabsTrigger value="e-facture" className="gap-2">
            <FileText className="h-4 w-4" /> Facturation électronique
          </TabsTrigger>
        </TabsList>


        {/* === VUE D'ENSEMBLE === */}
        <TabsContent value="overview" className="space-y-6">
          <VueEnsembleComptable />

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Répartition par type de financement</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.entries(parFinancement).map(([key, val]) => (
                  <div key={key} className="flex items-center justify-between p-4 rounded-lg border">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        {key === "particulier" ? <CreditCard className="h-5 w-5 text-primary" /> : <Banknote className="h-5 w-5 text-primary" />}
                      </div>
                      <div>
                        <p className="font-medium">{financementLabels[key] || key}</p>
                        <p className="text-sm text-muted-foreground">{val.count} facture{val.count > 1 ? "s" : ""}</p>
                      </div>
                    </div>
                    <p className="font-semibold">{formatMontant(val.total)}</p>
                  </div>
                ))}
                {Object.keys(parFinancement).length === 0 && (
                  <p className="text-muted-foreground col-span-full text-center py-8">Aucune facture enregistrée</p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* === À PAYER / PAYÉ === */}
        <TabsContent value="a-payer" className="space-y-4">
          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total à régler</p>
                    <p className="text-2xl font-bold text-destructive">{formatMontant(totalAPayer)}</p>
                  </div>
                  <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center">
                    <Clock className="h-6 w-6 text-destructive" />
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total payé</p>
                    <p className="text-2xl font-bold text-emerald-600">{formatMontant(totalPaye2)}</p>
                  </div>
                  <div className="h-12 w-12 rounded-full bg-emerald-100 flex items-center justify-center">
                    <CheckCircle className="h-6 w-6 text-emerald-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">En attente</p>
                    <p className="text-2xl font-bold text-amber-600">{nbAPayer}</p>
                  </div>
                  <div className="h-12 w-12 rounded-full bg-amber-100 flex items-center justify-center">
                    <AlertTriangle className="h-6 w-6 text-amber-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher..." value={payerSearch} onChange={e => setPayerSearch(e.target.value)} className="pl-10" />
            </div>
            <div className="flex gap-2">
              {(["tous", "en_attente", "paye"] as const).map(f => (
                <Button
                  key={f}
                  variant={payerFilter === f ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPayerFilter(f)}
                >
                  {f === "tous" ? "Tous" : f === "en_attente" ? "À payer" : "Payés"}
                </Button>
              ))}
            </div>
          </div>

          {/* Table */}
          <Card>
            <CardContent className="p-0">
              {filteredAPayerItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <CheckCheck className="h-12 w-12 text-muted-foreground/50 mb-3" />
                  <p className="text-muted-foreground">Aucune facture trouvée</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fournisseur</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="text-right">Montant total</TableHead>
                      <TableHead className="text-right">Payé</TableHead>
                      <TableHead className="text-right">Reste</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Facture</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAPayerItems.map((item) => {
                      const isPaid = item.statut === "paye";
                      const totalPayeFacture = getTotalPayeForFacture(item.source_id);
                      const reste = Math.max(0, item.montant - totalPayeFacture);
                      const facturePaiements = getPaiementsForFacture(item.source_id);
                      const isExpanded = expandedFacture === item.id;
                      return (
                        <React.Fragment key={item.id}>
                          <TableRow className={cn(isPaid ? "opacity-60" : "", "cursor-pointer hover:bg-muted/50")} onClick={() => setExpandedFacture(isExpanded ? null : item.id)}>
                            <TableCell className="font-medium">{item.nom}</TableCell>
                            <TableCell className="text-muted-foreground text-sm max-w-[200px] truncate">{item.description}</TableCell>
                            <TableCell className="text-right font-semibold">{formatMontant(item.montant)}</TableCell>
                            <TableCell className="text-right font-semibold text-emerald-600">{formatMontant(totalPayeFacture)}</TableCell>
                            <TableCell className="text-right font-semibold text-destructive">{reste > 0 ? formatMontant(reste) : "—"}</TableCell>
                            <TableCell>{formatDate(item.date_emission)}</TableCell>
                            <TableCell>
                              {item.url ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1 h-8 text-xs"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    try {
                                      const match = item.url!.match(/\/storage\/v1\/object\/public\/(.+)/);
                                      if (!match) { window.open(item.url!, '_blank'); return; }
                                      const fullPath = decodeURIComponent(match[1]);
                                      const bucketName = fullPath.split('/')[0];
                                      const filePath = fullPath.substring(bucketName.length + 1);
                                      const { data, error } = await supabase.storage.from(bucketName).createSignedUrl(filePath, 300);
                                      if (error || !data?.signedUrl) { toast.error("Impossible de générer le lien"); return; }
                                      if (/\.pdf(\?|$)/i.test(filePath)) await ouvrirPdfPriveUrl(data.signedUrl);
                                      else window.open(data.signedUrl, '_blank');
                                    } catch { toast.error("Erreur lors du téléchargement"); }
                                  }}
                                >
                                  <Download className="h-3 w-3" /> Télécharger
                                </Button>
                              ) : <span className="text-muted-foreground text-xs">—</span>}
                            </TableCell>
                            <TableCell>
                              {isPaid ? (
                                <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Payé</Badge>
                              ) : totalPayeFacture > 0 ? (
                                <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">Partiel</Badge>
                              ) : (
                                <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">En attente</Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setExpandedFacture(isExpanded ? null : item.id); }}>
                                {isExpanded ? "▲ Fermer" : "▼ Paiements"}
                              </Button>
                            </TableCell>
                          </TableRow>
                          {isExpanded && (
                            <TableRow>
                              <TableCell colSpan={9} className="bg-muted/30 p-4">
                                <div className="space-y-3">
                                  {/* Historique des paiements */}
                                  {facturePaiements.length > 0 && (
                                    <div>
                                      <p className="text-sm font-semibold mb-2">Historique des paiements</p>
                                      <div className="space-y-1">
                                        {facturePaiements.map(p => (
                                          <div key={p.id} className="flex items-center justify-between bg-background rounded-md px-3 py-2 border">
                                            <div className="flex items-center gap-4">
                                              <span className="text-sm font-medium">{formatMontant(Number(p.montant))}</span>
                                              <span className="text-sm text-muted-foreground">{formatDate(p.date_paiement)}</span>
                                              <Badge variant="outline" className="text-xs">{p.moyen_paiement}</Badge>
                                            </div>
                                            <Button
                                              variant="ghost"
                                              size="sm"
                                              className="h-7 text-xs text-destructive hover:text-destructive"
                                              onClick={() => handleSupprimerPaiement(p.id, p.facture_id)}
                                            >
                                              <Trash2 className="h-3 w-3 mr-1" /> Supprimer
                                            </Button>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                  {/* Formulaire d'ajout */}
                                  {!isPaid && (
                                    <div className="border-t pt-3">
                                      <p className="text-sm font-semibold mb-2">Ajouter un paiement (reste : {formatMontant(reste)})</p>
                                      <div className="flex flex-wrap items-end gap-2">
                                        <div>
                                          <label className="text-xs text-muted-foreground">Montant</label>
                                          <Input
                                            type="number"
                                            step="0.01"
                                            placeholder={formatMontant(reste).replace(/[^\d,.]/g, '')}
                                            value={partialAmounts[item.id] || ""}
                                            onChange={e => setPartialAmounts(prev => ({ ...prev, [item.id]: e.target.value }))}
                                            className="w-[120px] h-8 text-sm"
                                            onClick={e => e.stopPropagation()}
                                          />
                                        </div>
                                        <div>
                                          <label className="text-xs text-muted-foreground">Date</label>
                                          <Popover>
                                            <PopoverTrigger asChild>
                                              <Button variant="outline" size="sm" className={cn("w-[130px] justify-start text-left font-normal h-8", !paymentDates[item.id] && "text-muted-foreground")} onClick={e => e.stopPropagation()}>
                                                <CalendarIcon className="mr-2 h-3 w-3" />
                                                {paymentDates[item.id] ? format(paymentDates[item.id]!, "dd/MM/yyyy") : "Date..."}
                                              </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto p-0" align="start">
                                              <Calendar mode="single" selected={paymentDates[item.id]} onSelect={(d) => setPaymentDates(prev => ({ ...prev, [item.id]: d }))} initialFocus className="p-3 pointer-events-auto" locale={fr} />
                                            </PopoverContent>
                                          </Popover>
                                        </div>
                                        <div>
                                          <label className="text-xs text-muted-foreground">Moyen</label>
                                          <Select value={paymentMoyens[item.id] || ""} onValueChange={(v) => setPaymentMoyens(prev => ({ ...prev, [item.id]: v }))}>
                                            <SelectTrigger className="w-[130px] h-8 text-xs"><SelectValue placeholder="Moyen..." /></SelectTrigger>
                                            <SelectContent>
                                              {moyensPaiement.map(m => (<SelectItem key={m} value={m}>{m}</SelectItem>))}
                                            </SelectContent>
                                          </Select>
                                        </div>
                                        <Button size="sm" onClick={(e) => { e.stopPropagation(); handleAjouterPaiement(item); }} disabled={savingPayment[item.id]} className="gap-1 h-8 text-xs">
                                          <CheckCheck className="h-3 w-3" />
                                          {savingPayment[item.id] ? "..." : "Enregistrer"}
                                        </Button>
                                      </div>
                                    </div>
                                  )}
                                  {isPaid && facturePaiements.length === 0 && (
                                    <p className="text-sm text-muted-foreground italic">Paiement marqué sans détail (ancien système)</p>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* === TOUTES LES FACTURES === */}
        <TabsContent value="factures" className="space-y-4">
          {factureCibleId && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3">
              <p className="text-sm">
                {factureCible
                  ? <>Facture demandée : <strong>{factureCible.numero}</strong> — affichage de cette seule facture.</>
                  : "La facture demandée est introuvable ou n’est plus affichée dans la liste active."}
              </p>
              <Button variant="outline" onClick={voirToutesLesFactures} className="gap-2">
                <Receipt className="h-4 w-4" /> Voir toutes les factures
              </Button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Rechercher par nom de l'apprenant, numéro de facture ou client..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
            </div>
            <Select value={filterAnnee} onValueChange={setFilterAnnee}>
              <SelectTrigger className="w-[140px]"><SelectValue placeholder="Année" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les années</SelectItem>
                {Array.from(new Set(allFactures.map((f) => (f.date_emission ?? "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))).sort().reverse().map((y) => (
                  <SelectItem key={y} value={y}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterTypeFlux} onValueChange={(v) => setFilterTypeFlux(v as "all" | "ventes" | "achats")}>
              <SelectTrigger className="w-[150px]"><SelectValue placeholder="Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Ventes & Achats</SelectItem>
                <SelectItem value="ventes">Ventes uniquement</SelectItem>
                <SelectItem value="achats">Achats uniquement</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterStatut} onValueChange={setFilterStatut}>
              <SelectTrigger className="w-[160px]"><SelectValue placeholder="Statut" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="brouillon">Brouillon</SelectItem>
                <SelectItem value="en_attente">En attente</SelectItem>
                <SelectItem value="payee">Payée</SelectItem>
                <SelectItem value="en_retard">En retard</SelectItem>
                <SelectItem value="annulee">Annulée</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterFinancement} onValueChange={setFilterFinancement}>
              <SelectTrigger className="w-[180px]"><SelectValue placeholder="Financement" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les types</SelectItem>
                <SelectItem value="particulier">Particulier</SelectItem>
                <SelectItem value="professionnel">Professionnel</SelectItem>
                <SelectItem value="opco">OPCO</SelectItem>
                <SelectItem value="france_travail">France Travail</SelectItem>
                <SelectItem value="cpf">CPF</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={handleExportCSV} className="gap-2">
              <Download className="h-4 w-4" /> Export CSV
            </Button>
            <Button
              variant="outline"
              className="gap-2 text-destructive hover:text-destructive"
              onClick={() => { setShowTrash(true); fetchFacturesSupprimees(); }}
            >
              <Trash2 className="h-4 w-4" /> Corbeille
            </Button>
            <Button
              variant={filterDoublons ? "destructive" : "outline"}
              onClick={() => setFilterDoublons((v) => !v)}
            >
              Doublons ({doublonsParId.size})
            </Button>
            <Button variant="outline" onClick={() => setControleCpfOpen(true)}>
              Rapprocher l'export CPF (CSV)
            </Button>
            <ControleExportCpf open={controleCpfOpen} onOpenChange={setControleCpfOpen} onArchivesChange={fetchArchivesCpfListe} />

          </div>
          {controleAbsencesCpfListe.erreur && <p role="alert" className="text-sm text-destructive">Contrôle CPF indisponible : aucune facture n’est colorée tant que les exports conservés ne sont pas lisibles.</p>}

          <Card>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <p className="text-muted-foreground">Chargement...</p>
                </div>
              ) : filteredFactures.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <Receipt className="h-12 w-12 text-muted-foreground/50 mb-3" />
                  <p className="text-muted-foreground">Aucune facture trouvée</p>
                </div>
              ) : (
                (() => {
                  const ventes = filteredFactures.filter(f => f.type_financement !== "fournisseur");
                  const achats = filteredFactures.filter(f => f.type_financement === "fournisseur");
                  const totalVentes = ventes.reduce((s, f) => s + Number(f.montant_ttc), 0);
                  const totalAchats = achats.reduce((s, f) => s + Number(f.montant_ttc), 0);

                  const renderRows = (list: Facture[], showActions: boolean) => list.map((f) => {
                    const isDraft = f.statut === "brouillon";
                    const isAvoir = Number(f.montant_ttc) < 0;
                    const isDbFacture = !String(f.id).startsWith("draft-");
                    const rowClickable = isDraft || isDbFacture;
                    const absenteCpf = controleAbsencesCpfListe.ids.has(f.id);
                    return (
                      <TableRow
                        key={f.id}
                        ref={f.id === factureCibleId ? factureCibleRef : undefined}
                        data-facture-id={f.id}
                        className={cn(
                          rowClickable ? (isDraft ? "cursor-pointer hover:bg-amber-50" : "cursor-pointer hover:bg-muted/50") : "",
                          f.id === factureCibleId && "bg-primary/10 outline outline-2 -outline-offset-2 outline-primary",
                          absenteCpf && "bg-destructive/10 hover:bg-destructive/20",
                        )}
                        onClick={
                          isDraft
                            ? () => setDraftPreview(lignesFactureCommune(f).length || f.numero_dossier_cpf ? { ...f, _draftRaw: factureToDraftShape(f) } : f)
                            : isDbFacture
                              ? () => openEditFacture(f)
                              : undefined
                        }
                        title={isDraft ? "Cliquer pour prévisualiser et valider la facture" : isDbFacture ? "Cliquer pour modifier la facture" : undefined}
                      >
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            {numerosPrevusBrouillons[f.id]
                              ? <span title={`Numéro provisoire du brouillon : ${f.numero}`}>{numerosPrevusBrouillons[f.id]}<span className="block text-xs font-normal text-muted-foreground">Numéro prévu — brouillon</span></span>
                              : <span className={cn(absenteCpf && "font-bold text-destructive")}>{f.numero}</span>}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 shrink-0"
                              title="Copier le numéro de facture"
                              aria-label={`Copier le numéro ${numerosPrevusBrouillons[f.id] ?? f.numero}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                const numero = String(numerosPrevusBrouillons[f.id] ?? f.numero ?? "");
                                navigator.clipboard.writeText(numero)
                                  .then(() => toast.success(`Numéro ${numero} copié`))
                                  .catch(() => toast.error("Copie impossible : sélectionnez le numéro à la main"));
                              }}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            {isAvoir && <Badge variant="outline" className="border-rose-300 text-rose-700">Avoir</Badge>}
                            {absenteCpf && <Badge variant="destructive" className="shrink-0 whitespace-nowrap">Absente de l’export CPF</Badge>}
                            {showActions && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 w-6 p-0 text-primary hover:text-primary hover:bg-primary/10 shrink-0"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  try {
                                    if (String(f.id).startsWith("draft-")) {
                                      if (!f._draftRaw) { toast.error("Brouillon vide"); return; }
                                      generateDraftPDF(f._draftRaw).then(() => toast.success("PDF téléchargé"))
                                        .catch((err) => { console.error(err); toast.error("Erreur lors du téléchargement"); });
                                    } else {
                                      generateDraftPDF(factureToDraftShape(f), { final: true })
                                        .then(() => toast.success("PDF téléchargé"))
                                        .catch((err) => { console.error(err); toast.error("Erreur lors du téléchargement"); });
                                    }
                                  } catch (err) {
                                    console.error(err);
                                    toast.error("Erreur lors du téléchargement");
                                  }
                                }}
                                title="Télécharger la facture en PDF"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>{f.client_nom}</div>
                          {lignesFactureCommune(f).map(l => <div key={l.apprenant_id} className="text-xs text-muted-foreground mt-0.5">{l.stagiaire} — {formatMontant(Number(l.montant_ht))}</div>)}
                          {(f.rattachements ?? []).map(l => <div key={l.apprenant_id} className="text-xs text-muted-foreground mt-0.5">👤 {l.nom_apprenant}<CopierNom nom={l.nom_apprenant} /></div>)}
                          {f.apprenant_id && apprenantNames[f.apprenant_id] && (
                            <div className="text-xs text-muted-foreground mt-0.5">
                              👤 {apprenantNames[f.apprenant_id]}<CopierNom nom={apprenantNames[f.apprenant_id]} />
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{financementLabels[f.type_financement] || f.type_financement}</Badge>
                        </TableCell>
                        <TableCell className={cn("text-right font-semibold", isAvoir && "text-rose-600")}>{formatMontant(Number(f.montant_ttc))}</TableCell>
                        <TableCell>{getStatutBadge(f.statut)}</TableCell>
                        <TableCell>{formatDate(f.date_emission)}</TableCell>
                        <TableCell>{formatDate(f.date_echeance)}</TableCell>
                        <TableCell>{formatDate(f.date_paiement)}</TableCell>
                        <TableCell>
                          {(() => {
                            const autres = doublonsParId.get(f.id);
                            if (!autres?.length) return <span className="text-muted-foreground">—</span>;
                            return (
                              <div className="flex flex-col gap-1">
                                <Badge variant="destructive" className="w-fit">Doublon ×{autres.length + 1}</Badge>
                                {autres.map((d) => (
                                  <span key={d.id} className="text-xs text-muted-foreground whitespace-nowrap">
                                    {d.numero} · {d.apprenant_id ? (apprenantNames[d.apprenant_id] || d.client_nom) : d.client_nom}
                                  </span>
                                ))}
                              </div>
                            );
                          })()}
                        </TableCell>
                        {showActions && (
                          <TableCell className="sticky right-0 z-10 bg-background" onClick={(e) => e.stopPropagation()}>
                            {String(f.id).startsWith("draft-") ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-primary hover:text-primary hover:bg-primary/10"
                                onClick={() => {
                                  if (!f._draftRaw) { toast.error("Brouillon vide"); return; }
                                  generateDraftPDF(f._draftRaw).then(() => {
                                    toast.success("PDF téléchargé");
                                  }).catch((err) => {
                                    console.error(err);
                                    toast.error("Erreur lors du téléchargement");
                                  });
                                }}
                                title="Télécharger le brouillon en PDF"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </Button>
                            ) : (
                              <div className="grid grid-cols-2 gap-1 w-20">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                                  onClick={() => { setDeleteMotif(""); setDeletingTarget(f); }}
                                  title="Supprimer la facture (trace conservée)"
                                  aria-label="Supprimer la facture"
                                  disabled={trashLoading || trashError || deleteBusy || !!restoringId}
                                >
                                  <Trash2 className="h-4 w-4 shrink-0" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2"
                                  onClick={() => openEditFacture(f)}
                                  title={isDraft ? "Modifier le brouillon" : "Modifier la facture"}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-primary hover:text-primary hover:bg-primary/10"
                                  onClick={() => {
                                    try {
                                      generateDraftPDF(factureToDraftShape(f), { final: true })
                                        .then(() => toast.success("PDF téléchargé"))
                                        .catch((err) => { console.error(err); toast.error("Erreur lors du téléchargement"); });
                                    } catch (err) {
                                      console.error(err);
                                      toast.error("Erreur lors du téléchargement");
                                    }
                                  }}
                                  title="Télécharger la facture en PDF"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </Button>
                                {!isAvoir && !isDraft && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                    onClick={() => createAvoir(f)}
                                    disabled={creatingAvoir === f.id}
                                    title="Créer un avoir"
                                  >
                                    <ArrowDownLeft className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>

                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  });

                  const headerRow = (showActions: boolean) => (
                    <TableRow>
                      <TableHead>N°</TableHead>
                      <TableHead>Client</TableHead>
                      <TableHead>Financement</TableHead>
                      <TableHead className="text-right">Montant TTC</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead>Émission</TableHead>
                      <TableHead>Échéance</TableHead>
                      <TableHead>Paiement</TableHead>
                      <TableHead>Doublons</TableHead>
                      {showActions && <TableHead className="sticky right-0 z-10 bg-background w-28">Actions</TableHead>}
                    </TableRow>
                  );

                  return (
                    <div className="space-y-6 p-2">
                      {/* VENTES */}
                      <div>
                        <div className="flex items-center justify-between px-3 py-2 bg-emerald-50 border-l-4 border-emerald-500 rounded-t">
                          <div className="flex items-center gap-2">
                            <Receipt className="h-4 w-4 text-emerald-700" />
                            <h3 className="font-semibold text-emerald-900">Factures de ventes (clients)</h3>
                            <Badge variant="secondary">{ventes.length}</Badge>
                          </div>
                          <div className="text-sm font-semibold text-emerald-900">
                            Total : {formatMontant(totalVentes)}
                          </div>
                        </div>
                        {ventes.length === 0 ? (
                          <p className="text-sm text-muted-foreground p-4">Aucune facture de vente</p>
                        ) : (
                          <Table>
                            <TableHeader>{headerRow(true)}</TableHeader>
                            <TableBody>{renderRows(portionAffichee(ventes), true)}</TableBody>
                          </Table>
                        )}
                        {suiteListe(ventes)}
                      </div>

                      {/* ACHATS */}
                      <div>
                        <div className="flex items-center justify-between px-3 py-2 bg-orange-50 border-l-4 border-orange-500 rounded-t">
                          <div className="flex items-center gap-2">
                            <Receipt className="h-4 w-4 text-orange-700" />
                            <h3 className="font-semibold text-orange-900">Factures d'achats (fournisseurs)</h3>
                            <Badge variant="secondary">{achats.length}</Badge>
                          </div>
                          <div className="text-sm font-semibold text-orange-900">
                            Total : {formatMontant(totalAchats)}
                          </div>
                        </div>
                        {achats.length === 0 ? (
                          <p className="text-sm text-muted-foreground p-4">Aucune facture d'achat</p>
                        ) : (
                          <Table>
                            <TableHeader>{headerRow(false)}</TableHeader>
                            <TableBody>{renderRows(portionAffichee(achats), false)}</TableBody>
                          </Table>
                        )}
                        {suiteListe(achats)}
                      </div>
                    </div>
                  );
                })()
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end text-sm text-muted-foreground">
            {filteredFactures.length} facture{filteredFactures.length > 1 ? "s" : ""} — Total: {formatMontant(filteredFactures.reduce((s, f) => s + Number(f.montant_ttc), 0))}
          </div>

        </TabsContent>

        {/* === PAR CATÉGORIE === */}
        <TabsContent value="categories" className="space-y-6">
          {Object.entries(parFinancement).length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Receipt className="h-12 w-12 text-muted-foreground/50 mb-3" />
                <p className="text-muted-foreground">Aucune facture enregistrée</p>
              </CardContent>
            </Card>
          ) : (
            Object.entries(parFinancement).map(([key, val]) => {
              const catFactures = factures.filter(f => (f.type_financement || "particulier") === key && f.statut !== "annulee");
              return (
                <Card key={key}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg flex items-center gap-2">
                        {key === "particulier" ? <CreditCard className="h-5 w-5" /> : <Banknote className="h-5 w-5" />}
                        {financementLabels[key] || key}
                      </CardTitle>
                      <div className="text-right">
                        <p className="text-sm text-muted-foreground">{val.count} facture{val.count > 1 ? "s" : ""}</p>
                        <p className="font-semibold">{formatMontant(val.total)}</p>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>N°</TableHead>
                          <TableHead>Client</TableHead>
                          <TableHead className="text-right">Montant TTC</TableHead>
                          <TableHead>Statut</TableHead>
                          <TableHead>Émission</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {catFactures.map((f) => (
                          <TableRow key={f.id}>
                            <TableCell className="font-medium">{f.numero}</TableCell>
                            <TableCell>{f.client_nom}</TableCell>
                            <TableCell className="text-right font-semibold">{formatMontant(Number(f.montant_ttc))}</TableCell>
                            <TableCell>{getStatutBadge(f.statut)}</TableCell>
                            <TableCell>{formatDate(f.date_emission)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              );
            })
          )}
        </TabsContent>

        {/* === COMPTE BANCAIRE === */}
        <TabsContent value="banque" className="space-y-6">
          {!bridgeConnected ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-16">
                <Building2 className="h-16 w-16 text-muted-foreground/30 mb-4" />
                <h3 className="text-xl font-semibold mb-2">Connectez votre compte bancaire</h3>
                <p className="text-muted-foreground text-center max-w-md mb-6">
                  Synchronisez votre compte bancaire via GoCardless Open Banking (gratuit) pour voir vos transactions en temps réel.
                </p>
                <Button onClick={handleConnectBank} disabled={bridgeLoading} className="gap-2" size="lg">
                  <Link2 className="h-5 w-5" />
                  {bridgeLoading ? "Connexion en cours..." : "Connecter ma banque"}
                </Button>
                <p className="text-xs text-muted-foreground mt-4">
                  Connexion sécurisée via GoCardless Open Banking (PSD2 agréé)
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <Building2 className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold">Compte bancaire connecté</h3>
                    <p className="text-sm text-muted-foreground">Via GoCardless Open Banking</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={handleDisconnect} disabled={bridgeLoading} className="gap-2" size="sm">
                    <ExternalLink className="h-4 w-4" /> Déconnecter
                  </Button>
                  <Button variant="outline" onClick={handleFetchAccounts} disabled={bridgeLoading} className="gap-2" size="sm">
                    <RefreshCw className={`h-4 w-4 ${bridgeLoading ? "animate-spin" : ""}`} /> Synchroniser les comptes
                  </Button>
                  {gcSelectedAccountId && (
                    <Button variant="outline" onClick={handleFetchTransactions} disabled={bridgeLoading} className="gap-2" size="sm">
                      <RefreshCw className={`h-4 w-4 ${bridgeLoading ? "animate-spin" : ""}`} /> Transactions
                    </Button>
                  )}
                </div>
              </div>

              {gcAccounts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {gcAccounts.map((account) => (
                    <Card
                      key={account.id}
                      className={`cursor-pointer transition-all ${gcSelectedAccountId === account.id ? "ring-2 ring-primary" : ""}`}
                      onClick={() => setGcSelectedAccountId(account.id)}
                    >
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between mb-2">
                          <p className="font-medium text-sm">{account.name}</p>
                          <Badge variant="outline">{account.currency}</Badge>
                        </div>
                        <p className="text-2xl font-bold">{formatMontant(Number(account.balance))}</p>
                        {account.iban && (
                          <p className="text-xs text-muted-foreground mt-1 font-mono">{account.iban}</p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {gcTransactions.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Dernières transactions</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead className="text-right">Montant</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {gcTransactions.slice(0, 50).map((t) => (
                          <TableRow key={t.id}>
                            <TableCell>{formatDate(t.date)}</TableCell>
                            <TableCell className="flex items-center gap-2">
                              {t.amount >= 0 ? (
                                <ArrowDownLeft className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                              ) : (
                                <ArrowUpRight className="h-4 w-4 text-destructive flex-shrink-0" />
                              )}
                              <span className="truncate">{t.description}</span>
                            </TableCell>
                            <TableCell className={`text-right font-semibold ${t.amount >= 0 ? "text-emerald-600" : "text-destructive"}`}>
                              {t.amount >= 0 ? "+" : ""}{formatMontant(t.amount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}

              {gcAccounts.length === 0 && gcTransactions.length === 0 && (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <RefreshCw className="h-12 w-12 text-muted-foreground/30 mb-3" />
                    <p className="text-muted-foreground text-center">
                      Cliquez sur "Synchroniser les comptes" pour récupérer vos comptes bancaires.<br />
                      <span className="text-xs">Si vous venez de vous connecter, attendez quelques secondes puis synchronisez.</span>
                    </p>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </TabsContent>

        {/* === FACTURES FOURNISSEURS === */}
        <TabsContent value="fournisseurs" className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">Total factures fournisseurs</p>
                <p className="text-2xl font-bold">{fournisseurFactures.length}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">Montant total</p>
                <p className="text-2xl font-bold text-destructive">
                  {formatMontant(fournisseurFactures.reduce((s, f) => s + (Number(f.montant) || 0), 0))}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">Fournisseurs actifs</p>
                <p className="text-2xl font-bold">{new Set(fournisseurFactures.map(f => f.fournisseur_id)).size}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Factures fournisseurs</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {fournisseurFactures.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <Receipt className="h-12 w-12 text-muted-foreground/50 mb-3" />
                  <p className="text-muted-foreground">Aucune facture fournisseur</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fournisseur</TableHead>
                      <TableHead>Fichier</TableHead>
                      <TableHead>Destinataire</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead>Date paiement</TableHead>
                      <TableHead>Moyen</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fournisseurFactures.map((f: any) => (
                      <TableRow key={f.id}>
                        <TableCell className="font-medium">{f.fournisseurs?.nom || "—"}</TableCell>
                        <TableCell>{f.nom_fichier}</TableCell>
                        <TableCell><Badge variant="outline">{f.destinataire}</Badge></TableCell>
                        <TableCell className="text-right font-semibold">
                          {f.montant ? formatMontant(Number(f.montant)) : "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{f.description || "—"}</TableCell>
                        <TableCell>{getStatutBadge(f.statut || "en_attente")}</TableCell>
                        <TableCell>{formatDate(f.date_paiement)}</TableCell>
                        <TableCell>{f.moyen_paiement || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* === RELEVÉS DE COMPTES === */}
        <TabsContent value="releves" className="space-y-6">
          <DepotReleves onChange={fetchReleves} />

          {/* Liste des relevés */}
          <Card>
            <CardHeader className="space-y-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <FolderOpen className="h-5 w-5" /> Relevés archivés ({filteredReleves.length}{filteredReleves.length !== releves.length ? ` / ${releves.length}` : ""})
              </CardTitle>
              {/* Filtres */}
              <div className="flex flex-wrap gap-2 items-center">
                <Input
                  placeholder="🔎 Rechercher fichier, notes..."
                  value={releveFilterSearch}
                  onChange={e => setReleveFilterSearch(e.target.value)}
                  className="h-9 w-[240px]"
                />
                <Select value={releveFilterType} onValueChange={setReleveFilterType}>
                  <SelectTrigger className="h-9 w-[170px]" aria-label="Type de compte"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tous">Société et Personnel</SelectItem>
                    <SelectItem value="societe">Société</SelectItem>
                    <SelectItem value="personnel">Personnel</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={releveFilterBanque} onValueChange={setReleveFilterBanque}>
                  <SelectTrigger className="h-9 w-[180px]"><SelectValue placeholder="Banque" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tous">🏦 Toutes les banques</SelectItem>
                    {releveBanques.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={releveFilterAnnee} onValueChange={setReleveFilterAnnee}>
                  <SelectTrigger className="h-9 w-[130px]"><SelectValue placeholder="Année" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tous">📅 Toutes années</SelectItem>
                    {releveAnnees.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={releveFilterMois} onValueChange={setReleveFilterMois}>
                  <SelectTrigger className="h-9 w-[140px]"><SelectValue placeholder="Mois" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tous">🗓️ Tous les mois</SelectItem>
                    {["01","02","03","04","05","06","07","08","09","10","11","12"].map(m => (
                      <SelectItem key={m} value={m}>{format(new Date(2000, parseInt(m) - 1, 1), "MMMM", { locale: fr })}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(releveFilterSearch || releveFilterType !== "tous" || releveFilterBanque !== "tous" || releveFilterAnnee !== "tous" || releveFilterMois !== "tous") && (
                  <Button variant="ghost" size="sm" className="h-9" onClick={() => { setReleveFilterSearch(""); setReleveFilterType("tous"); setReleveFilterBanque("tous"); setReleveFilterAnnee("tous"); setReleveFilterMois("tous"); }}>
                    <X className="h-3 w-3 mr-1" /> Réinitialiser
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {relevesLoading ? (
                <div className="flex items-center justify-center py-8">
                  <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : releves.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <FolderOpen className="h-12 w-12 text-muted-foreground/30 mb-3" />
                  <p className="text-muted-foreground">Aucun relevé déposé pour l'instant</p>
                </div>
              ) : filteredReleves.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <FolderOpen className="h-12 w-12 text-muted-foreground/30 mb-3" />
                  <p className="text-muted-foreground">Aucun relevé ne correspond à ces filtres</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fichier</TableHead>
                      <TableHead>Banque</TableHead>
                      <TableHead>Type de compte</TableHead>
                      <TableHead>Période</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead>Déposé le</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredReleves.map((r) => {
                      const isEditing = editingReleveId === r.id;
                      return (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-primary flex-shrink-0" />
                            {isEditing ? (
                              <Input
                                value={editReleveForm.nom_fichier}
                                onChange={e => setEditReleveForm(f => ({ ...f, nom_fichier: e.target.value }))}
                                className="h-8 text-sm"
                                autoFocus
                              />
                            ) : (
                              <span className="truncate max-w-[200px]">{r.nom_fichier}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {isEditing ? (
                            <Select value={editReleveForm.banque} onValueChange={v => setEditReleveForm(f => ({ ...f, banque: v }))}>
                              <SelectTrigger className="h-8 text-sm w-[170px]"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Revolut Bank UAB">Revolut Bank UAB</SelectItem>
                                <SelectItem value="BNP Paribas">BNP Paribas</SelectItem>
                                <SelectItem value="Société Générale">Société Générale</SelectItem>
                                <SelectItem value="Crédit Agricole">Crédit Agricole</SelectItem>
                                <SelectItem value="LCL">LCL</SelectItem>
                                <SelectItem value="Caisse d'Épargne">Caisse d'Épargne</SelectItem>
                                <SelectItem value="Banque Postale">Banque Postale</SelectItem>
                                <SelectItem value="American Express">American Express</SelectItem>
                                <SelectItem value="Boursorama">Boursorama</SelectItem>
                                <SelectItem value="Qonto">Qonto</SelectItem>
                                <SelectItem value="BNP Perso">BNP Perso</SelectItem>
                                <SelectItem value="Autre">Autre</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant="outline">{r.banque}</Badge>
                          )}
                        </TableCell>
                        <TableCell data-testid="releve-type">
                          {isEditing ? (
                            <Select value={editReleveForm.type_compte} onValueChange={v => setEditReleveForm(f => ({ ...f, type_compte: v as TypeCompte }))}>
                              <SelectTrigger className="h-8 text-sm w-[130px]" aria-label="Type de compte"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="societe">Société</SelectItem>
                                <SelectItem value="personnel">Personnel</SelectItem>
                              </SelectContent>
                            </Select>
                          ) : r.type_compte === "personnel" ? (
                            <div className="space-y-1">
                              <Badge className="bg-purple-100 text-purple-800 hover:bg-purple-100">Personnel</Badge>
                              <span className="block text-xs text-muted-foreground">
                                {lignesPerso === null ? "Lignes : lecture impossible" : (lignesPerso.get(r.id) ?? 0) > 0 ? `${lignesPerso.get(r.id)} ligne(s) importée(s)` : "Lignes non importées"}
                              </span>
                            </div>
                          ) : (
                            <Badge variant="outline">Société</Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {isEditing ? (
                            <Input
                              type="month"
                              value={editReleveForm.mois_annee}
                              onChange={e => setEditReleveForm(f => ({ ...f, mois_annee: e.target.value }))}
                              className="h-8 text-sm w-[150px]"
                            />
                          ) : r.mois_annee ? (() => {
                            const [y, m] = r.mois_annee.split("-");
                            const d = new Date(parseInt(y), parseInt(m) - 1, 1);
                            return format(d, "MMMM yyyy", { locale: fr });
                          })() : "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">{r.notes || "—"}</TableCell>
                        <TableCell>{formatDate(r.created_at)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {isEditing ? (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1 h-8 text-primary"
                                  onClick={() => saveEditReleve(r.id)}
                                >
                                  <Check className="h-3 w-3" /> Valider
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8"
                                  onClick={cancelEditReleve}
                                >
                                  <X className="h-3 w-3" />
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1 h-8"
                                  onClick={() => window.open(r.url, "_blank")}
                                >
                                  <Eye className="h-3 w-3" /> Voir
                                </Button>
                                {r.type_compte === "personnel" && lignesPerso !== null && !lignesPerso.get(r.id) && /\.pdf$/i.test(r.nom_fichier) && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-1 h-8"
                                    disabled={importLignesId !== null}
                                    onClick={() => importerLignesReleve(r)}
                                  >
                                    {importLignesId === r.id ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />} Importer les lignes
                                  </Button>
                                )}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1 h-8"
                                  onClick={() => startEditReleve(r)}
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="gap-1 h-8 text-destructive hover:text-destructive"
                                  onClick={() => handleDeleteReleve(r)}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* === JUSTIFICATIFS === */}
        <TabsContent value="justificatifs" className="space-y-6">
          <JustificatifsTab />
        </TabsContent>

        {/* === NOTES DE FRAIS === */}
        <TabsContent value="notes-frais" className="space-y-6">
          <NotesFraisTab />
        </TabsContent>

        {/* === RAPPROCHEMENT BANCAIRE === */}
        <TabsContent value="paiements-personnels" className="min-w-0 space-y-6">
          <PaiementsPersonnelsTab />
        </TabsContent>
        <TabsContent value="import-dossiers" className="min-w-0 space-y-6">
          <ImportDossiersFacturationTab
            brouillons={brouillonsImportes}
            onApercu={(id) => { const f = brouillonsImportes.find(b => b.id === id); if (f) setDraftPreview({ ...f, _draftRaw: factureToDraftShape(f) }); }}
            onModifier={(id) => { const f = brouillonsImportes.find(b => b.id === id); if (f) openEditFacture(f); }}
            onChange={fetchFactures}
          />
        </TabsContent>
        <TabsContent value="recherche-releves" className="min-w-0 space-y-6">
          <RechercheReleves />
        </TabsContent>
        <TabsContent value="etats-financiers" className="min-w-0 space-y-6">
          <EtatsFinanciers />
        </TabsContent>
        <TabsContent value="rapprochement" className="space-y-6">
          <RapprochementBancaire transactionCibleId={searchParams.get("transaction")} />
        </TabsContent>

        <TabsContent value="prelevements" className="space-y-6">
          <PrelevementsTab />
        </TabsContent>

        {/* === FACTURATION ÉLECTRONIQUE === */}
        <TabsContent value="e-facture" className="space-y-6">
          <FacturationElectroniqueTab />
        </TabsContent>
      </Tabs>


      {/* Arrivée depuis un montant de la Vue d'ensemble : lecture seule, jamais le formulaire de modification. */}
      <Dialog open={!!factureLecture} onOpenChange={(open) => { if (!open) setFactureLecture(null); }}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-hidden flex flex-col p-0">
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="flex items-center gap-2">
              <Eye className="h-5 w-5" />
              Aperçu de la facture {factureLecture?.numero}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">Lecture seule — aucune modification ni aucun envoi.</DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-hidden border-y bg-muted">
            {factureLecture && (
              <iframe
                title={`Aperçu de la facture ${factureLecture.numero}`}
                srcDoc={generateDraftHTML(
                  factureLecture._draftRaw ?? factureToDraftShape(factureLecture),
                  factureLecture.statut !== "brouillon",
                )}
                className="w-full h-[65vh] bg-white"
              />
            )}
          </div>
          <DialogFooter className="px-6 py-4">
            <Button variant="outline" onClick={() => setFactureLecture(null)}>Fermer</Button>
            <Button onClick={() => {
              if (!factureLecture) return;
              generateDraftPDF(factureLecture._draftRaw ?? factureToDraftShape(factureLecture), { final: factureLecture.statut !== "brouillon" })
                .then(() => toast.success("PDF téléchargé"))
                .catch((err) => { console.error(err); toast.error("Erreur lors du téléchargement"); });
            }}>
              <Download className="h-4 w-4 mr-2" />
              Télécharger PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Aperçu et validation d'un brouillon de facture */}
      <Dialog open={!!draftPreview} onOpenChange={(open) => { if (!open) setDraftPreview(null); }}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-hidden flex flex-col p-0">
          <DialogHeader className="px-6 pt-6">
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Brouillon — Facture {draftPreview?.numero} ({draftPreview?.client_nom})
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-hidden border-y bg-muted">
            {draftPreview && (
              <iframe
                title="Aperçu facture brouillon"
                srcDoc={generateDraftHTML(draftPreview._draftRaw)}
                className="w-full h-[65vh] bg-white"
              />
            )}
          </div>
          <DialogFooter className="px-6 py-4 gap-2">
            <Button variant="outline" onClick={() => setDraftPreview(null)} disabled={validatingDraft}>
              Fermer
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (!draftPreview?._draftRaw) return;
                generateDraftPDF(draftPreview._draftRaw).then(() => {
                  toast.success("PDF téléchargé");
                }).catch((err) => {
                  console.error(err);
                  toast.error("Erreur lors du téléchargement");
                });
              }}
              disabled={validatingDraft}
            >
              <Download className="w-4 h-4 mr-2" />
              Télécharger PDF
            </Button>
            <Button
              onClick={() => draftPreview && validateDraft(draftPreview)}
              disabled={validatingDraft}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <CheckCheck className="w-4 h-4 mr-2" />
              {validatingDraft ? "Validation..." : "Valider la facture définitivement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog d'édition d'une facture */}
      <Dialog open={!!editingFacture} onOpenChange={(open) => { if (!open) setEditingFacture(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4" />
              Modifier la facture {editingFacture?.numero}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 py-2 overflow-y-auto flex-1 pr-1 [&>div]:col-span-1">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Numéro</label>
              <Input
                value={editFactureForm.numero}
                onChange={(e) => setEditFactureForm(f => ({ ...f, numero: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Statut</label>
              <Select value={editFactureForm.statut} onValueChange={(v) => setEditFactureForm(f => ({ ...f, statut: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="brouillon">Brouillon</SelectItem>
                  <SelectItem value="en_attente">En attente</SelectItem>
                  <SelectItem value="payee">Payée</SelectItem>
                  <SelectItem value="en_retard">En retard</SelectItem>
                  <SelectItem value="annulee">Annulée</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-xs text-muted-foreground">Client / Désignation</label>
              <Input
                value={editFactureForm.client_nom}
                onChange={(e) => setEditFactureForm(f => ({ ...f, client_nom: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="facture-adresse-destinataire" className="text-xs text-muted-foreground">Adresse postale du destinataire de la facture</label>
              <Input
                id="facture-adresse-destinataire"
                value={editingFacture?.client_adresse ?? ""}
                placeholder="Adresse non renseignée sur cette facture"
                readOnly
              />
            </div>
            <div className="col-span-2 space-y-1 rounded-md border p-3 bg-muted/30">
              {editingFacture && <RattachementsFacture key={editingFacture.id}
                factureId={editingFacture.id}
                existants={apprenantsRattachesFacture(editingFacture, {
                  ...apprenantNames,
                  ...Object.fromEntries(apprenantOptions.map(a => [a.id, `${a.prenom ?? ""} ${a.nom ?? ""}`.trim()])),
                })}
                options={apprenantSearch.trim().length >= 2 ? filteredApprenantOptions : []}
                onSaved={async liens => {
                  setEditingFacture(f => f ? { ...f, rattachements: liens } : f);
                  await fetchFactures();
                }}
              />}
              <Input
                className="mt-2"
                placeholder="Rechercher un apprenant (nom, ville, tél, code postal...)"
                value={apprenantSearch}
                onChange={(e) => setApprenantSearch(e.target.value)}
                onFocus={loadApprenantOptions}
              />
              {apprenantsLoading && (
                <p className="text-xs text-muted-foreground">Chargement des apprenants...</p>
              )}
              {!apprenantsLoading && apprenantSearch.trim().length >= 2 && filteredApprenantOptions.length === 0 &&
                <p className="text-xs text-muted-foreground">Aucun apprenant trouvé</p>}
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Type de prestation</label>
              <Select value={editFactureForm.type_prestation || 'non_precisee'} onValueChange={v=>setEditFactureForm(f=>({...f,type_prestation:v==='non_precisee'?'':v}))}>
                <SelectTrigger><SelectValue placeholder="Choisir la prestation" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="non_precisee">Non précisée</SelectItem>
                  {PRESTATIONS_FACTURE.map(p=><SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Email du destinataire de la facture</label>
              <Input aria-label="Email du destinataire de la facture" type="email" placeholder={emailFactureLoading ? 'Chargement de l’adresse…' : 'Adresse du financeur ou de l’apprenant'} value={editFactureForm.client_email} onChange={e=>{emailFactureModifie.current = true; setEmailFactureErreur(false); toast.dismiss(`facture-coordonnees-${editingFacture?.id ?? ''}`); setEditFactureForm(f=>({...f,client_email:e.target.value}));}} />
              {emailFactureErreur && <div className="flex items-start gap-2">
                <p role="alert" className="flex-1 text-xs text-destructive">Adresse non confirmée : vérifiez le mail du financeur ou, sans financeur, celui de l’apprenant.</p>
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Relire le mail du destinataire" aria-label="Relire le mail du destinataire" disabled={emailFactureLoading} onClick={() => setEmailFactureRelance(v => v + 1)}><RefreshCw className="h-4 w-4" /></Button>
              </div>}
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Type de financement</label>
              <Select value={editFactureForm.type_financement} onValueChange={(v) => setEditFactureForm(f => ({ ...f, type_financement: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="particulier">Particulier</SelectItem>
                  <SelectItem value="professionnel">Professionnel</SelectItem>
                  <SelectItem value="opco">OPCO</SelectItem>
                  <SelectItem value="france_travail">France Travail</SelectItem>
                  <SelectItem value="cpf">CPF</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Montant HT (€)</label>
              <Input
                type="number"
                step="0.01"
                value={editFactureForm.montant_ht}
                disabled={!!editingFacture && lignesFactureCommune(editingFacture).length > 0}
                onChange={(e) => setEditFactureForm(f => ({ ...f, montant_ht: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Taux TVA</label>
              <Select
                value={editFactureForm.tva_taux}
                disabled={!!editingFacture && lignesFactureCommune(editingFacture).length > 0}
                onValueChange={(v) => setEditFactureForm(f => ({ ...f, tva_taux: v }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Exonération de TVA (0%)</SelectItem>
                  <SelectItem value="10">10%</SelectItem>
                  <SelectItem value="20">20%</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">TTC calculé</label>
              <Input
                disabled
                value={(() => {
                  const ht = Number(editFactureForm.montant_ht) || 0;
                  const tx = Number(editFactureForm.tva_taux) || 0;
                  return (ht + ht * tx / 100).toFixed(2) + " €";
                })()}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Date émission</label>
              <Input
                type="date"
                value={editFactureForm.date_emission}
                onChange={(e) => setEditFactureForm(f => ({ ...f, date_emission: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Date échéance</label>
              <Input
                type="date"
                value={editFactureForm.date_echeance}
                onChange={(e) => setEditFactureForm(f => ({ ...f, date_echeance: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Date paiement</label>
              <Input
                type="date"
                value={editFactureForm.date_paiement}
                onChange={(e) => setEditFactureForm(f => ({ ...f, date_paiement: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">
                N° d'engagement {editFactureForm.type_financement === "france_travail" ? "(France Travail)" : "(optionnel)"}
              </label>
              <Input
                placeholder="Ex : 25FT123456"
                value={editFactureForm.numero_engagement}
                onChange={(e) => setEditFactureForm(f => ({ ...f, numero_engagement: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">N° de convention (optionnel)</label>
              <Input
                placeholder="Ex : CONV-2026-001"
                value={editFactureForm.numero_convention}
                onChange={(e) => setEditFactureForm(f => ({ ...f, numero_convention: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <p className="text-xs text-muted-foreground flex-1">
              {editFactureForm.statut==='annulee' ? 'Un mail « Facture annulée » sera envoyé au destinataire.' : editFactureForm.statut==='brouillon' ? 'Le brouillon sera enregistré sans envoi.' : 'Si la facture change, la nouvelle version sera envoyée et indiquera qu’elle remplace l’ancienne. Si seule l’adresse change, aucun mail ne part.'}
            </p>
            <Button variant="outline" onClick={() => setEditingFacture(null)} disabled={savingFactureEdit}>
              Annuler
            </Button>
            <Button onClick={saveFactureEdit} disabled={savingFactureEdit || emailFactureLoading}>
              <Check className="h-4 w-4 mr-2" />
              {savingFactureEdit ? "Enregistrement..." : editFactureForm.statut==='brouillon' ? 'Enregistrer' : "Enregistrer et envoyer"}
            </Button>
          </DialogFooter>
          {revisionsError && <p role="alert" className="text-sm text-destructive">Historique des envois indisponible.</p>}
          {revisionsFacture.length>0 && <div className="border-t pt-3 space-y-2 max-h-40 overflow-y-auto">
            <h3 className="text-sm font-semibold">Versions et envois</h3>
            {revisionsFacture.map(r=><div key={r.id} className="flex flex-wrap items-center gap-2 text-xs">
              <span>{new Date(r.created_at).toLocaleString('fr-FR')} · {r.destinataire}</span>
              <span>{({a_envoyer:'Non envoyé',en_cours:'Envoi engagé — confirmation à vérifier',envoye:'Envoyé',indetermine:'Envoi non confirmé — vérifier avant renvoi',echec:'Échec',sans_envoi:'Brouillon — sans envoi'} as Record<string,string>)[r.statut_envoi]}</span>
              {r.pdf_path && <Button size="sm" variant="ghost" title="Télécharger la version conservée" onClick={async()=>{
                const {data,error}=await supabase.storage.from('factures-revisions').createSignedUrl(r.pdf_path,60);
                if(error || !data) {toast.error('Lecture de la version impossible.');return;}
                await ouvrirPdfPriveUrl(data.signedUrl);
              }}><Download className="h-4 w-4" /></Button>}
              {r.statut_envoi==='a_envoyer' && <Button size="sm" variant="outline" disabled={!!revisionBusy} onClick={()=>void envoyerRevision(r)}>{revisionBusy===r.id?'Envoi…':'Envoyer cette version'}</Button>}
            </div>)}
          </div>}
        </DialogContent>
      </Dialog>

      {/* Confirmation de suppression avec motif */}
      <Dialog open={!!deletingTarget} onOpenChange={(o) => { if (!o && !deleteBusy) { setDeletingTarget(null); setDeleteMotif(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">Êtes-vous sûr de supprimer cette facture ?</DialogTitle>
          </DialogHeader>
          {deletingTarget && (
            <div className="space-y-3">
              <p className="text-sm">
                Facture <strong>{deletingTarget.numero}</strong> — {deletingTarget.client_nom} —{" "}
                <strong>{formatMontant(Number(deletingTarget.montant_ttc))}</strong>
              </p>
              <p className="text-xs text-muted-foreground">
                La facture sera placée dans la corbeille. Vous pourrez la remettre ; l’original, les paiements et les apprenants rattachés seront conservés. Un mail « Facture supprimée » sera envoyé au destinataire après confirmation. Cette action n’est pas un avoir ni une annulation comptable.
              </p>
              <DestinataireSuppressionFacture key={deletingTarget.id} facture={deletingTarget} onEdit={() => {
                const facture = deletingTarget;
                setDeletingTarget(null);
                setDeleteMotif('');
                openEditFacture(facture);
              }} />
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Motif de la suppression (recommandé)</label>
                <Input
                  placeholder="Ex : doublon, erreur de saisie…"
                  value={deleteMotif}
                  onChange={(e) => setDeleteMotif(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDeletingTarget(null); setDeleteMotif(""); }} disabled={deleteBusy}>
              Annuler
            </Button>
            <Button variant="destructive" onClick={handleDeleteFacture} disabled={deleteBusy || !destinataireAvisSuppression(deletingTarget)}>
              <Trash2 className="h-4 w-4 mr-2" />
              {deleteBusy ? "Suppression..." : "Supprimer et avertir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Registre des factures supprimées */}
      <Dialog open={showTrash} onOpenChange={setShowTrash}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-destructive" /> Corbeille des factures
              <Badge variant="secondary">{suppressionsEnCours.length}</Badge>
            </DialogTitle>
          </DialogHeader>
          <Tabs value={trashTab} onValueChange={setTrashTab}>
            <TabsList>
              <TabsTrigger value="remettre">Remettre ({suppressionsEnCours.length})</TabsTrigger>
              <TabsTrigger value="historique">Historique</TabsTrigger>
            </TabsList>
          </Tabs>
          {trashLoading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Chargement...</p>
          ) : trashError ? (
            <p role="alert" className="text-sm text-destructive py-6 text-center">Lecture impossible. Fermez et rouvrez la corbeille pour réessayer.</p>
          ) : (trashTab === 'remettre' ? suppressionsEnCours : historiqueCorbeille).length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">{trashTab === 'remettre' ? 'Aucune facture à remettre' : 'Aucun historique'}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>N°</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead className="text-right">Montant TTC</TableHead>
                  <TableHead>Émission</TableHead>
                  <TableHead>Motif</TableHead>
                  <TableHead>Auteur</TableHead>
                  <TableHead>Le</TableHead>
                  <TableHead>Avis au destinataire</TableHead>
                  <TableHead className="sticky right-0 bg-background">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(trashTab === 'remettre' ? suppressionsEnCours : historiqueCorbeille).map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.numero}</TableCell>
                    <TableCell>{d.client_nom || "—"}</TableCell>
                    <TableCell className="text-right">{formatMontant(Number(d.montant_ttc || 0))}</TableCell>
                    <TableCell>{formatDate(d.date_emission)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{d.motif || "—"}</TableCell>
                    <TableCell className="text-xs">{d.deleted_by_email || "—"}</TableCell>
                    <TableCell className="text-xs">
                      {d.deleted_at ? format(new Date(d.deleted_at), "dd/MM/yyyy HH:mm", { locale: fr }) : "—"}
                    </TableCell>
                    <TableCell className="text-xs min-w-40">
                      {evenementCorbeille(d)?.action === 'supprimer' ? (
                        <div className="space-y-1">
                          <span>{avisSuppressionBusy === d.id ? 'Envoi…' : ({ non_envoye: 'Non envoyé', indetermine: 'Envoi engagé ou non confirmé — ne pas renvoyer', envoye: 'Envoyé', historique: '—' })[statutAvisSuppression(d, facturesSupprimees)]}</span>
                          <div className="break-all text-muted-foreground">{destinataireAvisSuppression(d.snapshot) ?? 'Adresse absente'}</div>
                          {statutAvisSuppression(d, facturesSupprimees) === 'non_envoye' && suppressionsEnCours.some(t => t.id === d.id) && destinataireAvisSuppression(d.snapshot) && (
                            <Button variant="outline" size="sm" disabled={!!avisSuppressionBusy || deleteBusy || !!restoringId} onClick={() => void envoyerAvisFactureSupprimee(d.id)}>Envoyer l’avis</Button>
                          )}
                        </div>
                      ) : '—'}
                    </TableCell>
                    <TableCell className="sticky right-0 bg-background">
                      {suppressionsEnCours.some(t => t.id === d.id) ? (
                        <Button variant="outline" size="sm" disabled={!!restoringId || deleteBusy || !!avisSuppressionBusy} onClick={() => void handleRemettreFacture(d)}>
                          <RefreshCw className="h-4 w-4 mr-2" />{restoringId === d.id ? 'Remise…' : 'Remettre'}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">{evenementCorbeille(d)?.action === 'remettre' ? 'Remise' : evenementCorbeille(d) ? 'Remise effectuée' : 'Ancienne suppression — restauration non garantie'}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
      </Dialog>
    </div>

  );
}
