import { Link as RouterLink } from "react-router-dom";
import { useState, useEffect, useRef, useMemo, useDeferredValue } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { reserveNumeroFacture } from "@/lib/comptabilite/numeroFacture";
import { aujourdhuiParis, ecartAvecEncaisse, emissionAntidatee, reprendreVirementAFacturer, type VirementAFacturer } from "@/lib/comptabilite/factureDepuisVirement";
import { idFactureParNumero, rapprocherVirement, virementDejaRapproche } from "@/lib/comptabilite/rapprochementVirements";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { getAvatarUrl } from "@/lib/avatarUrl";
import { 
  FileText, 
  GraduationCap, 
  Package, 
  Users, 
  Building2, 
  User,
  Plus,
  Trash2,
  Download,
  Send,
  Printer,
  Search,
  Check,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Clock,
  ShoppingCart,
  Save,
  BookCheck
} from "lucide-react";
import { toast } from "sonner";
import { assemblerAdresseFacture } from '@/lib/comptabilite/adresseFacture';

// Informations de l'entreprise émettrice
const entrepriseEmettrice = {
  nom: "FTRANSPORT",
  slogan: "Spécialiste Formations Transport",
  adresse: "86 route de genas",
  codePostal: "69003",
  ville: "Lyon",
  siret: "82346156100016",
  telephone: "0428296091",
  email: "contact@ftransport.fr",
  declarationActivite: "84691511469",
  capital: "5000",
  nafApe: "8559B",
  rcs: "823461561",
  tvaIntra: "FR44823461561",
  prefectures: "69-18-001 et 69-16-15",
  banque: "Revolut Bank UAB",
  iban: "FR76 2823 3000 0185 7527 9099 426",
  bic: "REVOFRP2",
  adresseBanque: "10 avenue Kléber, 75116, Paris, France",
  bicIntermediaire: "CHASDEFX"
};

interface ApprenantItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  avatar: string;
  formationChoisie: string;
  typeApprenant: string;
  dateDebutFormation: string;
  dateFinFormation: string;
  montantTtc: number;
  organismeFinanceur?: string | null;
  societeNom?: string | null;
  societeSiret?: string | null;
  societeTvaIntra?: string | null;
  societeAdresse?: string | null;
  societeCodePostal?: string | null;
  societeVille?: string | null;
  factureContactNom?: string | null;
  factureContactEmail?: string | null;
  factureContactTelephone?: string | null;
}

// Liste des organisations — chargée depuis Supabase
interface OrganisationItem {
  id: string;
  name: string;
  type: string;
  contact: string;
  email: string;
  phone: string;
  address: string;
  siret: string;
  tvaIntra: string;
}

// Sessions de formation — chargées depuis Supabase
interface SessionItem {
  id: string;
  title: string;
  formation: string;
  dateDebut: string;
  dateFin: string;
  horaire: string;
  lieu: string;
  participants: number;
  maxParticipants: number;
  prix: number;
  status: string;
}

// Liste des produits/services (basée sur l'image fournie)
const produits = [
  { id: 1, nom: "Formation continue VTC", prix: 199 },
  { id: 2, nom: "Formation et location de Véhicule examen TAXI/VTC", prix: 299 },
  { id: 3, nom: "Formation pratique TAXI/VTC", prix: 149 },
  { id: 4, nom: "Formation TAXI", prix: 1599 },
  { id: 5, nom: "Formation VTC", prix: 1499 },
  { id: 6, nom: "Frais d'examen de la chambre des métiers TAXI/VTC", prix: 206 },
  { id: 7, nom: "Frais d'examen de la chambre des métiers TAXI/VTC mobilité", prix: 145 },
  { id: 8, nom: "Frais d'examen de la chambre des métiers TAXI/VTC pratique", prix: 101 },
];

// Mapping des clés formation_choisie vers libellés lisibles (synchronisé avec ApprenantDetailPage)
const FORMATION_LABELS: Record<string, string> = {
  'vtc': "Formation VTC (sans examen)",
  'vtc-exam': "Formation VTC avec frais d'examen",
  'taxi': "Formation TAXI (sans examen)",
  'taxi-exam': "Formation TAXI avec frais d'examen",
  'passerelle-taxi': "Formation TAXI pour chauffeur VTC (TA)",
  'vtc-elearning-1099': "Formation VTC (E-learning)",
  'vtc-elearning': "Formation VTC avec examen (E-learning)",
  'taxi-elearning': "Formation TAXI (E-learning)",
  'passerelle-taxi-elearning': "Formation TA (E-learning)",
  'passerelle-vtc-elearning': "Formation VA (E-learning)",
  'vtc-e-presentiel': "Formation VTC E-learning + Présentiel",
  'taxi-e-presentiel': "Formation TAXI E-learning + Présentiel",
  'ta-e-presentiel': "Formation TA E-learning + Présentiel",
  'demande-carte-vtc-equivalence': "Demande de carte VTC par équivalence",
};

interface LigneFacture {
  id: string;
  type: "session" | "produit";
  stagiaire: string;
  designation: string;
  dateDebut: string;
  dateFin: string;
  lieu: string;
  quantite: number;
  prixUnitaire: number;
  tvaType: "EXO" | "5.5" | "10" | "20";
  remise: number;
}

interface FactureData {
  numero: string;
  numeroInterne: string;
  date: string;
  dateEcheance: string;
  duplicata: boolean;
  typeFinanceur: "particulier" | "professionnel";
  selectedApprenantId: string | null;
  selectedOrganisationId: string | null;
  refDossier: string;
  client_nom?: string;
  client_adresse?: string;
  client_siret?: string;
  refConvention: string;
  lignes: LigneFacture[];
  notes: string;
  acquittee: boolean;
  datePaiement: string;
  moyenPaiement: string;
  ftStagiaireNom?: string;
  ftDateDebut?: string;
  ftDateFin?: string;
  ftHeures?: string;
  ftMontantHT?: string;
  ftMontantTTC?: string;
}

// Placeholder affiché tant que la facture n'est pas comptabilisée
const NUMERO_PLACEHOLDER = "À attribuer (brouillon)";

const defaultFactureData: FactureData = {
  numero: NUMERO_PLACEHOLDER,
  numeroInterne: NUMERO_PLACEHOLDER,
  date: new Date().toISOString().split('T')[0],
  dateEcheance: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  duplicata: false,
  typeFinanceur: "professionnel",
  selectedApprenantId: null,
  selectedOrganisationId: null,
  refDossier: "",
  refConvention: "",
  lignes: [],
  notes: "",
  acquittee: false,
  datePaiement: "",
  moyenPaiement: "virement",
  ftStagiaireNom: "",
  ftDateDebut: "",
  ftDateFin: "",
  ftHeures: "",
  ftMontantHT: "",
  ftMontantTTC: "",
};

