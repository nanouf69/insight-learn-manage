import { datesVtcAVenir, datesTaxiAVenir, sessionsAVenir, SESSIONS_VTC, SESSIONS_TAXI } from "@/lib/sessionsCatalogue";
import { datesFCRetenues, inscrireDansSessionFC, messageInscriptionFC } from "@/lib/inscriptionSessionFC";
import { autoAssignToSession } from "@/hooks/useAutoAssignSession";
import { dateIso } from "@/lib/rattachementSession";
import { maintenantParisAnomalies } from "@/lib/anomaliesInscription";
import { DEFAULT_MODULES_BY_TYPE as CANONICAL_DEFAULT_MODULES_BY_TYPE } from "@/components/cours-en-ligne/modules-config";
import { useState, useEffect, useRef } from "react";
import { filterFutureExamDates, filterFutureDateStrings } from "@/lib/filterPastDates";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Loader2, CalendarIcon, User, UserCheck, PlusCircle, X, Monitor, CheckCircle2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { MODULES_DATA } from "@/components/cours-en-ligne/formations-data";
import { FORMATION_MODULES, ALL_MODULES, MANAGED_MODULE_IDS as MANAGED_IDS_CONFIG } from "@/components/cours-en-ligne/modules-config";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { changerEmailApprenant, compteRenduChangement } from "@/lib/changementEmailApprenant";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { parseDateRange } from "@/lib/parseDateRange";
import { getProchaineDateExamenTheorique } from "@/lib/examDatesConfig";
import { dateExamenDossierBienvenue } from "@/lib/dossierBienvenueDepot";
import { champDateExamenTheorique, proposeExamenTheorique } from './datesExamenFormation';

// Bloc "Virements reçus correspondants" réutilisable
function VirementsMatchBlock({
  nom,
  prenom,
  onApply,
}: {
  nom?: string;
  prenom?: string;
  onApply: (tx: { montant: number; date: string }) => void;
}) {
  const [matches, setMatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const n = (nom || "").trim();
    const p = (prenom || "").trim();
    if (!n && !p) { setMatches([]); return; }
    setLoading(true);
    (async () => {
      try {
        const or: string[] = [];
        if (n) or.push(`libelle.ilike.%${n}%`);
        if (p) or.push(`libelle.ilike.%${p}%`);
        const { data } = await supabase
          .from("transactions_bancaires")
          .select("id,date_operation,libelle,montant")
          .gt("montant", 0)
          .or(or.join(","))
          .order("date_operation", { ascending: false })
          .limit(10);
        setMatches((data as any[]) || []);
      } finally {
        setLoading(false);
      }
    })();
  }, [nom, prenom]);

  if (!loading && matches.length === 0) return null;

  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-2">
      <Label className="text-xs">Virements reçus correspondants</Label>
      {loading && <p className="text-xs text-muted-foreground">Recherche…</p>}
      {!loading && matches.map((tx) => (
        <button
          key={tx.id}
          type="button"
          onClick={() => onApply({ montant: Number(tx.montant) || 0, date: tx.date_operation || "" })}
          className="w-full text-left text-xs px-2 py-1.5 rounded border bg-background hover:bg-accent transition"
        >
          <div className="flex justify-between gap-2">
            <span className="font-medium text-green-700">{Number(tx.montant).toFixed(2)} €</span>
            <span className="text-muted-foreground">{tx.date_operation}</span>
          </div>
          <div className="text-muted-foreground truncate">{tx.libelle}</div>
        </button>
      ))}
    </div>
  );
}


// Mapping type d'apprenant → modules par défaut
export const DEFAULT_MODULES_BY_TYPE: Record<string, number[]> = CANONICAL_DEFAULT_MODULES_BY_TYPE;

const MANAGED_MODULE_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 40, 41, 50, 51, 52, 53, 60, 61, 62, 63, 64, 83, 84]);

const normalizeTypeApprenant = (rawType: string | null | undefined): string => {
  if (!rawType) return "";

  const normalized = rawType.trim().toLowerCase();
  if (!normalized) return "";

  if (DEFAULT_MODULES_BY_TYPE[normalized]) return normalized;

  const dashed = normalized.replace(/\s+/g, "-");
  if (DEFAULT_MODULES_BY_TYPE[dashed]) return dashed;

  const aliases: Record<string, string> = {
    "vtc e": "vtc-e",
    "vtc e presentiel": "vtc-e-presentiel",
    "taxi e": "taxi-e",
    "taxi e presentiel": "taxi-e-presentiel",
    "ta e": "ta-e",
    "ta e presentiel": "ta-e-presentiel",
    "va e": "va-e",
    "va e presentiel": "va-e-presentiel",
  };

  return aliases[normalized] || aliases[dashed] || normalized;
};

interface Apprenant {
  id: string;
  nom: string;
  prenom: string;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  code_postal: string | null;
  ville: string | null;
  civilite: string | null;
  statut: string | null;
  mode_financement: string | null;
  date_naissance: string | null;
  numero_dossier_cma: string | null;
  organisme_financeur: string | null;
  type_apprenant: string | null;
  formation_choisie?: string | null;
  montant_ttc?: number | null;
  date_formation_catalogue?: string | null;
  date_debut_formation?: string | null;
  date_fin_formation?: string | null;
  creneau_horaire?: string | null;
  date_examen_theorique?: string | null;
  montant_paye?: number | null;
  moyen_paiement?: string | null;
  notes?: string | null;
  date_paiement?: string | null;
  inscrit_france_travail?: boolean | null;
  date_examen_pratique?: string | null;
  documents_complets?: boolean | null;
  abandonnee?: boolean | null;
  date_abandon?: string | null;
}

