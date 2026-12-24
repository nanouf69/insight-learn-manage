import { ChoixPratiqueBadges } from "@/components/crm/apprenant-sections/ChoixPratiqueBadges";
import { SignaturesPlanningResume } from "./apprenant-sections/SignaturesPlanningResume";
import { ReactiverPlateformeTab } from "./apprenant-sections/ReactiverPlateformeTab";
import { useState, useEffect, useMemo, useRef } from "react";
import { AttestationFinFormationTab } from "@/components/crm/attestation-fin-validee/AttestationFinFormationTab";
import { RemarquesApprenant } from "@/components/crm/apprenant-sections/RemarquesApprenant";
import { useNavigate } from "react-router-dom";
import { EdofFinFormationTab } from "@/components/crm/apprenant-sections/EdofFinFormationTab";
import { EdofStatutInfos } from "@/components/crm/apprenant-sections/EdofStatutInfos";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, User, FileText, BookOpen, Calendar, Mail, Phone, MapPin, CreditCard, Edit2, Download, CheckCircle2, XCircle, Plus, CalendarIcon, Pencil, KeyRound, Loader2, Copy, Monitor, Send, BarChart3, Trash2, AlertTriangle, Eye, Sun, Moon, Users } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { MODULES_DATA, FORMATIONS, type FormationId } from "@/components/cours-en-ligne/formations-data";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parse } from "date-fns";
import { fr } from "date-fns/locale";
import { parseDateRange } from "@/lib/parseDateRange";
import { formatDateFROrRaw } from "@/lib/safeDateParse";
import { toast } from "sonner";
import { AjouterFormationDialog } from "./AjouterFormationDialog";
import { BoutonCompteDossier, DossiersPersonne } from "./DossiersPersonne";
import { AlertesInscription } from "@/components/shared/AlertesInscription";
import { RegrouperFichesDialog } from "./RegrouperFichesDialog";
import { DocumentsFormation } from "./apprenant-sections/DocumentsFormation";
import { DocumentsDossier } from "./apprenant-sections/DocumentsDossier";
import { DocumentsInscription } from "./apprenant-sections/DocumentsInscription";
import { ExamensSection } from "./apprenant-sections/ExamensSection";
import { PreuvesExamensBlancsCard } from "./apprenant-sections/PreuvesExamensBlancsCard";
import { EmailsSection } from "./apprenant-sections/EmailsSection";
import { SignaturesManquantesTab } from "./apprenant-sections/SignaturesManquantesTab";
import { DevisSection } from "./apprenant-sections/DevisSection";
import { ContratFormationSection } from "./apprenant-sections/ContratFormationSection";
import { ResetCoursTab } from "./apprenant-sections/ResetCoursTab";
import { DocumentsCompletes } from "./apprenant-sections/DocumentsCompletes";
import { ControleQualiteTab } from "./apprenant-sections/ControleQualiteTab";
import ExamensBlancsResetTab from "./apprenant-sections/ExamensBlancsResetTab";
import { ResultatsApprenantTab } from "./apprenant-sections/ResultatsApprenantTab";
import { AccessDiagnosticTab } from "./apprenant-sections/AccessDiagnosticTab";
import { CompteStatutBadge } from "./apprenant-sections/CompteStatutBadge";
import { DesactiverCompteButton } from "./apprenant-sections/DesactiverCompteButton";
import { reouvrirApresConfiguration } from "./apprenant-sections/desactiverCompte";
import { AlerteRetractationBadge } from "./apprenant-sections/AlerteRetractationBadge";
import { SuiviEcranTab } from "./apprenant-sections/SuiviEcranTab";
import ApprenantActivityReport from "@/components/cours-en-ligne/ApprenantActivityReport";
import CoursPublic from "@/pages/CoursPublic";
import { ReleveHeuresHorsFormationTab } from "./apprenant-sections/ReleveHeuresHorsFormationTab";
import { SessionsTab } from "./apprenant-sections/SessionsTab";
import { ApprenantEditForm } from "@/components/apprenants/ApprenantEditForm";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { getAvatarUrl } from "@/lib/avatarUrl";
import { FinancementApprenantCard } from "@/components/crm/apprenant-sections/FinancementApprenantCard";
import { useApprenantTauxRealisation } from "@/hooks/useApprenantTauxRealisation";
import { useCandidatModules } from "@/hooks/useCandidatModules";
import { useCrmDossierRefresh } from "@/hooks/useCrmDossierRefresh";
import { HeuresPresentielValidees } from "@/components/crm/apprenant-sections/HeuresPresentielValidees";
import { JalonsPonderesCard } from "@/components/crm/apprenant-sections/JalonsPonderesCard";
import { formatLearningHours } from "@/lib/elearningRequiredHours";
import { seuilElearning } from '@/lib/seuilElearning';
import { regleSuiviFormation } from "@/lib/suiviFormationIndicateurs";
import { tauxTotalPresence } from "@/lib/tauxTotalPresence";
import { modeFormationAffichage } from "@/lib/modeFormationAffichage";
import { TauxPresenceSessionsCard, useTauxPresenceHeures } from "@/components/crm/TauxPresenceSessionsCard";

import { ALL_MODULES, FORMATION_MODULES, MANAGED_MODULE_IDS, DEFAULT_MODULES_BY_TYPE } from "@/components/cours-en-ligne/modules-config";
import { readEdgeFunctionError } from "@/lib/edgeFunctionError";


// Derive ordered formation modules from shared config
const ORDERED_FORMATION_MODULES = Object.fromEntries(
  Object.entries(FORMATION_MODULES).map(([k, v]) => [k, v.modules])
);