export function FactureForm() {
  const [data, setData] = useState<FactureData>(defaultFactureData);
  const [searchApprenant, setSearchApprenant] = useState("");
  const [searchOrganisation, setSearchOrganisation] = useState("");
  const [searchSession, setSearchSession] = useState("");
  const [activeMainTab, setActiveMainTab] = useState<"financeur" | "prestations">("financeur");
  const [searchProduit, setSearchProduit] = useState("");
  const [factureValidee, setFactureValidee] = useState<string | null>(null);
  const [confirmComptaOpen, setConfirmComptaOpen] = useState(false);
  const [isAddLineDialogOpen, setIsAddLineDialogOpen] = useState(false);
  const [addLineType, setAddLineType] = useState<"session" | "produit">("session");
  const [apprenants, setApprenants] = useState<ApprenantItem[]>([]);
  const [apprenantFinanceur, setApprenantFinanceur] = useState<any | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [organisations, setOrganisations] = useState<OrganisationItem[]>([]);

  // Charge les organisations depuis Supabase
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from('organismes')
        .select('id, nom, email, telephone, adresse, code_postal, ville, siret, siret_complet, code_naf')
        .order('nom', { ascending: true });
      if (error) {
        console.error('[FactureForm] Erreur chargement organismes:', error);
        return;
      }
      const mapped: OrganisationItem[] = (data || []).map((o: any) => {
        const nom = (o.nom || '').toLowerCase();
        const type = nom.includes('opco') ? 'opco' : 'client';
        const adresse = [o.adresse, o.code_postal, o.ville].filter(Boolean).join(', ');
        return {
          id: o.id,
          name: o.nom || '',
          type,
          contact: '',
          email: o.email || '',
          phone: o.telephone || '',
          address: adresse,
          siret: o.siret_complet || o.siret || '',
          tvaIntra: '',
        };
      });
      setOrganisations(mapped);
    })();
  }, []);

  const DRAFT_KEY = 'facture_draft_v1';

  // « Facture à faire » : virement reçu sans facture, transmis par la Vue d'ensemble. Seules ses données prouvées préremplissent le formulaire.
  const [virementSource, setVirementSource] = useState<VirementAFacturer | null>(null);
  const [virementOperation, setVirementOperation] = useState("");
  const [enregistrementCompta, setEnregistrementCompta] = useState(false);
  useEffect(() => {
    const v = reprendreVirementAFacturer();
    if (!v) return;
    setVirementSource(v);
    setVirementOperation(crypto.randomUUID());
    setData(prev => ({
      ...prev,
      date: aujourdhuiParis(),
      typeFinanceur: v.apprenantId ? "particulier" : prev.typeFinanceur,
      selectedApprenantId: v.apprenantId ?? prev.selectedApprenantId,
      acquittee: true,
      datePaiement: v.datePaiement,
      moyenPaiement: "virement",
      notes: `Virement reçu le ${v.datePaiement.slice(8, 10)}/${v.datePaiement.slice(5, 7)}/${v.datePaiement.slice(0, 4)} (${v.banque}) — ${(v.montant / 100).toFixed(2)} € — ${v.libelle}`,
    }));
  }, []);
  const euroVirement = (c: number) => `${(c / 100).toFixed(2).replace(".", ",")} €`;
  const jourVirement = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

  // Toujours partir d'une facture vierge — ne pas restaurer les anciens brouillons.
  // Le numéro de facture définitif n'est attribué qu'au moment de la comptabilisation.
  useEffect(() => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch (e) {
      console.warn("Impossible de nettoyer le brouillon", e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const fetchSessions = async () => {
      const allRows: any[] = [];
      let offset = 0;
      const batchSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('sessions')
          .select('id, nom, date_debut, date_fin, heure_debut, heure_fin, lieu, places_disponibles, statut, type_session, formation_id, formations:formation_id(nom, prix_ht)')
          .order('date_debut', { ascending: false })
          .range(offset, offset + batchSize - 1);
        if (error || !data || data.length === 0) break;
        allRows.push(...data);
        if (data.length < batchSize) break;
        offset += batchSize;
      }
      const mapped: SessionItem[] = allRows.map((s: any) => ({
        id: s.id,
        title: s.nom || 'Session sans nom',
        formation: s.formations?.nom || s.type_session || '',
        dateDebut: s.date_debut || '',
        dateFin: s.date_fin || s.date_debut || '',
        horaire: s.heure_debut && s.heure_fin ? `${s.heure_debut} - ${s.heure_fin}` : '',
        lieu: s.lieu || '',
        participants: 0,
        maxParticipants: s.places_disponibles ?? 0,
        prix: Number(s.formations?.prix_ht ?? 0),
        status: s.statut === 'confirmee' ? 'confirmed' : (s.statut === 'planifiee' ? 'pending' : (s.statut || 'pending')),
      }));
      setSessions(mapped);
    };
    fetchSessions();
  }, []);

  useEffect(() => {
    const fetchApprenants = async () => {
      const allData: ApprenantItem[] = [];
      let offset = 0;
      const batchSize = 1000;
      let hasMore = true;
      while (hasMore) {
        const { data, error } = await supabase
          .from('apprenants')
          .select('id, nom, prenom, email, telephone, adresse, ville, code_postal, civilite, formation_choisie, type_apprenant, date_debut_formation, date_fin_formation, date_debut_cours_en_ligne, date_fin_cours_en_ligne, montant_ttc, organisme_financeur, societe_nom, societe_siret, societe_tva_intra, societe_adresse, societe_code_postal, societe_ville, facture_contact_nom, facture_contact_email, facture_contact_telephone')
          .range(offset, offset + batchSize - 1);
        if (error) break;
        if (data && data.length > 0) {
          const mapped: ApprenantItem[] = data.map((a: any) => ({
            id: a.id,
            name: `${a.prenom} ${a.nom}`,
            email: a.email || '',
            phone: a.telephone || '',
            address: [a.adresse, a.code_postal, a.ville].filter(Boolean).join(', '),
            avatar: getAvatarUrl(a.prenom, a.nom, a.civilite),
            formationChoisie: a.formation_choisie || '',
            typeApprenant: a.type_apprenant || '',
            dateDebutFormation: a.date_debut_formation || a.date_debut_cours_en_ligne || '',
            dateFinFormation: a.date_fin_formation || a.date_fin_cours_en_ligne || '',
            montantTtc: Number(a.montant_ttc ?? 0),
            organismeFinanceur: a.organisme_financeur ?? null,
            societeNom: a.societe_nom ?? null,
            societeSiret: a.societe_siret ?? null,
            societeTvaIntra: a.societe_tva_intra ?? null,
            societeAdresse: a.societe_adresse ?? null,
            societeCodePostal: a.societe_code_postal ?? null,
            societeVille: a.societe_ville ?? null,
            factureContactNom: a.facture_contact_nom ?? null,
            factureContactEmail: a.facture_contact_email ?? null,
            factureContactTelephone: a.facture_contact_telephone ?? null,
          }));
          allData.push(...mapped);
          offset += batchSize;
          hasMore = data.length === batchSize;
        } else {
          hasMore = false;
        }
      }
      setApprenants(allData);
    };
    fetchApprenants();
  }, []);

  const updateField = <K extends keyof FactureData>(field: K, value: FactureData[K]) => {
    setData(prev => ({ ...prev, [field]: value }));
  };

  const selectedApprenant = useMemo(
    () => apprenants.find(a => a.id === data.selectedApprenantId),
    [apprenants, data.selectedApprenantId]
  );
  const selectedOrganisation = useMemo(
    () => organisations.find(o => o.id === data.selectedOrganisationId),
    [organisations, data.selectedOrganisationId]
  );

  // Charge le financeur (table financeurs_fc) pour l'apprenant sélectionné — fallback société
  useEffect(() => {
    if (!data.selectedApprenantId) {
      setApprenantFinanceur(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: fin } = await supabase
        .from('financeurs_fc')
        .select('*')
        .eq('apprenant_id', data.selectedApprenantId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancelled) setApprenantFinanceur(fin || null);
    })();
    return () => { cancelled = true; };
  }, [data.selectedApprenantId]);

  // Mémorise la dernière réf dossier remplie automatiquement pour pouvoir la remplacer
  const autoRefDossierRef = useRef<string>("");
  const refDossierEstAuto = (valeur: string) =>
    !valeur || valeur === autoRefDossierRef.current;

  // Auto-remplit la facture (réf dossier + ligne formation) à la sélection d'un apprenant
  useEffect(() => {
    if (!selectedApprenant) return;
    let injected = false;
    const nouvelleRef = selectedApprenant.name;
    setData(prev => {
      const dejaInjecte = prev.lignes.some(
        l => l.type === "session" && l.stagiaire === selectedApprenant.name
      );
      const fcKey = (selectedApprenant.formationChoisie || '').trim();
      const designation = FORMATION_LABELS[fcKey] || fcKey || selectedApprenant.typeApprenant || "Formation";
      // Nouveau stagiaire => nouveau numéro à attribuer à l'enregistrement
      const numeroReinitialise = NUMERO_PLACEHOLDER;
      const refDossier = refDossierEstAuto(prev.refDossier) ? nouvelleRef : prev.refDossier;
      if (dejaInjecte) {
        return { ...prev, refDossier, numero: numeroReinitialise, numeroInterne: numeroReinitialise };
      }
      injected = true;
      // Remplace les lignes "session" d'autres stagiaires par celle de l'apprenant sélectionné
      const lignesConservees = prev.lignes.filter(
        l => l.type !== "session" || (l.stagiaire && l.stagiaire === selectedApprenant.name)
      );
      return {
        ...prev,
        refDossier,
        numero: numeroReinitialise,
        numeroInterne: numeroReinitialise,
        lignes: [
          ...lignesConservees,
          {
            id: crypto.randomUUID(),
            type: "session" as const,
            stagiaire: selectedApprenant.name,
            designation,
            dateDebut: selectedApprenant.dateDebutFormation || "",
            dateFin: selectedApprenant.dateFinFormation || "",
            lieu: "86 route de genas 69003 Lyon",
            quantite: 1,
            prixUnitaire: selectedApprenant.montantTtc || 0,
            tvaType: "EXO" as const,
            remise: 0,
          },
        ],
      };
    });
    autoRefDossierRef.current = nouvelleRef;
    if (injected) {
      // On reste sur l'onglet Financeur pour ne pas perdre la sélection en cours
      toast.success(`Prestation pré-remplie pour ${selectedApprenant.name}`);
    }
  }, [selectedApprenant?.id]);

  // Repli agenda : si la fiche apprenant n'a pas de dates, on récupère celles de sa session
  useEffect(() => {
    const apprenantId = data.selectedApprenantId;
    if (!apprenantId) return;
    if (selectedApprenant?.dateDebutFormation && selectedApprenant?.dateFinFormation) return;
    let cancelled = false;
    (async () => {
      const { data: sa } = await supabase
        .from('session_apprenants')
        .select('sessions:session_id(date_debut, date_fin)')
        .eq('apprenant_id', apprenantId)
        .order('created_at', { ascending: false })
        .limit(1);
      const s: any = sa?.[0]?.sessions;
      if (cancelled || !s) return;
      const debut = s.date_debut || '';
      const fin = s.date_fin || s.date_debut || '';
      if (!debut) return;
      setData(prev => ({
        ...prev,
        lignes: prev.lignes.map(l =>
          l.type === 'session' && l.stagiaire === selectedApprenant?.name && !l.dateDebut
            ? { ...l, dateDebut: debut, dateFin: l.dateFin || fin }
            : l
        ),
      }));
    })();
    return () => { cancelled = true; };
  }, [data.selectedApprenantId, selectedApprenant?.name, selectedApprenant?.dateDebutFormation, selectedApprenant?.dateFinFormation]);



  // Auto-remplit la réf dossier à la sélection d'une organisation (sans nom de stagiaire)
  useEffect(() => {
    if (!selectedOrganisation) return;
    const nouvelleRef = selectedOrganisation.name;
    setData(prev => ({
      ...prev,
      refDossier: refDossierEstAuto(prev.refDossier) ? nouvelleRef : prev.refDossier,
      numero: NUMERO_PLACEHOLDER,
      numeroInterne: NUMERO_PLACEHOLDER,
    }));
    autoRefDossierRef.current = nouvelleRef;
  }, [selectedOrganisation?.id]);


  // Recherche différée + limitation d'affichage : évite de rendre des milliers de cartes
  const deferredSearchApprenant = useDeferredValue(searchApprenant);
  const MAX_RESULTATS = 50;

  const apprenantsMatches = useMemo(() => {
    const q = deferredSearchApprenant.trim().toLowerCase();
    if (!q) return apprenants;
    return apprenants.filter(a =>
      a.name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q)
    );
  }, [apprenants, deferredSearchApprenant]);

  const filteredApprenants = useMemo(() => {
    const base = apprenantsMatches.slice(0, MAX_RESULTATS);
    if (selectedApprenant && !base.some(a => a.id === selectedApprenant.id)) {
      return [selectedApprenant, ...base];
    }
    return base;
  }, [apprenantsMatches, selectedApprenant]);

  const filteredOrganisations = useMemo(() => {
    const q = searchOrganisation.trim().toLowerCase();
    const list = q
      ? organisations.filter(o => o.name.toLowerCase().includes(q) || o.contact.toLowerCase().includes(q))
      : organisations;
    return list.slice(0, MAX_RESULTATS);
  }, [organisations, searchOrganisation]);

  const filteredSessions = useMemo(() => {
    const q = searchSession.trim().toLowerCase();
    const list = q
      ? sessions.filter(s => s.title.toLowerCase().includes(q) || s.formation.toLowerCase().includes(q))
      : sessions;
    return list.slice(0, MAX_RESULTATS);
  }, [sessions, searchSession]);

  const filteredProduits = useMemo(
    () => produits.filter(p => p.nom.toLowerCase().includes(searchProduit.trim().toLowerCase())),
    [searchProduit]
  );

  const getTypeBadge = (type: string) => {
    switch (type) {
      case "client":
        return <Badge className="bg-primary/10 text-primary hover:bg-primary/10">Client</Badge>;
      case "opco":
        return <Badge className="bg-green-100 text-green-700 hover:bg-green-100">OPCO</Badge>;
      case "prospect":
        return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Prospect</Badge>;
      default:
        return <Badge variant="secondary">{type}</Badge>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "confirmed":
        return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Confirmée</Badge>;
      case "pending":
        return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">En attente</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const ajouterLigneSession = (session: SessionItem) => {
    const nouvelleLigne: LigneFacture = {
      id: crypto.randomUUID(),
      type: "session",
      stagiaire: selectedApprenant?.name || "",
      designation: session.title,
      dateDebut: session.dateDebut,
      dateFin: session.dateFin,
      lieu: session.lieu,
      quantite: 1,
      prixUnitaire: session.prix,
      tvaType: "EXO",
      remise: 0,
    };
    setData(prev => ({ ...prev, lignes: [...prev.lignes, nouvelleLigne] }));
    setIsAddLineDialogOpen(false);
    toast.success(`Session "${session.title}" ajoutée`);
  };

  const ajouterLigneProduit = (produit: typeof produits[0]) => {
    const nouvelleLigne: LigneFacture = {
      id: crypto.randomUUID(),
      type: "produit",
      stagiaire: selectedApprenant?.name || "",
      designation: produit.nom,
      dateDebut: "",
      dateFin: "",
      lieu: "",
      quantite: 1,
      prixUnitaire: produit.prix,
      tvaType: "EXO",
      remise: 0,
    };
    setData(prev => ({ ...prev, lignes: [...prev.lignes, nouvelleLigne] }));
    setIsAddLineDialogOpen(false);
    toast.success(`Produit "${produit.nom}" ajouté`);
  };

  const supprimerLigne = (id: string) => {
    setData(prev => ({ ...prev, lignes: prev.lignes.filter(l => l.id !== id) }));
  };

  const updateLigne = (id: string, field: keyof LigneFacture, value: string | number) => {
    setData(prev => ({
      ...prev,
      lignes: prev.lignes.map(l => l.id === id ? { ...l, [field]: value } : l)
    }));
  };

  const getTvaRate = (tvaType: string) => {
    switch (tvaType) {
      case "5.5": return 5.5;
      case "10": return 10;
      case "20": return 20;
      default: return 0;
    }
  };

  const calculerLigneHT = (ligne: LigneFacture) => {
    const total = ligne.quantite * ligne.prixUnitaire;
    return total - (total * ligne.remise / 100);
  };

  const calculerTotalHT = () => {
    return data.lignes.reduce((sum, l) => sum + calculerLigneHT(l), 0);
  };

  const calculerTotalTVA = () => {
    return data.lignes.reduce((sum, l) => {
      const ht = calculerLigneHT(l);
      return sum + (ht * getTvaRate(l.tvaType) / 100);
    }, 0);
  };

  const calculerTotalTTC = () => {
    return calculerTotalHT() + calculerTotalTVA();
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const handleSaveDraft = async () => {
    const client = getClientInfo();
    const draftAvecAdresse = { ...data, client_nom: client?.nom || '', client_adresse: client?.adresse || '', client_siret: client?.siret || '' };
    // 1) Sauvegarde locale (toujours)
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draftAvecAdresse));
    } catch (e) {
      console.warn("localStorage indisponible", e);
    }

    // 2) Sauvegarde en base avec statut "brouillon" (sans validations strictes)
    try {
      const montantHT = calculerTotalHT();
      const montantTVA = calculerTotalTVA();
      const montantTTC = calculerTotalTTC();
      const tvaTaux = montantHT > 0 ? Math.round((montantTVA / montantHT) * 100) : 0;
      const sessionLine: any = data.lignes.find((l: any) => l.type === "session" && (l as any).sessionId);

      // Brouillon : on n'attribue PAS de numéro de facture définitif.
      // On utilise un numéro provisoire (BR-...) tant que la facture n'est pas comptabilisée.
      const numeroActuel = data.numeroInterne;
      const isProvisoire =
        !numeroActuel ||
        numeroActuel === NUMERO_PLACEHOLDER ||
        numeroActuel.startsWith("BR-");
      const numeroBrouillon = isProvisoire ? `BR-${Date.now()}` : numeroActuel;

      const payload: any = {
        numero: numeroBrouillon,
        date_emission: data.date || new Date().toISOString().split('T')[0],
        date_echeance: data.dateEcheance || null,
        type_financement: data.typeFinanceur === "particulier" ? "particulier" : "professionnel",
        client_nom: client?.nom || "Brouillon sans client",
        client_adresse: client?.adresse || null,
        client_siret: client?.siret || null,
        montant_ht: montantHT,
        tva_taux: tvaTaux,
        montant_tva: montantTVA,
        montant_ttc: montantTTC,
        statut: "brouillon",
        date_paiement: null,
        apprenant_id: data.selectedApprenantId || null,
        session_id: sessionLine?.sessionId || null,
      };

      let { error } = await supabase.from("factures").insert(payload);
      // En cas de doublon (très rare avec BR-timestamp), régénère un suffixe et retente
      if (error && (error.code === "23505" || /duplicate key|unique constraint/i.test(error.message || ""))) {
        payload.numero = `BR-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const retry = await supabase.from("factures").insert(payload);
        error = retry.error;
      }
      if (error) throw error;
      toast.success("Brouillon enregistré (visible en comptabilité)");
    } catch (e: any) {
      console.error(e);
      toast.error(`Erreur d'enregistrement du brouillon : ${e.message ?? e}`);
    }
  };

  const handlePrint = () => {
    window.print();
    toast.success("Impression lancée");
  };

  const handleExport = () => {
    const factureHTML = generateFactureHTML();
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error("Impossible d'ouvrir la fenêtre. Vérifiez le blocage des popups.");
      return;
    }
    printWindow.document.write(factureHTML);
    printWindow.document.close();
    printWindow.onload = () => {
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
      }, 300);
    };
    toast.success("Téléchargement PDF lancé (choisissez « Enregistrer en PDF »)");
  };

  const getClientInfo = () => {
    if (data.typeFinanceur === "particulier" && selectedApprenant) {
      // Fallback: si la fiche apprenant n'a pas les infos société, on utilise financeurs_fc
      const fin = apprenantFinanceur;
      const isSociete =
        selectedApprenant.organismeFinanceur === "societe" ||
        (fin && (fin.type_financeur === "professionnel" || fin.type_financeur === "societe" || fin.raison_sociale));

      const societeNom = selectedApprenant.societeNom || fin?.raison_sociale || null;

      // Si l'apprenant est financé par sa société → facture au nom de la société
      if (isSociete && societeNom) {
        const sourceSociete = selectedApprenant.societeAdresse?.trim()
          ? { adresse: selectedApprenant.societeAdresse, code_postal: selectedApprenant.societeCodePostal, ville: selectedApprenant.societeVille }
          : fin;
        const adresseSociete = assemblerAdresseFacture(sourceSociete);
        return {
          nom: societeNom,
          adresse: adresseSociete,
          email: selectedApprenant.factureContactEmail || fin?.email_facturation || fin?.contact_email || selectedApprenant.email,
          telephone: selectedApprenant.factureContactTelephone || fin?.contact_telephone || selectedApprenant.phone,
          siret: selectedApprenant.societeSiret || fin?.siret || "",
          tvaIntra: selectedApprenant.societeTvaIntra || fin?.numero_tva || "",
          contactNom: selectedApprenant.factureContactNom || fin?.contact_nom || "",
          stagiaire: selectedApprenant.name,
        };
      }
      return { nom: selectedApprenant.name, adresse: selectedApprenant.address, email: selectedApprenant.email, telephone: selectedApprenant.phone, siret: "", tvaIntra: "", contactNom: "", stagiaire: selectedApprenant.name };
    } else if (data.typeFinanceur === "professionnel" && selectedOrganisation) {
      return { nom: selectedOrganisation.name, adresse: selectedOrganisation.address, email: selectedOrganisation.email, telephone: selectedOrganisation.phone, siret: selectedOrganisation.siret, tvaIntra: selectedOrganisation.tvaIntra, contactNom: "", stagiaire: "" };
    }
    return null;
  };

  const generateFactureHTML = () => {
    const client = getClientInfo();
    const lignesHTML = data.lignes.map(l => `
      <tr>
        <td style="padding: 8px; border: 1px solid #ddd;">${l.stagiaire}</td>
        <td style="padding: 8px; border: 1px solid #ddd;">${l.designation}${l.dateDebut ? `<br><small>Du ${formatDate(l.dateDebut)} au ${formatDate(l.dateFin)}</small>` : ''}${l.lieu ? `<br><small>Lieu : ${l.lieu}</small>` : ''}</td>
        <td style="padding: 8px; border: 1px solid #ddd; text-align: center;">${l.tvaType}</td>
        <td style="padding: 8px; border: 1px solid #ddd; text-align: right;">${l.prixUnitaire.toFixed(2)}</td>
        <td style="padding: 8px; border: 1px solid #ddd; text-align: center;">${l.quantite.toFixed(2)}</td>
        <td style="padding: 8px; border: 1px solid #ddd; text-align: center;">${l.remise || ''}</td>
        <td style="padding: 8px; border: 1px solid #ddd; text-align: right;">${calculerLigneHT(l).toFixed(2)}</td>
      </tr>
    `).join('');

    const clientHTML = client ? `${client.nom}<br>${client.adresse || ''}${client.contactNom ? `<br>À l'attention de : ${client.contactNom}` : ''}${client.email ? `<br>Email : ${client.email}` : ''}${client.telephone ? `<br>Tél : ${client.telephone}` : ''}${client.siret ? `<br>SIRET : ${client.siret}` : ''}${client.tvaIntra ? `<br>TVA Intracommunautaire : ${client.tvaIntra}` : ''}${client.stagiaire && client.stagiaire !== client.nom ? `<br><em>Stagiaire : ${client.stagiaire}</em>` : ''}` : 'Aucun client sélectionné';

    const moyenLabels: Record<string, string> = {
      virement: "Virement bancaire", virement_especes: "Virement + Espèces", cheque: "Chèque", especes: "Espèces",
      cb: "Carte bancaire", cpf: "CPF", opco: "OPCO",
      france_travail: "France Travail", autre: "Autre",
    };
    // Bloc spécifique France Travail (mentions obligatoires)
    const isFranceTravail = data.moyenPaiement === "france_travail" || (data.typeFinanceur === "professionnel" && selectedOrganisation && /france.?travail/i.test(selectedOrganisation.name || ""));
    const franceTravailLigne = data.lignes.find((l: any) => l.dateDebut || l.dateFin || l.quantite);
    const autoDateDebut = franceTravailLigne?.dateDebut ? formatDate(franceTravailLigne.dateDebut) : '—';
    const autoDateFin = franceTravailLigne?.dateFin ? formatDate(franceTravailLigne.dateFin) : '—';
    const autoHeures = data.lignes.reduce((sum, l: any) => sum + (Number(l.quantite) || 0), 0);
    const autoStagiaireNom = selectedApprenant?.name || data.lignes.map((l: any) => l.stagiaire).filter(Boolean).join(', ') || '—';
    const ftStagiaireNom = (data.ftStagiaireNom && data.ftStagiaireNom.trim()) || autoStagiaireNom;
    const ftDateDebut = data.ftDateDebut ? formatDate(data.ftDateDebut) : autoDateDebut;
    const ftDateFin = data.ftDateFin ? formatDate(data.ftDateFin) : autoDateFin;
    const ftHeures = data.ftHeures !== undefined && data.ftHeures !== "" ? Number(data.ftHeures) : autoHeures;
    const ftMontantHT = data.ftMontantHT !== undefined && data.ftMontantHT !== "" ? Number(data.ftMontantHT) : calculerTotalHT();
    const ftMontantTTC = data.ftMontantTTC !== undefined && data.ftMontantTTC !== "" ? Number(data.ftMontantTTC) : calculerTotalTTC();
    const franceTravailHTML = isFranceTravail
      ? `<div style="margin-top:20px;padding:15px;background:#eff6ff;border:2px solid #2563eb;border-radius:8px;font-size:12px;"><h4 style="margin:0 0 10px 0;color:#1e40af;font-size:13px;">Mentions France Travail</h4><p style="margin:4px 0;"><strong>Nom et prénom du stagiaire :</strong> ${ftStagiaireNom}</p><p style="margin:4px 0;"><strong>Dates de formation :</strong> du ${ftDateDebut} au ${ftDateFin}</p><p style="margin:4px 0;"><strong>Nombre d'heures-stagiaire effectivement réalisé :</strong> ${Number(ftHeures).toFixed(2)} h</p><p style="margin:4px 0;"><strong>Montant total HT :</strong> ${ftMontantHT.toFixed(2)} €</p><p style="margin:4px 0;"><strong>Montant total à payer TTC :</strong> ${ftMontantTTC.toFixed(2)} €</p></div>`
      : '';

    // Brouillon (numéro non attribué) : jamais de mention « Acquittée ».
    const estBrouillon = !data.numero || data.numero === NUMERO_PLACEHOLDER;
    const acquitteHTML = data.acquittee && !estBrouillon
      ? `<div style="margin-top:20px;padding:15px;background:#d1fae5;border:2px solid #059669;border-radius:8px;text-align:center;"><div style="font-size:18px;font-weight:bold;color:#065f46;">✓ FACTURE ACQUITTÉE</div><div style="margin-top:6px;font-size:12px;color:#065f46;">Payée le ${data.datePaiement ? formatDate(data.datePaiement) : '—'} par ${moyenLabels[data.moyenPaiement] || data.moyenPaiement}</div></div>`
      : '';
    const acquitteStamp = data.acquittee && !estBrouillon
      ? `<div style="display:inline-block;margin-top:8px;padding:4px 12px;background:#059669;color:#fff;font-weight:bold;border-radius:4px;">✓ ACQUITTÉE</div>`
      : '';

    return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Facture ${data.numeroInterne}</title><style>body{font-family:Arial,sans-serif;font-size:12px;margin:20px}.header{display:flex;justify-content:space-between;margin-bottom:30px}.logo{font-size:24px;font-weight:bold;color:#2563eb}.logo-sub{font-size:14px;color:#666}.title{text-align:right}.title h1{font-size:18px;margin:0}.info-row{display:flex;justify-content:space-between;margin-bottom:20px}.info-box{width:48%}table{width:100%;border-collapse:collapse;margin:20px 0}th{background:#f3f4f6;padding:10px;border:1px solid #ddd;text-align:left}.totals{text-align:right;margin-top:20px}.bank-info{margin-top:30px;padding:15px;background:#f9fafb;border:1px solid #e5e7eb}.conditions{margin-top:20px;padding:15px;background:#fefce8;border:1px solid #fde68a;font-size:11px;line-height:1.5}.conditions h4{margin:0 0 8px 0;font-size:12px;color:#92400e}.footer{margin-top:30px;font-size:10px;color:#666;text-align:center;border-top:1px solid #ddd;padding-top:15px}</style></head><body><div class="header"><div><div class="logo">🚌 ${entrepriseEmettrice.nom}</div><div class="logo-sub">${entrepriseEmettrice.slogan}</div></div><div class="title"><h1>FACTURE ${data.duplicata ? 'DUPLICATA ' : ''}N°${data.numero}</h1><p>Date de facturation : ${formatDate(data.date)}</p><p>Date d'échéance : ${formatDate(data.dateEcheance)}</p>${acquitteStamp}</div></div><div class="info-row"><div class="info-box"><strong>Émetteur :</strong><br>${entrepriseEmettrice.nom}<br>${entrepriseEmettrice.adresse}<br>${entrepriseEmettrice.codePostal} ${entrepriseEmettrice.ville}<br>SIRET : ${entrepriseEmettrice.siret}<br>Tél.: ${entrepriseEmettrice.telephone}<br>Email: ${entrepriseEmettrice.email}<br>Déclaration d'activité n° ${entrepriseEmettrice.declarationActivite}${data.refDossier ? `<br>Réf dossier : ${data.refDossier}` : ''}</div><div class="info-box"><strong>Adressée à :</strong><br>${clientHTML}${data.refConvention ? `<br>Réf à rappeler : ${data.refConvention}` : ''}</div></div><h3>Désignation</h3><table><thead><tr><th>Stagiaire</th><th>Désignation</th><th>TVA</th><th>P.U. HT</th><th>Qté</th><th>Rem</th><th>Total HT</th></tr></thead><tbody>${lignesHTML}</tbody></table><div class="totals"><p><strong>Total HT :</strong> ${calculerTotalHT().toFixed(2)} €</p><p><strong>Total TVA :</strong> ${calculerTotalTVA().toFixed(2)} €</p><p style="font-size:16px;"><strong>Total TTC :</strong> ${calculerTotalTTC().toFixed(2)} €</p></div>${franceTravailHTML}${acquitteHTML}<div class="bank-info"><h4>Règlement par virement :</h4><p>Banque : ${entrepriseEmettrice.banque} | IBAN : ${entrepriseEmettrice.iban} | BIC : ${entrepriseEmettrice.bic}</p></div><div class="conditions"><h4>Conditions de règlement</h4><p>Paiement par virement bancaire ou en espèces à réception de facture. Date d'échéance : ${formatDate(data.dateEcheance)}. Aucun escompte accordé pour paiement anticipé. En cas de retard de paiement, des pénalités de retard au taux de 3 fois le taux d'intérêt légal en vigueur seront appliquées, ainsi qu'une indemnité forfaitaire de recouvrement de 40,00 €, conformément aux articles L441-10 et D441-5 du Code de commerce.</p></div><div class="footer"><p>Centre de formation agrée par la préfecture n°${entrepriseEmettrice.prefectures}</p><p>TVA non applicable - article 293 B du CGI</p><p>SASU FTRANSPORT - Capital de ${entrepriseEmettrice.capital} € - SIRET : ${entrepriseEmettrice.siret}</p></div></body></html>`;
  };

  const handleSaveToAccounting = async () => {
    if (enregistrementCompta) return;
    // Blocage absolu : une facture ne peut pas être validée sans apprenant rattaché.
    if (!data.selectedApprenantId) {
      toast.error("Veuillez sélectionner un apprenant avant de valider la facture");
      return;
    }
    const client = getClientInfo();
    if (!client) {
      toast.error("Veuillez sélectionner un client (apprenant ou organisation)");
      return;
    }
    if (data.lignes.length === 0) {
      toast.error("Veuillez ajouter au moins une prestation");
      return;
    }
    if (virementSource) {
      // Facture créée après coup pour un virement déjà reçu : jamais antidatée, jamais sans montant ni date de paiement.
      if (emissionAntidatee(data.date)) {
        toast.error("La date de facturation ne peut pas être antérieure à aujourd'hui pour une facture créée depuis un virement reçu.");
        return;
      }
      if (calculerTotalTTC() <= 0) {
        toast.error("Saisissez la prestation et son montant : le virement ne les fournit pas.");
        return;
      }
    }
    setEnregistrementCompta(true);
    try {
      if (virementSource && await virementDejaRapproche(virementSource.transactionIds)) {
        toast.error("Ce virement vient d'être rapproché à une facture : aucune nouvelle facture n'a été créée.");
        setVirementSource(null);
        return;
      }
      const montantHT = calculerTotalHT();
      const montantTVA = calculerTotalTVA();
      const montantTTC = calculerTotalTTC();
      const tvaTaux = montantHT > 0 ? Math.round((montantTVA / montantHT) * 100) : 0;

      const sessionLine: any = data.lignes.find((l: any) => l.type === "session" && l.sessionId);

      // Réservation du numéro de facture définitif UNIQUEMENT au moment de la comptabilisation.
      // Si le formulaire affiche encore un placeholder ou un numéro provisoire BR-, on en attribue un.
      const numeroActuel = data.numeroInterne;
      const besoinNouveauNumero =
        !numeroActuel ||
        numeroActuel === NUMERO_PLACEHOLDER ||
        numeroActuel.startsWith("BR-");
      let numeroDefinitif = besoinNouveauNumero ? await reserveNumeroFacture() : numeroActuel;

      const payload: any = {
        numero: numeroDefinitif,
        date_emission: data.date,
        date_echeance: data.dateEcheance || null,
        type_financement: data.typeFinanceur === "particulier" ? "particulier" : "professionnel",
        client_nom: client.nom,
        client_adresse: client.adresse || null,
        client_siret: client.siret || null,
        montant_ht: montantHT,
        tva_taux: tvaTaux,
        montant_tva: montantTVA,
        montant_ttc: montantTTC,
        statut: data.acquittee ? "payee" : "en_attente",
        date_paiement: data.acquittee && data.datePaiement ? data.datePaiement : null,
        apprenant_id: data.selectedApprenantId || null,
        session_id: sessionLine?.sessionId || null,
      };

      let { error } = await supabase.from("factures").insert(payload);
      // Si collision (course concurrente), on régénère un numéro libre et retente
      let attempts = 0;
      while (error && attempts < 3 && (error.code === "23505" || /duplicate key|unique constraint/i.test(error.message || ""))) {
        numeroDefinitif = await reserveNumeroFacture();
        payload.numero = numeroDefinitif;
        const retry = await supabase.from("factures").insert(payload);
        error = retry.error;
        attempts += 1;
      }
      if (error) throw error;

      // Association de la facture au virement d'origine : seul un lien est enregistré, la facture reste telle que validée.
      if (virementSource) {
        try {
          const factureId = await idFactureParNumero(numeroDefinitif);
          if (!factureId) throw new Error("facture créée introuvable à la relecture");
          await rapprocherVirement(virementSource.transactionId, factureId, virementOperation, "Facture créée depuis le virement reçu");
          const ecart = ecartAvecEncaisse(virementSource, montantTTC);
          if (ecart < 0) toast.warning(`Facture associée au virement, mais elle couvre ${euroVirement(virementSource.montant + ecart)} sur ${euroVirement(virementSource.montant)} reçus : le virement reste « à vérifier ».`);
          else toast.success("Facture associée au virement : il n'apparaît plus en « facture à faire ».");
        } catch (lienErreur: any) {
          toast.error(`Facture N°${numeroDefinitif} créée, mais l'association au virement a échoué (${lienErreur?.message ?? lienErreur}). Utilisez « Rapprocher » dans la Vue d'ensemble ; ne recréez pas la facture.`, { duration: 20000 });
        }
        setVirementSource(null);
      }

      toast.success(`Facture N°${numeroDefinitif} enregistrée en comptabilité — nouvelle facture vierge`);
      setFactureValidee(numeroDefinitif);

      // Nettoyer le brouillon une fois la facture validée
      try { localStorage.removeItem(DRAFT_KEY); } catch {}

      // Réinitialise complètement le formulaire pour une nouvelle facture
      autoRefDossierRef.current = "";
      setSearchApprenant("");
      setSearchOrganisation("");
      setSearchSession("");
      setSearchProduit("");
      setApprenantFinanceur(null);
      setActiveMainTab("financeur");
      setData({
        ...defaultFactureData,
        date: new Date().toISOString().split('T')[0],
        dateEcheance: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        lignes: [],
      });

    } catch (e: any) {
      console.error(e);
      toast.error(`Erreur lors de l'enregistrement : ${e.message ?? e}`);
    } finally {
      setEnregistrementCompta(false);
    }
  };

  const handleEnvoyer = () => {
    const client = getClientInfo();
    if (!client?.email) {
      toast.error("Veuillez sélectionner un client avec une adresse email");
      return;
    }
    const sujet = encodeURIComponent(`Facture N°${data.numeroInterne} - ${entrepriseEmettrice.nom}`);
    const corps = encodeURIComponent(`Bonjour,\n\nVeuillez trouver ci-joint la facture N°${data.numeroInterne}.\n\nMontant TTC : ${calculerTotalTTC().toFixed(2)} €\n\nCordialement,\n${entrepriseEmettrice.nom}`);
    window.location.href = `mailto:${client.email}?subject=${sujet}&body=${corps}`;
    toast.success("Ouverture du client email...");
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start">
        <div>
          <h2 className="text-2xl font-bold">Création de Facture</h2>
          <p className="text-muted-foreground">Format conforme à votre modèle de facturation</p>
          <Button asChild variant="link" className="h-auto p-0 mt-1">
            <RouterLink to="/?section=comptabilite&onglet=import-dossiers">Créer des factures en brouillon depuis un fichier Excel/CSV →</RouterLink>
          </Button>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleSaveDraft} variant="outline"><Save className="w-4 h-4 mr-2" />Brouillon</Button>
          <Button onClick={() => setConfirmComptaOpen(true)} variant="secondary"><BookCheck className="w-4 h-4 mr-2" />Enregistrer en comptabilité</Button>
          <AlertDialog open={confirmComptaOpen} onOpenChange={setConfirmComptaOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Valider la facture ?</AlertDialogTitle>
                <AlertDialogDescription>
                  Êtes-vous sûr de valider la facture{data.numeroInterne ? ` N°${data.numeroInterne}` : ""} d'un montant de{" "}
                  <strong>{calculerTotalTTC().toFixed(2)} € TTC</strong> ? Elle sera enregistrée en comptabilité.
                  {virementSource && (
                    <span className="mt-2 block" data-testid="confirmation-virement">
                      Elle sera associée au virement de <strong>{euroVirement(virementSource.montant)}</strong> reçu le {jourVirement(virementSource.datePaiement)}, avec la date de facturation du {jourVirement(data.date || "")}.
                      {ecartAvecEncaisse(virementSource, calculerTotalTTC()) !== 0 && (
                        <strong className="block text-destructive">
                          Attention : le total de la facture ({calculerTotalTTC().toFixed(2)} €) est différent du montant encaissé ({euroVirement(virementSource.montant)}).
                        </strong>
                      )}
                    </span>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annuler</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    setConfirmComptaOpen(false);
                    handleSaveToAccounting();
                  }}
                >
                  Confirmer
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button onClick={handleEnvoyer} variant="outline"><Send className="w-4 h-4 mr-2" />Envoyer</Button>
          <Button onClick={handlePrint} variant="outline"><Printer className="w-4 h-4 mr-2" />Imprimer</Button>
          <Button onClick={handleExport}><Download className="w-4 h-4 mr-2" />Télécharger PDF</Button>
        </div>
      </div>

      {virementSource && (
        <Card className="border-2 border-destructive bg-destructive/10" data-testid="facture-depuis-virement">
          <CardContent className="space-y-2 py-4 text-sm">
            <p className="text-lg font-bold text-destructive">FACTURE À FAIRE — virement reçu sans facture</p>
            <ul className="space-y-1">
              <li><strong>Montant encaissé :</strong> {euroVirement(virementSource.montant)} — à reporter sur la prestation (total actuel : {calculerTotalTTC().toFixed(2)} €)</li>
              <li><strong>Date de paiement :</strong> {jourVirement(virementSource.datePaiement)} ({virementSource.banque}) — déjà reportée dans « Acquittement »</li>
              <li><strong>Référence :</strong> {virementSource.reference || "aucune"} — <span className="break-words">{virementSource.libelle}</span></li>
              <li><strong>Apprenant :</strong> {virementSource.apprenantNom ? `${virementSource.apprenantNom} (nommé par le virement, modifiable)` : "non identifié par le virement — à choisir ci-dessous"}</li>
            </ul>
            <p>
              À compléter par vous : l'apprenant ou le client, la prestation, son prix et sa TVA — rien n'est déduit du virement. La date de facturation est celle d'aujourd'hui et ne peut pas être antérieure.
              L'association au virement se fait à « Enregistrer en comptabilité » ; un brouillon n'est pas associé.
            </p>
            <Button variant="outline" size="sm" onClick={() => setVirementSource(null)}>Ne plus associer cette facture au virement</Button>
          </CardContent>
        </Card>
      )}

      {/* Confirmation visuelle : facture validée */}
      {factureValidee && (
        <Card className="border-4 border-green-600 bg-green-50 dark:bg-green-950/30">
          <CardContent className="py-6 text-center relative">
            <button
              onClick={() => setFactureValidee(null)}
              className="absolute right-3 top-3 text-sm text-muted-foreground hover:text-foreground"
              aria-label="Fermer"
            >
              ✕
            </button>
            <p className="text-3xl sm:text-4xl font-extrabold tracking-wide text-green-700 dark:text-green-400">
              ✅ FACTURE VALIDÉE
            </p>
            <p className="mt-2 text-4xl sm:text-5xl font-black text-green-800 dark:text-green-300">
              N° {factureValidee}
            </p>
            <p className="mt-2 text-sm text-green-700/80 dark:text-green-400/80">
              Enregistrée en comptabilité — vous pouvez saisir une nouvelle facture.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Récapitulatif de l'apprenant sélectionné — visible en haut */}
      {selectedApprenant && (
        <Card className="border-2 border-blue-500/30 bg-blue-500/5">
          <CardContent className="py-4">
            <div className="flex items-start gap-3">
              <Avatar className="w-12 h-12 shrink-0">
                <AvatarImage src={selectedApprenant.avatar} />
                <AvatarFallback>{selectedApprenant.name.split(" ").map(n => n[0]).join("")}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">
                  Apprenant sélectionné
                </div>
                <div className="font-semibold text-base truncate">{selectedApprenant.name}</div>
                <div className="text-sm text-muted-foreground">
                  {[selectedApprenant.email, selectedApprenant.phone, selectedApprenant.address].filter(Boolean).join(" · ")}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {FORMATION_LABELS[selectedApprenant.formationChoisie] || selectedApprenant.formationChoisie}
                  {selectedApprenant.typeApprenant && ` · ${selectedApprenant.typeApprenant}`}
                </div>
                {(selectedApprenant.dateDebutFormation || selectedApprenant.dateFinFormation) && (
                  <div className="text-xs text-muted-foreground mt-1">
                    {selectedApprenant.dateDebutFormation && `Du ${selectedApprenant.dateDebutFormation}`}
                    {selectedApprenant.dateFinFormation && ` au ${selectedApprenant.dateFinFormation}`}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Récapitulatif du financeur — visible en permanence pendant la création */}

      {(() => {
        const client = getClientInfo();
        return (
          <Card className={`border-2 ${client ? "border-primary/40 bg-primary/5" : "border-dashed border-destructive/40 bg-destructive/5"}`}>
            <CardContent className="py-4">
              <div className="flex items-start gap-3">
                {data.typeFinanceur === "professionnel"
                  ? <Building2 className="w-5 h-5 mt-0.5 text-primary shrink-0" />
                  : <User className="w-5 h-5 mt-0.5 text-primary shrink-0" />}
                <div className="min-w-0 flex-1">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">
                    Financeur (facture adressée à)
                  </div>
                  {client ? (
                    <>
                      <div className="font-semibold text-base truncate">{client.nom}</div>
                      <div className="text-sm text-muted-foreground">
                        {[client.adresse, client.email, client.telephone].filter(Boolean).join(" · ")}
                      </div>
                      {!client.adresse && <p className="text-sm text-destructive">Adresse du destinataire non renseignée</p>}
                      {(client.siret || client.tvaIntra || client.contactNom) && (
                        <div className="text-xs text-muted-foreground mt-1">
                          {[client.siret && `SIRET : ${client.siret}`, client.tvaIntra && `TVA : ${client.tvaIntra}`, client.contactNom && `Contact : ${client.contactNom}`].filter(Boolean).join(" · ")}
                        </div>
                      )}
                      {client.stagiaire && (
                        <div className="text-xs mt-1">
                          <span className="text-muted-foreground">Stagiaire : </span>
                          <span className="font-medium">{client.stagiaire}</span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-sm font-medium text-destructive">
                      Aucun financeur sélectionné — choisissez un apprenant ou une organisation.
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })()}


      {/* Type de financeur (déplacé en haut) */}
      <Card>
        <CardHeader><CardTitle>Type de financeur</CardTitle></CardHeader>
        <CardContent>
          <RadioGroup value={data.typeFinanceur} onValueChange={(v) => updateField('typeFinanceur', v as "particulier" | "professionnel")} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className={`flex items-center space-x-3 p-4 rounded-lg border-2 cursor-pointer transition-all ${data.typeFinanceur === "particulier" ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"}`} onClick={() => updateField('typeFinanceur', "particulier")}>
              <RadioGroupItem value="particulier" id="particulier-top" />
              <Label htmlFor="particulier-top" className="flex items-center gap-3 cursor-pointer flex-1">
                <User className="w-5 h-5 text-muted-foreground" />
                <div><div className="font-medium">Particulier</div><div className="text-sm text-muted-foreground">Personne physique finançant à titre personnel</div></div>
              </Label>
            </div>
            <div className={`flex items-center space-x-3 p-4 rounded-lg border-2 cursor-pointer transition-all ${data.typeFinanceur === "professionnel" ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"}`} onClick={() => updateField('typeFinanceur', "professionnel")}>
              <RadioGroupItem value="professionnel" id="professionnel-top" />
              <Label htmlFor="professionnel-top" className="flex items-center gap-3 cursor-pointer flex-1">
                <Building2 className="w-5 h-5 text-muted-foreground" />
                <div><div className="font-medium">Professionnel</div><div className="text-sm text-muted-foreground">Micro entreprise, Société, OPCO, organisme financeur</div></div>
              </Label>
            </div>
          </RadioGroup>
        </CardContent>
      </Card>

      <Tabs value={activeMainTab} onValueChange={(v) => setActiveMainTab(v as "financeur" | "prestations")} className="space-y-4">
        <TabsList className="grid grid-cols-2 gap-2 h-auto">
          <TabsTrigger value="financeur" className="flex items-center gap-2"><Users className="w-4 h-4" />Financeur (Client)</TabsTrigger>
          <TabsTrigger value="prestations" className="flex items-center gap-2"><GraduationCap className="w-4 h-4" />Prestations / Formations</TabsTrigger>
        </TabsList>

        {/* Onglet Financeur */}
        <TabsContent value="financeur" className="space-y-4">
          {data.typeFinanceur === "particulier" ? (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><User className="w-5 h-5" />Sélectionner un apprenant</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Rechercher un apprenant..." className="pl-10" value={searchApprenant} onChange={(e) => setSearchApprenant(e.target.value)} />
                </div>
                <div className="text-xs text-muted-foreground">
                  {apprenantsMatches.length > 50
                    ? `${apprenantsMatches.length} apprenants trouvés — 50 affichés, affinez la recherche`
                    : `${apprenantsMatches.length} apprenant(s)`}
                </div>
                <ScrollArea className="h-[300px] rounded-md border">
                  <div className="p-2 space-y-2">
                    {filteredApprenants.map((apprenant) => (
                      <div key={apprenant.id} onClick={() => updateField('selectedApprenantId', apprenant.id)} className={`p-4 rounded-lg border cursor-pointer transition-all ${data.selectedApprenantId === apprenant.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/50"}`}>
                        <div className="flex items-center gap-4">
                          <Avatar className="w-12 h-12"><AvatarImage src={apprenant.avatar} /><AvatarFallback>{apprenant.name.split(" ").map(n => n[0]).join("")}</AvatarFallback></Avatar>
                          <div className="flex-1">
                            <div className="flex items-center justify-between"><h4 className="font-semibold">{apprenant.name}</h4>{data.selectedApprenantId === apprenant.id && <Check className="w-5 h-5 text-primary" />}</div>
                            <div className="text-sm text-muted-foreground space-y-1 mt-1">
                              <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" />{apprenant.email}</div>
                              <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" />{apprenant.phone}</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
                {selectedApprenant && (
                  <div className="p-4 bg-primary/5 rounded-lg border border-primary/20">
                    <h4 className="font-medium text-sm text-muted-foreground mb-2">Client sélectionné :</h4>
                    <div className="flex items-center gap-3">
                      <Avatar><AvatarImage src={selectedApprenant.avatar} /><AvatarFallback>{selectedApprenant.name.split(" ").map(n => n[0]).join("")}</AvatarFallback></Avatar>
                      <div><p className="font-semibold">{selectedApprenant.name}</p><p className="text-sm text-muted-foreground">{selectedApprenant.email}</p></div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Building2 className="w-5 h-5" />Sélectionner une organisation</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Rechercher une organisation..." className="pl-10" value={searchOrganisation} onChange={(e) => setSearchOrganisation(e.target.value)} />
                </div>
                <ScrollArea className="h-[400px] rounded-md border">
                  <div className="p-2 space-y-2">
                    {filteredOrganisations.map((org) => (
                      <div key={org.id} onClick={() => updateField('selectedOrganisationId', org.id)} className={`p-4 rounded-lg border cursor-pointer transition-all ${data.selectedOrganisationId === org.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/50"}`}>
                        <div className="flex items-start gap-4">
                          <Avatar className="h-12 w-12 bg-primary/10"><AvatarFallback className="bg-primary/10 text-primary font-semibold">{org.name.split(' ').map(n => n[0]).join('').slice(0, 2)}</AvatarFallback></Avatar>
                          <div className="flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2"><h4 className="font-semibold">{org.name}</h4>{getTypeBadge(org.type)}</div>
                              {data.selectedOrganisationId === org.id && <Check className="w-5 h-5 text-primary flex-shrink-0" />}
                            </div>
                            <p className="text-sm text-muted-foreground mt-1">Contact : {org.contact}</p>
                            <div className="text-sm text-muted-foreground space-y-1 mt-2">
                              <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" />{org.email}</div>
                              <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" />{org.phone}</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
                {selectedOrganisation && (
                  <div className="p-4 bg-primary/5 rounded-lg border border-primary/20">
                    <h4 className="font-medium text-sm text-muted-foreground mb-2">Organisation sélectionnée :</h4>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10 bg-primary/10"><AvatarFallback className="bg-primary/10 text-primary font-semibold">{selectedOrganisation.name.split(' ').map(n => n[0]).join('').slice(0, 2)}</AvatarFallback></Avatar>
                      <div>
                        <div className="flex items-center gap-2"><p className="font-semibold">{selectedOrganisation.name}</p>{getTypeBadge(selectedOrganisation.type)}</div>
                        <p className="text-sm text-muted-foreground">{selectedOrganisation.email}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Sélection de l'apprenant rattaché à la facture (financée par l'organisation) */}
                <div className="pt-4 border-t space-y-3">
                  <h4 className="font-medium text-sm flex items-center gap-2"><User className="w-4 h-4" />Apprenant concerné (pré-remplit la formation)</h4>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input placeholder="Rechercher un apprenant..." className="pl-10" value={searchApprenant} onChange={(e) => setSearchApprenant(e.target.value)} />
                  </div>
                  <ScrollArea className="h-[260px] rounded-md border">
                    <div className="p-2 space-y-2">
                      {filteredApprenants.map((apprenant) => (
                        <div key={apprenant.id} onClick={() => updateField('selectedApprenantId', apprenant.id)} className={`p-3 rounded-lg border cursor-pointer transition-all ${data.selectedApprenantId === apprenant.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/50"}`}>
                          <div className="flex items-center gap-3">
                            <Avatar className="w-10 h-10"><AvatarImage src={apprenant.avatar} /><AvatarFallback>{apprenant.name.split(" ").map(n => n[0]).join("")}</AvatarFallback></Avatar>
                            <div className="flex-1">
                              <div className="flex items-center justify-between"><h5 className="font-semibold text-sm">{apprenant.name}</h5>{data.selectedApprenantId === apprenant.id && <Check className="w-4 h-4 text-primary" />}</div>
                              <p className="text-xs text-muted-foreground">{apprenant.email}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                  {selectedApprenant && (
                    <div className="p-3 bg-primary/5 rounded-lg border border-primary/20 text-sm">
                      <span className="text-muted-foreground">Apprenant sélectionné : </span>
                      <span className="font-semibold">{selectedApprenant.name}</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Onglet Prestations */}
        <TabsContent value="prestations" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2"><Package className="w-5 h-5" />Désignation</span>
                <Dialog open={isAddLineDialogOpen} onOpenChange={setIsAddLineDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm"><Plus className="w-4 h-4 mr-2" />Ajouter une ligne</Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-4xl max-h-[90vh]">
                    <DialogHeader>
                      <DialogTitle>Ajouter une prestation</DialogTitle>
                    </DialogHeader>
                    <Tabs value={addLineType} onValueChange={(v) => setAddLineType(v as "session" | "produit")} className="mt-4">
                      <TabsList className="grid grid-cols-2 w-full">
                        <TabsTrigger value="session" className="flex items-center gap-2">
                          <GraduationCap className="w-4 h-4" />
                          Sessions de formation
                        </TabsTrigger>
                        <TabsTrigger value="produit" className="flex items-center gap-2">
                          <ShoppingCart className="w-4 h-4" />
                          Produits / Services
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="session" className="mt-4 space-y-4">
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input placeholder="Rechercher une session..." className="pl-10" value={searchSession} onChange={(e) => setSearchSession(e.target.value)} />
                        </div>
                        <ScrollArea className="h-[400px]">
                          <div className="space-y-3">
                            {filteredSessions.map((session) => (
                              <div key={session.id} onClick={() => ajouterLigneSession(session)} className="p-4 rounded-lg border cursor-pointer transition-all hover:border-primary hover:bg-primary/5">
                                <div className="flex items-start justify-between">
                                  <div className="space-y-2 flex-1">
                                    <div className="flex items-center gap-3">
                                      <h4 className="font-semibold">{session.title}</h4>
                                      {getStatusBadge(session.status)}
                                    </div>
                                    <p className="text-sm text-muted-foreground">{session.formation}</p>
                                    <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                                      <div className="flex items-center gap-1.5"><Calendar className="w-4 h-4" /><span>{formatDate(session.dateDebut)} - {formatDate(session.dateFin)}</span></div>
                                      <div className="flex items-center gap-1.5"><Clock className="w-4 h-4" /><span>{session.horaire}</span></div>
                                      <div className="flex items-center gap-1.5"><MapPin className="w-4 h-4" /><span>{session.lieu}</span></div>
                                      <div className="flex items-center gap-1.5"><Users className="w-4 h-4" /><span>{session.participants}/{session.maxParticipants}</span></div>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-lg font-bold text-primary">{session.prix.toFixed(2)} €</p>
                                    <p className="text-xs text-muted-foreground">HT</p>
                                  </div>
                                </div>
                              </div>
                            ))}
                            {filteredSessions.length === 0 && (
                              <div className="text-center py-8 text-muted-foreground">
                                <GraduationCap className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                <p>Aucune session trouvée</p>
                              </div>
                            )}
                          </div>
                        </ScrollArea>
                      </TabsContent>

                      <TabsContent value="produit" className="mt-4 space-y-4">
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input placeholder="Rechercher un produit..." className="pl-10" value={searchProduit} onChange={(e) => setSearchProduit(e.target.value)} />
                        </div>
                        <ScrollArea className="h-[400px]">
                          <div className="space-y-2">
                            {filteredProduits.map((produit) => (
                              <div key={produit.id} onClick={() => ajouterLigneProduit(produit)} className="p-4 rounded-lg border cursor-pointer transition-all hover:border-primary hover:bg-primary/5 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                                    <ShoppingCart className="w-5 h-5 text-primary" />
                                  </div>
                                  <span className="font-medium">{produit.nom}</span>
                                </div>
                                <span className="text-lg font-bold text-primary">{produit.prix.toFixed(2)} €</span>
                              </div>
                            ))}
                            {filteredProduits.length === 0 && (
                              <div className="text-center py-8 text-muted-foreground">
                                <ShoppingCart className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                <p>Aucun produit trouvé</p>
                              </div>
                            )}
                          </div>
                        </ScrollArea>
                      </TabsContent>
                    </Tabs>
                  </DialogContent>
                </Dialog>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.lignes.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Aucune ligne ajoutée</p>
                  <p className="text-sm">Cliquez sur "Ajouter une ligne" pour sélectionner une session ou un produit</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="hidden md:grid grid-cols-16 gap-2 text-sm font-medium text-muted-foreground border-b pb-2">
                    <div className="col-span-2">Stagiaire</div>
                    <div className="col-span-3">Désignation</div>
                    <div className="col-span-2">TVA</div>
                    <div className="col-span-2">P.U. HT</div>
                    <div className="col-span-1">Qté</div>
                    <div className="col-span-1">Rem %</div>
                    <div className="col-span-2">Total HT</div>
                    <div className="col-span-2">Total TTC</div>
                    <div className="col-span-1"></div>
                  </div>

                  {data.lignes.map((ligne) => (
                    <div key={ligne.id} className="p-4 border rounded-lg space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-16 gap-2 items-end">
                        <div className="md:col-span-2 space-y-1">
                          <Label className="md:hidden">Stagiaire</Label>
                          <Input value={ligne.stagiaire} onChange={(e) => updateLigne(ligne.id, 'stagiaire', e.target.value)} placeholder="Nom Prénom" />
                        </div>
                        <div className="md:col-span-3 space-y-1">
                          <Label className="md:hidden">Désignation</Label>
                          <div className="flex items-center gap-2">
                            {ligne.type === "session" ? <GraduationCap className="w-4 h-4 text-primary flex-shrink-0" /> : <ShoppingCart className="w-4 h-4 text-primary flex-shrink-0" />}
                            <Input list={`designations-${ligne.id}`} value={ligne.designation} onChange={(e) => updateLigne(ligne.id, 'designation', e.target.value)} />
                            <datalist id={`designations-${ligne.id}`}>
                              <option value="Frais d'examen CMA" />
                              <option value="Location de voiture" />
                              <option value="Formation pratique VTC" />
                              <option value="Formation pratique TAXI" />
                            </datalist>

                          </div>
                        </div>
                        <div className="md:col-span-2 space-y-1">
                          <Label className="md:hidden">TVA</Label>
                          <Select value={ligne.tvaType} onValueChange={(v) => updateLigne(ligne.id, 'tvaType', v as LigneFacture['tvaType'])}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="EXO">EXO</SelectItem>
                              <SelectItem value="5.5">5,5%</SelectItem>
                              <SelectItem value="10">10%</SelectItem>
                              <SelectItem value="20">20%</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="md:col-span-2 space-y-1">
                          <Label className="md:hidden">P.U. HT</Label>
                          <Input type="number" min="0" step="0.01" value={ligne.prixUnitaire} onChange={(e) => updateLigne(ligne.id, 'prixUnitaire', parseFloat(e.target.value) || 0)} />
                        </div>
                        <div className="md:col-span-1 space-y-1">
                          <Label className="md:hidden">Qté</Label>
                          <Input type="number" min="0.01" step="0.01" value={ligne.quantite} onChange={(e) => updateLigne(ligne.id, 'quantite', parseFloat(e.target.value) || 1)} />
                        </div>
                        <div className="md:col-span-1 space-y-1">
                          <Label className="md:hidden">Remise %</Label>
                          <Input type="number" min="0" max="100" value={ligne.remise || ""} onChange={(e) => updateLigne(ligne.id, 'remise', parseFloat(e.target.value) || 0)} placeholder="" />
                        </div>
                        <div className="md:col-span-2">
                          <Label className="md:hidden">Total HT</Label>
                          <div className="h-10 px-3 py-2 bg-muted rounded-md flex items-center font-medium justify-end">{calculerLigneHT(ligne).toFixed(2)} €</div>
                        </div>
                        <div className="md:col-span-2">
                          <Label className="md:hidden">Total TTC</Label>
                          <div className="h-10 px-3 py-2 bg-primary/10 text-primary rounded-md flex items-center font-semibold justify-end">{(calculerLigneHT(ligne) * (1 + getTvaRate(ligne.tvaType) / 100)).toFixed(2)} €</div>
                        </div>
                        <div className="md:col-span-1 flex justify-end">
                          <Button size="sm" variant="ghost" onClick={() => supprimerLigne(ligne.id)} className="text-destructive hover:text-destructive"><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </div>

                      {ligne.type === "session" && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t">
                          <div className="space-y-2">
                            <Label>Date début</Label>
                            <Input type="date" value={ligne.dateDebut} onChange={(e) => updateLigne(ligne.id, 'dateDebut', e.target.value)} />
                          </div>
                          <div className="space-y-2">
                            <Label>Date fin</Label>
                            <Input type="date" value={ligne.dateFin} onChange={(e) => updateLigne(ligne.id, 'dateFin', e.target.value)} />
                          </div>
                          <div className="space-y-2">
                            <Label>Lieu</Label>
                            <Input value={ligne.lieu} onChange={(e) => updateLigne(ligne.id, 'lieu', e.target.value)} />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {data.lignes.length > 0 && (
                <>
                  <Separator />
                  <div className="flex justify-end">
                    <div className="w-full md:w-1/3 space-y-2">
                      <div className="flex justify-between text-sm"><span>Total HT</span><span className="font-medium">{calculerTotalHT().toFixed(2)} €</span></div>
                      <div className="flex justify-between text-sm"><span>Total TVA</span><span className="font-medium">{calculerTotalTVA().toFixed(2)} €</span></div>
                      <Separator />
                      <div className="flex justify-between text-lg font-bold"><span>Total TTC</span><span className="text-primary">{calculerTotalTTC().toFixed(2)} €</span></div>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Coordonnées bancaires */}
          <Card>
            <CardHeader><CardTitle className="text-base">Règlement par virement, coordonnées bancaires</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div><span className="text-muted-foreground">Titulaire :</span><p className="font-medium">SERVICES PRO</p></div>
                <div><span className="text-muted-foreground">Banque :</span><p className="font-medium">{entrepriseEmettrice.banque}</p></div>
                <div className="col-span-2"><span className="text-muted-foreground">IBAN :</span><p className="font-medium font-mono">{entrepriseEmettrice.iban}</p></div>
                <div><span className="text-muted-foreground">BIC/SWIFT :</span><p className="font-medium font-mono">{entrepriseEmettrice.bic}</p></div>
                <div><span className="text-muted-foreground">Adresse banque :</span><p className="font-medium">{entrepriseEmettrice.adresseBanque}</p></div>
                <div className="col-span-2"><span className="text-muted-foreground">BIC Intermédiaire (hors EEA) :</span><p className="font-medium font-mono">{entrepriseEmettrice.bicIntermediaire}</p></div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Infos facture (déplacé sous les onglets) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileText className="w-5 h-5" />Informations de la facture</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="numero">N° Facture</Label>
              <Input id="numero" value={data.numero} onChange={(e) => updateField('numero', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="date">Date de facturation</Label>
              <Input id="date" type="date" value={data.date} onChange={(e) => updateField('date', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dateEcheance">Date d'échéance</Label>
              <Input id="dateEcheance" type="date" value={data.dateEcheance} onChange={(e) => updateField('dateEcheance', e.target.value)} />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={data.duplicata} onChange={(e) => updateField('duplicata', e.target.checked)} className="w-4 h-4" />
              <span className="text-sm">Duplicata</span>
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <div className="space-y-2">
              <Label htmlFor="refDossier">Réf dossier</Label>
              <Input id="refDossier" placeholder="Nom du stagiaire principal" value={data.refDossier} onChange={(e) => updateField('refDossier', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="refConvention">Réf Convention à rappeler</Label>
              <Input id="refConvention" placeholder="Convention num 2024..." value={data.refConvention} onChange={(e) => updateField('refConvention', e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Mentions France Travail (éditables) */}
      {(data.moyenPaiement === "france_travail" || (data.typeFinanceur === "professionnel" && selectedOrganisation && /france.?travail/i.test(selectedOrganisation.name || ""))) && (
        <Card className="border-blue-500 bg-blue-50/40">
          <CardHeader>
            <CardTitle className="text-base text-blue-900">Mentions France Travail</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ftStagiaireNom">Nom et prénom du stagiaire</Label>
              <Input
                id="ftStagiaireNom"
                placeholder={selectedApprenant?.name || "Nom Prénom"}
                value={data.ftStagiaireNom || ""}
                onChange={(e) => updateField('ftStagiaireNom', e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="ftDateDebut">Date de début de formation</Label>
                <Input
                  id="ftDateDebut"
                  type="date"
                  value={data.ftDateDebut || ""}
                  onChange={(e) => updateField('ftDateDebut', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ftDateFin">Date de fin de formation</Label>
                <Input
                  id="ftDateFin"
                  type="date"
                  value={data.ftDateFin || ""}
                  onChange={(e) => updateField('ftDateFin', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ftHeures">Nombre d'heures-stagiaire réalisées</Label>
                <Input
                  id="ftHeures"
                  type="number"
                  step="0.25"
                  min="0"
                  placeholder="Ex: 35"
                  value={data.ftHeures || ""}
                  onChange={(e) => updateField('ftHeures', e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="ftMontantHT">Montant total HT (€)</Label>
                <Input
                  id="ftMontantHT"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder={calculerTotalHT().toFixed(2)}
                  value={data.ftMontantHT || ""}
                  onChange={(e) => updateField('ftMontantHT', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ftMontantTTC">Montant total TTC (€)</Label>
                <Input
                  id="ftMontantTTC"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder={calculerTotalTTC().toFixed(2)}
                  value={data.ftMontantTTC || ""}
                  onChange={(e) => updateField('ftMontantTTC', e.target.value)}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Laissez vide pour utiliser automatiquement les valeurs des lignes de prestation.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Acquittement de la facture */}
      <Card className={data.acquittee ? "border-emerald-500 bg-emerald-50/50" : ""}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Check className="w-5 h-5 text-emerald-600" />
            Acquittement
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={data.acquittee}
              onChange={(e) => {
                const checked = e.target.checked;
                updateField('acquittee', checked);
                if (checked && !data.datePaiement) {
                  updateField('datePaiement', new Date().toISOString().split('T')[0]);
                }
              }}
              className="w-4 h-4"
            />
            <span className="text-sm font-medium">Marquer cette facture comme acquittée (payée)</span>
          </label>
          {data.acquittee && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="datePaiement">Date de paiement</Label>
                <Input
                  id="datePaiement"
                  type="date"
                  value={data.datePaiement}
                  onChange={(e) => updateField('datePaiement', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="moyenPaiement">Moyen de paiement</Label>
                <Select value={data.moyenPaiement} onValueChange={(v) => updateField('moyenPaiement', v)}>
                  <SelectTrigger id="moyenPaiement">
                    <SelectValue placeholder="Choisir..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="virement">Virement bancaire</SelectItem>
                    <SelectItem value="virement_especes">Virement + Espèces</SelectItem>
                    <SelectItem value="cheque">Chèque</SelectItem>
                    <SelectItem value="especes">Espèces</SelectItem>
                    <SelectItem value="cb">Carte bancaire</SelectItem>
                    <SelectItem value="cpf">CPF</SelectItem>
                    <SelectItem value="opco">OPCO</SelectItem>
                    <SelectItem value="france_travail">France Travail</SelectItem>
                    <SelectItem value="autre">Autre</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Aperçu de l'en-tête (déplacé en bas) */}
      <Card className="bg-gradient-to-r from-primary/10 to-transparent border-primary/20">
        <CardContent className="pt-6">
          <div className="flex justify-between items-start">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-3xl">🚌</span>
                <div>
                  <h3 className="text-2xl font-bold text-primary">{entrepriseEmettrice.nom}</h3>
                  <p className="text-muted-foreground italic">{entrepriseEmettrice.slogan}</p>
                </div>
              </div>
              <div className="mt-4 text-sm space-y-1">
                <p>{entrepriseEmettrice.adresse}</p>
                <p>{entrepriseEmettrice.codePostal} {entrepriseEmettrice.ville}</p>
                <p>SIRET : {entrepriseEmettrice.siret}</p>
              </div>
            </div>
            <div className="text-right">
              <h2 className="text-xl font-bold">FACTURE {data.duplicata && <span className="text-orange-500">DUPLICATA</span>} N°{data.numero}</h2>
              {data.acquittee && data.numero !== NUMERO_PLACEHOLDER && (
                <div className="mt-2 inline-block bg-emerald-600 text-white px-3 py-1 rounded font-bold text-sm">
                  ✓ ACQUITTÉE
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Notes et mentions légales */}
      <Card>
        <CardHeader><CardTitle>Notes et mentions légales</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Notes additionnelles</Label>
            <Textarea value={data.notes} onChange={(e) => updateField('notes', e.target.value)} placeholder="Notes particulières pour cette facture..." rows={3} />
          </div>
          <div className="bg-muted/50 p-4 rounded-lg text-sm space-y-2">
            <p>Centre de formation agrée par la préfecture n°{entrepriseEmettrice.prefectures}</p>
            <p className="font-medium">TVA non applicable - article 293 B du CGI</p>
            <p>« Membre d'un centre de gestion agréé, le règlement par chèque est accepté »</p>
            <p className="text-muted-foreground text-xs">En application de l'article 441-6 du Code de commerce, tout règlement effectué au delà du délai de paiement sera majoré d'un intérêt égal à 3 fois le taux d'intérêt légal.</p>
          </div>
          <Separator />
          <div className="text-center text-sm text-muted-foreground">
            <p>SASU FTRANSPORT - Capital de {entrepriseEmettrice.capital} € - SIRET : {entrepriseEmettrice.siret}</p>
            <p>NAF-APE : {entrepriseEmettrice.nafApe} - RCS/RM : {entrepriseEmettrice.rcs} - Num. TVA : {entrepriseEmettrice.tvaIntra}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