interface ApprenantEditFormProps {
  apprenant: Apprenant;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// Liste des dates par type de formation (présentiel uniquement)
const datesFormations = {
  vtc: {
    label: "Formation VTC",
    dates: [...new Set([...[
      "Du 12 au 25 janvier 2026",
      "Du 16 au 30 mars 2026",
      "Du 11 au 24 mai 2026",
      "Du 6 au 19 juillet 2026",
      "Du 14 au 27 septembre 2026",
      "Du 2 au 15 novembre 2026"
    ], ...SESSIONS_VTC.map((x) => x.label)])]
  },
  taxi: {
    label: "Formation TAXI",
    dates: [...new Set([...[
      "Du 5 au 26 janvier 2026",
      "Du 9 au 30 mars 2026",
      "Du 4 au 25 mai 2026",
      "Du 29 juin au 20 juillet 2026",
      "Du 7 au 28 septembre 2026",
      "Du 26 octobre au 16 novembre 2026"
    ], ...SESSIONS_TAXI.map((x) => x.label)])]
  },
  ta: {
    label: "Formation TAXI pour chauffeur VTC (TA)",
    dates: [...new Set([...[
      "Du 5 au 26 janvier 2026",
      "Du 9 au 30 mars 2026",
      "Du 4 au 25 mai 2026",
      "Du 29 juin au 20 juillet 2026",
      "Du 7 au 28 septembre 2026",
      "Du 26 octobre au 16 novembre 2026"
    ], ...SESSIONS_TAXI.map((x) => x.label)])]
  }
};

// Dates centralisées — on affiche TOUTES les dates (y compris passées) pour le dossier apprenant
import { ALL_DATES_EXAMEN_THEORIQUE, ALL_DATES_EXAMEN_PRATIQUE } from '@/lib/examDatesConfig';
const datesExamenTheorique = ALL_DATES_EXAMEN_THEORIQUE;
const datesExamenPratique = ALL_DATES_EXAMEN_PRATIQUE;

// Dates de formation continue 2026
const datesFormationContinue = filterFutureDateStrings([
  "26 et 27 mai 2026",
  "23 et 24 juin 2026",
  "21 et 22 juillet 2026",
  "29 et 30 septembre 2026",
  "28 et 29 octobre 2026",
  "17 et 18 novembre 2026",
  "23 et 24 décembre 2026",
]);

const prixFormations: Record<string, string> = {
  "vtc": "1099",
  "vtc-exam": "1499",
  "taxi": "1299",
  "taxi-exam": "1799",
  "passerelle-taxi": "999",
  "vtc-elearning-1099": "1099",
  "vtc-elearning": "1499",
  "taxi-elearning": "1299",
  "passerelle-taxi-elearning": "999",
  "passerelle-vtc-elearning": "499",
  "vtc-e-presentiel": "1499",
  "taxi-e-presentiel": "1799",
  "ta-e-presentiel": "999",
  "continue-vtc": "200",
  "continue-taxi": "299",
  "demande-carte-vtc-equivalence": "100"
};

export function ApprenantEditForm({ apprenant, open, onOpenChange }: ApprenantEditFormProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [typeApprenant, setTypeApprenant] = useState<"prospect" | "client">("prospect");
  const [dateDebutFormation, setDateDebutFormation] = useState<Date | undefined>();
  const [dateFinFormation, setDateFinFormation] = useState<Date | undefined>();
  const [datePaiement, setDatePaiement] = useState<Date | undefined>();
  const [selectedDateOption, setSelectedDateOption] = useState("");
  const submitInProgressRef = useRef(false);
  const [inscritFranceTravail, setInscritFranceTravail] = useState(false);
  const [dateExamenPratique, setDateExamenPratique] = useState("");
  const [sessionsDisponibles, setSessionsDisponibles] = useState<{id: string, nom: string, date_debut: string, date_fin: string}[]>([]);
  const [documentsComplets, setDocumentsComplets] = useState(false);
  const [secondFormation, setSecondFormation] = useState("");
  const [secondTypeApprenant, setSecondTypeApprenant] = useState("");
  const [dateDebutCours, setDateDebutCours] = useState<Date | undefined>();
  const [dateFinCours, setDateFinCours] = useState<Date | undefined>();
  const [modulesAutorises, setModulesAutorises] = useState<number[]>([]);
  const [hasTouchedModules, setHasTouchedModules] = useState(false);
  
  const [formData, setFormData] = useState({
    civilite: "",
    prenom: "",
    nom: "",
    email: "",
    telephone: "",
    adresse: "",
    code_postal: "",
    ville: "",
    statut: "particulier",
    mode_financement: "cpf",
    organisme_financeur: "cpf-cdc",
    date_naissance: "",
    numero_dossier_cma: "",
    type_apprenant: "",
    selected_formation: "",
    creneau_horaire: "",
    montant_ttc: "1299",
    date_examen_theorique: getProchaineDateExamenTheorique()?.date ?? "",
    montant_paye: "0",
    moyen_paiement: "",
    notes: "",
    societe_nom: "",
    societe_siret: "",
    societe_tva_intra: "",
    societe_adresse: "",
    societe_code_postal: "",
    societe_ville: "",
    facture_contact_nom: "",
    facture_contact_email: "",
    facture_contact_telephone: "",
    heures_elearning: "",
    heures_presentiel: "",
    heures_pratique: "",
    heures_totales: "",
  });
  const [abandonnee, setAbandonnee] = useState(false);
  const [dateAbandon, setDateAbandon] = useState("");
  const queryClient = useQueryClient();

  useEffect(() => {
    if (apprenant) {
      const isClient = apprenant.statut === "inscrit" || apprenant.statut === "entreprise";
      setTypeApprenant(isClient ? "client" : "prospect");
      
      setFormData({
        civilite: apprenant.civilite || "",
        prenom: apprenant.prenom,
        nom: apprenant.nom,
        email: apprenant.email || "",
        telephone: apprenant.telephone || "",
        adresse: apprenant.adresse || "",
        code_postal: apprenant.code_postal || "",
        ville: apprenant.ville || "",
        statut: apprenant.statut || "particulier",
        mode_financement: apprenant.mode_financement || "cpf",
        organisme_financeur: apprenant.organisme_financeur || "cpf-cdc",
        date_naissance: apprenant.date_naissance || "",
        numero_dossier_cma: apprenant.numero_dossier_cma || "",
        type_apprenant: normalizeTypeApprenant(apprenant.type_apprenant),
        selected_formation: apprenant.formation_choisie || "",
        creneau_horaire: apprenant.creneau_horaire || "",
        montant_ttc: apprenant.montant_ttc?.toString() || "1299",
        date_examen_theorique: apprenant.date_examen_theorique || (proposeExamenTheorique(apprenant.formation_choisie) ? getProchaineDateExamenTheorique()?.date : "") || "",
        montant_paye: apprenant.montant_paye?.toString() || "0",
        moyen_paiement: apprenant.moyen_paiement || "",
        notes: apprenant.notes || "",
        societe_nom: (apprenant as any).societe_nom || "",
        societe_siret: (apprenant as any).societe_siret || "",
        societe_tva_intra: (apprenant as any).societe_tva_intra || "",
        societe_adresse: (apprenant as any).societe_adresse || "",
        societe_code_postal: (apprenant as any).societe_code_postal || "",
        societe_ville: (apprenant as any).societe_ville || "",
        facture_contact_nom: (apprenant as any).facture_contact_nom || "",
        facture_contact_email: (apprenant as any).facture_contact_email || "",
        facture_contact_telephone: (apprenant as any).facture_contact_telephone || "",
        heures_elearning: (apprenant as any).heures_elearning?.toString() || "",
        heures_presentiel: (apprenant as any).heures_presentiel?.toString() || "",
        heures_pratique: (apprenant as any).heures_pratique?.toString() || "",
        heures_totales: (apprenant as any).heures_totales?.toString() || "",
      });
      
      // Date d'examen vide : la réponse du dossier de bienvenue est toujours prioritaire ;
      // on ne propose la date la plus proche que si cette réponse est absente.
      if (!apprenant.date_examen_theorique && apprenant.id && proposeExamenTheorique(apprenant.formation_choisie)) {
        (async () => {
          try {
            const { data: docs } = await supabase
              .from("apprenant_documents_completes" as any)
              .select("type_document, donnees")
              .eq("apprenant_id", apprenant.id)
              .eq("type_document", "dossier-bienvenue")
              .limit(1);
            const reponse = dateExamenDossierBienvenue((docs as any[]) || []);
            if (reponse) {
              setFormData((prev) =>
                prev.date_examen_theorique && prev.date_examen_theorique !== getProchaineDateExamenTheorique()?.date
                  ? prev
                  : { ...prev, date_examen_theorique: reponse },
              );
            }
          } catch (e) {
            console.error("Lecture dossier de bienvenue (date examen):", e);
          }
        })();
      }

      // Restaurer la date de formation du catalogue si elle existe
      if (apprenant.date_formation_catalogue) {
        setSelectedDateOption(apprenant.date_formation_catalogue);
      }
      
      // Restaurer les dates manuelles si elles existent
      if (apprenant.date_debut_formation) {
        setDateDebutFormation(new Date(apprenant.date_debut_formation));
      }
      if (apprenant.date_fin_formation) {
        setDateFinFormation(new Date(apprenant.date_fin_formation));
      }
      if (apprenant.date_paiement) {
        setDatePaiement(new Date(apprenant.date_paiement));
      }
      setInscritFranceTravail(apprenant.inscrit_france_travail ?? false);
      setDateExamenPratique(apprenant.date_examen_pratique || "");
      setDocumentsComplets(apprenant.documents_complets ?? false);
      setAbandonnee((apprenant as any).abandonnee ?? false);
      setDateAbandon((apprenant as any).date_abandon || "");
      // Restaurer la 2ème formation si elle existe
      const formationChoisie = apprenant.formation_choisie || "";
      if (formationChoisie.includes(" + ")) {
        const parts = formationChoisie.split(" + ");
        setFormData(prev => ({ ...prev, selected_formation: parts[0] }));
        setSecondFormation(parts[1] || "");
      }
      // Restaurer le 2ème type d'apprenant si il existe
      const typeApprenantVal = apprenant.type_apprenant || "";
      const typeParts = typeApprenantVal.split(" + ").map(normalizeTypeApprenant).filter(Boolean);
      const primaryType = typeParts[0] || "";
      const secondaryType = typeParts[1] || "";

      setFormData(prev => ({ ...prev, type_apprenant: primaryType }));
      setSecondTypeApprenant(secondaryType);

      // Restaurer les dates d'accès cours en ligne
      setDateDebutCours((apprenant as any).date_debut_cours_en_ligne ? new Date((apprenant as any).date_debut_cours_en_ligne) : undefined);
      setDateFinCours((apprenant as any).date_fin_cours_en_ligne ? new Date((apprenant as any).date_fin_cours_en_ligne) : undefined);
      setHasTouchedModules(false);
      const savedModulesRaw = (apprenant as any).modules_autorises || [];
      const savedModules = Array.isArray(savedModulesRaw)
        ? savedModulesRaw.map((id: any) => Number(id)).filter((id: number) => Number.isFinite(id))
        : [];

      if (savedModules.length > 0) {
        setModulesAutorises(savedModules);
      } else {
        // Pour les apprenants existants sans modules enregistrés, auto-assigner selon le type
        if (primaryType && DEFAULT_MODULES_BY_TYPE[primaryType]) {
          setModulesAutorises([...DEFAULT_MODULES_BY_TYPE[primaryType]]);
        } else {
          setModulesAutorises([]);
        }
      }
    }
  }, [apprenant]);

  // Charger les sessions pour les dates d'examen pratique (formation continue ou repassage pratique)
  useEffect(() => {
    const needsSessions = formData.selected_formation === "continue-vtc" || formData.selected_formation === "continue-taxi" || formData.selected_formation === "repassage-pratique";
    if (needsSessions && open) {
      const fetchSessions = async () => {
        const { data, error } = await supabase
          .from('sessions')
          .select('id, nom, date_debut, date_fin')
          .order('date_debut', { ascending: true });
        
        if (!error && data) {
          setSessionsDisponibles(data.map(s => ({ id: s.id, nom: s.nom || '', date_debut: s.date_debut, date_fin: s.date_fin })));
        }
      };
      fetchSessions();
    }
  }, [formData.selected_formation, open]);

  // Mapping formation → type d'apprenant
  const formationToType: Record<string, string> = {
    "vtc": "vtc",
    "vtc-exam": "vtc",
    "vtc-elearning-1099": "vtc-e",
    "vtc-elearning": "vtc-e",
    "taxi": "taxi",
    "taxi-exam": "taxi",
    "taxi-elearning": "taxi-e",
    "passerelle-taxi": "ta",
    "passerelle-taxi-elearning": "ta-e",
    "passerelle-vtc-elearning": "va-e",
    "vtc-e-presentiel": "vtc-e-presentiel",
    "taxi-e-presentiel": "taxi-e-presentiel",
    "ta-e-presentiel": "ta-e-presentiel",
    "pratique-taxi": "taxi",
    "pratique-vtc": "vtc"
  };

  const normalizedFormType = normalizeTypeApprenant(formData.type_apprenant);
  const formationKey = (formData.selected_formation || "").split(" + ")[0];
  const fallbackTypeFromFormation = normalizeTypeApprenant(formationToType[formationKey]);
  const parsedSelectedDates = selectedDateOption ? parseDateRange(selectedDateOption) : { dateDebut: null, dateFin: null };
  const effectiveDateDebutFormation = dateDebutFormation
    ? format(dateDebutFormation, 'yyyy-MM-dd')
    : parsedSelectedDates.dateDebut;
  const effectiveDateFinFormation = dateFinFormation
    ? format(dateFinFormation, 'yyyy-MM-dd')
    : parsedSelectedDates.dateFin;
  const fallbackDefaultModules = DEFAULT_MODULES_BY_TYPE[normalizedFormType]
    || (fallbackTypeFromFormation ? DEFAULT_MODULES_BY_TYPE[fallbackTypeFromFormation] : undefined)
    || [];
  const effectiveModulesAutorises = (modulesAutorises.length > 0 || hasTouchedModules)
    ? modulesAutorises
    : fallbackDefaultModules;

  const handleFormationChange = (value: string) => {
    const newType = formationToType[value] || undefined;
    const updates: any = {
      selected_formation: value,
      montant_ttc: prixFormations[value] || undefined,
      type_apprenant: newType
    };

    // Pour les RP, forcer le mode de financement à "personnel"
    if (value === "repassage-pratique" || value === "repassage-theorique") {
      updates.mode_financement = "personnel";
      updates.organisme_financeur = "personnel";
    }

    setFormData(prev => ({
      ...prev,
      ...Object.fromEntries(Object.entries(updates).filter(([_, v]) => v !== undefined))
    }));

    // Auto-assigner les modules par défaut selon le type
    if (newType && DEFAULT_MODULES_BY_TYPE[newType]) {
      setHasTouchedModules(false);
      setModulesAutorises([...DEFAULT_MODULES_BY_TYPE[newType]]);
    }
    // Formation pratique seule : uniquement le module PRATIQUE de la filière.
    if (value === "pratique-taxi" || value === "pratique-vtc") {
      setHasTouchedModules(true);
      setModulesAutorises([...(DEFAULT_MODULES_BY_TYPE[value] ?? (value === "pratique-taxi" ? [6] : [8]))]);
    }
    
    if (value === "vtc" || value === "vtc-exam") {
      setSelectedDateOption(datesFormations.vtc.dates[0]);
    } else if (value === "taxi" || value === "taxi-exam") {
      setSelectedDateOption(datesFormations.taxi.dates[0]);
    } else if (value === "passerelle-taxi") {
      setSelectedDateOption(datesFormations.ta.dates[0]);
    } else if (value === "continue-vtc" || value === "continue-taxi") {
      // Les deux champs de dates affichent la même session : celle où l'apprenant sera inscrit à l'enregistrement.
      setSelectedDateOption(datesFormationContinue[0] || "");
      setDateExamenPratique(prev => (prev && prev !== "pas_encore_choisi" ? prev : datesFormationContinue[0] || ""));
    } else {
      setSelectedDateOption("");
    }
  };

  const handleDateSelect = (value: string) => {
    setSelectedDateOption(value);
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Dates d'accès aux cours en ligne obligatoires (hors prospect / carte VTC par équivalence)
    if (
      typeApprenant !== "prospect" &&
      formData.selected_formation !== "demande-carte-vtc-equivalence" &&
      (!dateDebutCours || !dateFinCours)
    ) {
      toast.error("Choisissez la date de début et la date de fin d'accès aux cours en ligne avant d'enregistrer.");
      return;
    }
    if (dateDebutCours && dateFinCours && dateFinCours < dateDebutCours) {
      toast.error("La date de fin d'accès doit être après la date de début.");
      return;
    }

    // Protection contre les doubles clics
    if (submitInProgressRef.current || isLoading) return;
    submitInProgressRef.current = true;
    setIsLoading(true);

    // Capturer les valeurs actuelles pour éviter la perte de données
    const updateData = {
      civilite: formData.civilite?.trim() || null,
      prenom: formData.prenom.trim(),
      nom: formData.nom.trim(),
      email: formData.email?.trim() || null,
      telephone: formData.telephone?.trim() || null,
      adresse: formData.adresse?.trim() || null,
      code_postal: formData.code_postal?.trim() || null,
      ville: formData.ville?.trim() || null,
      statut: typeApprenant === "prospect" ? "prospect" : "inscrit",
      mode_financement: formData.mode_financement,
      organisme_financeur: formData.organisme_financeur || null,
      date_naissance: formData.date_naissance || null,
      numero_dossier_cma: formData.numero_dossier_cma?.trim() || null,
      type_apprenant: secondTypeApprenant ? `${formData.type_apprenant} + ${secondTypeApprenant}` : (formData.type_apprenant || null),
      formation_choisie: secondFormation ? `${formData.selected_formation} + ${secondFormation}` : (formData.selected_formation || null),
      montant_ttc: formData.montant_ttc ? parseFloat(formData.montant_ttc) : null,
      date_formation_catalogue: selectedDateOption || null,
      date_debut_formation: effectiveDateDebutFormation,
      date_fin_formation: effectiveDateFinFormation,
      creneau_horaire: formData.creneau_horaire || null,
      ...champDateExamenTheorique(formData.date_examen_theorique, formData.selected_formation, secondFormation),
      montant_paye: formData.montant_paye ? parseFloat(formData.montant_paye) : 0,
      moyen_paiement: formData.moyen_paiement || null,
      notes: formData.notes?.trim() || null,
      date_paiement: datePaiement ? format(datePaiement, 'yyyy-MM-dd') : null,
      inscrit_france_travail: inscritFranceTravail,
      date_examen_pratique: dateExamenPratique || null,
      documents_complets: documentsComplets,
      abandonnee,
      date_abandon: abandonnee ? (dateAbandon || format(new Date(), 'yyyy-MM-dd')) : null,
      date_debut_cours_en_ligne: dateDebutCours ? format(dateDebutCours, 'yyyy-MM-dd') : effectiveDateDebutFormation,
      date_fin_cours_en_ligne: dateFinCours ? format(dateFinCours, 'yyyy-MM-dd') : effectiveDateFinFormation,
      modules_autorises: effectiveModulesAutorises.length > 0 ? effectiveModulesAutorises : null,
      societe_nom: formData.societe_nom?.trim() || null,
      societe_siret: formData.societe_siret?.trim() || null,
      societe_tva_intra: formData.societe_tva_intra?.trim() || null,
      societe_adresse: formData.societe_adresse?.trim() || null,
      societe_code_postal: formData.societe_code_postal?.trim() || null,
      societe_ville: formData.societe_ville?.trim() || null,
      facture_contact_nom: formData.facture_contact_nom?.trim() || null,
      facture_contact_email: formData.facture_contact_email?.trim() || null,
      facture_contact_telephone: formData.facture_contact_telephone?.trim() || null,
      heures_elearning: formData.heures_elearning ? parseFloat(formData.heures_elearning) : null,
      heures_presentiel: formData.heures_presentiel ? parseFloat(formData.heures_presentiel) : null,
      heures_pratique: formData.heures_pratique ? parseFloat(formData.heures_pratique) : null,
      heures_totales: formData.heures_totales ? parseFloat(formData.heures_totales) : null,
    };

    try {
      const oldEmail = (apprenant.email || "").trim().toLowerCase();
      const newEmail = (updateData.email || "").trim().toLowerCase();
      const emailChanged = !!newEmail && newEmail !== oldEmail;
      const aUnCompte = !!(apprenant as any).auth_user_id;

      // Adresse : le serveur change ensemble le compte de connexion, la fiche et le profil.
      // Un refus arrête tout l'enregistrement : jamais de fiche modifiée avec un identifiant resté ancien.
      const emailASynchroniser = !!newEmail && (updateData.email !== apprenant.email);
      if (!newEmail && oldEmail && aUnCompte) {
        toast.error("Cet élève a un compte : son adresse sert d'identifiant de connexion et ne peut pas être vidée. Rien n'a été enregistré.", { duration: 15000 });
        return;
      }
      if (emailASynchroniser) {
        const r = await changerEmailApprenant(apprenant.id, newEmail);
        if (r.ok === false) {
          toast.error(`${r.message} Les autres modifications de la fiche n'ont pas été enregistrées.`, { duration: 20000 });
          return;
        }
        if (r.statut === "applique") toast.success(compteRenduChangement(r), { duration: 15000 });
      }
      const { email: _emailDejaTraite, ...autresChamps } = updateData;

      const { error } = await supabase
        .from('apprenants')
        .update(emailASynchroniser ? autresChamps : updateData)
        .eq('id', apprenant.id);

      if (error) {
        if (emailASynchroniser) toast.error("L'adresse a bien été changée, mais les autres modifications n'ont pas été enregistrées.", { duration: 20000 });
        throw error;
      }

      toast.success("Apprenant modifié avec succès");

      // Formation continue : les dates renseignées placent l'apprenant dans la session concernée (ajout seul).
      const inscriptionFC = messageInscriptionFC(await inscrireDansSessionFC({
        apprenantId: apprenant.id, formation: updateData.formation_choisie, dates: updateData.date_examen_pratique, datesCatalogue: updateData.date_formation_catalogue,
        modeFinancement: updateData.mode_financement, montant: updateData.montant_ttc, statut: updateData.statut,
      }));
      if (inscriptionFC) toast[inscriptionFC.type](inscriptionFC.texte, { duration: 12000 });
      // Formation initiale en présentiel : ajout à la session correspondante (ajout seul, jamais de retrait ni de choix arbitraire).
      // Formation déjà terminée : aucune inscription n'est ajoutée après coup.
      const finFiche = dateIso(updateData.date_fin_formation as any);
      const rattachement = finFiche && finFiche < maintenantParisAnomalies().aujourdhui ? { success: false } as Awaited<ReturnType<typeof autoAssignToSession>> : await autoAssignToSession(
        apprenant.id, updateData.type_apprenant ?? null, updateData.creneau_horaire ?? null, updateData.date_formation_catalogue ?? null,
        updateData.montant_ttc ?? null, updateData.formation_choisie ?? null,
        { debut: updateData.date_debut_formation as any, fin: updateData.date_fin_formation as any, modeFinancement: updateData.mode_financement, statut: updateData.statut },
      );
      if (rattachement.alerte) toast.warning(`Session : ${rattachement.alerte}`, { duration: 15000 });
      else if (rattachement.success && rattachement.autresSessions?.length) toast.warning(`Inscrit dans « ${rattachement.sessionName} ». Il reste aussi inscrit dans : ${rattachement.autresSessions.join(" ; ")} — retirez-le à la main si ce n'est plus voulu.`, { duration: 15000 });
      queryClient.invalidateQueries({ queryKey: ['anomalies-inscription'] });
      queryClient.invalidateQueries({ queryKey: ['sessions'] });

      // Accès : le serveur vérifie à chaque modification (déclencheur
      // trg_zz_acces_auto_apres_modification) et envoie les accès s'il n'y a pas de compte.
      if (!(apprenant as any).auth_user_id) {
        toast.info("Vérification des accès : ils seront envoyés automatiquement si la formation a commencé.");
      }

      if (emailChanged) {
        const confirmResend = window.confirm(
          `L'email a changé (${oldEmail || "aucun"} → ${newEmail}).\n\nRenvoyer tous les emails précédents à la nouvelle adresse ?`
        );
        if (confirmResend) {
          toast.info("Renvoi des emails en cours…");
          try {
            const { data: resendData, error: resendErr } = await supabase.functions.invoke(
              "resend-emails-to-new-address",
              { body: { apprenant_id: apprenant.id, new_email: newEmail, old_email: oldEmail || null } }
            );
            if (resendErr) throw resendErr;
            const sent = resendData?.resent ?? 0;
            const failed = resendData?.failed ?? 0;
            if (sent > 0) toast.success(`✅ ${sent} email(s) renvoyé(s) à ${newEmail}${failed ? ` (${failed} échec(s))` : ""}`);
            else toast.info(resendData?.message || "Aucun email à renvoyer");
          } catch (rErr: any) {
            console.error("Resend emails error:", rErr);
            toast.error(`Impossible de renvoyer les emails : ${rErr?.message || rErr}`);
          }
        }
      }

      queryClient.invalidateQueries({ queryKey: ['apprenants'] });
      queryClient.invalidateQueries({ queryKey: ['apprenant-detail', apprenant.id] });
      queryClient.invalidateQueries({ queryKey: ['apprenant-taux-realisation', apprenant.id] });
      onOpenChange(false);
    } catch (error) {
      console.error(error);
      toast.error("Erreur lors de la modification de l'apprenant");
    } finally {
      setIsLoading(false);
      submitInProgressRef.current = false;
    }
  };


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Modifier l'apprenant</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6 mt-4">
          {/* Type : Prospect ou Client */}
          <div className="space-y-3">
            <Label className="text-base font-medium">Type</Label>
            <RadioGroup 
              value={typeApprenant} 
              onValueChange={(v) => setTypeApprenant(v as "prospect" | "client")}
              className="grid grid-cols-2 gap-4"
            >
              <div 
                className={`flex items-center space-x-3 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                  typeApprenant === "prospect" 
                    ? "border-amber-500 bg-amber-50" 
                    : "border-border hover:border-amber-300"
                }`}
                onClick={() => setTypeApprenant("prospect")}
              >
                <RadioGroupItem value="prospect" id="edit-prospect" />
                <Label htmlFor="edit-prospect" className="flex items-center gap-2 cursor-pointer flex-1">
                  <User className="w-5 h-5 text-amber-600" />
                  <div>
                    <div className="font-medium">Prospect</div>
                    <div className="text-xs text-muted-foreground">Personne intéressée</div>
                  </div>
                </Label>
              </div>
              <div 
                className={`flex items-center space-x-3 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                  typeApprenant === "client" 
                    ? "border-green-500 bg-green-50" 
                    : "border-border hover:border-green-300"
                }`}
                onClick={() => setTypeApprenant("client")}
              >
                <RadioGroupItem value="client" id="edit-client" />
                <Label htmlFor="edit-client" className="flex items-center gap-2 cursor-pointer flex-1">
                  <UserCheck className="w-5 h-5 text-green-600" />
                  <div>
                    <div className="font-medium">Client</div>
                    <div className="text-xs text-muted-foreground">Inscrit à une formation</div>
                  </div>
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Identité */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground border-b pb-2">Identité</h3>
            <div className="space-y-2">
              <Label htmlFor="civilite">Civilité</Label>
              <Select value={formData.civilite} onValueChange={(value) => setFormData({ ...formData, civilite: value })}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner une civilité" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="M.">M.</SelectItem>
                  <SelectItem value="Mme">Mme</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="nom">Nom *</Label>
                <Input 
                  id="nom" 
                  placeholder="Martin" 
                  required 
                  value={formData.nom}
                  onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="prenom">Prénom *</Label>
                <Input 
                  id="prenom" 
                  placeholder="Jean" 
                  required 
                  value={formData.prenom}
                  onChange={(e) => setFormData({ ...formData, prenom: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="date_naissance">Date de naissance</Label>
              <Input 
                id="date_naissance" 
                type="date"
                value={formData.date_naissance}
                onChange={(e) => setFormData({ ...formData, date_naissance: e.target.value })}
              />
            </div>
          </div>

          {/* Coordonnées */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground border-b pb-2">Coordonnées</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input 
                  id="email" 
                  type="email" 
                  placeholder="jean.martin@email.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="telephone">Téléphone</Label>
                <Input 
                  id="telephone" 
                  type="tel" 
                  placeholder="06 12 34 56 78"
                  value={formData.telephone}
                  onChange={(e) => setFormData({ ...formData, telephone: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Adresse postale */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground border-b pb-2">Adresse postale</h3>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="adresse">Adresse</Label>
                <Input 
                  id="adresse" 
                  placeholder="12 rue des Lilas"
                  value={formData.adresse}
                  onChange={(e) => setFormData({ ...formData, adresse: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="code_postal">Code postal</Label>
                  <Input 
                    id="code_postal" 
                    placeholder="69001" 
                    maxLength={5}
                    value={formData.code_postal}
                    onChange={(e) => setFormData({ ...formData, code_postal: e.target.value })}
                  />
                </div>
                <div className="space-y-2 col-span-2">
                  <Label htmlFor="ville">Ville</Label>
                  <Input 
                    id="ville" 
                    placeholder="Lyon"
                    value={formData.ville}
                    onChange={(e) => setFormData({ ...formData, ville: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Inscrit à France Travail */}
          <div className="flex items-center justify-between p-4 rounded-lg border">
            <div className="space-y-0.5">
              <Label htmlFor="edit-inscritFranceTravail" className="text-sm font-medium">Inscrit à France Travail</Label>
              <p className="text-xs text-muted-foreground">L'apprenant est-il inscrit à France Travail ?</p>
            </div>
            <Switch
              id="edit-inscritFranceTravail"
              checked={inscritFranceTravail}
              onCheckedChange={setInscritFranceTravail}
            />
          </div>

          {/* Possession des documents */}
          <div className="flex items-center justify-between p-4 rounded-lg border">
            <div className="space-y-0.5">
              <Label htmlFor="edit-documentsComplets" className="text-sm font-medium">Possession des documents</Label>
              <p className="text-xs text-muted-foreground">L'apprenant a-t-il fourni tous ses documents ?</p>
            </div>
            <Switch
              id="edit-documentsComplets"
              checked={documentsComplets}
              onCheckedChange={setDocumentsComplets}
            />
          </div>

          {/* Formation ou Service */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground border-b pb-2">Formation ou Service</h3>

            <div className="space-y-2">
              <Label htmlFor="formation">Formations ou Services souhaités</Label>
              <Select value={formData.selected_formation} onValueChange={handleFormationChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner une formation ou un service" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pas_encore_choisi">Pas encore choisi</SelectItem>
                  <SelectGroup>
                    <SelectLabel>Formations Présentiel</SelectLabel>
                    <SelectItem value="vtc">Formation VTC - 1 099 € (VTC)</SelectItem>
                    <SelectItem value="vtc-exam">Formation VTC avec frais d'examen - 1 599 € (VTC)</SelectItem>
                    <SelectItem value="taxi">Formation TAXI - 1 299 € (TAXI)</SelectItem>
                    <SelectItem value="taxi-exam">Formation TAXI avec frais d'examen - 1 799 € (TAXI)</SelectItem>
                    <SelectItem value="passerelle-taxi">Formation TAXI pour chauffeur VTC - 999 € (TA)</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Formations E-learning</SelectLabel>
                    <SelectItem value="vtc-elearning-1099">Formation VTC (E-learning) - 1 099 € (VTC)</SelectItem>
                    <SelectItem value="vtc-elearning">Formation VTC (E-learning) - 1 599 € (VTC)</SelectItem>
                    <SelectItem value="taxi-elearning">Formation TAXI (E-learning) - 1 299 € (TAXI)</SelectItem>
                    <SelectItem value="passerelle-taxi-elearning">Formation TAXI pour chauffeur VTC (E-learning) - 999 € (TA)</SelectItem>
                    <SelectItem value="passerelle-vtc-elearning">Formation VTC pour chauffeur TAXI (E-learning) - 499 € (VA)</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Formations E-learning en présentiel</SelectLabel>
                    <SelectItem value="vtc-e-presentiel">Formation VTC E (Présentiel) - 1 599 € (VTC E Présentiel)</SelectItem>
                    <SelectItem value="taxi-e-presentiel">Formation TAXI E (Présentiel) - 1 799 € (TAXI E Présentiel)</SelectItem>
                    <SelectItem value="ta-e-presentiel">Formation TA E (Présentiel) - 999 € (TA E Présentiel)</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Formations Continues</SelectLabel>
                    <SelectItem value="continue-vtc">FC VTC — Formation continue VTC - 200 €</SelectItem>
                    <SelectItem value="continue-taxi">FC TAXI — Formation continue TAXI - 299 €</SelectItem>
                    <SelectItem value="mobilite-taxi">Formation Mobilité TAXI</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Formations pratiques seules</SelectLabel>
                    <SelectItem value="pratique-taxi">Formation pratique TAXI - 299 € (module PRATIQUE TAXI uniquement)</SelectItem>
                    <SelectItem value="pratique-vtc">Formation pratique VTC - 249 € (module PRATIQUE VTC uniquement)</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Services</SelectLabel>
                    <SelectItem value="location-vehicule">Location de véhicule</SelectItem>
                    <SelectItem value="formation-et-location">Formation et location de véhicule</SelectItem>
                    <SelectItem value="repassage-theorique">Repassage examen théorique</SelectItem>
                    <SelectItem value="repassage-pratique">Repassage examen pratique</SelectItem>
                    <SelectItem value="passage-pratique">Passage examen pratique</SelectItem>
                    <SelectItem value="demande-carte-vtc-equivalence">Demande de carte VTC par équivalence - 100 €</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {/* Formation supplémentaire */}
            {secondFormation ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Formation supplémentaire</Label>
                  <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-destructive" onClick={() => setSecondFormation("")}>
                    <X className="h-3 w-3 mr-1" /> Supprimer
                  </Button>
                </div>
                <Select value={secondFormation} onValueChange={setSecondFormation}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner une 2ème formation" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>Formations Présentiel</SelectLabel>
                      <SelectItem value="vtc">Formation VTC - 1 099 € (VTC)</SelectItem>
                      <SelectItem value="vtc-exam">Formation VTC avec frais d'examen - 1 599 € (VTC)</SelectItem>
                      <SelectItem value="taxi">Formation TAXI - 1 299 € (TAXI)</SelectItem>
                      <SelectItem value="taxi-exam">Formation TAXI avec frais d'examen - 1 799 € (TAXI)</SelectItem>
                      <SelectItem value="passerelle-taxi">Formation TAXI pour chauffeur VTC - 999 € (TA)</SelectItem>
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Formations E-learning</SelectLabel>
                      <SelectItem value="vtc-elearning-1099">Formation VTC (E-learning) - 1 099 € (VTC)</SelectItem>
                      <SelectItem value="vtc-elearning">Formation VTC (E-learning) - 1 599 € (VTC)</SelectItem>
                      <SelectItem value="taxi-elearning">Formation TAXI (E-learning) - 1 299 € (TAXI)</SelectItem>
                      <SelectItem value="passerelle-taxi-elearning">Formation TAXI pour chauffeur VTC (E-learning) - 999 € (TA)</SelectItem>
                      <SelectItem value="passerelle-vtc-elearning">Formation VTC pour chauffeur TAXI (E-learning) - 499 € (VA)</SelectItem>
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Formations E-learning en présentiel</SelectLabel>
                      <SelectItem value="vtc-e-presentiel">Formation VTC E (Présentiel) - 1 599 € (VTC E Présentiel)</SelectItem>
                      <SelectItem value="taxi-e-presentiel">Formation TAXI E (Présentiel) - 1 799 € (TAXI E Présentiel)</SelectItem>
                      <SelectItem value="ta-e-presentiel">Formation TA E (Présentiel) - 999 € (TA E Présentiel)</SelectItem>
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Formations Continues</SelectLabel>
                      <SelectItem value="continue-vtc">Formation continue VTC - 200 €</SelectItem>
                      <SelectItem value="continue-taxi">Formation continue TAXI - 299 €</SelectItem>
                      <SelectItem value="mobilite-taxi">Formation Mobilité TAXI</SelectItem>
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Formations pratiques seules</SelectLabel>
                      <SelectItem value="pratique-taxi">Formation pratique TAXI - 299 € (module PRATIQUE TAXI uniquement)</SelectItem>
                      <SelectItem value="pratique-vtc">Formation pratique VTC - 249 € (module PRATIQUE VTC uniquement)</SelectItem>
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Marketing Digital</SelectLabel>
                      <SelectItem value="marketing-digital-24h">Marketing Digital 24H - 1 500 €</SelectItem>
                      <SelectItem value="marketing-digital-26h">Marketing Digital 26H - 2 100 €</SelectItem>
                      <SelectItem value="marketing-digital-28h">Marketing Digital 28H - 3 300 €</SelectItem>
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Anglais Professionnel</SelectLabel>
                      <SelectItem value="anglais-17h">Anglais Professionnel 17H - 1 200 €</SelectItem>
                      <SelectItem value="anglais-28h">Anglais Professionnel 28H - 2 000 €</SelectItem>
                      <SelectItem value="anglais-35h">Anglais Professionnel 35H - 3 000 €</SelectItem>
                      <SelectItem value="anglais-45h">Anglais Professionnel 45H - 4 500 €</SelectItem>
                      <SelectItem value="anglais-55h">Anglais Professionnel 55H - 4 500 €</SelectItem>
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel>Services</SelectLabel>
                      <SelectItem value="location-vehicule">Location de véhicule</SelectItem>
                      <SelectItem value="formation-et-location">Formation et location de véhicule</SelectItem>
                      <SelectItem value="repassage-theorique">Repassage examen théorique</SelectItem>
                      <SelectItem value="repassage-pratique">Repassage examen pratique</SelectItem>
                      <SelectItem value="passage-pratique">Passage examen pratique</SelectItem>
                      <SelectItem value="demande-carte-vtc-equivalence">Demande de carte VTC par équivalence - 100 €</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <Button type="button" variant="outline" size="sm" className="gap-2 text-primary border-primary/30 hover:bg-primary/5" onClick={() => setSecondFormation("continue-vtc")}>
                <PlusCircle className="h-4 w-4" />
                Ajouter une formation supplémentaire
              </Button>
            )}

            {/* Type d'apprenant - rempli automatiquement */}
            <div className="space-y-2">
              <Label htmlFor="type_apprenant">Type d'apprenant</Label>
              <Select value={formData.type_apprenant} onValueChange={(value) => {
                setFormData({ ...formData, type_apprenant: value });
                if (DEFAULT_MODULES_BY_TYPE[value]) {
                  setHasTouchedModules(false);
                  setModulesAutorises([...DEFAULT_MODULES_BY_TYPE[value]]);
                }
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionné automatiquement" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="vtc">VTC</SelectItem>
                  <SelectItem value="vtc-e">VTC E</SelectItem>
                  <SelectItem value="vtc-e-presentiel">VTC E Présentiel</SelectItem>
                  <SelectItem value="taxi">TAXI</SelectItem>
                  <SelectItem value="taxi-e">TAXI E</SelectItem>
                  <SelectItem value="taxi-e-presentiel">TAXI E Présentiel</SelectItem>
                  <SelectItem value="ta">TA (Passerelle TAXI)</SelectItem>
                  <SelectItem value="ta-e">TA E (Passerelle TAXI E-learning)</SelectItem>
                  <SelectItem value="ta-e-presentiel">TA E Présentiel</SelectItem>
                  <SelectItem value="va">VA (Passerelle VTC)</SelectItem>
                  <SelectItem value="va-e">VA E (Passerelle VTC E-learning)</SelectItem>
                  <SelectItem value="va-e-presentiel">VA E Présentiel</SelectItem>
                  <SelectItem value="pa-vtc">PA VTC</SelectItem>
                  <SelectItem value="pa-taxi">PA TAXI</SelectItem>
                  <SelectItem value="rp-vtc">RP VTC</SelectItem>
                  <SelectItem value="rp-taxi">RP TAXI</SelectItem>
                  <SelectItem value="continue-vtc">FC VTC (Formation continue VTC)</SelectItem>
                  <SelectItem value="continue-taxi">FC TAXI (Formation continue TAXI)</SelectItem>
                </SelectContent>
              </Select>
              {formData.type_apprenant && (
                <p className="text-xs text-muted-foreground">
                  Défini automatiquement selon la formation sélectionnée
                </p>
              )}
            </div>

            {/* Second type d'apprenant */}
            {secondTypeApprenant ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Type d'apprenant supplémentaire</Label>
                  <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-destructive hover:text-destructive" onClick={() => setSecondTypeApprenant("")}>
                    <X className="w-3 h-3 mr-1" /> Supprimer
                  </Button>
                </div>
                <Select value={secondTypeApprenant} onValueChange={setSecondTypeApprenant}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner un type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vtc">VTC</SelectItem>
                    <SelectItem value="taxi">TAXI</SelectItem>
                    <SelectItem value="ta">TA</SelectItem>
                    <SelectItem value="va">VA</SelectItem>
                    <SelectItem value="vtc-e">VTC E</SelectItem>
                    <SelectItem value="taxi-e">TAXI E</SelectItem>
                    <SelectItem value="ta-e">TA E</SelectItem>
                    <SelectItem value="pa-vtc">PA VTC</SelectItem>
                    <SelectItem value="pa-taxi">PA TAXI</SelectItem>
                    <SelectItem value="rp-vtc">RP VTC</SelectItem>
                    <SelectItem value="rp-taxi">RP TAXI</SelectItem>
                    <SelectItem value="continue-vtc">FC VTC (Formation continue VTC)</SelectItem>
                    <SelectItem value="continue-taxi">FC TAXI (Formation continue TAXI)</SelectItem>
                    <SelectItem value="vtc-e-presentiel">VTC E Présentiel</SelectItem>
                    <SelectItem value="taxi-e-presentiel">TAXI E Présentiel</SelectItem>
                    <SelectItem value="ta-e-presentiel">TA E Présentiel</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <Button type="button" variant="outline" size="sm" className="gap-2 text-primary border-primary/30 hover:bg-primary/5" onClick={() => setSecondTypeApprenant("vtc")}>
                <PlusCircle className="w-4 h-4" />
                Ajouter un type d'apprenant supplémentaire
              </Button>
            )}

            {/* Créneau horaire */}
            <div className="space-y-2">
              <Label htmlFor="creneauHoraire">Créneau horaire</Label>
              <Select value={formData.creneau_horaire} onValueChange={(value) => setFormData({ ...formData, creneau_horaire: value })}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un créneau" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="journee">Formation en journée (9h - 16h)</SelectItem>
                  <SelectItem value="soiree">Formation en soirée (17h - 21h)</SelectItem>
                  <SelectItem value="en-ligne">Formation en ligne</SelectItem>
                  <SelectItem value="repassage">Repassage</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Date d'examen théorique - masqué pour repassage pratique, passage pratique et formation continue */}
            {proposeExamenTheorique(formData.selected_formation, secondFormation) && (
            <div className="space-y-2">
              <Label htmlFor="dateExamenTheorique">Date d'examen théorique</Label>
              <Select value={formData.date_examen_theorique} onValueChange={(value) => setFormData({ ...formData, date_examen_theorique: value })}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner une date d'examen" />
                </SelectTrigger>
                <SelectContent className="bg-background z-50">
                  <SelectItem value="pas_encore_choisi">Pas de date choisie encore</SelectItem>
                  {datesExamenTheorique.map((exam, idx) => (
                    <SelectItem key={idx} value={exam.date}>
                      <div className="flex flex-col">
                        <span className="font-medium">{exam.date} ({exam.horaire})</span>
                        <span className="text-xs text-muted-foreground">{exam.lieu}</span>
                        {exam.capaciteCandidats && <span className="text-xs font-medium">Session limitée à {exam.capaciteCandidats} candidats</span>}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            )}

            {/* Date d'examen pratique - pour repassage pratique et passage pratique */}
            {(formData.selected_formation === "repassage-pratique" || formData.selected_formation === "passage-pratique") && (
              <div className="space-y-2">
                <Label htmlFor="dateExamenPratique">Date d'examen pratique (Rhône 69) *</Label>
                <Select value={dateExamenPratique} onValueChange={setDateExamenPratique}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner une date d'examen pratique" />
                  </SelectTrigger>
                  <SelectContent className="bg-background z-50">
                    <SelectItem value="pas_encore_choisi">Pas de date choisie encore</SelectItem>
                    {datesExamenPratique.map((date, idx) => (
                      <SelectItem key={idx} value={date}>
                        {date}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Dates de formation continue */}
            {(formData.selected_formation === "continue-vtc" || formData.selected_formation === "continue-taxi") && (
              <div className="space-y-2">
                <Label htmlFor="dateExamenPratique">Dates de formation continue</Label>
                <Select value={dateExamenPratique} onValueChange={(v) => { setDateExamenPratique(v); if (v && v !== "pas_encore_choisi") setSelectedDateOption(v); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner les dates de formation continue" />
                  </SelectTrigger>
                  <SelectContent className="bg-background z-50">
                    <SelectItem value="pas_encore_choisi">Pas de date choisie encore</SelectItem>
                    {datesFormationContinue.map((date, idx) => (
                      <SelectItem key={idx} value={date}>
                        {date}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(() => {
                  const retenues = datesFCRetenues(dateExamenPratique, selectedDateOption).dates;
                  return (
                    <p className={`text-xs ${retenues ? "text-muted-foreground" : "text-destructive font-medium"}`}>
                      {retenues
                        ? `À l'enregistrement, l'apprenant inscrit sera ajouté à la session de formation continue du ${retenues}.`
                        : "Aucune date choisie : l'apprenant ne sera rattaché à aucune session."}
                    </p>
                  );
                })()}
              </div>
            )}

          </div>
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground border-b pb-2">Financement</h3>
            <div className="space-y-2">
              <Label htmlFor="financement">Mode de financement *</Label>
              <Select value={formData.mode_financement} onValueChange={(value) => {
                setFormData({ ...formData, mode_financement: value });
                if (value === "cpf-a") {
                  setFormData(prev => ({ ...prev, organisme_financeur: "cpf-a" }));
                }
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un mode de financement" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cpf">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-purple-500" />
                      CPF (Mon Compte Formation)
                    </span>
                  </SelectItem>
                  <SelectItem value="personnel">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-gray-500" />
                      Personnel (auto-financement)
                    </span>
                  </SelectItem>
                  <SelectItem value="opco">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      OPCO
                    </span>
                  </SelectItem>
                  <SelectItem value="france_travail">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-orange-500" />
                      France Travail
                    </span>
                  </SelectItem>
                  <SelectItem value="autre">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-slate-500" />
                      Autre
                    </span>
                  </SelectItem>
                  <SelectItem value="cpf-a">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-indigo-500" />
                      CPF A
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="company">Organisme financeur</Label>
              <Select value={formData.organisme_financeur} onValueChange={(value) => setFormData({ ...formData, organisme_financeur: value })}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un organisme" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Organismes publics</SelectLabel>
                    <SelectItem value="cpf-cdc">CPF (Caisse des Dépôts)</SelectItem>
                    <SelectItem value="france-travail">France Travail</SelectItem>
                    <SelectItem value="metropole-lyon">Métropole de Lyon</SelectItem>
                    <SelectItem value="mairie">Mairie</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>OPCO</SelectLabel>
                    <SelectItem value="opco-mobilites">OPCO Mobilités</SelectItem>
                    <SelectItem value="opco-ep">OPCO EP</SelectItem>
                    <SelectItem value="fafcea">FAFCEA</SelectItem>
                  </SelectGroup>
                  <SelectGroup>
                    <SelectLabel>Autres</SelectLabel>
                    <SelectItem value="personnel">Personnel (auto-financement)</SelectItem>
                    <SelectItem value="societe">Société / Entreprise</SelectItem>
                    <SelectItem value="autre">Autre</SelectItem>
                    <SelectItem value="cpf-a">CPF A</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {/* Informations société (financement par société/entreprise) */}
            {formData.organisme_financeur === "societe" && (
              <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
                <h3 className="text-sm font-semibold">Informations de la société (facturation)</h3>
                <p className="text-xs text-muted-foreground">La facture sera émise au nom de cette société.</p>

                <div className="space-y-2">
                  <Label htmlFor="societe_nom">Raison sociale *</Label>
                  <Input id="societe_nom" value={formData.societe_nom} onChange={(e) => setFormData({ ...formData, societe_nom: e.target.value })} placeholder="Ex: TRANSPORT SAS" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="societe_siret">SIRET</Label>
                    <Input id="societe_siret" value={formData.societe_siret} onChange={(e) => setFormData({ ...formData, societe_siret: e.target.value })} placeholder="14 chiffres" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="societe_tva_intra">TVA intracommunautaire</Label>
                    <Input id="societe_tva_intra" value={formData.societe_tva_intra} onChange={(e) => setFormData({ ...formData, societe_tva_intra: e.target.value })} placeholder="FR..." />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="societe_adresse">Adresse</Label>
                  <Input id="societe_adresse" value={formData.societe_adresse} onChange={(e) => setFormData({ ...formData, societe_adresse: e.target.value })} placeholder="N° et nom de rue" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="societe_code_postal">Code postal</Label>
                    <Input id="societe_code_postal" value={formData.societe_code_postal} onChange={(e) => setFormData({ ...formData, societe_code_postal: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="societe_ville">Ville</Label>
                    <Input id="societe_ville" value={formData.societe_ville} onChange={(e) => setFormData({ ...formData, societe_ville: e.target.value })} />
                  </div>
                </div>

                <div className="pt-3 border-t">
                  <h4 className="text-sm font-semibold mb-3">Contact pour la facture</h4>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="facture_contact_nom">Nom du contact *</Label>
                  <Input id="facture_contact_nom" value={formData.facture_contact_nom} onChange={(e) => setFormData({ ...formData, facture_contact_nom: e.target.value })} placeholder="Ex: Soumia TOUNSI" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="facture_contact_email">Email du contact *</Label>
                    <Input id="facture_contact_email" type="email" value={formData.facture_contact_email} onChange={(e) => setFormData({ ...formData, facture_contact_email: e.target.value })} placeholder="contact@societe.fr" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="facture_contact_telephone">Téléphone</Label>
                    <Input id="facture_contact_telephone" value={formData.facture_contact_telephone} onChange={(e) => setFormData({ ...formData, facture_contact_telephone: e.target.value })} placeholder="07 XX XX XX XX" />
                  </div>
                </div>
              </div>
            )}

            {/* Dates de formation - masqué pour Demande de carte VTC par équivalence */}
            {formData.selected_formation !== "demande-carte-vtc-equivalence" && (<>
            {/* Dates de formation */}
            <div className="space-y-4">
              <Label>Dates de formation</Label>
              
              <Select value={selectedDateOption} onValueChange={handleDateSelect}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner une date de formation" />
                </SelectTrigger>
                <SelectContent className="bg-background z-50 max-h-80">
                  <SelectItem value="manuel">
                    <span className="flex items-center gap-2">
                      <CalendarIcon className="w-4 h-4" />
                      Définir les dates manuellement
                    </span>
                  </SelectItem>
                  
                  <SelectGroup>
                    <SelectLabel>{datesFormations.vtc.label}</SelectLabel>
                    {datesFormations.vtc.dates.map((date, idx) => (
                      <SelectItem key={`vtc-${idx}`} value={date}>
                        {date}
                      </SelectItem>
                    ))}
                  </SelectGroup>

                  <SelectGroup>
                    <SelectLabel>{datesFormations.taxi.label}</SelectLabel>
                    {datesFormations.taxi.dates.map((date, idx) => (
                      <SelectItem key={`taxi-${idx}`} value={date}>
                        {date}
                      </SelectItem>
                    ))}
                  </SelectGroup>

                  <SelectGroup>
                    <SelectLabel>{datesFormations.ta.label}</SelectLabel>
                    {datesFormations.ta.dates.map((date, idx) => (
                      <SelectItem key={`ta-${idx}`} value={date}>
                        {date}
                      </SelectItem>
                    ))}
                  </SelectGroup>

                  {/* Formations Continues (VTC / TAXI) */}
                  <SelectGroup>
                    <SelectLabel>Formation Continue (VTC / TAXI)</SelectLabel>
                    {datesFormationContinue.map((date, idx) => (
                      <SelectItem key={`fc-${idx}`} value={date}>
                        {date}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="dateDebut" className="text-xs text-muted-foreground">Date de début</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !dateDebutFormation && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {dateDebutFormation ? format(dateDebutFormation, "dd/MM/yyyy", { locale: fr }) : "Sélectionner"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 z-50" align="start">
                      <Calendar
                        mode="single"
                        selected={dateDebutFormation}
                        onSelect={setDateDebutFormation}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                        locale={fr}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="dateFin" className="text-xs text-muted-foreground">Date de fin</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !dateFinFormation && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {dateFinFormation ? format(dateFinFormation, "dd/MM/yyyy", { locale: fr }) : "Sélectionner"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 z-50" align="start">
                      <Calendar
                        mode="single"
                        selected={dateFinFormation}
                        onSelect={setDateFinFormation}
                        initialFocus
                        className={cn("p-3 pointer-events-auto")}
                        locale={fr}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="numero_dossier_cma">Numéro de dossier CMA</Label>
              <Input 
                id="numero_dossier_cma" 
                placeholder="Ex: CMA-2025-001"
                value={formData.numero_dossier_cma}
                onChange={(e) => setFormData({ ...formData, numero_dossier_cma: e.target.value })}
              />
            </div>
            </>)}
          </div>


          {/* Section paiement pour RP (repassage) */}
          {formData.selected_formation === "repassage-pratique" && (
            <div className="space-y-4">
              <h3 className="text-sm font-medium text-muted-foreground border-b pb-2">Paiement repassage</h3>
              <div className="p-3 rounded-lg bg-muted/50">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Location de véhicule</span>
                  <span className="font-semibold">80,00 €</span>
                </div>
              </div>
              <VirementsMatchBlock
                nom={formData.nom}
                prenom={formData.prenom}
                onApply={({ montant, date }) => {
                  setFormData({ ...formData, montant_paye: String(montant), moyen_paiement: "virement" });
                  if (date) setDatePaiement(new Date(date));
                }}
              />
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="montant_paye">Montant payé (€)</Label>
                  <Input 
                    id="montant_paye" 
                    type="number" 
                    placeholder="0" 
                    value={formData.montant_paye}
                    onChange={(e) => setFormData({ ...formData, montant_paye: e.target.value })}
                    min="0"
                    step="0.01"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="moyen_paiement">Moyen de paiement</Label>
                  <Select 
                    value={formData.moyen_paiement} 
                    onValueChange={(value) => setFormData({ ...formData, moyen_paiement: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Sélectionner" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cb">Carte bancaire</SelectItem>
                      <SelectItem value="virement">Virement</SelectItem>
                      <SelectItem value="especes">Espèces</SelectItem>
                      <SelectItem value="cheque">Chèque</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Date de paiement</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !datePaiement && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {datePaiement ? format(datePaiement, "dd MMMM yyyy", { locale: fr }) : "Sélectionner une date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={datePaiement}
                      onSelect={setDatePaiement}
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label>Reste à payer</Label>
                <div className={cn(
                  "h-10 px-3 py-2 rounded-md border flex items-center font-medium",
                  80 - (parseFloat(formData.montant_paye) || 0) > 0
                    ? "bg-orange-50 text-orange-700 border-orange-200"
                    : "bg-green-50 text-green-700 border-green-200"
                )}>
                  {(80 - (parseFloat(formData.montant_paye) || 0)).toFixed(2)} €
                </div>
              </div>
            </div>
          )}

          {/* Prix de la formation et Paiement - Masqué pour repassage/passage examen et PA */}
          {formData.mode_financement === "personnel" && !["repassage-theorique", "repassage-pratique", "passage-pratique"].includes(formData.selected_formation) && !["pa-vtc", "pa-taxi"].includes(formData.type_apprenant) && (
            <div className="space-y-4">
              <h3 className="text-sm font-medium text-muted-foreground border-b pb-2">Informations financières</h3>
              <VirementsMatchBlock
                nom={formData.nom}
                prenom={formData.prenom}
                onApply={({ montant, date }) => {
                  setFormData({ ...formData, montant_paye: String(montant), moyen_paiement: "virement" });
                  if (date) setDatePaiement(new Date(date));
                }}
              />
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="prixFormation">Prix de la formation (€)</Label>
                  <Input 
                    id="prixFormation" 
                    type="number" 
                    placeholder="1299" 
                    value={formData.montant_ttc}
                    onChange={(e) => setFormData({ ...formData, montant_ttc: e.target.value })}
                    min="0"
                    step="0.01"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="montant_paye">Montant payé (€)</Label>
                  <Input 
                    id="montant_paye" 
                    type="number" 
                    placeholder="0" 
                    value={formData.montant_paye}
                    onChange={(e) => setFormData({ ...formData, montant_paye: e.target.value })}
                    min="0"
                    step="0.01"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="moyen_paiement">Moyen de paiement</Label>
                  <Select 
                    value={formData.moyen_paiement} 
                    onValueChange={(value) => setFormData({ ...formData, moyen_paiement: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Sélectionner..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="especes">Espèces</SelectItem>
                      <SelectItem value="cb">Carte bancaire</SelectItem>
                      <SelectItem value="cheque">Chèque</SelectItem>
                      <SelectItem value="virement">Virement</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Date de paiement</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal",
                          !datePaiement && "text-muted-foreground"
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {datePaiement ? format(datePaiement, "dd MMMM yyyy", { locale: fr }) : "Sélectionner une date"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={datePaiement}
                        onSelect={setDatePaiement}
                        initialFocus
                        className="pointer-events-auto"
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Reste à payer</Label>
                <div className={cn(
                  "h-10 px-3 py-2 rounded-md border flex items-center font-medium",
                  (parseFloat(formData.montant_ttc) || 0) - (parseFloat(formData.montant_paye) || 0) > 0
                    ? "bg-orange-50 text-orange-700 border-orange-200"
                    : "bg-green-50 text-green-700 border-green-200"
                )}>
                  {((parseFloat(formData.montant_ttc) || 0) - (parseFloat(formData.montant_paye) || 0)).toFixed(2)} €
                </div>
              </div>
            </div>
          )}

          {/* Accès cours en ligne - masqué pour Demande de carte VTC par équivalence */}
          {formData.selected_formation !== "demande-carte-vtc-equivalence" && (
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground border-b pb-2 flex items-center gap-2">
              <Monitor className="w-4 h-4" />
              Accès cours en ligne
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Date de début d'accès</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !dateDebutCours && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dateDebutCours ? format(dateDebutCours, "dd/MM/yyyy") : "Sélectionner"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={dateDebutCours} onSelect={setDateDebutCours} initialFocus locale={fr} className="pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label>Date de fin d'accès</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !dateFinCours && "text-muted-foreground")}>
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dateFinCours ? format(dateFinCours, "dd/MM/yyyy") : "Sélectionner"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={dateFinCours} onSelect={setDateFinCours} initialFocus locale={fr} className="pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-4">
              <div className="space-y-2">
                <Label htmlFor="heures_elearning">Heures à réaliser en e-learning</Label>
                <Input
                  id="heures_elearning"
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="Ex: 35"
                  value={formData.heures_elearning}
                  onChange={(e) => {
                    const el = e.target.value;
                    const pr = formData.heures_presentiel;
                    const pra = formData.heures_pratique;
                    const total = (parseFloat(el) || 0) + (parseFloat(pr) || 0) + (parseFloat(pra) || 0);
                    setFormData({
                      ...formData,
                      heures_elearning: el,
                      heures_totales: total > 0 ? total.toString() : formData.heures_totales,
                    });
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="heures_presentiel">Heures à réaliser en présentiel</Label>
                <Input
                  id="heures_presentiel"
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="Ex: 70"
                  value={formData.heures_presentiel}
                  onChange={(e) => {
                    const pr = e.target.value;
                    const el = formData.heures_elearning;
                    const pra = formData.heures_pratique;
                    const total = (parseFloat(el) || 0) + (parseFloat(pr) || 0) + (parseFloat(pra) || 0);
                    setFormData({
                      ...formData,
                      heures_presentiel: pr,
                      heures_totales: total > 0 ? total.toString() : formData.heures_totales,
                    });
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="heures_pratique">Heures à réaliser en pratique</Label>
                <Input
                  id="heures_pratique"
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="Ex: 20"
                  value={formData.heures_pratique}
                  onChange={(e) => {
                    const pra = e.target.value;
                    const el = formData.heures_elearning;
                    const pr = formData.heures_presentiel;
                    const total = (parseFloat(el) || 0) + (parseFloat(pr) || 0) + (parseFloat(pra) || 0);
                    setFormData({
                      ...formData,
                      heures_pratique: pra,
                      heures_totales: total > 0 ? total.toString() : formData.heures_totales,
                    });
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="heures_totales">Heures totales</Label>
                <Input
                  id="heures_totales"
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="Ex: 125"
                  value={formData.heures_totales}
                  onChange={(e) => {
                    const total = e.target.value;
                    // Répartition automatique pour les parcours e-learning standards
                    if (total === "66") {
                      setFormData({ ...formData, heures_totales: total, heures_elearning: "60", heures_pratique: "6" });
                      return;
                    }
                    if (total === "96") {
                      setFormData({ ...formData, heures_totales: total, heures_elearning: "90", heures_pratique: "6" });
                      return;
                    }
                    setFormData({ ...formData, heures_totales: total });
                  }}
                />
              </div>
            </div>

            {/* Modules de la formation — ordered like "Configurer l'accès cours" */}
            {(() => {
              // Determine formation type for module display
              const formationType = formData.type_apprenant || "";
              const formationConfig = FORMATION_MODULES[formationType];
              const formationModuleIds = new Set(formationConfig?.modules.map(m => m.id) || []);
              const additionalModules = ALL_MODULES.filter(m => MANAGED_IDS_CONFIG.has(m.id) && !formationModuleIds.has(m.id));

              return (
                <>
                  {formationConfig && (
                    <div className="space-y-1">
                      <Label>Modules de la formation</Label>
                      <div className="max-h-44 overflow-y-auto border rounded-md p-3 space-y-1 bg-muted/30">
                        {formationConfig.modules.map((mod) => (
                          <div key={mod.id} className="flex items-center gap-2 text-sm px-2 py-1">
                            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                            <span className="font-medium">{mod.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label>{formationConfig ? "Modules supplémentaires" : "Modules autorisés"}</Label>
                    <div className="max-h-44 overflow-y-auto border rounded-md p-3 space-y-2">
                      {(formationConfig ? additionalModules : ALL_MODULES.filter(m => MANAGED_IDS_CONFIG.has(m.id))).map((mod) => {
                        const isChecked = effectiveModulesAutorises.includes(mod.id);
                        return (
                          <label key={mod.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-muted/50 rounded px-2 py-1">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={(checked) => {
                                setHasTouchedModules(true);
                                const baseModules = (modulesAutorises.length > 0 || hasTouchedModules)
                                  ? modulesAutorises
                                  : fallbackDefaultModules;
                                const nextModules = checked
                                  ? Array.from(new Set([...baseModules, mod.id]))
                                  : baseModules.filter(id => id !== mod.id);
                                setModulesAutorises(nextModules);
                              }}
                            />
                            <span className={cn(!isChecked && "text-muted-foreground")}>{mod.nom}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
          )}


          {/* Abandon */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground border-b pb-2">Abandon</h3>
            <div className="flex items-center gap-2">
              <Checkbox
                id="abandonnee"
                checked={abandonnee}
                onCheckedChange={(checked) => setAbandonnee(checked === true)}
              />
              <Label htmlFor="abandonnee" className="cursor-pointer">
                L'apprenant a abandonné la formation
              </Label>
            </div>
            {abandonnee && (
              <div className="space-y-2">
                <Label htmlFor="date_abandon">Date d'abandon</Label>
                <Input
                  id="date_abandon"
                  type="date"
                  value={dateAbandon}
                  onChange={(e) => setDateAbandon(e.target.value)}
                />
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground border-b pb-2">Notes</h3>
            <div className="space-y-2">
              <Label htmlFor="notes">Notes et commentaires</Label>
              <textarea 
                id="notes" 
                className="w-full min-h-[80px] px-3 py-2 rounded-md border border-input bg-background text-sm resize-y"
                placeholder="Notes internes sur cet apprenant..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Enregistrer
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