function CoursAttribution({ apprenant, apprenantId, effectiveModules, activeFormationType, selectedFormationForModules, setSelectedFormationForModules, queryClient }: any) {
  const [localModules, setLocalModules] = useState<number[]>(effectiveModules);
  const [saving, setSaving] = useState(false);
  const moduleBaseline = useRef({ apprenantId, modules: effectiveModules.join(",") });

  useEffect(() => {
    const previous = moduleBaseline.current;
    setLocalModules((current) => previous.apprenantId !== apprenantId || current.join(",") === previous.modules
      ? effectiveModules : current);
    moduleBaseline.current = { apprenantId, modules: effectiveModules.join(",") };
  }, [apprenantId, effectiveModules.join(",")]);

  const toggleModule = (id: number) => {
    setLocalModules((prev: number[]) =>
      prev.includes(id) ? prev.filter((m: number) => m !== id) : [...prev, id]
    );
  };

  const saveModules = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("apprenants")
      .update({ modules_autorises: localModules } as any)
      .eq("id", apprenantId);
    setSaving(false);
    if (error) {
      toast.error("Erreur lors de la sauvegarde");
    } else {
      toast.success("Modules sauvegardés");
      queryClient.invalidateQueries({ queryKey: ["apprenant-detail", apprenantId] });
    }
  };

  const applyPreset = (type: string) => {
    const preset = DEFAULT_MODULES_BY_TYPE[type];
    if (preset) {
      setLocalModules(preset);
      setSelectedFormationForModules(type);
    }
  };

  const hasChanges = JSON.stringify([...localModules].sort()) !== JSON.stringify([...effectiveModules].sort());

  // Get ordered formation modules for the selected formation
  const formationModules = selectedFormationForModules ? ORDERED_FORMATION_MODULES[selectedFormationForModules] || [] : [];
  const formationModuleIds = new Set(formationModules.map(m => m.id));

  // Extra modules = managed modules NOT in the formation
  const extraModules = MODULES_DATA.filter(m => MANAGED_MODULE_IDS.has(m.id) && !formationModuleIds.has(m.id));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BookOpen className="w-5 h-5" />
          Attribuer les cours
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Attribution rapide :</span>
          <Select value={selectedFormationForModules || ""} onValueChange={(val) => applyPreset(val)}>
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder="Choisir une formation" />
            </SelectTrigger>
            <SelectContent>
              {Object.keys(DEFAULT_MODULES_BY_TYPE).map((type) => (
                <SelectItem key={type} value={type}>
                  {type.toUpperCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Formation modules — ordered as in Formations tab */}
        {selectedFormationForModules && formationModules.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">Modules de la formation</p>
            <div className="border rounded-md p-3 space-y-1 bg-muted/30">
              {formationModules.map((mod) => (
                <label key={mod.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-muted/50 rounded px-2 py-1">
                  <Checkbox
                    checked={localModules.includes(mod.id)}
                    onCheckedChange={() => toggleModule(mod.id)}
                  />
                  <span className={cn("font-medium", !localModules.includes(mod.id) && "text-muted-foreground")}>
                    {mod.label}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Extra modules */}
        <div className="space-y-1">
          <p className="text-sm font-medium text-muted-foreground">Modules supplémentaires à ajouter</p>
          <div className="max-h-[250px] overflow-y-auto border rounded-md p-3 space-y-1">
            {extraModules.map((mod) => (
              <label key={mod.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-muted/50 rounded px-2 py-1">
                <Checkbox
                  checked={localModules.includes(mod.id)}
                  onCheckedChange={() => toggleModule(mod.id)}
                />
                <span className={cn(!localModules.includes(mod.id) && "text-muted-foreground")}>
                  {mod.nom}
                </span>
              </label>
            ))}
          </div>
        </div>

        {hasChanges && (
          <Button onClick={saveModules} disabled={saving}>
            {saving ? "Sauvegarde..." : "Sauvegarder les modules"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}



interface ApprenantDetailPageProps {
  apprenantId: string;
  onBack: () => void;
  /** Ouvre un autre dossier de formation de la même personne. */
  onOuvrirDossier?: (apprenantId: string) => void;
}

const typeLabels: Record<string, string> = {
  'vtc': 'VTC',
  'vtc-e': 'VTC E',
  'taxi': 'TAXI',
  'taxi-e': 'TAXI E',
  'ta': 'TA',
  'ta-e': 'TA E',
  'va': 'VA',
  'va-e': 'VA E',
};

const financementLabels: Record<string, string> = {
  'personnel': 'Personnel',
  'cpf': 'CPF',
  'cpf-a': 'CPF A',
  'opco': 'OPCO',
  'france-travail': 'France Travail',
  'entreprise': 'Entreprise',
};

const formationLabels: Record<string, string> = {
  'vtc': 'Formation VTC (sans examen) - 1 099 €',
  'vtc-exam': 'Formation VTC avec frais d\'examen - 1 599 €',
  'taxi': 'Formation TAXI (sans examen) - 1 299 €',
  'taxi-exam': 'Formation TAXI avec frais d\'examen - 1 799 €',
  'passerelle-taxi': 'Formation TAXI pour chauffeur VTC (TA) - 999 €',
  'vtc-elearning-1099': 'Formation VTC (E-learning) - 1 099 €',
  'vtc-elearning': 'Formation VTC avec examen (E-learning) - 1 599 €',
  'taxi-elearning': 'Formation TAXI (E-learning) - 1 299 €',
  'passerelle-taxi-elearning': 'Formation TA (E-learning) - 999 €',
  'passerelle-vtc-elearning': 'Formation VA (E-learning) - 499 €',
  'vtc-e-presentiel': 'Formation VTC E-learning + Présentiel - 1 599 €',
  'taxi-e-presentiel': 'Formation TAXI E-learning + Présentiel - 1 799 €',
  'ta-e-presentiel': 'Formation TA E-learning + Présentiel - 999 €',
  'demande-carte-vtc-equivalence': 'Demande de carte VTC par équivalence - 100 €',
  'pratique-taxi': 'Formation pratique TAXI - 299 €',
  'pratique-vtc': 'Formation pratique VTC - 249 €',
};

const creneauLabels: Record<string, string> = {
  'matin': 'Formation en matinée (8h - 12h)',
  'apres-midi': 'Formation en après-midi (13h - 17h)',
  'soiree': 'Formation en soirée (17h - 21h)',
  'journee': 'Formation en journée (8h - 17h)',
  'elearning': 'Formation en ligne',
  'repassage': 'Repassage',
  'pas-encore-choisi': 'Pas encore choisi',
};

const COMPTE_FORMATIONS = [
  { id: "vtc", label: "VTC (Présentiel)" },
  { id: "vtc-e", label: "VTC E-learning" },
  { id: "taxi", label: "TAXI (Présentiel)" },
  { id: "taxi-e", label: "TAXI E-learning" },
  { id: "ta", label: "TA (Présentiel)" },
  { id: "ta-e", label: "TA E-learning" },
  { id: "va", label: "VA (Présentiel)" },
  { id: "va-e", label: "VA E-learning" },
  { id: "continue-vtc", label: "FC VTC — Formation Continue VTC" },
  { id: "continue-taxi", label: "FC TAXI — Formation Continue TAXI" },
  { id: "pratique-taxi", label: "Formation pratique TAXI" },
  { id: "pratique-vtc", label: "Formation pratique VTC" },
] as const;

const ACCOUNT_FORMATION_TO_TYPE: Record<string, string> = {
  vtc: "vtc",
  "vtc-e": "vtc-e",
  taxi: "taxi",
  "taxi-e": "taxi-e",
  ta: "ta",
  "ta-e": "ta-e",
  va: "va",
  "va-e": "va-e",
  "continue-vtc": "continue-vtc",
  "continue-taxi": "continue-taxi",
  "pratique-taxi": "taxi",
  "pratique-vtc": "vtc",
};

const ACCOUNT_FORMATION_TO_DB_FORMATION: Record<string, string> = {
  vtc: "vtc",
  "vtc-e": "vtc-elearning",
  taxi: "taxi",
  "taxi-e": "taxi-elearning",
  ta: "passerelle-taxi",
  "ta-e": "passerelle-taxi-elearning",
  va: "passerelle-vtc-elearning",
  "va-e": "passerelle-vtc-elearning",
  "continue-vtc": "continue-vtc",
  "continue-taxi": "continue-taxi",
  "pratique-taxi": "taxi",
  "pratique-vtc": "vtc",
};

const FORMATION_TO_TYPE: Record<string, string> = {
  "vtc": "vtc", "vtc-exam": "vtc",
  "taxi": "taxi", "taxi-exam": "taxi",
  "passerelle-taxi": "ta",
  "vtc-elearning-1099": "vtc-e", "vtc-elearning": "vtc-e",
  "taxi-elearning": "taxi-e",
  "passerelle-taxi-elearning": "ta-e",
  "passerelle-vtc-elearning": "va-e",
  "vtc-e-presentiel": "vtc-e-presentiel",
  "taxi-e-presentiel": "taxi-e-presentiel",
  "ta-e-presentiel": "ta-e-presentiel",
};

export default function ApprenantDetailPage({ apprenantId, onBack, onOuvrirDossier }: ApprenantDetailPageProps) {
  const [showAddFormation, setShowAddFormation] = useState(false);
  const [showRegrouper, setShowRegrouper] = useState(false);
  const queryClient = useQueryClient();
  const [compteRefresh, setCompteRefresh] = useState(0);
  const refreshCompte = () => {
    setCompteRefresh(value => value + 1);
    void queryClient.invalidateQueries({ queryKey: ["apprenant-detail", apprenantId] });
    void queryClient.invalidateQueries({ queryKey: ["compte-desactivation", apprenantId] });
  };
  useCrmDossierRefresh(apprenantId);
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("infos");
  const [demandeApercuRelance, setDemandeApercuRelance] = useState(0);
  const accessTabRef = useRef<HTMLDivElement>(null);
  const openAccessTab = () => {
    setActiveTab("reactivation-plateforme");
    requestAnimationFrame(() => accessTabRef.current?.scrollIntoView({ block: "start" }));
  };
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showSoftDeleteDialog, setShowSoftDeleteDialog] = useState(false);
  const [softDeleting, setSoftDeleting] = useState(false);
  const [selectedFormationForModules, setSelectedFormationForModules] = useState("");
  const [selectedFormationForAccount, setSelectedFormationForAccount] = useState("");
  const [accountStartDate, setAccountStartDate] = useState("");
  const [accountEndDate, setAccountEndDate] = useState("");
  const [accountExtraModules, setAccountExtraModules] = useState<number[]>([]);
  const [generatedPassword, setGeneratedPassword] = useState("");
  const [generatedPasswordEmailFailed, setGeneratedPasswordEmailFailed] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [resendingCredentials, setResendingCredentials] = useState(false);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);

  const normalizeTypeApprenant = (val: string | undefined | null): string => {
    if (!val) return "";
    return val.toLowerCase().trim();
  };

  const { data: apprenant, isLoading, error: fetchError } = useQuery({
    queryKey: ["apprenant-detail", apprenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("apprenants")
        .select("*")
        .eq("id", apprenantId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });

  const { data: tauxData, isError: tauxErreur } = useApprenantTauxRealisation(apprenantId, apprenant);
  const modulesQuery = useCandidatModules(apprenantId);
  const modulesProgression = !modulesQuery.isError && !modulesQuery.isFetching && modulesQuery.data?.etat === "ok" ? modulesQuery.data : null;
  // Lecture en erreur : aucun ancien taux affiché, jamais un faux 0 h.
  const tauxBrut = tauxErreur ? null : tauxData;
  const presenceHeures = useTauxPresenceHeures(apprenantId, !!apprenant && !!regleSuiviFormation(apprenant).filiere, regleSuiviFormation(apprenant).filiere);
  const taux = useMemo(() => {
    const d = presenceHeures.data;
    if (!tauxBrut) return tauxBrut;
    if (!tauxBrut.totalParSignatures) {
      const presence = tauxTotalPresence(d);
      return presence ? { ...tauxBrut, reqPresentiel: presence.prevues, pctPresentiel: Math.min(100, tauxBrut.donePresentiel / presence.prevues * 100) } : tauxBrut;
    }
    const total = tauxTotalPresence(d);
    if (!total) return { ...tauxBrut, pctTotal: 0, signatures: { ...(tauxBrut.signatures as any), taux: null, raison: presenceHeures.erreur ? "Indisponible (lecture impossible)" : "Chargement des présences session et pratique…" } };
    const { faites, prevues, pct, pratiquePrevues } = total;
    // Formation présentielle : taux présentiel = heures signées / heures prévues, pondéré par les heures de chaque part
    // (session + pratique) pour rester cohérent avec la ligne d'heures affichée : 60 h / 66 h = 91 %, jamais 50 %.
    const f = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
    return { ...tauxBrut, reqPresentiel: prevues, donePresentiel: faites, pctPresentiel: pct, reqTotal: prevues, pctTotal: pct, signatures: { ...(tauxBrut.signatures as any), taux: pct, raison: `${f(faites)} h prouvées / ${f(prevues)} h prévues (session ${f(d?.session.faites ?? 0)}/${f(d?.session.prevues ?? 0)} h + pratique ${f(d?.pratique.faites ?? 0)}/${f(pratiquePrevues)} h)${d?.admin.revue.length ? ' — validation administrative à vérifier (créneau non précisé)' : ''}` } };
  }, [tauxBrut, presenceHeures.data, presenceHeures.erreur]);

  const { data: photoDoc } = useQuery({
    queryKey: ['apprenant-photo', apprenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('documents_inscription')
        .select('url, nom_fichier')
        .eq('apprenant_id', apprenantId)
        .eq('type_document', 'photo_identite')
        .in('statut', ['valid', 'recu'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.error('Erreur récupération photo:', error);
        return null;
      }

      if (!data?.url) return null;

      const isPdf = data.nom_fichier?.toLowerCase().endsWith('.pdf') || data.url.toLowerCase().endsWith('.pdf');
      if (isPdf) return null;

      // Le bucket documents-inscription est privé : on doit signer l'URL pour afficher la photo.
      if (data.url.startsWith('http')) {
        return { url: data.url };
      }
      const { data: signed, error: signErr } = await supabase.storage
        .from('documents-inscription')
        .createSignedUrl(data.url, 3600);
      if (signErr || !signed?.signedUrl) {
        console.error('Signed URL error (photo):', signErr);
        return null;
      }
      return { url: signed.signedUrl };
    },
    enabled: !!apprenantId,
    staleTime: 0,
  });

  const { data: apprenantSessions } = useQuery({
    queryKey: ["apprenant-sessions", apprenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("session_apprenants")
        .select("liste_attente, heure_debut_personnalisee, sessions:session_id (id, nom, date_debut, date_fin, type_session, lieu, statut, heure_debut, heure_fin)")
        .eq("apprenant_id", apprenantId);
      if (error) return [];
      return (data ?? [])
        .map((r: any) => ({ ...r.sessions, heure_debut_personnalisee: r.heure_debut_personnalisee, liste_attente: r.liste_attente }))
        .filter(Boolean)
        .sort((a: any, b: any) => (b.date_debut || "").localeCompare(a.date_debut || ""));
    },
    enabled: !!apprenantId,
  });


  const rawModules = (apprenant as any)?.modules_autorises;
  const hasStoredModulesArray = Array.isArray(rawModules);
  const currentModules: number[] = hasStoredModulesArray
    ? rawModules.map((id: any) => Number(id)).filter((id: number) => Number.isFinite(id))
    : [];

  const primaryType = normalizeTypeApprenant((((apprenant as any)?.type_apprenant || "") as string).split(" + ")[0]);
  const formationKey = ((((apprenant as any)?.formation_choisie || "") as string).split(" + ")[0]);
  const fallbackTypeFromFormation = normalizeTypeApprenant(FORMATION_TO_TYPE[formationKey]);
  const resolvedTypeFromApprenant = primaryType || fallbackTypeFromFormation;
  const activeFormationType = selectedFormationForModules || resolvedTypeFromApprenant;

  const fallbackDefaultModules = DEFAULT_MODULES_BY_TYPE[resolvedTypeFromApprenant] || [];
  const effectiveModules = currentModules.length > 0 ? currentModules : fallbackDefaultModules;
  const fallbackSignature = fallbackDefaultModules.join(",");

  const inferredAccountFormationId = useMemo(() => {
    const t = (resolvedTypeFromApprenant || "").toLowerCase().trim();
    const exact = COMPTE_FORMATIONS.find((f) => f.id === t);
    if (exact) return exact.id as string;
    if (t.includes("pa taxi") || t.includes("continue-taxi")) return "continue-taxi";
    if (t.includes("pa vtc") || t.includes("continue-vtc")) return "continue-vtc";
    const elearning = t.endsWith("-e") || t.includes("e-learning") || t.includes("elearning");
    if (t.startsWith("taxi")) return elearning ? "taxi-e" : "taxi";
    if (t.startsWith("ta")) return elearning ? "ta-e" : "ta";
    if (t.startsWith("va")) return elearning ? "va-e" : "va";
    return elearning ? "vtc-e" : "vtc";
  }, [resolvedTypeFromApprenant]);

  const accountBaseModules = useMemo(() => {
    const selected = selectedFormationForAccount || inferredAccountFormationId;
    return DEFAULT_MODULES_BY_TYPE[selected] || [] as number[];
  }, [inferredAccountFormationId, selectedFormationForAccount]);

  const accountAdditionalModuleChoices = useMemo(
    () => MODULES_DATA.filter((m) => MANAGED_MODULE_IDS.has(m.id) && !accountBaseModules.includes(m.id)),
    [accountBaseModules]
  );

  const toggleAccountExtraModule = (id: number) => {
    setAccountExtraModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  useEffect(() => {
    setSelectedFormationForModules("");
  }, [apprenantId]);

  useEffect(() => {
    if (!selectedFormationForModules && resolvedTypeFromApprenant) {
      setSelectedFormationForModules(resolvedTypeFromApprenant);
    }
  }, [resolvedTypeFromApprenant, selectedFormationForModules]);

  // Format des cours théoriques (journée / soir) d'après les horaires réels des sessions.
  const formatsCours = useMemo((): string[] => {
    const formats: string[] = [];
    for (const s of apprenantSessions ?? []) {
      if (!s || (s as any).liste_attente === true) continue;
      const type = String((s as any).type_session ?? "").toLowerCase();
      if (!type.includes("theorique")) continue;
      if (/annul/i.test(String((s as any).statut ?? ""))) continue;
      const h = String((s as any).heure_debut_personnalisee ?? (s as any).heure_debut ?? "").slice(0, 5);
      if (!/^\d{2}:\d{2}$/.test(h)) continue;
      const format = h >= "17:00" ? "Cours du soir" : "Cours de journée";
      if (!formats.includes(format)) formats.push(format);
    }
    return formats;
  }, [apprenantSessions]);

  const createDialogInitialized = useRef(false);
  useEffect(() => {
    if (!showCreateDialog) {
      createDialogInitialized.current = false;
      return;
    }
    if (createDialogInitialized.current) return;
    if (!apprenant) return;
    createDialogInitialized.current = true;
    setSelectedFormationForAccount(inferredAccountFormationId);
    setAccountStartDate(((apprenant as any)?.date_debut_cours_en_ligne as string) || ((apprenant as any)?.date_debut_formation as string) || "");
    setAccountEndDate(((apprenant as any)?.date_fin_cours_en_ligne as string) || ((apprenant as any)?.date_fin_formation as string) || "");
    setAccountExtraModules([]);
    setGeneratedPassword("");
    setGeneratedPasswordEmailFailed(false);
  }, [apprenant, inferredAccountFormationId, showCreateDialog]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!apprenant) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Apprenant non trouvé</p>
        <Button variant="outline" onClick={onBack} className="mt-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Retour
        </Button>
      </div>
    );
  }

  const initials = `${apprenant.prenom?.[0] || ''}${apprenant.nom?.[0] || ''}`.toUpperCase();
  const solde = (apprenant.montant_ttc || 0) - (apprenant.montant_paye || 0);
  const hasExistingAccount = Boolean((apprenant as any).auth_user_id);

  return (
    <div className="space-y-6 animate-fade-in">
      <SignaturesPlanningResume apprenant={apprenant} />
      {/* Header : les actions passent sous l'identité pour ne jamais écraser le nom. */}
      <div className="space-y-4">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" onClick={onBack}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex items-start gap-4 flex-1 min-w-0">
            <Avatar className="w-16 h-16 shrink-0">
              <AvatarImage
                src={photoDoc?.url || getAvatarUrl(apprenant.prenom, apprenant.nom, apprenant.civilite)}
                className="object-cover"
              />
              <AvatarFallback className="text-lg">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-1 min-w-0">
                <h1 className="text-2xl font-bold text-foreground select-text break-words min-w-0 leading-tight">
                  {apprenant.civilite} {apprenant.prenom} {apprenant.nom}
                </h1>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  aria-label="Copier le nom de famille"
                  title="Copier le nom de famille"
                  disabled={!apprenant.nom?.trim()}
                  onClick={async () => {
                    const nomFamille = apprenant.nom?.trim() ?? "";
                    try {
                      await navigator.clipboard.writeText(nomFamille);
                      toast.success("Nom de famille copié");
                    } catch {
                      toast.error("Copie impossible : sélectionnez le nom pour le copier.");
                    }
                  }}
                >
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <Badge variant="secondary">
                  {typeLabels[apprenant.type_apprenant || ''] || apprenant.type_apprenant || '-'}
                </Badge>
                <Badge variant="outline" className="font-semibold">
                  Formation : {modeFormationAffichage(apprenant).libelle}
                </Badge>
                <Badge variant="outline">
                  {financementLabels[apprenant.mode_financement || ''] || apprenant.mode_financement || '-'}
                </Badge>
                <AlerteRetractationBadge apprenantId={apprenant.id} modeFinancement={apprenant.mode_financement} />
                {formatsCours.map((f) => (
                  <Badge key={f} variant="outline" className="gap-1">
                    {f === "Cours du soir" ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
                    {f}
                  </Badge>
                ))}
                {([
                  ["Théorie", (apprenant as any).resultat_examen],
                  ["Pratique", (apprenant as any).resultat_examen_pratique],
                ] as const).map(([label, r]) => {
                  const v = String(r || "").toLowerCase();
                  const txt = v === "oui" ? "réussie" : v === "non" ? "non réussie" : v === "absent" ? "absent" : v === "deplace" ? "déplacé" : "en attente";
                  if (label === "Théorie") return (
                    <Button
                      key={label}
                      size="sm"
                      variant={v === "non" ? "destructive" : v === "oui" ? "default" : "outline"}
                      className="h-auto rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      title="Voir l’admissibilité dans Examens et Réussite"
                      onClick={() => navigate(`/?section=examens&candidat_resultat=${encodeURIComponent(apprenant.id)}`)}
                    >{label} : {txt}</Button>
                  );
                  return (
                    <Badge
                      key={label}
                      variant={v === "non" ? "destructive" : v === "oui" ? "default" : "outline"}
                      className="gap-1"
                    >
                      {label} : {txt}
                    </Badge>
                  );
                })}
                <ChoixPratiqueBadges apprenantId={apprenant.id} dateExamen={apprenant.date_examen_theorique} resultatTheorique={apprenant.resultat_examen} />
                <Button variant="outline" size="sm" onClick={openAccessTab}>
                  <Calendar className="h-4 w-4 mr-2 shrink-0" />Ajouter un mois d’accès
                </Button>
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CompteStatutBadge key={`${apprenantId}-${compteRefresh}`} apprenant={apprenant} />
          {hasExistingAccount && (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={resendingCredentials}
                onClick={async () => {
                  setResendingCredentials(true);
                  try {
                    const { data, error } = await supabase.functions.invoke("resend-credentials", {
                      body: { apprenant_id: apprenantId, debloquer: true, mode: "reset_link" },
                    });
                    if (error) throw error;
                    if (!(data as any)?.emailSent) throw new Error((data as any)?.message || "Envoi email impossible");
                    toast.success("Lien sécurisé envoyé par email à l'apprenant");
                  } catch (err: any) {
                    toast.error(await readEdgeFunctionError(err, "Erreur lors de l'envoi"));
                  } finally {
                    setResendingCredentials(false);
                  }
                }}
              >
                {resendingCredentials ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                Envoyer le lien d'accès
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={resendingCredentials}
                onClick={() => { setGeneratedPassword(""); setGeneratedPasswordEmailFailed(false); setShowPasswordDialog(true); }}
              >
                {resendingCredentials ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
                  Voir / réinitialiser le mot de passe
              </Button>
            </>
          )}
          <BoutonCompteDossier
            apprenant={{ id: apprenantId, auth_user_id: (apprenant as any).auth_user_id, dossier_principal_id: (apprenant as any).dossier_principal_id }}
            onConfigurer={() => setShowCreateDialog(true)}
          />
          {apprenant.auth_user_id && <DesactiverCompteButton apprenantId={apprenantId} authUserId={apprenant.auth_user_id} nom={`${apprenant.prenom} ${apprenant.nom}`} onDesactive={refreshCompte} />}
          <Button variant="outline" size="sm" onClick={() => setShowEditDialog(true)}>
            <Pencil className="w-4 h-4 mr-2" />
            Modifier
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowAddFormation(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Ajouter une formation
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowRegrouper(true)}>
            <Users className="w-4 h-4 mr-2" />
            Regrouper les fiches
          </Button>
          <Button
            variant={(apprenant as any).abandonnee ? "default" : "outline"}
            size="sm"
            className={(apprenant as any).abandonnee ? "" : "text-destructive border-destructive/40 hover:bg-destructive/10"}
            onClick={async () => {
              const annule = (apprenant as any).abandonnee === true;
              const msg = annule
                ? `Rétablir l'inscription de ${apprenant.prenom} ${apprenant.nom} ? Il réapparaîtra dans Examens et Réussite et dans ses sessions.`
                : `Annuler l'inscription de ${apprenant.prenom} ${apprenant.nom} ? Il n'apparaîtra plus dans Examens et Réussite ni dans ses sessions (aucune donnée supprimée, réversible).`;
              if (!window.confirm(msg)) return;
              const { error } = await supabase
                .from("apprenants")
                .update({ abandonnee: !annule, date_abandon: annule ? null : new Date().toISOString().slice(0, 10) } as any)
                .eq("id", apprenantId);
              if (error) { toast.error("Erreur : " + error.message); return; }
              toast.success(annule ? "Inscription rétablie" : "Inscription annulée");
              queryClient.invalidateQueries({ queryKey: ["apprenant-detail", apprenantId] });
              queryClient.invalidateQueries({ queryKey: ["apprenants-examen"] });
              queryClient.invalidateQueries({ queryKey: ["session-apprenants"] });
              queryClient.invalidateQueries({ queryKey: ["session-apprenants-search"] });
            }}
          >
            <AlertTriangle className="w-4 h-4 mr-2" />
            {(apprenant as any).abandonnee ? "Inscription annulée — Rétablir" : "Annuler l'inscription"}
          </Button>
          <Button 
            variant="ghost" 
            size="sm" 
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={() => setShowSoftDeleteDialog(true)}
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Corbeille
          </Button>
        </div>
      </div>

      <DossiersPersonne apprenantId={apprenantId} principalId={(apprenant as any).dossier_principal_id ?? null} onOuvrirDossier={onOuvrirDossier} />
      <AlertesInscription apprenantIds={[apprenantId]} className="mb-4" />
      <RegrouperFichesDialog
        open={showRegrouper}
        onOpenChange={setShowRegrouper}
        apprenant={{ id: apprenantId, prenom: apprenant.prenom, nom: apprenant.nom }}
      />
      <AjouterFormationDialog
        open={showAddFormation}
        onOpenChange={setShowAddFormation}
        apprenant={{ id: apprenantId, prenom: apprenant.prenom, nom: apprenant.nom }}
      />

      {(apprenant as any).abandonnee === true && (
        <div className="rounded-lg border-2 border-destructive bg-destructive/10 px-4 py-3 flex flex-wrap items-center gap-3">
          <AlertTriangle className="w-9 h-9 text-destructive shrink-0" />
          <div>
            <div className="text-3xl font-extrabold uppercase tracking-wide text-destructive leading-none">
              Inscription annulée
            </div>
            {(() => {
              const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String((apprenant as any).date_abandon ?? ""));
              if (!m) return null;
              return (
                <div className="mt-1.5 text-sm font-semibold text-destructive">
                  Annulée le {m[3]}/{m[2]}/{m[1]}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Taux de réalisation (mêmes valeurs que le relevé de connexions) */}

      {tauxErreur && (
        <div className="w-full rounded-lg border border-destructive/40 bg-card px-4 py-3 text-sm text-destructive">
          Taux de réalisation indisponible : une source d'heures n'a pas pu être lue. Aucun chiffre n'est affiché pour éviter un faux zéro.
        </div>
      )}
      {taux && (
        <div className="w-full rounded-lg border bg-card shadow-sm px-4 py-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Modules (jalons)", pct: modulesProgression && modulesProgression.total > 0 ? Math.round((modulesProgression.termines / modulesProgression.total) * 100) : 0, done: modulesProgression?.termines, req: modulesProgression?.total, strong: false, unit: "modules" },
              { label: "Taux e-learning", pct: taux.pctElearning, done: taux.doneElearning, req: taux.reqElearning, strong: false },
              { label: "Taux présentiel", pct: taux.pctPresentiel, done: taux.donePresentiel, req: taux.reqPresentiel, strong: false },
              { label: "TAUX TOTAL", pct: taux.pctTotal, done: taux.totalParSignatures ? taux.donePresentiel : taux.doneElearning + taux.donePresentiel, req: taux.reqTotal, strong: true },
            ].map((t) => (
              <div key={t.label} data-indicateur={t.label}>
              <div
                className={`rounded-md px-3 py-2 ${t.strong ? "bg-primary/10 border border-primary/30" : "bg-muted/50"}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`text-xs uppercase tracking-wide ${t.strong && taux.totalParSignatures ? "text-destructive font-semibold" : t.strong ? "text-primary font-semibold" : "text-muted-foreground"}`}>
                    {t.label}
                  </span>
                  <span className={`text-lg font-bold ${t.strong && taux.totalParSignatures ? "text-destructive" : t.strong ? "text-primary" : "text-foreground"}`}>{t.strong && taux.totalParSignatures && taux.signatures?.taux == null ? "—" : (t as any).unit === "modules" && !modulesProgression ? "—" : `${t.pct.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}%`}</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-border overflow-hidden">
                  <div
                    className={`h-full rounded-full ${t.strong && taux.totalParSignatures ? "bg-destructive" : t.strong ? "bg-primary" : "bg-foreground/60"}`}
                    style={{ width: `${Math.min(100, t.pct)}%` }}
                  />
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {(t as any).unit === "modules"
                    ? modulesProgression ? `${t.done} / ${t.req} modules réalisés` : "Progression des modules indisponible"
                    : t.strong && taux.totalParSignatures
                      ? taux.signatures?.raison ?? `${taux.signatures?.signees} / ${taux.signatures?.attendues} signatures apprenant signées / attendues`
                      : `${formatLearningHours(t.done)} / ${t.req > 0 ? `${t.req}h` : "Heures non renseignées"}`}
                </div>
                {t.label === 'Taux e-learning' && seuilElearning(apprenant, taux.doneElearning, taux.reqElearning).etat === 'non_atteint' &&
                  <p className="mt-2 text-xs font-semibold text-destructive">Seuil 50 % non atteint</p>}
                {t.strong && taux.totalParSignatures && <div className="mt-1 text-xs text-muted-foreground">Heures prévues : {taux.reqTotal} h · Connexions et quiz exclus du taux total</div>}
                {t.label === "Taux e-learning" && (
                  <div className={`mt-0.5 text-xs font-medium ${taux.premiereActiviteAt ? "text-primary" : "text-muted-foreground"}`}>
                    {taux.premiereActiviteAt
                      ? `Première activité : ${new Date(taux.premiereActiviteAt).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "long", year: "numeric" })}`
                      : "Aucune activité pédagogique enregistrée"}
                  </div>
                )}
                {t.label === "Taux e-learning" && taux.derniereActiviteAt && (
                  <div className="mt-0.5 text-xs font-medium text-primary">
                    {`Dernière activité : ${new Date(taux.derniereActiviteAt).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "long", year: "numeric" })}`}
                  </div>
                )}
              </div>
              {/* Jalons pondérés : juste sous « Modules (jalons) », indicatif interne admin */}
              {(t as any).unit === "modules" && (
                <JalonsPonderesCard afficherSuiviModules={false} apprenant={apprenant} apprenantId={apprenant.id} typeApprenant={(apprenant as any).type_apprenant} formationChoisie={(apprenant as any).formation_choisie} titre={modeFormationAffichage(apprenant).jalonsEnRouge ? "TAUX DE JALONS" : undefined} />
              )}
              </div>
            ))}
          </div>
          {regleSuiviFormation(apprenant).filiere && <TauxPresenceSessionsCard apprenantId={apprenant.id} filiere={regleSuiviFormation(apprenant).filiere} />}
        </div>
      )}

      {/* Validation manuelle des heures de présence (admin) */}
      {taux && <HeuresPresentielValidees apprenantId={apprenant.id} />}




      {/* Soft Delete Confirmation */}
      {showSoftDeleteDialog && (
        <Dialog open={showSoftDeleteDialog} onOpenChange={setShowSoftDeleteDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="w-5 h-5" />
                Déplacer vers la corbeille ?
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              <strong>{apprenant.prenom} {apprenant.nom}</strong> sera déplacé dans la corbeille. Vous pourrez le restaurer ultérieurement depuis la page Corbeille.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowSoftDeleteDialog(false)}>Annuler</Button>
              <Button
                variant="destructive"
                disabled={softDeleting}
                onClick={async () => {
                  setSoftDeleting(true);
                  try {
                    const { error } = await supabase
                      .from("apprenants")
                      .update({ deleted_at: new Date().toISOString() } as any)
                      .eq("id", apprenantId);
                    if (error) throw error;
                    toast.success(`${apprenant.prenom} ${apprenant.nom} déplacé dans la corbeille`);
                    queryClient.invalidateQueries({ queryKey: ["apprenants"] });
                    queryClient.invalidateQueries({ queryKey: ["apprenants-crm"] });
                    queryClient.invalidateQueries({ queryKey: ["apprenants-corbeille"] });
                    onBack();
                  } catch (err: any) {
                    toast.error(err.message || "Erreur lors de la suppression");
                  } finally {
                    setSoftDeleting(false);
                  }
                }}
              >
                {softDeleting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                Mettre à la corbeille
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Edit Dialog */}
      {showEditDialog && (
        <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Modifier l'apprenant</DialogTitle>
            </DialogHeader>
            {apprenant && (
              <ApprenantEditForm
                apprenant={apprenant}
                open={showEditDialog}
                onOpenChange={setShowEditDialog}
              />
            )}
          </DialogContent>
        </Dialog>
      )}

      {/* Password Dialog */}
      {showPasswordDialog && (
        <Dialog open={showPasswordDialog} onOpenChange={(o) => { setShowPasswordDialog(o); if (!o) { setGeneratedPassword(""); setGeneratedPasswordEmailFailed(false); } }}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="w-5 h-5" />
                Mot de passe de {apprenant.prenom} {apprenant.nom}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              {!generatedPassword && (
                <>
                  <p className="text-xs text-muted-foreground">
                    Le mot de passe réel n'est plus mémorisé dans le CRM. Envoyez à l'apprenant un lien sécurisé (recommandé) pour qu'il définisse lui-même son mot de passe, ou générez un mot de passe temporaire.
                  </p>
                  <Button
                    className="w-full"
                    disabled={resendingCredentials}
                    onClick={async () => {
                      setResendingCredentials(true);
                      try {
                        const { data, error } = await supabase.functions.invoke("resend-credentials", {
                          body: { apprenant_id: apprenantId, debloquer: true, mode: "reset_link" },
                        });
                        if (error) throw new Error(await readEdgeFunctionError(error));
                        if (!(data as any)?.emailSent) throw new Error((data as any)?.message || "Envoi email impossible");
                        toast.success("Lien sécurisé envoyé par email à l'apprenant");
                      } catch (err: any) {
                        toast.error(await readEdgeFunctionError(err, "Erreur lors de l'envoi"));
                      } finally {
                        setResendingCredentials(false);
                      }
                    }}
                  >
                    {resendingCredentials ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                    Envoyer un lien de définition du mot de passe (recommandé)
                  </Button>
                  <Button
                    variant="secondary"
                    className="w-full"
                    disabled={resendingCredentials}
                    onClick={async () => {
                      if (!window.confirm("Cette action remplacera immédiatement le mot de passe actuel de cet apprenant. Continuer ?")) return;
                      setResendingCredentials(true);
                      try {
                        const { data, error } = await supabase.functions.invoke("resend-credentials", {
                          body: { apprenant_id: apprenantId, debloquer: true, mode: "temp_password" },
                        });
                        if (error) throw new Error(await readEdgeFunctionError(error));
                        const newPassword = String((data as any)?.password || "");
                        if (!newPassword) throw new Error("Le nouveau mot de passe n'a pas été retourné");
                        setGeneratedPassword(newPassword);
                        const sent = Boolean((data as any)?.emailSent);
                        setGeneratedPasswordEmailFailed(!sent);
                        if (sent) toast.success("Mot de passe temporaire généré et envoyé");
                        else toast.error("Email non envoyé — le mot de passe temporaire est affiché à l'écran");
                      } catch (err: any) {
                        toast.error(await readEdgeFunctionError(err, "Erreur lors de l'envoi"));
                      } finally {
                        setResendingCredentials(false);
                      }
                    }}
                  >
                    {resendingCredentials ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
                    Générer un mot de passe temporaire
                  </Button>
                </>
              )}
              {generatedPassword && (
                <div className="bg-muted p-3 rounded-md space-y-2">
                  <p className="text-sm font-medium">✅ Mot de passe temporaire appliqué (affiché une seule fois, non mémorisé) :</p>
                  {generatedPasswordEmailFailed && (
                    <p className="text-xs font-medium text-destructive border border-destructive/40 bg-destructive/10 rounded p-2">
                      L'email n'a pas pu être envoyé. Le mot de passe a néanmoins été modifié. Communiquez ce mot de passe temporaire à l'apprenant ou envoyez-lui un lien sécurisé. Ce mot de passe ne sera plus affiché après fermeture de cette fenêtre.
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <code className="text-sm bg-background px-2 py-1 rounded border">{generatedPassword}</code>
                    <Button variant="ghost" size="sm" onClick={() => { navigator.clipboard.writeText(generatedPassword); toast.success("Copié !"); }}>
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowPasswordDialog(false)}>Fermer</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}


      {/* Create Account Dialog */}
      {showCreateDialog && (
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogContent className="max-h-[90vh] flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="w-5 h-5" />
                {hasExistingAccount ? "Configurer l'accès cours" : "Créer un compte apprenant"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2 overflow-y-auto flex-1 min-h-0">
              <p className="text-sm text-muted-foreground">
                {hasExistingAccount
                  ? <>Mettez à jour la formation, les dates et les modules de <strong>{apprenant.prenom} {apprenant.nom}</strong>.</>
                  : <>Un compte sera créé pour <strong>{apprenant.prenom} {apprenant.nom}</strong> ({apprenant.email || "email manquant"}).</>}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-sm font-medium">Formation</label>
                  <Select value={selectedFormationForAccount} onValueChange={setSelectedFormationForAccount}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choisir la formation" />
                    </SelectTrigger>
                    <SelectContent>
                      {COMPTE_FORMATIONS.map((f) => (
                        <SelectItem key={f.id} value={f.id}>{f.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium">Date début cours en ligne</label>
                  <Input type="date" value={accountStartDate} onChange={(e) => setAccountStartDate(e.target.value)} />
                </div>

                <div className="space-y-1 md:col-start-2">
                  <label className="text-sm font-medium">Date fin cours en ligne</label>
                  <Input type="date" value={accountEndDate} onChange={(e) => setAccountEndDate(e.target.value)} />
                </div>
              </div>

              {/* Modules de la formation — ordered */}
              {selectedFormationForAccount && ORDERED_FORMATION_MODULES[selectedFormationForAccount] && (
                <div className="space-y-1">
                  <p className="text-sm font-medium">Modules de la formation</p>
                  <div className="max-h-44 overflow-y-auto border rounded-md p-3 space-y-1 bg-muted/30">
                    {ORDERED_FORMATION_MODULES[selectedFormationForAccount].map((mod) => (
                      <div key={mod.id} className="flex items-center gap-2 text-sm px-2 py-1">
                        <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                        <span className="font-medium">{mod.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Modules supplémentaires</p>
                <div className="max-h-44 overflow-y-auto border rounded-md p-3 space-y-2">
                  {accountAdditionalModuleChoices.map((mod) => (
                    <label key={mod.id} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-muted/50 rounded px-2 py-1">
                      <Checkbox
                        checked={accountExtraModules.includes(mod.id)}
                        onCheckedChange={() => toggleAccountExtraModule(mod.id)}
                      />
                      <span className={cn(!accountExtraModules.includes(mod.id) && "text-muted-foreground")}>{mod.nom}</span>
                    </label>
                  ))}
                </div>
              </div>

              {hasExistingAccount && !generatedPassword && (
                <div className="bg-muted p-3 rounded-md space-y-2">
                  <p className="text-sm font-medium">🔑 Mot de passe de connexion</p>
                  {(apprenant as any).mot_de_passe_plateforme && (
                    <div className="flex items-center gap-2">
                      <code className="text-sm bg-background px-2 py-1 rounded border">{(apprenant as any).mot_de_passe_plateforme}</code>
                      <Button variant="ghost" size="sm" onClick={() => { navigator.clipboard.writeText((apprenant as any).mot_de_passe_plateforme); toast.success("Copié !"); }}>
                        <Copy className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Le mot de passe réel n'est plus mémorisé dans le CRM. Envoyez à l'apprenant un lien sécurisé (recommandé) pour qu'il définisse lui-même son mot de passe, ou générez un mot de passe temporaire.
                  </p>
                  <Button
                    variant="default"
                    size="sm"
                    className="w-full"
                    disabled={resendingCredentials}
                    onClick={async () => {
                      setResendingCredentials(true);
                      try {
                        const { data, error } = await supabase.functions.invoke("resend-credentials", {
                          body: { apprenant_id: apprenantId, debloquer: true, mode: "reset_link" },
                        });
                        if (error) throw error;
                        if (!(data as any)?.emailSent) throw new Error((data as any)?.message || "Envoi email impossible");
                        toast.success("Lien sécurisé envoyé par email à l'apprenant");
                      } catch (err: any) {
                        toast.error(await readEdgeFunctionError(err, "Erreur lors de l'envoi"));
                      } finally {
                        setResendingCredentials(false);
                      }
                    }}
                  >
                    {resendingCredentials ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                    Envoyer un lien de définition du mot de passe (recommandé)
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    disabled={resendingCredentials}
                    onClick={async () => {
                      if (!window.confirm("Cette action remplacera immédiatement le mot de passe actuel de cet apprenant. Continuer ?")) return;
                      setResendingCredentials(true);
                      try {
                        const { data, error } = await supabase.functions.invoke("resend-credentials", {
                          body: { apprenant_id: apprenantId, debloquer: true, mode: "temp_password" },
                        });
                        if (error) throw error;
                        const newPassword = String((data as any)?.password || "");
                        if (!newPassword) throw new Error("Le nouveau mot de passe n'a pas été retourné");
                        setGeneratedPassword(newPassword);
                        const sent = Boolean((data as any)?.emailSent);
                        setGeneratedPasswordEmailFailed(!sent);
                        queryClient.invalidateQueries({ queryKey: ["apprenant-detail", apprenantId] });
                        if (sent) toast.success("Mot de passe temporaire généré et envoyé");
                        else toast.error("Email non envoyé — le mot de passe temporaire est affiché à l'écran");
                      } catch (err: any) {
                        toast.error(await readEdgeFunctionError(err, "Erreur lors de l'envoi"));
                      } finally {
                        setResendingCredentials(false);
                      }
                    }}
                  >
                    {resendingCredentials ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
                    Générer un mot de passe temporaire
                  </Button>
                </div>
              )}

              {generatedPassword && (
                <div className="bg-muted p-3 rounded-md space-y-2">
                  <p className="text-sm font-medium">✅ Mot de passe temporaire appliqué (affiché une seule fois, non mémorisé) :</p>
                  {generatedPasswordEmailFailed && (
                    <p className="text-xs font-medium text-destructive border border-destructive/40 bg-destructive/10 rounded p-2">
                      L'email n'a pas pu être envoyé. Le mot de passe a néanmoins été modifié. Communiquez ce mot de passe temporaire à l'apprenant ou envoyez-lui un lien sécurisé. Ce mot de passe ne sera plus affiché après fermeture de cette fenêtre.
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <code className="text-sm bg-background px-2 py-1 rounded border">{generatedPassword}</code>
                    <Button variant="ghost" size="sm" onClick={() => { navigator.clipboard.writeText(generatedPassword); toast.success("Copié !"); }}>
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Ce mot de passe temporaire n'est pas enregistré dans le CRM. L'apprenant est invité à le changer à sa première connexion.
                  </p>
                  <Button
                    variant="default"
                    size="sm"
                    className="w-full mt-1"
                    disabled={resendingCredentials}
                    onClick={async () => {
                      setResendingCredentials(true);
                      try {
                        const { data, error } = await supabase.functions.invoke("resend-credentials", {
                          body: { apprenant_id: apprenantId, debloquer: true, mode: "reset_link" },
                        });
                        if (error) throw error;
                        if (!(data as any)?.emailSent) throw new Error((data as any)?.message || "Envoi email impossible");
                        toast.success("Lien sécurisé envoyé par email à l'apprenant");
                      } catch (err: any) {
                        toast.error(await readEdgeFunctionError(err, "Erreur lors de l'envoi"));
                      } finally {
                        setResendingCredentials(false);
                      }
                    }}
                  >
                    {resendingCredentials ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                    Envoyer un lien de définition du mot de passe (recommandé)
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full mt-1"
                    disabled={resendingCredentials}
                    onClick={async () => {
                      if (!window.confirm("Cette action remplacera immédiatement le mot de passe actuel de cet apprenant. Continuer ?")) return;
                      setResendingCredentials(true);
                      try {
                        const { data, error } = await supabase.functions.invoke("resend-credentials", {
                          body: { apprenant_id: apprenantId, debloquer: true, mode: "temp_password" },
                        });
                        if (error) throw error;
                        const newPassword = String((data as any)?.password || "");
                        if (!newPassword) throw new Error("Le nouveau mot de passe n'a pas été retourné");
                        setGeneratedPassword(newPassword);
                        const sent = Boolean((data as any)?.emailSent);
                        setGeneratedPasswordEmailFailed(!sent);
                        queryClient.invalidateQueries({ queryKey: ["apprenant-detail", apprenantId] });
                        if (sent) toast.success("Mot de passe temporaire généré et envoyé");
                        else toast.error("Email non envoyé — le mot de passe temporaire est affiché à l'écran");
                      } catch (err: any) {
                        toast.error(await readEdgeFunctionError(err, "Erreur lors de l'envoi"));
                      } finally {
                        setResendingCredentials(false);
                      }
                    }}
                  >
                    {resendingCredentials ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
                    Générer un mot de passe temporaire
                  </Button>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Annuler</Button>
              <Button
                disabled={creatingAccount || !!generatedPassword || !selectedFormationForAccount || (!hasExistingAccount && !apprenant.email)}
                onClick={async () => {
                  setCreatingAccount(true);
                  try {
                    const mergedModules = Array.from(new Set([...accountBaseModules, ...accountExtraModules]));
                    const mappedType = ACCOUNT_FORMATION_TO_TYPE[selectedFormationForAccount] || null;
                    const mappedFormation = ACCOUNT_FORMATION_TO_DB_FORMATION[selectedFormationForAccount] || null;

                    const { error: updateError } = await supabase
                      .from("apprenants")
                      .update({
                        type_apprenant: mappedType,
                        formation_choisie: mappedFormation,
                        date_debut_cours_en_ligne: accountStartDate || null,
                        date_fin_cours_en_ligne: accountEndDate || null,
                        modules_autorises: mergedModules.length > 0 ? mergedModules : null,
                      } as any)
                      .eq("id", apprenantId);

                    if (updateError) throw updateError;

                    if (hasExistingAccount) {
                      const issue = await reouvrirApresConfiguration(apprenantId, apprenant.auth_user_id);
                      if (issue.ok) toast.success(issue.message); else toast.warning(issue.message);
                      refreshCompte();
                      setShowCreateDialog(false);
                      return;
                    }

                    const { data, error } = await supabase.functions.invoke("create-apprenant-account", {
                      body: {
                        apprenant_id: apprenantId,
                        email: apprenant.email,
                      },
                    });

                    if (error) throw error;
                    if ((data as any)?.emailSent === false) {
                      toast.warning((data as any)?.message || "Compte créé, mais l'e-mail n'a pas pu être envoyé.");
                    } else {
                      toast.success("Compte créé : lien sécurisé envoyé à l'apprenant.");
                    }
                    queryClient.invalidateQueries({ queryKey: ["apprenant-detail", apprenantId] });
                    setShowCreateDialog(false);
                  } catch (err: any) {
                    toast.error(await readEdgeFunctionError(err));
                  } finally {

                    setCreatingAccount(false);
                  }
                }}
              >
                {creatingAccount ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
                {hasExistingAccount ? "Enregistrer" : "Créer le compte"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <Tabs ref={accessTabRef} value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        {/* Onglets en haut */}
        <TabsList className="flex flex-wrap w-full gap-0 bg-transparent border-b border-border rounded-none p-0 h-auto justify-start [&>button]:rounded-none [&>button]:border-b-2 [&>button]:border-transparent [&>button]:data-[state=active]:border-primary">
          <TabsTrigger value="infos" className="text-sm">Infos</TabsTrigger>
          <TabsTrigger value="signatures-manquantes" className="text-sm font-semibold text-destructive">✉ Signatures manquantes</TabsTrigger>
          <TabsTrigger value="cours" className="text-sm">Attribuer les cours</TabsTrigger>
          <TabsTrigger value="reactivation-plateforme" className="text-sm">Ajouter un mois d’accès</TabsTrigger>
          <TabsTrigger value="resultats" className="text-sm">Résultats</TabsTrigger>
          <TabsTrigger value="docs-completes" className="text-sm">Formulaires</TabsTrigger>
          <TabsTrigger value="controle" className="text-sm">Contrôle</TabsTrigger>
          <TabsTrigger value="jalons" className="text-sm font-semibold">Jalons</TabsTrigger>
          <TabsTrigger value="edof-fin" className="text-sm">EDOF déjà validé</TabsTrigger>
          <TabsTrigger value="docs-formation" className="text-sm">Documents Formation</TabsTrigger>
          <TabsTrigger value="attestation-fin" className="text-sm font-semibold">Attestation de fin de formation</TabsTrigger>
          <TabsTrigger value="dossier" className="text-sm">Dossier</TabsTrigger>
          <TabsTrigger value="docs-inscription" className="text-sm">Inscription</TabsTrigger>
          <TabsTrigger value="examens" className="text-sm">Examens</TabsTrigger>
          <TabsTrigger value="emails" className="text-sm">Emails &amp; contacts</TabsTrigger>
          <TabsTrigger value="devis" className="text-sm">Devis</TabsTrigger>
          <TabsTrigger value="contrat-formation" className="text-sm">Contrat de formation</TabsTrigger>
          <TabsTrigger value="examens-blancs-reset" className="text-sm">Examens blancs</TabsTrigger>
          <TabsTrigger value="rapport-activite" className="text-sm">Rapport activité</TabsTrigger>
          <TabsTrigger value="suivi-ecran" className="text-sm">Suivi écran</TabsTrigger>
          {(() => {
            const t = String(apprenant?.type_apprenant || "").toLowerCase();
            const f = String(apprenant?.formation_choisie || "").toLowerCase();
            const isElearningOnly = (/-e(\s|$)/.test(t) || /e[-\s]?learning|en[-\s]?ligne/.test(`${t} ${f}`)) && !/pr[eé]sentiel/.test(`${t} ${f}`);
            if (isElearningOnly) return null;
            return <TabsTrigger value="releve-heures-hors" className="text-sm">Relevé heures e-learning</TabsTrigger>;
          })()}
          <TabsTrigger value="diagnostic-acces" className="text-sm">Diagnostic accès</TabsTrigger>
          <TabsTrigger value="vue-apprenant" className="text-sm">Vue apprenant</TabsTrigger>
          <TabsTrigger value="sessions" className="text-sm">Session</TabsTrigger>
          <TabsTrigger value="reset-cours" className="text-sm text-destructive">Remise à zéro</TabsTrigger>
          <TabsTrigger value="delete-account" className="text-sm text-destructive">Supprimer compte cours</TabsTrigger>
        </TabsList>

        {/* Contenu principal des onglets */}
        <div className="space-y-4">
          {activeTab === "reactivation-plateforme" && <ReactiverPlateformeTab key={apprenantId} apprenantId={apprenantId} />}
          {activeTab === "infos" && (
            <div className="space-y-6">
              <EdofStatutInfos apprenant={apprenant} onOuvrirOnglet={() => setActiveTab("edof-fin")} />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <User className="w-5 h-5" />
                      Informations personnelles
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Civilité</p>
                      <p className="font-medium">{apprenant.civilite || '-'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Email</p>
                      <p className="font-medium">{apprenant.email || '-'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Téléphone</p>
                      <p className="font-medium">{apprenant.telephone || '-'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Adresse</p>
                      <p className="font-medium">{apprenant.adresse || '-'}</p>
                    </div>
                    <RemarquesApprenant key={apprenant.id} apprenantId={apprenant.id} initial={(apprenant as any).notes ?? null} />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <BookOpen className="w-5 h-5" />
                      Formation
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Formation choisie</p>
                      <p className="font-medium text-sm">{formationLabels[apprenant.formation_choisie || ''] || apprenant.formation_choisie || '-'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Créneau horaire</p>
                      <p className="font-medium">{creneauLabels[apprenant.creneau_horaire || ''] || apprenant.creneau_horaire || '-'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Date de début</p>
                      <p className="text-2xl font-bold text-destructive break-words">{formatDateFROrRaw(apprenant.date_debut_formation) || '-'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Date de fin</p>
                      <p className="text-2xl font-bold text-destructive break-words">{formatDateFROrRaw(apprenant.date_fin_formation) || '-'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Date d’examen théorique</p>
                      <p className="font-semibold break-words">{formatDateFROrRaw(apprenant.date_examen_theorique) || 'Non renseignée'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Date d’examen pratique</p>
                      <p className="font-semibold break-words">{formatDateFROrRaw(apprenant.date_examen_pratique) || 'Non renseignée'}</p>
                    </div>
                    {apprenantSessions && apprenantSessions.length > 0 && (
                      <div className="pt-2 border-t">
                        <p className="text-sm text-muted-foreground mb-2">Session(s) rattachée(s)</p>
                        <div className="space-y-2">
                          {apprenantSessions.map((s: any) => (
                            <Button
                              key={s.id}
                              variant="outline"
                              size="sm"
                              className="w-full justify-start gap-2"
                              onClick={() => navigate(`/sessions/${s.id}`, { state: { from: window.location.search.includes("section=") ? window.location.pathname + window.location.search : "/?section=apprenants" } })}
                            >
                              <Calendar className="w-4 h-4" />
                              <span className="truncate">
                                {s.nom || `Session ${s.type_session}`} — {s.date_debut}{s.date_fin && s.date_fin !== s.date_debut ? ` → ${s.date_fin}` : ''}
                              </span>
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <FinancementApprenantCard
                  apprenant={apprenant}
                  onNavigateToComptabilite={() => navigate("/?section=comptabilite")}
                />



              </div>
            </div>
          )}

          {/* Attribuer les cours */}
          {activeTab === "cours" && (
            <CoursAttribution
              apprenant={apprenant}
              apprenantId={apprenantId}
              effectiveModules={effectiveModules}
              activeFormationType={activeFormationType}
              selectedFormationForModules={selectedFormationForModules}
              setSelectedFormationForModules={setSelectedFormationForModules}
              queryClient={queryClient}
            />
          )}

          {/* Résultats */}
          {activeTab === "resultats" && (
            <ResultatsApprenantTab apprenantId={apprenant.id} />
          )}

          {/* Autres onglets */}
          {activeTab === "docs-completes" && <DocumentsCompletes apprenant={apprenant} onOuvrirDevis={() => setActiveTab("devis")} onOuvrirRelanceSignatures={() => {
            setDemandeApercuRelance((demande) => demande + 1);
            setActiveTab("signatures-manquantes");
            requestAnimationFrame(() => accessTabRef.current?.scrollIntoView({ block: "start" }));
          }} />}
          {activeTab === "controle" && <ControleQualiteTab apprenant={apprenant} />}
          {activeTab === "jalons" && (
            <div className="text-lg [&_table]:text-base [&_h3]:text-2xl">
              <JalonsPonderesCard apprenant={apprenant} apprenantId={apprenant.id} typeApprenant={(apprenant as any).type_apprenant} formationChoisie={(apprenant as any).formation_choisie} defaultOpen afficherObjectifs titre="Jalons — ce qui a été fait" />
            </div>
          )}
          {activeTab === "docs-formation" && <DocumentsFormation apprenant={apprenant} premiereActivite={taux?.premiereActiviteAt ?? null} derniereActivite={taux?.derniereActiviteAt ?? null} heuresPrevues={taux?.reqTotal ?? null} />}
          {activeTab === "attestation-fin" && <AttestationFinFormationTab apprenant={apprenant} />}
          {activeTab === "dossier" && <DocumentsDossier apprenant={apprenant} />}
          {activeTab === "docs-inscription" && <DocumentsInscription apprenant={apprenant} />}
          {activeTab === "examens" && (<div className="space-y-4"><ExamensSection apprenant={apprenant} /><PreuvesExamensBlancsCard apprenantId={apprenant.id} typeApprenant={apprenant.type_apprenant} formationChoisie={apprenant.formation_choisie} /></div>)}
          {activeTab === "emails" && <EmailsSection apprenant={apprenant} />}
          {activeTab === "devis" && <DevisSection apprenant={apprenant} />}
          {activeTab === "contrat-formation" && <ContratFormationSection key={apprenant.id} apprenant={apprenant} />}
          {activeTab === "examens-blancs-reset" && <ExamensBlancsResetTab apprenant={apprenant} />}
          {activeTab === "rapport-activite" && <ApprenantActivityReport lockedApprenantId={apprenant.id} />}
          {activeTab === "suivi-ecran" && <SuiviEcranTab apprenantId={apprenant.id} />}
          {activeTab === "edof-fin" && <EdofFinFormationTab apprenantId={apprenant.id} />}
          {activeTab === "releve-heures-hors" && <ReleveHeuresHorsFormationTab apprenant={apprenant} />}
          {activeTab === "diagnostic-acces" && <AccessDiagnosticTab apprenant={apprenant} />}
          {activeTab === "sessions" && <SessionsTab apprenant={apprenant} />}
          {activeTab === "signatures-manquantes" && <SignaturesManquantesTab key={apprenant.id} apprenant={apprenant} demandeOuverture={demandeApercuRelance} />}
          {activeTab === "vue-apprenant" && (
            <div className="border rounded-xl overflow-hidden bg-background">
              <div className="p-3 bg-muted/50 border-b flex items-center gap-2">
                <Eye className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium text-muted-foreground">
                  Aperçu de la plateforme e-learning tel que la voit {apprenant.prenom} {apprenant.nom}
                </span>
              </div>
              <CoursPublic
                embedded
                apprenantOverride={{
                  id: apprenant.id,
                  nom: apprenant.nom,
                  prenom: apprenant.prenom,
                  type_apprenant: apprenant.type_apprenant,
                  formation_choisie: apprenant.formation_choisie,
                  date_debut_cours_en_ligne: (apprenant as any).date_debut_cours_en_ligne,
                  date_fin_cours_en_ligne: (apprenant as any).date_fin_cours_en_ligne,
                  modules_autorises: (apprenant as any).modules_autorises,
                } as any}
              />
            </div>
          )}
          {activeTab === "reset-cours" && <ResetCoursTab apprenant={apprenant} queryClient={queryClient} />}
          {activeTab === "delete-account" && (
            <Card className="border-destructive">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-destructive">
                  <Trash2 className="w-5 h-5" />
                  Archiver le compte cours
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {apprenant.auth_user_id ? (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Cette action <strong>archive</strong> le compte cours en ligne : la connexion est désactivée, toutes les données (progression, quiz, réponses, émargements) sont conservées pour Qualiopi et le CPF.
                    </p>
                    <DesactiverCompteButton apprenantId={apprenantId} authUserId={apprenant.auth_user_id} nom={`${apprenant.prenom} ${apprenant.nom}`} onDesactive={refreshCompte} />
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Cet apprenant n'a pas de compte cours actif.
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </Tabs>
    </div>
  );
}
