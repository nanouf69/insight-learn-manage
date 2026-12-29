import { estCandidatElearning } from "@/lib/examenElearningRelance";
import { ouvrirPdfPriveUrl } from "@/lib/ouvrirPdfPrive";
import { EdofValideBadge } from "./EdofValideBadge";
import { useCmaLettreSources } from '@/hooks/useCmaLettreSources';
import { selectionLettreCma, listeCmaAffichee, categorieCma, candidatsLettreAvecFormation } from '@/lib/cmaLettreSelection';
import { EntrainementSansExamenAlerte } from "./EntrainementSansExamenAlerte";
import { ImportPlanningCmaDialog } from "@/components/planning/ImportPlanningCmaDialog";
import { candidatsAPayer, tarifExamen } from "@/lib/candidatsAPayer";
import { FRAIS_EXAMEN_CMA_INFORMATION } from "@/lib/fraisExamenCma";
import { dateInscriptionAffichee, inscriptionRecente } from "@/lib/dateInscription";
import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { correspondTypeFormationExamen, typesFormationExamen } from '@/lib/examenFormationFiltre';
import { filterFutureExamDates, filterFutureDateStrings } from "@/lib/filterPastDates";
import { ALL_DATES_EXAMEN_REUSSITE, ALL_DATES_EXAMEN_PRATIQUE_NO_ACCENT, trouverExamenTheorique } from '@/lib/examDatesConfig';
import { datesExamenResultatsChoisissables, derniereSessionExamenPassee } from '@/lib/examDatesChoix';
import { limiteCourte } from '@/lib/examDateLimiteAffichage';
import { safeDateParse, formatDateFR, formatDateShortFR } from "@/lib/safeDateParse";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ClipboardCheck, CheckCircle2, XCircle, UserX, Search, RotateCcw, Plus, X, Upload, FileText, Trash2, Download, Users, Mail, GraduationCap, Calendar, MessageSquare, CalendarPlus, Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { changerEmailApprenant, compteRenduChangement } from "@/lib/changementEmailApprenant";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TestReservationPratique, TEST_PRATIQUE } from "./TestReservationPratique";
import { Checkbox } from "@/components/ui/checkbox";
import { Eye, Edit, IdCard, Car, Copy, KeyRound } from "lucide-react";
import { generateEmargementPratiquePDF } from "@/lib/pdf/emargement-pratique";
import { creneauxFeuillePratique } from '@/lib/emargementPratiqueCreneaux';
import { horairesConvocation8h45, texteAccueilConvocation } from "@/lib/convocationFormation";
import { fetchPratiqueSignatures } from "@/lib/pratiqueEmargements";
import { PRATIQUE_TYPES, THEORIQUE_TYPES } from "@/lib/sessionTypes";
import { DecalerExamenButton } from "./DecalerExamenButton";
import { DeplacerPratiqueButton } from "./DeplacerPratiqueButton";
import { HistoriqueDeplacementsPratique } from './HistoriqueDeplacementsPratique';
import { prochaineSessionApres } from "@/lib/decalageExamenTheorique";
import { DecalesExamenTheorique } from "./DecalesExamenTheorique";
import { usePratiqueCandidateNotes } from "@/hooks/usePratiqueCandidateNotes";
import { PratiqueCandidateNote } from "./PratiqueCandidateNote";
import { NoteLettreCmaField } from "./NoteLettreCmaField";
import { pratiqueNoteHTML, pratiqueCandidateNameHTML } from "@/lib/pratiqueCandidateNotes";
import listeMedecinsAgrees from "@/assets/medecins/liste-medecins-agrees.pdf.asset.json";
import { TauxElearningCell } from './TauxElearningCell';
import { DossierBienvenueButton } from './DossierBienvenueButton';
import { PratiqueApprenantLink } from './PratiqueApprenantLink';
import { EnvoiEchecChoixPratiqueDialog } from './EnvoiEchecChoixPratiqueDialog';
import { ReinscriptionExamenBadge } from './ReinscriptionExamenBadge';
import { ChoixPratiqueBadges } from '@/components/crm/apprenant-sections/ChoixPratiqueBadges';
import { filiereDepuisDossier } from '@/lib/modeles/entrainementPratiqueVtc';
import { enregistrerDeplacementPratique } from '@/lib/resultatPratiqueDeplacement';
import { FormationPratiqueDateSelect } from './FormationPratiqueDateSelect';
import { periodesFormationPratique } from '@/lib/periodesFormationPratique';
import { enregistrerListesPlanning } from '@/lib/planningCandidatsSave';
import { appliquerCapacitePratique, joursFormationPratique, ecartsJoursPratique, numerosJoursPratique } from '@/lib/planningCapacitePratique';
import { confirmerChoixPlanning } from '@/lib/planningChoixConfirmation';
import { CapacitePratiqueSelect } from './CapacitePratiqueSelect';
import { MailTestPratiqueDialog } from './MailTestPratiqueDialog';
import { DateExamenTheoriqueSelect } from './DateExamenTheoriqueSelect';
import { idsPratiquesEffectueesSignees } from '@/lib/candidatsFormationPreuves';
import { fetchAllRows } from '@/lib/supabase/fetch-all-rows';

// Conteneur compact : le tableau tient dans la largeur disponible sans barre horizontale.
function TopScrollContainer({ children }: { children: React.ReactNode }) {
  const bodyRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={bodyRef} className="overflow-hidden rounded-md border [&>div]:overflow-x-hidden">
      {children}
    </div>
  );
}

function InlineDossierCma({ apprenantId, value, onSaved }: { apprenantId: string; value: string | null; onSaved?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(value || "");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setVal(value || ""); }, [value]);

  const save = async () => {
    const trimmed = val.trim();
    if ((trimmed || null) === (value || null)) { setEditing(false); return; }
    setSaving(true);
    const { error } = await supabase.from('apprenants').update({ numero_dossier_cma: trimmed || null }).eq('id', apprenantId);
    setSaving(false);
    if (error) { toast.error("Erreur : " + error.message); return; }
    toast.success("N° dossier enregistré");
    setEditing(false);
    onSaved?.();
  };

  if (editing) {
    return (
      <Input
        autoFocus
        value={val}
        disabled={saving}
        onChange={(e) => setVal(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { setVal(value || ""); setEditing(false); } }}
        placeholder="N° dossier CMA"
        className="h-8 w-full min-w-0 text-xs font-mono"
      />
    );
  }
  return (
    <button type="button" onClick={() => setEditing(true)} className="inline-block" title="Cliquer pour modifier">
      <Badge variant="outline" className={`cursor-pointer hover:bg-muted ${!value ? "border-destructive text-destructive" : ""}`}>
        {value || "-"}
      </Badge>
    </button>
  );
}

function InlineMotDePasseCma({ apprenantId, value, onSaved }: { apprenantId: string; value: string | null; onSaved?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(value || "");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setVal(value || ""); }, [value]);

  const save = async () => {
    const trimmed = val.trim();
    if ((trimmed || null) === (value || null)) { setEditing(false); return; }
    setSaving(true);
    const { error } = await supabase.from('apprenants').update({ mot_de_passe_cma: trimmed || null }).eq('id', apprenantId);
    setSaving(false);
    if (error) { toast.error("Erreur : " + error.message); return; }
    toast.success("Mot de passe CMA enregistré");
    setEditing(false);
    onSaved?.();
  };

  if (editing) {
    return (
      <Input
        autoFocus
        value={val}
        disabled={saving}
        onChange={(e) => setVal(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { setVal(value || ""); setEditing(false); } }}
        placeholder="Mot de passe CMA"
        className="h-8 w-32 text-xs font-mono"
      />
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-1">
      <button type="button" onClick={() => setEditing(true)} className="min-w-0" title="Cliquer pour modifier">
        <Badge variant="outline" className={`block max-w-full cursor-pointer truncate hover:bg-muted font-mono ${!value ? "border-destructive text-destructive" : ""}`}>
          {value || "-"}
        </Badge>
      </button>
      {value && (
        <button
          type="button"
          title="Copier"
          onClick={() => { navigator.clipboard.writeText(value); toast.success("Mot de passe CMA copié"); }}
          className="text-muted-foreground hover:text-primary"
        >
          <Copy className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

function InlineEmailApprenant({ apprenantId, value, onSaved }: { apprenantId: string; value: string | null; onSaved?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(value || "");
  const [saving, setSaving] = useState(false);
  useEffect(() => { setVal(value || ""); }, [value]);

  const save = async () => {
    const trimmed = val.trim();
    if ((trimmed || null) === (value || null)) { setEditing(false); return; }
    if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error("Adresse e-mail invalide");
      return;
    }
    setSaving(true);
    if (trimmed) {
      // Compte de connexion, fiche et profil changent ensemble côté serveur.
      const r = await changerEmailApprenant(apprenantId, trimmed);
      setSaving(false);
      if (r.ok === false) { toast.error(r.message, { duration: 20000 }); return; }
      toast.success(compteRenduChangement(r), { duration: 12000 });
    } else {
      // Vider l'adresse : refusé par le serveur si l'élève a un compte.
      const { error } = await supabase.from('apprenants').update({ email: null }).eq('id', apprenantId);
      setSaving(false);
      if (error) { toast.error("Erreur : " + error.message, { duration: 20000 }); return; }
      toast.success("Adresse e-mail retirée");
    }
    setEditing(false);
    onSaved?.();
  };

  if (editing) {
    return (
      <Input
        autoFocus
        type="email"
        value={val}
        disabled={saving}
        onChange={(e) => setVal(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { setVal(value || ""); setEditing(false); } }}
        placeholder="adresse@email.fr"
        className="h-8 w-full text-xs"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      title="Cliquer pour modifier l'adresse e-mail"
      className="min-w-0 flex-1 truncate text-left hover:underline"
    >
      {value || "-"}
    </button>
  );
}

function InlineIdentifiantsT3P({
  apprenantId,
  email,
  motDePasse,
  onSaved,
}: {
  apprenantId: string;
  email: string | null;
  motDePasse: string | null;
  onSaved?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [mail, setMail] = useState(email || "");
  const [mdp, setMdp] = useState(motDePasse || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => { setMail(email || ""); setMdp(motDePasse || ""); }, [email, motDePasse]);

  const save = async () => {
    const m = mail.trim();
    const p = mdp.trim();
    if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { toast.error("Adresse e-mail invalide"); return; }
    setSaving(true);
    const { error } = await supabase
      .from('apprenant_identifiants_t3p')
      .upsert(
        {
          apprenant_id: apprenantId,
          nouvel_email: m || null,
          nouveau_mot_de_passe: p || null,
          recu_at: m || p ? new Date().toISOString() : null,
        },
        { onConflict: 'apprenant_id' }
      );
    setSaving(false);
    if (error) { toast.error("Erreur : " + error.message); return; }
    toast.success("Identifiants enregistrés");
    setEditing(false);
    onSaved?.();
  };

  if (editing) {
    return (
      <div className="space-y-1">
        <Input
          autoFocus
          type="email"
          value={mail}
          disabled={saving}
          onChange={(e) => setMail(e.target.value)}
          placeholder="nouvelle adresse e-mail"
          className="h-7 text-xs"
        />
        <Input
          value={mdp}
          disabled={saving}
          onChange={(e) => setMdp(e.target.value)}
          placeholder="nouveau mot de passe"
          className="h-7 text-xs"
        />
        <div className="flex gap-1">
          <Button type="button" size="sm" className="h-6 px-2 text-xs" disabled={saving} onClick={save}>
            Enregistrer
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            disabled={saving}
            onClick={() => { setMail(email || ""); setMdp(motDePasse || ""); setEditing(false); }}
          >
            Annuler
          </Button>
        </div>
      </div>
    );
  }

  if (!email && !motDePasse) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="line-clamp-2 text-left text-[10px] leading-tight text-primary hover:underline"
      >
        + Ajouter une adresse / un mot de passe
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-md border border-orange-200 bg-orange-50 px-2 py-1 text-xs text-orange-900">
      <button
        type="button"
        onClick={() => setEditing(true)}
        title="Cliquer pour modifier"
        className="min-w-0 flex-1 text-left"
      >
        <div className="truncate" title={email || ''}>
          <span className="font-semibold">Email : </span>
          <span className="font-mono">{email || '-'}</span>
        </div>
        <div className="truncate" title={motDePasse || ''}>
          <span className="font-semibold">Mot de passe : </span>
          <span className="font-mono">{motDePasse || '-'}</span>
        </div>
      </button>
      <div className="flex shrink-0 flex-col gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-orange-800 hover:bg-orange-100 hover:text-orange-900"
          title="Copier l'adresse e-mail"
          aria-label="Copier l'adresse e-mail"
          onClick={() => { void navigator.clipboard.writeText(email || ''); toast.success("Adresse e-mail copiée"); }}
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-orange-800 hover:bg-orange-100 hover:text-orange-900"
          title="Copier le mot de passe"
          aria-label="Copier le mot de passe"
          onClick={() => { void navigator.clipboard.writeText(motDePasse || ''); toast.success("Mot de passe copié"); }}
        >
          <Copy className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

const STATUT_SUIVI_OPTIONS: { value: string; label: string }[] = [
  { value: "manque_document", label: "📄 Manque un document" },
  { value: "manque_piece_identite", label: "📋 Manque pièce d'identité" },
  { value: "manque_justificatif_domicile", label: "🏠 Manque justificatif domicile" },
  { value: "manque_permis", label: "🚗 Manque permis" },
  { value: "manque_signature", label: "✍️ Manque signature" },
  { value: "manque_photo", label: "📸 Manque photo" },
  { value: "document_complet", label: "✅ Dossier complet" },
  { value: "mdp_change", label: "🔑 MDP changé" },
  { value: "email_non_valide", label: "📧 Email non validé" },
  { value: "injoignable", label: "📵 Injoignable" },
  { value: "a_rappeler", label: "🔔 À rappeler" },
  { value: "a_payer", label: "💰 À payer" },
  { value: "paye", label: "💸 Payé" },
  { value: "inscription_validee", label: "✅ Inscription validée" },
];

/** Modalité de formation choisie manuellement (apprenants.modalite_formation). */
function InlineModaliteFormation({
  apprenantId,
  value,
  onSaved,
}: { apprenantId: string; value: string | null; onSaved?: () => void }) {
  const [saving, setSaving] = useState(false);
  return (
    <Select
      value={value || ''}
      disabled={saving}
      onValueChange={async (val) => {
        setSaving(true);
        const { error } = await supabase
          .from('apprenants')
          .update({ modalite_formation: val || null } as any)
          .eq('id', apprenantId);
        setSaving(false);
        if (error) { toast.error("Erreur : " + error.message); return; }
        toast.success("Modalité de formation mise à jour");
        onSaved?.();
      }}
    >
      <SelectTrigger className={`h-8 w-auto gap-1 text-xs border ${value ? 'border-blue-300 text-blue-700' : ''}`}>
        <SelectValue placeholder="🎓 Formation" />
      </SelectTrigger>
      <SelectContent className="z-[9999]">
        <SelectItem value="presentielle">🏫 Présentielle</SelectItem>
        <SelectItem value="elearning_synchrone">🖥️ E-learning synchrone</SelectItem>
        <SelectItem value="elearning_asynchrone">🌐 E-learning asynchrone</SelectItem>
      </SelectContent>
    </Select>
  );
}

/** Statut de suivi partagé avec la fiche session de l'apprenant (session_apprenants.statut_suivi).
 *  Si l'apprenant n'est inscrit à aucune session, le statut est stocké sur sa fiche (apprenants.statut_suivi). */
function InlineStatutSuivi({
  sessionApprenantId,
  apprenantId,
  value,
  onSaved,
}: { sessionApprenantId: string | null; apprenantId?: string; value: string | null; onSaved?: () => void }) {
  const [saving, setSaving] = useState(false);
  const [mdpDialogOpen, setMdpDialogOpen] = useState(false);
  const [mdpMail, setMdpMail] = useState<{ to: string; subject: string; body: string } | null>(null);
  const [mdpLoading, setMdpLoading] = useState(false);
  const [mdpSending, setMdpSending] = useState(false);

  const saveStatut = async (newValue: string | null, silent = false) => {
    setSaving(true);
    let error: any = null;
    if (sessionApprenantId) {
      ({ error } = await supabase
        .from('session_apprenants')
        .update({ statut_suivi: newValue })
        .eq('id', sessionApprenantId));
    } else if (apprenantId) {
      ({ error } = await supabase
        .from('apprenants')
        .update({ statut_suivi: newValue } as any)
        .eq('id', apprenantId));
    } else {
      error = { message: "Apprenant introuvable" };
    }
    setSaving(false);
    if (error) { toast.error("Erreur : " + error.message); return false; }
    if (!silent) toast.success(sessionApprenantId ? "Statut mis à jour (synchronisé avec la session)" : "Statut mis à jour");
    onSaved?.();
    return true;
  };

  // Prépare l'aperçu du mail URGENT avec le lien sécurisé (token) avant envoi
  const prepareMdpMail = async () => {
    if (!apprenantId) { toast.error("Apprenant introuvable"); return; }
    setMdpLoading(true);
    try {
      const [{ data: a, error: aErr }, { data: tpl, error: tErr }] = await Promise.all([
        supabase.from('apprenants').select('id, prenom, nom, email, type_apprenant, date_debut_formation').eq('id', apprenantId).single(),
        supabase.from('email_templates').select('*').eq('id', 'urgent_inscription_exament3p').single(),
      ]);
      if (aErr) throw aErr;
      if (tErr) throw tErr;
      if (!a?.email) { toast.error("L'apprenant n'a pas d'adresse email — renseignez-la d'abord"); return; }

      // Jeton unique : réutilise l'existant ou en crée un
      let { data: ident } = await supabase
        .from('apprenant_identifiants_t3p')
        .select('token')
        .eq('apprenant_id', apprenantId)
        .maybeSingle();
      if (!ident) {
        const { data: created, error: cErr } = await supabase
          .from('apprenant_identifiants_t3p')
          .insert({ apprenant_id: apprenantId })
          .select('token')
          .single();
        if (cErr) throw cErr;
        ident = created;
      }

      const url = `https://gestion.ftransport.fr/identifiants-t3p?token=${ident!.token}`;
      const bouton = `<div style="margin:18px 0"><a href="${url}" style="display:inline-block;background:#dc2626;color:#ffffff;font-weight:bold;font-size:16px;padding:14px 22px;border-radius:8px;text-decoration:none">🔐 Transmettre mes nouveaux identifiants</a><br><span style="font-size:12px;color:#555">Lien personnel et sécurisé : ne le transmettez à personne.</span></div>`;
      const fill = (s: string) => (s || '')
        .replace(/\{\{prenom\}\}/g, a.prenom || '')
        .replace(/\{\{nom\}\}/g, a.nom || '')
        .replace(/\{\{email\}\}/g, a.email || '')
        .replace(/\{\{apprenant_id\}\}/g, a.id || '')
        .replace(/\{\{formation\}\}/g, (a as any).type_apprenant || '')
        .replace(/\{\{date_debut\}\}/g, (a as any).date_debut_formation || '[à compléter]')
        .replace(/\{\{lien_identifiants_t3p\}\}/g, url)
        .replace(/\{\{bouton_identifiants_t3p\}\}/g, bouton);

      setMdpMail({ to: a.email, subject: fill(tpl.subject_template || ''), body: fill(tpl.body_template || '') });
      setMdpDialogOpen(true);
    } catch (e: any) {
      toast.error("Erreur préparation du mail : " + (e?.message || e));
    } finally {
      setMdpLoading(false);
    }
  };

  const sendMdpMail = async () => {
    if (!mdpMail || !apprenantId) return;
    setMdpSending(true);
    const { error } = await supabase.functions.invoke('sync-outlook-emails', {
      body: {
        action: 'send',
        apprenantId,
        userEmail: 'contact@ftransport.fr',
        to: mdpMail.to,
        subject: mdpMail.subject,
        body: mdpMail.body,
        attachments: [],
      },
    });
    setMdpSending(false);
    if (error) { toast.error("Erreur d'envoi : " + error.message); return; }
    setMdpDialogOpen(false);
    setMdpMail(null);
    const ok = await saveStatut('mdp_change', true);
    if (ok) toast.success(`✅ Mail URGENT envoyé à ${mdpMail.to} — statut « 🔑 MDP changé »`);
  };

  return (
    <>
      <Select
        value={value || "non_renseigne"}
        disabled={saving || mdpLoading}
        onValueChange={async (val) => {
          if (val === 'mdp_change') {
            // Aperçu du mail URGENT avant envoi — le statut n'est enregistré qu'après l'envoi
            prepareMdpMail();
            return;
          }
          await saveStatut(val === "non_renseigne" ? null : val);
        }}
      >
        <SelectTrigger className={`h-8 w-full min-w-0 text-[10px] ${
          value === 'inscription_validee' || value === 'document_complet' || value === 'paye' ? 'border-green-300 text-green-700' :
          value ? 'border-orange-300 text-orange-700' : ''
        }`}>
          <SelectValue placeholder="⚙️ Statut" />
        </SelectTrigger>
        <SelectContent className="z-[9999] max-h-[320px] overflow-y-auto">
          <SelectItem value="non_renseigne">-</SelectItem>
          {STATUT_SUIVI_OPTIONS.map(o => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Dialog open={mdpDialogOpen} onOpenChange={(open) => { if (!mdpSending) { setMdpDialogOpen(open); if (!open) setMdpMail(null); } }}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>📧 Aperçu du mail URGENT avant envoi</DialogTitle>
          </DialogHeader>
          {mdpMail && (
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              <div className="text-sm"><span className="font-semibold">À :</span> {mdpMail.to}</div>
              <div className="text-sm"><span className="font-semibold">Objet :</span> {mdpMail.subject}</div>
              <div
                className="border rounded-md p-4 bg-white text-sm [&_a]:text-blue-600"
                dangerouslySetInnerHTML={{ __html: mdpMail.body }}
              />
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={mdpSending} onClick={() => { setMdpDialogOpen(false); setMdpMail(null); }}>
              Annuler
            </Button>
            <Button disabled={mdpSending || !mdpMail} onClick={sendMdpMail}>
              {mdpSending ? "Envoi en cours…" : "📨 Envoyer le mail"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}





// Résultats : dernière session passée par défaut ; aucune date de dossier modifiée.
function getDefaultExamDate(): string {
  return derniereSessionExamenPassee()?.date ?? '';
}

function getDefaultPratiqueDate(): string {
  const MONTH_MAP: Record<string, number> = {
    janvier: 0, février: 1, fevrier: 1, mars: 2, avril: 3,
    mai: 4, juin: 5, juillet: 6, août: 7, septembre: 8,
    octobre: 9, novembre: 10, décembre: 11, decembre: 11,
  };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let lastPast = ALL_DATES_EXAMEN_PRATIQUE_NO_ACCENT[0];
  for (const str of ALL_DATES_EXAMEN_PRATIQUE_NO_ACCENT) {
    const matches = [...str.matchAll(/(\d{1,2})\s+(\w+)\s+(\d{4})/gi)];
    if (matches.length === 0) continue;
    const last = matches[matches.length - 1];
    const dt = new Date(Number(last[3]), MONTH_MAP[last[2].toLowerCase()] ?? 0, Number(last[1]));
    if (dt <= today) lastPast = str;
  }
  return lastPast;
}

function getPratiqueDateForExam(examDate: string | null | undefined) {
  if (!examDate) return null;
  return periodesFormationPratique().find(p => p.examenTheorique === examDate)?.examenPratique ?? null;
}

const PRACTICE_VTC_TYPES = new Set(['vtc', 'vtc-e', 'vtc-e-presentiel', 'va', 'va-e', 'va-e-presentiel', 'pa-vtc', 'rp-vtc']);
const PRACTICE_TAXI_TYPES = new Set(['taxi', 'taxi-e', 'taxi-e-presentiel', 'ta', 'ta-e', 'ta-e-presentiel', 'pa-taxi', 'rp-taxi']);
const LISTE_MEDECINS_AGREES_URL = `https://gestion.ftransport.fr${listeMedecinsAgrees.url}`;

function isPracticeVTCType(type: string | null) {
  return !!type && PRACTICE_VTC_TYPES.has(type.toLowerCase());
}

function isPracticeTAXIType(type: string | null) {
  return !!type && PRACTICE_TAXI_TYPES.has(type.toLowerCase());
}

function toIsoDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function normalizeSearchValue(value: string | null | undefined) {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s\-.()]+/g, ' ')
    .trim();
}

type SearchableApprenant = {
  nom?: string | null;
  prenom?: string | null;
  email?: string | null;
  telephone?: string | null;
  type_apprenant?: string | null;
  formation_choisie?: string | null;
};

type ExamApprenant = SearchableApprenant & {
  id: string;
  nom: string;
  prenom: string;
  type_apprenant: string | null;
  formation_choisie: string | null;
  telephone: string | null;
  email: string | null;
  date_examen_theorique: string | null;
  date_examen_pratique: string | null;
  heure_examen_pratique: string | null;
  resultat_examen: string | null;
  resultat_examen_pratique: string | null;
  numero_dossier_cma: string | null;
  deleted_at?: string | null;
};

function apprenantMatchesSearch(apprenant: SearchableApprenant, term: string) {
  const keywords = normalizeSearchValue(term).split(' ').filter(Boolean);
  if (keywords.length === 0) return true;

  const haystack = normalizeSearchValue([
    apprenant.nom,
    apprenant.prenom,
    apprenant.email,
    apprenant.telephone,
    apprenant.type_apprenant,
    apprenant.formation_choisie,
  ].filter(Boolean).join(' '));

  return keywords.every((keyword) => haystack.includes(keyword));
}

const APPRENANT_SEARCH_SELECT = 'id, nom, prenom, type_apprenant, formation_choisie, telephone, email, date_examen_theorique, date_examen_pratique, heure_examen_pratique, resultat_examen, resultat_examen_pratique, numero_dossier_cma';

// Les formations continues (FC VTC / FC TAXI) ne passent pas l'examen théorique CMA :
// elles sont exclues de toute la page Examen et Réussite (affichage uniquement, données inchangées).
const estTypeFormationContinue = (t?: string | null) => {
  const s = (t || '').toLowerCase();
  return s === 'continue-vtc' || s === 'continue-taxi' || s === 'formation-continue-vtc' || s === 'formation-continue-taxi';
};

function mergeApprenantSearchResults(
  loadedApprenants: ExamApprenant[] | undefined,
  directResults: ExamApprenant[] | undefined,
  term: string
) {
  const seen = new Set<string>();
  return [...(directResults || []), ...(loadedApprenants || [])]
    .filter((apprenant) => apprenantMatchesSearch(apprenant, term))
    .filter((apprenant) => {
      if (seen.has(apprenant.id)) return false;
      seen.add(apprenant.id);
      return true;
    })
    .slice(0, 10);
}

async function searchApprenantsDirectly(term: string) {
  const rawKeyword = term.trim().split(/\s+/)[0]?.replace(/[%,()]/g, '');
  if (!rawKeyword || rawKeyword.length < 2) return [];

  const { data, error } = await supabase
    .from('apprenants')
    .select(APPRENANT_SEARCH_SELECT)
    .is('deleted_at', null)
    .or(`nom.ilike.%${rawKeyword}%,prenom.ilike.%${rawKeyword}%,email.ilike.%${rawKeyword}%,telephone.ilike.%${rawKeyword}%`)
    .order('nom', { ascending: true })
    .range(0, 24);

  if (error) throw error;
  return (data || []) as ExamApprenant[];
}

const REMOVED_FORMATION_PREFIX = 'removed:';
const EXTRA_CMA_PREFIX = 'cma-extra:';
const REMOVED_CMA_PREFIX = 'cma-removed:';

function splitFormationCandidates(values: string[] | null | undefined) {
  return {
    extra: (values || []).filter((id) =>
      !id.startsWith(REMOVED_FORMATION_PREFIX) &&
      !id.startsWith(EXTRA_CMA_PREFIX) &&
      !id.startsWith(REMOVED_CMA_PREFIX)
    ),
    removed: (values || [])
      .filter((id) => id.startsWith(REMOVED_FORMATION_PREFIX))
      .map((id) => id.replace(REMOVED_FORMATION_PREFIX, '')),
    extraCMA: (values || [])
      .filter((id) => id.startsWith(EXTRA_CMA_PREFIX))
      .map((id) => id.replace(EXTRA_CMA_PREFIX, '')),
    removedCMA: (values || [])
      .filter((id) => id.startsWith(REMOVED_CMA_PREFIX))
      .map((id) => id.replace(REMOVED_CMA_PREFIX, '')),
  };
}

function joinFormationCandidates(extra: string[], removed: string[], extraCMA: string[], removedCMA: string[]) {
  return [
    ...extra,
    ...removed.map((id) => `${REMOVED_FORMATION_PREFIX}${id}`),
    ...extraCMA.map((id) => `${EXTRA_CMA_PREFIX}${id}`),
    ...removedCMA.map((id) => `${REMOVED_CMA_PREFIX}${id}`),
  ];
}

function parsePratiquePeriod(period: string | null | undefined): { start: string; end: string } | null {
  if (!period) return null;

  const norm = period.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const moisMap: Record<string, number> = {
    janvier: 0,
    fevrier: 1,
    mars: 2,
    avril: 3,
    mai: 4,
    juin: 5,
    juillet: 6,
    aout: 7,
    septembre: 8,
    octobre: 9,
    novembre: 10,
    decembre: 11,
  };

  const sameMonthMatch = norm.match(/du\s+(\d+)(?:er)?\s+au\s+(\d+)(?:er)?\s+(\w+)\s+(\d{4})/);
  if (sameMonthMatch) {
    const [, d1, d2, month, year] = sameMonthMatch;
    const monthIndex = moisMap[month];
    if (monthIndex === undefined) return null;

    return {
      start: toIsoDateKey(new Date(Number(year), monthIndex, Number(d1))),
      end: toIsoDateKey(new Date(Number(year), monthIndex, Number(d2))),
    };
  }

  const multiMonthMatch = norm.match(/du\s+(\d+)(?:er)?\s+(\w+)\s+au\s+(\d+)(?:er)?\s+(\w+)\s+(\d{4})/);
  if (multiMonthMatch) {
    const [, d1, month1, d2, month2, year] = multiMonthMatch;
    const monthIndex1 = moisMap[month1];
    const monthIndex2 = moisMap[month2];
    if (monthIndex1 === undefined || monthIndex2 === undefined) return null;

    return {
      start: toIsoDateKey(new Date(Number(year), monthIndex1, Number(d1))),
      end: toIsoDateKey(new Date(Number(year), monthIndex2, Number(d2))),
    };
  }

  return null;
}

function resolvePlanningBounds(config: {
  date_pratique?: string | null;
  planning_start_date?: string | null;
  planning_end_date?: string | null;
}) {
  const storedStart = config.planning_start_date || null;
  const storedEnd = config.planning_end_date || null;
  const labelPeriod = parsePratiquePeriod(config.date_pratique);

  if (storedStart && storedEnd) {
    // Dates figées : une fois enregistrées, les bornes stockées font toujours
    // foi et ne sont jamais remplacées automatiquement par le libellé.
    return { start: storedStart, end: storedEnd };
  }

  // Fallback: parse from date_pratique label
  return labelPeriod;
}

// Bornes valides = deux dates ISO complètes, début <= fin.
function isValidPlanningBounds(start?: string | null, end?: string | null) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  return !!start && !!end && iso.test(start) && iso.test(end) && start <= end;
}

// Dates figées : des bornes invalides (vides, inversées, saisie en cours) ne sont
// jamais envoyées ; la base garde alors les dernières dates enregistrées.
function planningBoundsPayload(start?: string | null, end?: string | null) {
  return isValidPlanningBounds(start, end)
    ? { planning_start_date: start as string, planning_end_date: end as string }
    : {};
}



function buildPratiqueReservationUrl(apprenantId: string, type: 'vtc' | 'taxi', examDate: string, pratiqueDate?: string | null) {
  const params = new URLSearchParams({
    id: apprenantId,
    type,
    exam: examDate,
  });

  if (pratiqueDate) {
    params.set('pratique', pratiqueDate);
  }

  return `https://insight-learn-manage.lovable.app/reservation-pratique?${params.toString()}`;
}

type PratiqueDaySlot = { matin?: string; apresmidi?: string; type?: 'vtc' | 'taxi' | 'libre'; formateur?: string } | string | undefined;

function resolvePratiqueDayCreneaux(slot: PratiqueDaySlot, type: 'vtc' | 'taxi') {
  return creneauxFeuillePratique(slot);
}

function formatPratiqueCreneauxForMessage(slot: PratiqueDaySlot, type: 'vtc' | 'taxi') {
  const creneaux = resolvePratiqueDayCreneaux(slot, type);
  return [creneaux.matin, creneaux.apresmidi]
    .filter(Boolean)
    .map((value) => String(value).replace(/-/g, ' - '))
    .join(' puis ') || 'À confirmer';
}

function AddCandidateToDayPicker({
  allApprenants,
  reservationsPratique,
  defaultType,
  onPick,
}: {
  allApprenants: any[];
  reservationsPratique: any[];
  defaultType: 'vtc' | 'taxi';
  onPick: (apprenant: any, typeFormation: 'vtc' | 'taxi', creneau: 'matin' | 'apresmidi' | 'journee') => void;
}) {
  const [q, setQ] = useState('');
  const [type, setType] = useState<'vtc' | 'taxi'>(defaultType);
  const [creneau, setCreneau] = useState<'matin' | 'apresmidi' | 'journee'>('journee');
  const reservedIds = new Set((reservationsPratique || []).map((r: any) => r.apprenant_id));
  const filtered = (allApprenants || [])
    .filter((a) => {
      const s = `${a.nom || ''} ${a.prenom || ''}`.toLowerCase();
      return !q.trim() || s.includes(q.trim().toLowerCase());
    })
    .slice(0, 30);

  return (
    <div className="space-y-2">
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => setType('vtc')}
          className={`flex-1 text-[11px] py-1 rounded border ${type === 'vtc' ? 'bg-blue-100 border-blue-400 text-blue-800 font-semibold' : 'bg-muted text-muted-foreground'}`}
        >
          VTC
        </button>
        <button
          type="button"
          onClick={() => setType('taxi')}
          className={`flex-1 text-[11px] py-1 rounded border ${type === 'taxi' ? 'bg-amber-100 border-amber-400 text-amber-800 font-semibold' : 'bg-muted text-muted-foreground'}`}
        >
          TAXI
        </button>
      </div>
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => setCreneau('matin')}
          className={`flex-1 text-[10px] py-1 rounded border ${creneau === 'matin' ? 'bg-emerald-100 border-emerald-400 text-emerald-800 font-semibold' : 'bg-muted text-muted-foreground'}`}
          title="Matin"
        >
          Matin
        </button>
        <button
          type="button"
          onClick={() => setCreneau('apresmidi')}
          className={`flex-1 text-[10px] py-1 rounded border ${creneau === 'apresmidi' ? 'bg-purple-100 border-purple-400 text-purple-800 font-semibold' : 'bg-muted text-muted-foreground'}`}
          title="Après-midi"
        >
          Après-midi
        </button>
        <button
          type="button"
          onClick={() => setCreneau('journee')}
          className={`flex-1 text-[10px] py-1 rounded border ${creneau === 'journee' ? 'bg-slate-200 border-slate-400 text-slate-800 font-semibold' : 'bg-muted text-muted-foreground'}`}
          title="Journée"
        >
          Journée
        </button>
      </div>
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Rechercher un candidat…"
        className="w-full h-7 text-xs px-2 border rounded focus:outline-none focus:ring-1 focus:ring-primary"
      />
      <div className="max-h-56 overflow-y-auto space-y-0.5">
        {filtered.length === 0 ? (
          <div className="text-[11px] text-muted-foreground italic text-center py-2">Aucun candidat</div>
        ) : (
          filtered.map((a) => {
            const already = reservedIds.has(a.id);
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => onPick(a, type, creneau)}
                className="w-full text-left text-[11px] px-2 py-1 rounded hover:bg-muted flex items-center justify-between gap-2"
                title={already ? 'Déjà réservé — réassignera à ce jour' : ''}
              >
                <span className="truncate">{a.nom} {a.prenom}</span>
                {already && <span className="text-[9px] text-orange-600 shrink-0">déjà placé</span>}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function ExamenReussitePage({ onNavigateToApprenant }: { onNavigateToApprenant?: (id: string) => void } = {}) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const filterTypeFormation = searchParams.get('type_formation_examen') || 'all';
  const setFilterTypeFormation = (value: string) => setSearchParams(previous => {
    const next = new URLSearchParams(previous);
    if (value === 'all') next.delete('type_formation_examen');
    else next.set('type_formation_examen', value);
    return next;
  }, { replace: true });
  const candidatResultat = new URLSearchParams(location.search).get("candidat_resultat");
  const candidatResultatRef = useRef<HTMLTableRowElement>(null);
  const [candidatCible, setCandidatCible] = useState<string | null>(candidatResultat);
  const [search, setSearch] = useState("");
  const [filterStatut, setFilterStatut] = useState<string>("all");
  const [filterIdentifiants, setFilterIdentifiants] = useState<string>("all");
  const [filterModalite, setFilterModalite] = useState<string>("all");
  const [showAllExamDates, setShowAllExamDates] = useState(Boolean(candidatResultat));
  useEffect(() => {
    setCandidatCible(candidatResultat);
    if (candidatResultat) setShowAllExamDates(true);
  }, [candidatResultat]);
  const [fullscreen, setFullscreen] = useState(false);
  const [pratiqueFullscreen, setPratiqueFullscreen] = useState(false);
  const [activeFs, setActiveFs] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const zoomIn = () => setZoom(z => Math.min(z + 0.1, 2));
  const zoomOut = () => setZoom(z => Math.max(z - 0.1, 0.5));
  const resetZoom = () => setZoom(1);

  useEffect(() => {
    if (fullscreen || pratiqueFullscreen || activeFs) {
      document.body.classList.add("app-fullscreen");
    } else {
      document.body.classList.remove("app-fullscreen");
    }
    return () => document.body.classList.remove("app-fullscreen");
  }, [fullscreen, pratiqueFullscreen, activeFs]);

  function sectionFullscreen(key: string) {
    const isActive = activeFs === key;
    return {
      isActive,
      toggle: () => setActiveFs(f => f === key ? null : key),
      className: (base: string) => isActive ? `fixed inset-0 z-40 bg-background overflow-auto p-6 rounded-none ${base}` : base,
      button: (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setActiveFs(f => f === key ? null : key)}
          title={isActive ? "Réduire" : "Plein écran"}
        >
          {isActive ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </Button>
      ),
    };
  }
  const [repassageSearch, setRepassageSearch] = useState("");
  const [repassageList, setRepassageList] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzingFile, setAnalyzingFile] = useState<string | null>(null);
  const [selectedExamDate, setSelectedExamDate] = useState(getDefaultExamDate);
  const [selectedDatePratique, setSelectedDatePratique] = useState(
    () => getPratiqueDateForExam(getDefaultExamDate()) || getDefaultPratiqueDate()
  );
  const [dateDebutPratique, setDateDebutPratique] = useState("");
  const candidateNotes = usePratiqueCandidateNotes(selectedExamDate, selectedDatePratique);
  const cmaLettreSources = useCmaLettreSources(selectedExamDate, selectedDatePratique);
  const [selectedResultsPratiqueDate, setSelectedResultsPratiqueDate] = useState(
    () => getPratiqueDateForExam(getDefaultExamDate()) || getDefaultPratiqueDate()
  );
  const [sendingCMAEmail, setSendingCMAEmail] = useState(false);
  const [sendingVTCPratique, setSendingVTCPratique] = useState(false);
  const [sendingTAXIPratique, setSendingTAXIPratique] = useState(false);
  const [sentVTCPratique, setSentVTCPratique] = useState(false);
  const [sentTAXIPratique, setSentTAXIPratique] = useState(false);
  const [sendingVTCRelance, setSendingVTCRelance] = useState(false);
  const [sendingTAXIRelance, setSendingTAXIRelance] = useState(false);
  const [sentVTCRelance, setSentVTCRelance] = useState(false);
  const [sentTAXIRelance, setSentTAXIRelance] = useState(false);
  const [uploadingPlanning, setUploadingPlanning] = useState(false);
  const [analyzingPlanning, setAnalyzingPlanning] = useState(false);
  const [sendingVTCSMS, setSendingVTCSMS] = useState(false);
  const [sentVTCSMS, setSentVTCSMS] = useState(false);
  const [sendingTAXISMS, setSendingTAXISMS] = useState(false);
  const [sentTAXISMS, setSentTAXISMS] = useState(false);
  const [sendingRepassage, setSendingRepassage] = useState(false);
  const [sentRepassage, setSentRepassage] = useState(false);
  const [sendingDerniereRelance, setSendingDerniereRelance] = useState(false);
  const [sentDerniereRelance, setSentDerniereRelance] = useState(false);
  const [sendingFelicitations, setSendingFelicitations] = useState(false);
  const [sentFelicitations, setSentFelicitations] = useState(false);
  const [sendingRepassagePratique, setSendingRepassagePratique] = useState(false);
  const [sentRepassagePratique, setSentRepassagePratique] = useState(false);
  const [sendingCarteVtc, setSendingCarteVtc] = useState(false);
  const [sentCarteVtc, setSentCarteVtc] = useState(false);
  const [sendingCarteTaxi, setSendingCarteTaxi] = useState(false);
  const [sentCarteTaxi, setSentCarteTaxi] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewMailType, setPreviewMailType] = useState<'felicitations' | 'repassage_pratique' | 'derniere_relance' | 'carte_pro_vtc' | 'carte_pro_taxi'>('felicitations');
  const [previewSubject, setPreviewSubject] = useState('');
  const [previewBody, setPreviewBody] = useState('');
  const [previewRecipients, setPreviewRecipients] = useState<any[]>([]);
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<Set<string>>(new Set());
  const [previewTab, setPreviewTab] = useState<string>('preview');
  const [extraCandidatsCMA, setExtraCandidatsCMA] = useState<string[]>([]);
  const [removedCandidatsCMA, setRemovedCandidatsCMA] = useState<string[]>([]);
  const [searchCMA, setSearchCMA] = useState("");
  const [cmaDeplacementSelection, setCmaDeplacementSelection] = useState<Set<string>>(new Set());
  const deplacementPratiqueEnCoursRef = useRef(false);
  const [extraCandidatsFormation, setExtraCandidatsFormation] = useState<string[]>([]);
  const [removedCandidatsFormation, setRemovedCandidatsFormation] = useState<string[]>([]);
  const [searchFormation, setSearchFormation] = useState("");
  const [searchInscritTheorique, setSearchInscritTheorique] = useState("");
  const [addingInscritTheorique, setAddingInscritTheorique] = useState(false);
  // Planning pratique - dates configurables
  const [planningStartDate, setPlanningStartDate] = useState("2026-02-16");
  const [planningEndDate, setPlanningEndDate] = useState("2026-03-06");
  const [excludedDays, setExcludedDays] = useState<string[]>([]);
  const [extraDays, setExtraDays] = useState<string[]>([]);
  const [newExtraDay, setNewExtraDay] = useState("");
  const [maxPerDay, setMaxPerDay] = useState(3);
  const [maxPerDayMap, setMaxPerDayMap] = useState<Record<string, number>>({});
  const [dayTimeSlots, setDayTimeSlots] = useState<Record<string, { matin?: string; apresmidi?: string; type?: 'vtc' | 'taxi' | 'libre' } | string>>({});
  const [planningCompactDayKey, setPlanningCompactDayKey] = useState("");
  // Note générale de la lettre CMA (distincte des notes par candidat), enregistrée par session/période.
  const [noteLettreCMA, setNoteLettreCMA] = useState("");
  const [lettreExclusIds, setLettreExclusIds] = useState<string[]>([]);
  // Identité exacte de la configuration chargée. Une ancienne configuration
  // ne doit jamais être sauvegardée sous une nouvelle session/période.
  const [loadedPlanningKey, setLoadedPlanningKey] = useState<string | null>(null);
  const [planningSaveStatus, setPlanningSaveStatus] = useState<'saving' | 'saved' | 'error'>('saved');
  const loadedPlanningKeyRef = useRef<string | null>(null);
  // Dates figées : les bornes Du/Au ne sont envoyées que si l'admin les a modifiées lui-même.
  const planningBoundsEditedRef = useRef(false);
  const planningRowExistsRef = useRef(false);
  loadedPlanningKeyRef.current = loadedPlanningKey;
  // Dates « Du / Au » verrouillées par défaut : modifiables seulement après clic volontaire.
  const [planningDatesUnlocked, setPlanningDatesUnlocked] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const planningFileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const handleCapacityChange = (value: 3 | 4) => {
    if (loadedPlanningKey !== `${selectedExamDate}::${selectedDatePratique}`) return;
    setMaxPerDay(value);
    setMaxPerDayMap(previous => appliquerCapacitePratique(value, previous));
  };

  const saveCandidateListsNow = useCallback(async ({
    extraFormation = extraCandidatsFormation,
    removedFormation = removedCandidatsFormation,
    extraCMA = extraCandidatsCMA,
    removedCMA = removedCandidatsCMA,
  }: {
    extraFormation?: string[];
    removedFormation?: string[];
    extraCMA?: string[];
    removedCMA?: string[];
  }) => {
    if (!selectedExamDate || !selectedDatePratique) return;
    if (deplacementPratiqueEnCoursRef.current) throw new Error("Un report à la session suivante est en cours, réessayez après sa confirmation.");
    if (loadedPlanningKeyRef.current !== `${selectedExamDate}::${selectedDatePratique}`) {
      throw new Error("Planning en cours de chargement, réessayez.");
    }
    if (!planningRowExistsRef.current && !isValidPlanningBounds(planningStartDate, planningEndDate)) {
      throw new Error("Renseignez d'abord les dates « Du / Au » de cette période pratique.");
    }

    const fields = {
        ...((planningBoundsEditedRef.current || !planningRowExistsRef.current ? planningBoundsPayload(planningStartDate, planningEndDate) : {}) as { planning_start_date: string; planning_end_date: string }),
        excluded_days: excludedDays,
        extra_days: extraDays,
        extra_candidats: joinFormationCandidates(extraFormation, removedFormation, extraCMA, removedCMA),
        max_per_day: maxPerDay,
        max_per_day_map: maxPerDayMap,
        day_time_slots: dayTimeSlots,
        note_lettre_cma: noteLettreCMA,
        lettre_exclus_ids: lettreExclusIds,
        updated_at: new Date().toISOString(),
      };
    await enregistrerListesPlanning({
      exists: planningRowExistsRef.current,
      fields,
      update: () => supabase.from('planning_pratique_config').update(fields)
        .eq('exam_date', selectedExamDate).eq('date_pratique', selectedDatePratique)
        .select('extra_candidats').maybeSingle(),
      insert: values => supabase.from('planning_pratique_config').upsert({
        exam_date: selectedExamDate, date_pratique: selectedDatePratique, ...values,
      } as any, { onConflict: 'exam_date,date_pratique' }).select('extra_candidats').single(),
    });
    planningRowExistsRef.current = true;
  }, [
    selectedExamDate,
    selectedDatePratique,
    planningStartDate,
    planningEndDate,
    excludedDays,
    extraDays,
    extraCandidatsFormation,
    removedCandidatsFormation,
    extraCandidatsCMA,
    removedCandidatsCMA,
    maxPerDay,
    maxPerDayMap,
    dayTimeSlots,
    noteLettreCMA,
    lettreExclusIds,
  ]);

  const saveDayTimeSlotsNow = useCallback(async (nextDayTimeSlots: typeof dayTimeSlots) => {
    if (!selectedExamDate || !selectedDatePratique) return;
    if (deplacementPratiqueEnCoursRef.current) return;
    if (loadedPlanningKeyRef.current !== `${selectedExamDate}::${selectedDatePratique}`) {
      toast.error("Planning en cours de chargement : choix non enregistré, réessayez.");
      return;
    }
    if (!planningRowExistsRef.current && !isValidPlanningBounds(planningStartDate, planningEndDate)) {
      toast.error("Renseignez d'abord les dates « Du / Au » de cette période pratique.");
      return;
    }

    const fields = {
      ...((planningBoundsEditedRef.current || !planningRowExistsRef.current ? planningBoundsPayload(planningStartDate, planningEndDate) : {}) as { planning_start_date: string; planning_end_date: string }),
      excluded_days: excludedDays,
      extra_days: extraDays,
      extra_candidats: joinFormationCandidates(extraCandidatsFormation, removedCandidatsFormation, extraCandidatsCMA, removedCandidatsCMA),
      max_per_day: maxPerDay,
      max_per_day_map: maxPerDayMap,
      day_time_slots: nextDayTimeSlots,
      note_lettre_cma: noteLettreCMA,
      lettre_exclus_ids: lettreExclusIds,
      updated_at: new Date().toISOString(),
    };
    setPlanningSaveStatus('saving');
    const { data, error } = planningRowExistsRef.current
      ? await supabase.from('planning_pratique_config').update(fields)
          .eq('exam_date', selectedExamDate).eq('date_pratique', selectedDatePratique).select('*').maybeSingle()
      : await supabase.from('planning_pratique_config').upsert({
          exam_date: selectedExamDate, date_pratique: selectedDatePratique, ...fields,
        }, { onConflict: 'exam_date,date_pratique' }).select('*').maybeSingle();
    try {
      if (error) throw new Error(error.message);
      confirmerChoixPlanning(data, fields);
      planningRowExistsRef.current = true;
      setPlanningSaveStatus('saved');
    } catch (err) {
      setPlanningSaveStatus('error');
      toast.error('Choix non sauvegardés : ' + (err instanceof Error ? err.message : 'réessayez.'));
    }
  }, [
    selectedExamDate,
    selectedDatePratique,
    planningStartDate,
    planningEndDate,
    excludedDays,
    extraDays,
    extraCandidatsFormation,
    removedCandidatsFormation,
    extraCandidatsCMA,
    removedCandidatsCMA,
    maxPerDay,
    maxPerDayMap,
    noteLettreCMA,
    lettreExclusIds,
  ]);

  // Sauvegarde différée (pour la saisie des horaires : évite qu'un upsert par frappe
  // écrase/réinitialise le champ pendant la frappe)
  const timeSlotsSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveDayTimeSlotsDebounced = useCallback((next: typeof dayTimeSlots) => {
    if (timeSlotsSaveTimer.current) clearTimeout(timeSlotsSaveTimer.current);
    timeSlotsSaveTimer.current = setTimeout(() => {
      void saveDayTimeSlotsNow(next);
    }, 700);
  }, [saveDayTimeSlotsNow]);



  const handleSendRepassageEmails = async () => {
    // VTC/TAXI/TA : mail unique « résultat + choix pratique » via EnvoiEchecChoixPratiqueDialog (sélection manuelle) ; ici seulement filière inconnue.
    const echoues = apprenants?.filter(a => (a as any).resultat_examen === 'non' && a.email && filiereDepuisDossier(a.type_apprenant) === null) || [];
    if (echoues.length === 0) return;
    setSendingRepassage(true);
    let sent = 0;
    for (const apprenant of echoues) {
      const type = (apprenant.type_apprenant || '').toLowerCase();
      let formation = 'VTC';
      if (type.includes('ta-e') || type === 'ta') formation = 'TAXI (mobilité VTC vers TAXI)';
      else if (type.includes('taxi') || type.includes('ta-i')) formation = 'TAXI';

      const subject = `Réinscription à l'examen théorique T3P - ${apprenant.prenom} ${apprenant.nom}`;
      const body = `Bonjour ${apprenant.prenom},<br><br>Suite à votre précédent examen théorique ${formation}, vous devez procéder à une nouvelle inscription pour repasser l'examen théorique.<br><br>📌 <strong>ÉTAPES À SUIVRE :</strong><br><br><strong>1️⃣ Rendez-vous sur le site :</strong><br>👉 <a href="https://www.exament3p.fr" target="_blank">www.exament3p.fr</a><br><br><strong>2️⃣ Connectez-vous avec :</strong><br>• Login : votre adresse email<br>• Mot de passe : cliquez sur "Mot de passe oublié" pour en créer un nouveau<br><br><strong>3️⃣ Une fois connecté(e), procédez à votre réinscription à l'examen théorique</strong> en suivant les instructions du site.<br><br>⚠️ <strong>IMPORTANT — Département 69 obligatoire :</strong><br><span style="color: red; font-size: 16px; font-weight: bold;">🔴 ATTENTION : Lors de votre réinscription, vous devez IMPÉRATIVEMENT sélectionner le département 69 (Rhône), même si vous résidez dans un autre département. Si vous choisissez un autre département, nous ne pourrons pas vous former ni vous louer un véhicule pour l'examen pratique.</span><br><br>⚠️ <strong>IMPORTANT :</strong> Une fois votre réinscription effectuée sur le site, merci de nous recontacter immédiatement afin que nous puissions finaliser votre dossier et vous accompagner pour la suite.<br><br>📞 Tél : <strong>04 28 29 60 91</strong><br>📧 Email : contact@ftransport.fr<br><br>N'hésitez pas à nous contacter si vous rencontrez des difficultés lors de votre réinscription.<br><br>Cordialement,<br><strong>L'équipe Ftransport</strong><br>86 Route de Genas, 69003 Lyon`;

      try {
        await supabase.functions.invoke('sync-outlook-emails', {
          body: { action: 'send', userEmail: 'contact@ftransport.fr', to: apprenant.email, subject, body, apprenantId: apprenant.id }
        });
        sent++;
      } catch (e) {
        console.error(`Erreur envoi repassage à ${apprenant.email}:`, e);
      }
    }
    setSendingRepassage(false);
    setSentRepassage(true);
    toast.success(`📧 ${sent}/${echoues.length} email(s) "Repassage examen théorique" envoyé(s)`);
  };

  const handleSendDerniereRelanceEmails = async () => {
    const echoues = apprenants?.filter(a => (a as any).resultat_examen === 'non' && a.email) || [];
    if (echoues.length === 0) return;
    setSendingDerniereRelance(true);
    let sent = 0;
    for (const apprenant of echoues) {
      const subject = `DERNIÈRE RELANCE — Réinscription examen pratique T3P - ${apprenant.prenom} ${apprenant.nom}`;
      const body = `Bonjour ${apprenant.prenom},<br><br>Ce message constitue une <strong>dernière relance</strong> concernant votre réinscription à l'examen pratique T3P.<br><br>Si vous souhaitez vous réinscrire, voici les deux options :<br><br>📌 <strong>Option 1 — En ligne :</strong><br>👉 Rendez-vous sur <a href="https://www.exament3p.fr" target="_blank">www.exament3p.fr</a><br>• Cliquez sur <strong>"Examen VTC"</strong> ou <strong>"Examen TAXI"</strong> selon votre formation<br>• Créez un compte<br>• Sélectionnez le département <strong>69 - Rhône</strong> (⚠️ <strong>ATTENTION : choisissez toujours le département 69 même si vous habitez dans un autre département</strong>)<br>• Cochez la case <strong>"J'ai échoué à mon épreuve pratique VTC/TAXI et je souhaite la repasser"</strong><br>• Remplissez les informations demandées<br>• Cliquez sur <strong>"Mot de passe oublié"</strong> si vous avez déjà un compte pour réinitialiser votre accès<br><br>📌 <strong>Option 2 — Sur place :</strong><br>Rendez-vous à notre bureau <strong>dans les 48 heures</strong> avec les documents suivants :<br>• Votre ancienne convocation<br>• Un justificatif de domicile de moins de 3 mois<br>• Votre carte bleue (pour le règlement)<br><br>🕐 <strong>Horaires du bureau :</strong> ouvert toute la journée, <strong>fermé entre 12h et 13h</strong>.<br><br>⚠️ <strong>Il n'est pas nécessaire d'appeler le bureau</strong>, présentez-vous directement.<br><br>📍 <em>Si vous êtes déjà réinscrit(e), merci de ne pas tenir compte de ce message.</em><br><br>Cordialement,<br><strong>L'équipe Ftransport</strong><br>86 Route de Genas, 69003 Lyon<br>📞 04 28 29 60 91 — 📧 contact@ftransport.fr`;

      try {
        await supabase.functions.invoke('sync-outlook-emails', {
          body: { action: 'send', userEmail: 'contact@ftransport.fr', to: apprenant.email, subject, body, apprenantId: apprenant.id }
        });
        sent++;
      } catch (e) {
        console.error(`Erreur envoi dernière relance à ${apprenant.email}:`, e);
      }
    }
    setSendingDerniereRelance(false);
    setSentDerniereRelance(true);
    toast.success(`📧 ${sent}/${echoues.length} email(s) "Dernière relance repassage" envoyé(s)`);
  };

  // Annuler le statut "déplacé" d'un candidat
  const handleAnnulerDeplace = async (apprenantId: string, apprenantNom: string) => {
    try {
      const { data: sessionsApprenant } = await supabase
        .from('session_apprenants')
        .select('id, session_id, sessions!inner(type_session)')
        .eq('apprenant_id', apprenantId)
        .eq('presence_pratique', 'deplace')
        .in('sessions.type_session', PRATIQUE_TYPES as any);
      if (sessionsApprenant && sessionsApprenant.length > 0) {
        for (const sa of sessionsApprenant) {
          await supabase
            .from('session_apprenants')
            .update({ presence_pratique: 'present' })
            .eq('id', sa.id);
        }
      }
      await supabase
        .from('apprenants')
        .update({ resultat_examen_pratique: null } as any)
        .eq('id', apprenantId);
      queryClient.invalidateQueries({ queryKey: ['deplaces-session-pratique'] });
      queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
      toast.success(`Statut "Déplacé" annulé pour ${apprenantNom}`);
    } catch (err: any) {
      toast.error('Erreur: ' + (err.message || 'Échec'));
    }
  };

  const handleRemoveFromFormationList = async (apprenant: { id: string; nom: string; prenom: string }) => {
    try {
      const nextExtraFormation = extraCandidatsFormation.filter((id) => id !== apprenant.id);
      const nextRemovedFormation = removedCandidatsFormation.includes(apprenant.id)
        ? removedCandidatsFormation
        : [...removedCandidatsFormation, apprenant.id];
      setExtraCandidatsFormation(nextExtraFormation);
      setRemovedCandidatsFormation(nextRemovedFormation);
      await saveCandidateListsNow({ extraFormation: nextExtraFormation, removedFormation: nextRemovedFormation });

      const { error } = await supabase
        .from('reservations_pratique')
        .delete()
        .eq('apprenant_id', apprenant.id);
      if (error) throw error;

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['reservations-pratique-planning'] }),
      ]);

      toast.success(`${apprenant.prenom} ${apprenant.nom} retiré(e) de la liste`);
    } catch (err: any) {
      toast.error(`Erreur: ${err.message || 'Échec'}`);
    }
  };

  const handleAddToFormationList = async (apprenant: ExamApprenant) => {
    try {
      const nextRemovedFormation = removedCandidatsFormation.filter(id => id !== apprenant.id);
      const nextExtraFormation = extraCandidatsFormation.includes(apprenant.id)
        ? extraCandidatsFormation
        : [...extraCandidatsFormation, apprenant.id];
      await saveCandidateListsNow({ extraFormation: nextExtraFormation, removedFormation: nextRemovedFormation });
      setRemovedCandidatsFormation(nextRemovedFormation);
      setExtraCandidatsFormation(nextExtraFormation);
      setSearchFormation("");
      toast.success(`${apprenant.nom} ${apprenant.prenom} ajouté aux candidats à former`);
    } catch (err: any) {
      toast.error(`Erreur sauvegarde: ${err.message || 'Échec'}`);
    }
  };

  const handleRemoveExtraFromFormationList = async (apprenant: ExamApprenant) => {
    try {
      const nextExtraFormation = extraCandidatsFormation.filter(id => id !== apprenant.id);
      await saveCandidateListsNow({ extraFormation: nextExtraFormation });
      setExtraCandidatsFormation(nextExtraFormation);
      toast.success(`${apprenant.nom} ${apprenant.prenom} retiré(e) de la liste`);
    } catch (err: any) {
      toast.error(`Erreur sauvegarde: ${err.message || 'Échec'}`);
    }
  };

  const handleAddToCMAList = async (apprenant: ExamApprenant) => {
    try {
      const nextRemovedCMA = removedCandidatsCMA.filter(id => id !== apprenant.id);
      const nextExtraCMA = extraCandidatsCMA.includes(apprenant.id)
        ? extraCandidatsCMA
        : [...extraCandidatsCMA, apprenant.id];
      await saveCandidateListsNow({ extraCMA: nextExtraCMA, removedCMA: nextRemovedCMA });
      setRemovedCandidatsCMA(nextRemovedCMA);
      setExtraCandidatsCMA(nextExtraCMA);
      setSearchCMA("");
      toast.success(`${apprenant.nom} ${apprenant.prenom} ajouté à la liste CMA — preuves d'inscription à vérifier`);
    } catch (err: any) {
      toast.error(`Erreur sauvegarde: ${err.message || 'Échec'}`);
    }
  };

  const handleRemoveFromCMAList = async (apprenant: { id: string; nom: string; prenom: string }) => {
    try {
      const nextExtraCMA = extraCandidatsCMA.filter(id => id !== apprenant.id);
      const nextRemovedCMA = extraCandidatsCMA.includes(apprenant.id) || removedCandidatsCMA.includes(apprenant.id)
        ? removedCandidatsCMA.filter(id => id !== apprenant.id)
        : [...removedCandidatsCMA, apprenant.id];
      await saveCandidateListsNow({ extraCMA: nextExtraCMA, removedCMA: nextRemovedCMA });
      setExtraCandidatsCMA(nextExtraCMA);
      setRemovedCandidatsCMA(nextRemovedCMA);
      toast.success(`${apprenant.nom} ${apprenant.prenom} retiré de la lettre CMA`);
    } catch (err: any) {
      toast.error(`Erreur sauvegarde: ${err.message || 'Échec'}`);
    }
  };

  const handleDeplacementPratiqueConfirme = async (ids: string[]) => {
    const deplaces = new Set(ids);
    setExtraCandidatsCMA(previous => previous.filter(id => !deplaces.has(id)));
    setExtraCandidatsFormation(previous => previous.filter(id => !deplaces.has(id)));
    setRemovedCandidatsCMA(previous => [...new Set([...previous, ...ids])]);
    setRemovedCandidatsFormation(previous => [...new Set([...previous, ...ids])]);
    setCmaDeplacementSelection(previous => new Set([...previous].filter(id => !deplaces.has(id))));
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['deplaces-session-pratique'] }),
      queryClient.invalidateQueries({ queryKey: ['all-apprenants'] }),
      queryClient.invalidateQueries({ queryKey: ['apprenants-examen'] }),
      queryClient.invalidateQueries({ queryKey: ['cma-lettre-preuves'] }),
      queryClient.invalidateQueries({ queryKey: ['reservations-pratique-planning'] }),
      queryClient.invalidateQueries({ queryKey: ['historique-deplacements-pratique'] }),
    ]);
  };

  const toggleCmaDeplacement = (id: string, checked: boolean) => {
    setCmaDeplacementSelection(previous => {
      const next = new Set(previous);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  };

  // Cancel a reservation
  const handleCancelReservation = async (apprenantId: string, apprenantNom: string) => {
    try {
      const { error } = await supabase
        .from('reservations_pratique')
        .delete()
        .eq('apprenant_id', apprenantId);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ['reservations-pratique-planning'] });
      toast.success(`Réservation de ${apprenantNom} annulée`);
    } catch (err: any) {
      toast.error('Erreur: ' + (err.message || 'Échec'));
    }
  };

  // Libère les derniers inscrits d'un jour en surnombre (> max) et leur demande de choisir une autre date
  const handleReleaseSurplus = async (
    date: string,
    typeFormation: 'vtc' | 'taxi',
    dayList: any[],
    dayMax: number,
  ) => {
    try {
      // Trie par date d'inscription : les derniers inscrits sont libérés en premier
      const sorted = [...dayList].sort(
        (a, b) => new Date(a._createdAt || 0).getTime() - new Date(b._createdAt || 0).getTime(),
      );
      const surplus = sorted.slice(dayMax);
      if (surplus.length === 0) {
        toast.info('Aucun dépassement sur ce jour');
        return;
      }

      for (const app of surplus) {
        const { error } = await supabase
          .from('reservations_pratique')
          .delete()
          .eq('apprenant_id', app.id)
          .eq('date_choisie', date);
        if (error) throw error;

        if (app.email) {
          const link = buildPratiqueReservationUrl(app.id, typeFormation, selectedExamDate, selectedDatePratique);
          const subject = `Changement de date — formation pratique ${typeFormation.toUpperCase()}`;
          const body = `Bonjour ${app.prenom},<br><br>La journée du <strong>${formatDateFR(date)}</strong> est complète (${dayMax} candidats maximum par jour).<br>Votre réservation a été annulée, merci de choisir une autre date disponible :<br><br><a href="${link}">${link}</a><br><br>Nous restons à votre disposition au 04.28.29.60.91.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon`;
          try {
            await supabase.functions.invoke('sync-outlook-emails', {
              body: { action: 'send', userEmail: 'contact@ftransport.fr', to: app.email, subject, body, apprenantId: app.id },
            });
          } catch {
            toast.error(`Email non envoyé à ${app.nom} ${app.prenom}`);
          }
        }
      }

      queryClient.invalidateQueries({ queryKey: ['reservations-pratique-planning'] });
      toast.success(
        `${surplus.length} candidat(s) libéré(s) du ${formatDateFR(date)} : ${surplus.map((a) => `${a.nom} ${a.prenom}`).join(', ')}`,
      );
    } catch (err: any) {
      toast.error('Erreur: ' + (err.message || 'Échec'));
    }
  };

  // Assign a date to a candidate and notify by email
  const handleAssignDate = async (apprenantId: string, apprenantNom: string, date: string, typeFormation: string, creneau: 'matin' | 'apresmidi' | 'journee' = 'journee') => {
    try {
      const dayMax = maxPerDayMap[date] || maxPerDay;
      const sameDayCount = (reservationsPratique || []).filter((reservation) =>
        reservation.date_choisie === date &&
        String(reservation.type_formation).toLowerCase() === typeFormation.toLowerCase() &&
        reservation.apprenant_id !== apprenantId
      ).length;

      if (sameDayCount >= dayMax) {
        toast.error(`Impossible : ${dayMax} candidat(s) maximum le ${formatDateFR(date)}.`);
        return;
      }

      const { data: existingReservation, error: lectureReservation } = await supabase.from('reservations_pratique').select('id').eq('apprenant_id', apprenantId).maybeSingle();
      if (lectureReservation) throw lectureReservation;
      const { error } = existingReservation
        ? await supabase
          .from('reservations_pratique')
          .update({ date_choisie: date, type_formation: typeFormation, creneau, liberee_le: null } as any)
          .eq('apprenant_id', apprenantId)
        : await supabase
          .from('reservations_pratique')
          .insert({ apprenant_id: apprenantId, date_choisie: date, type_formation: typeFormation, creneau } as any);
      if (error) throw error;
      // Le planning fait foi : on s'assure côté serveur que la personne est inscrite à la session pratique du jour.
      try { await (supabase.rpc as any)('reconcilier_inscriptions_pratique', { p_depuis: null }); } catch { /* signalé par le contrôle de cohérence */ }
      queryClient.invalidateQueries({ queryKey: ['reservations-pratique-planning'] });
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['session-apprenants-search'] });
      toast.success(`Date ${date} assignée à ${apprenantNom}`);

      // Send notification email
      const apprenant = allApprenants?.find(a => a.id === apprenantId);
      if (apprenant?.email) {
        const dateFormatted = formatDateFR(date);
        const typeUpper = typeFormation.toUpperCase();
        const horairesEnregistres = formatPratiqueCreneauxForMessage(dayTimeSlots[date], typeFormation as 'vtc' | 'taxi');
        const horaires = horairesConvocation8h45(horairesEnregistres) ?? horairesEnregistres;
        const accueil = texteAccueilConvocation(horairesEnregistres);
        const exerciceLink = typeFormation === 'vtc' 
          ? 'https://app.formative.com/join/DNFDZS' 
          : 'https://app.formative.com/join/ZT924H';
        const subject = `Votre date de formation pratique ${typeUpper} - ${apprenant.prenom} ${apprenant.nom}`;
        const body = `Bonjour ${apprenant.prenom},<br><br>Votre date de formation pratique ${typeUpper} a été fixée au :<br><br><strong>📅 ${dateFormatted}</strong><br><strong>🕐 Horaires : ${horaires}</strong><br>${accueil ? `<strong>⏰ ${accueil}</strong><br>` : ""}<br>📍 RDV au 86 Route de Genas 69003 Lyon.<br>🍽️ Pause déjeuner à Confluences de 12h à 13h.<br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices :<br><a href="${exerciceLink}">${exerciceLink}</a><br><br>⚠️ Attention, si vous n'effectuez pas les exercices et que vous n'apprenez pas les éléments de la ville, vous risquez fortement d'échouer votre examen pratique.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous`;
        try {
          const noteHTML = await candidateNotes.emailNote(apprenantId);
          await supabase.functions.invoke('sync-outlook-emails', {
            body: { action: 'send', userEmail: 'contact@ftransport.fr', to: apprenant.email, subject, body: noteHTML + body, apprenantId }
          });
          toast.success(`Email de notification envoyé à ${apprenant.email}`);
        } catch {
          toast.error("Date assignée mais l'email n'a pas pu être envoyé");
        }
      }
    } catch (err: any) {
      toast.error('Erreur: ' + (err.message || 'Échec'));
    }
  };

  // Dates centralisées — on garde TOUTES les dates (y compris passées) pour consulter les résultats
  // Dates historiques ajoutées pour permettre de consulter les anciens résultats (3+ mois avant)
  const HISTORICAL_DATES_THEORIQUE = [
    { date: "27 janvier 2026", lieu: "Villeurbanne (passé)", pratiqueIndex: 0 },
    { date: "31 mars 2026", lieu: "Villeurbanne (passé)", pratiqueIndex: 0 },
    { date: "26 mai 2026", lieu: "Villeurbanne (passé)", pratiqueIndex: 0 },
  ];
  const datesExamenTheorique = [...HISTORICAL_DATES_THEORIQUE, ...ALL_DATES_EXAMEN_REUSSITE];
  const datesChoisissables = datesExamenResultatsChoisissables();
  const datesExamenPratique = ALL_DATES_EXAMEN_PRATIQUE_NO_ACCENT;
  const sessionExamenSuivante = prochaineSessionApres(selectedExamDate);

  const handleExamDateChange = (date: string) => {
    setShowAllExamDates(false);
    setSelectedExamDate(date);
    const pratiqueDate = getPratiqueDateForExam(date);
    if (pratiqueDate) {
      setSelectedDatePratique(pratiqueDate);
    }
  };

  const [cmaPlanningFile, setCmaPlanningFile] = useState<File | null>(null);
  const handlePlanningUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Le fichier est trop volumineux (max 4 Mo)");
      return;
    }
    // Import déterministe (sans IA) avec aperçu et rapprochement prudent.
    setCmaPlanningFile(file);
    if (planningFileInputRef.current) planningFileInputRef.current.value = '';
    if (file) return;
    setUploadingPlanning(true);
    try {
      const fileName = `planning-${Date.now()}.pdf`;
      const { error: uploadError } = await supabase.storage
        .from("exam-results")
        .upload(fileName, file, { contentType: "application/pdf" });
      if (uploadError) throw uploadError;
      setUploadingPlanning(false);
      setAnalyzingPlanning(true);
      const { data, error } = await supabase.functions.invoke("parse-exam-planning", {
        body: { fileName },
      });
      if (error) throw error;
      if (data?.success) {
        toast.success(
          `${data.totalUpdated} date(s) d'examen mise(s) à jour${data.totalNotFound > 0 ? ` • ${data.totalNotFound} candidat(s) non trouvé(s)` : ''}`,
          { duration: 8000 }
        );
        if (data.notFound?.length > 0) {
          console.log("Candidats non trouvés:", data.notFound);
        }
        queryClient.invalidateQueries({ queryKey: ['apprenants'] });
        queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
      } else {
        toast.error(data?.error || "Erreur lors de l'analyse");
      }
    } catch (err: any) {
      toast.error("Erreur: " + (err.message || "Échec de l'analyse"));
    } finally {
      setUploadingPlanning(false);
      setAnalyzingPlanning(false);
      if (planningFileInputRef.current) planningFileInputRef.current.value = '';
    }
  };

  const { data: apprenants, isLoading } = useQuery({
    queryKey: ['apprenants-examen', selectedExamDate],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('apprenants')
        .select('*')
        .ilike('date_examen_theorique', `%${selectedExamDate}%`)
        .is('deleted_at', null)
        .or('abandonnee.is.null,abandonnee.eq.false')
        .order('nom', { ascending: true });
      if (error) throw error;
      return (data || []).filter((a: any) => !estTypeFormationContinue(a.type_apprenant));
    },
  });

  // Global view is confined to the theoretical table; planning keeps its exact session.
  const { data: apprenantsToutesDates } = useQuery({
    queryKey: ['apprenants-examen', selectedExamDate, 'all-dates'],
    enabled: showAllExamDates,
    queryFn: async () => {
      const rows: NonNullable<typeof apprenants> = [];
      const pageSize = 1000;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('apprenants')
          .select('*')
          .not('date_examen_theorique', 'is', null)
          .neq('date_examen_theorique', '')
          .is('deleted_at', null)
          .or('abandonnee.is.null,abandonnee.eq.false')
          .order('nom', { ascending: true })
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < pageSize) break;
      }
      return rows.filter((a: any) => !estTypeFormationContinue(a.type_apprenant));
    },
  });
  // Formations pratiques seules (PA) : retirées du tableau théorique uniquement ; le planning pratique les garde.
  const tableApprenants = (showAllExamDates ? apprenantsToutesDates : apprenants)
    ?.filter((a: any) => !['pa-vtc', 'pa-taxi'].includes((a.type_apprenant || '').toLowerCase()));
  useEffect(() => {
    if (!candidatCible || !tableApprenants?.some(a => a.id === candidatCible)) return;
    const frame = requestAnimationFrame(() => candidatResultatRef.current?.scrollIntoView({ block: "center" }));
    return () => cancelAnimationFrame(frame);
  }, [candidatCible, tableApprenants]);

  // Statut de suivi provenant des sessions (source unique : session_apprenants)
  const apprenantIdsExamen = (tableApprenants || []).map((a: any) => a.id);
  const { data: statutsSession } = useQuery({
    queryKey: ['statuts-session-examen', selectedExamDate, apprenantIdsExamen.join(',')],
    enabled: apprenantIdsExamen.length > 0,
    queryFn: async () => {
      const map: Record<string, { sessionApprenantId: string; statut: string | null }> = {};
      const chunkSize = 100;
      for (let i = 0; i < apprenantIdsExamen.length; i += chunkSize) {
        const chunk = apprenantIdsExamen.slice(i, i + chunkSize);
        const { data, error } = await supabase
          .from('session_apprenants')
          .select('id, apprenant_id, statut_suivi, created_at')
          .in('apprenant_id', chunk)
          .order('created_at', { ascending: false });
        if (error) throw error;
        for (const row of data || []) {
          const key = (row as any).apprenant_id as string;
          if (!key) continue;
          if (!map[key]) map[key] = { sessionApprenantId: (row as any).id, statut: (row as any).statut_suivi ?? null };
        }
      }
      return map;
    },
  });

  // Nouveaux identifiants Examen T3P transmis par l'apprenant
  const { data: nouveauxIdentifiantsT3P = {} } = useQuery({
    queryKey: ['nouveaux-identifiants-t3p-examen', selectedExamDate, apprenantIdsExamen.join(',')],
    enabled: apprenantIdsExamen.length > 0,
    queryFn: async () => {
      const map: Record<string, { nouvel_email: string | null; nouveau_mot_de_passe: string | null }> = {};
      const chunkSize = 100;
      for (let i = 0; i < apprenantIdsExamen.length; i += chunkSize) {
        const chunk = apprenantIdsExamen.slice(i, i + chunkSize);
        const { data, error } = await supabase
          .from('apprenant_identifiants_t3p')
          .select('apprenant_id, nouvel_email, nouveau_mot_de_passe, recu_at')
          .in('apprenant_id', chunk);
        if (error) throw error;
        for (const row of data || []) {
          if (!row.apprenant_id) continue;
          if (!row.nouvel_email && !row.nouveau_mot_de_passe) continue;
          map[row.apprenant_id] = {
            nouvel_email: row.nouvel_email ?? null,
            nouveau_mot_de_passe: row.nouveau_mot_de_passe ?? null,
          };
        }
      }
      return map;
    },
    staleTime: 30_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  // Deuxième email : celui saisi dans le dossier de bienvenue (si différent du CRM)
  const { data: dossierEmails } = useQuery({
    queryKey: ['dossier-bienvenue-emails-examen', selectedExamDate, apprenantIdsExamen.join(',')],
    enabled: apprenantIdsExamen.length > 0,
    queryFn: async () => {
      const map: Record<string, string> = {};
      const extract = (donnees: any): string | null => {
        const walk = (obj: any): string | null => {
          if (!obj || typeof obj !== 'object') return null;
          for (const [k, v] of Object.entries(obj)) {
            if (typeof v === 'string' && /mail/i.test(k) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) return v.trim();
          }
          for (const v of Object.values(obj)) {
            if (v && typeof v === 'object') {
              const found = walk(v);
              if (found) return found;
            }
          }
          return null;
        };
        return walk(donnees);
      };
      const chunkSize = 100;
      for (let i = 0; i < apprenantIdsExamen.length; i += chunkSize) {
        const chunk = apprenantIdsExamen.slice(i, i + chunkSize);
        const { data, error } = await supabase
          .from('apprenant_documents_completes')
          .select('apprenant_id, donnees, completed_at')
          .in('apprenant_id', chunk)
          .eq('type_document', 'dossier-bienvenue')
          .order('completed_at', { ascending: false });
        if (error) throw error;
        for (const row of (data || []) as any[]) {
          if (map[row.apprenant_id]) continue;
          const email = extract(row.donnees);
          if (email) map[row.apprenant_id] = email;
        }
      }
      return map;
    },
  });



  const { data: allApprenants } = useQuery({
    queryKey: ['all-apprenants'],
    queryFn: async () => {
      const pageSize = 1000;
      const rows: ExamApprenant[] = [];

      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('apprenants')
          .select(APPRENANT_SEARCH_SELECT)
          .is('deleted_at', null)
          .or('abandonnee.is.null,abandonnee.eq.false')
          .order('nom', { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) throw error;
        rows.push(...((data || []) as ExamApprenant[]));
        if (!data || data.length < pageSize) break;
      }

      return rows;
    },
  });

  const { data: cmaDirectSearchResults } = useQuery({
    queryKey: ['apprenants-direct-search', searchCMA],
    queryFn: () => searchApprenantsDirectly(searchCMA),
    enabled: searchCMA.trim().length >= 2,
  });

  const { data: formationDirectSearchResults } = useQuery({
    queryKey: ['apprenants-direct-search', searchFormation],
    queryFn: () => searchApprenantsDirectly(searchFormation),
    enabled: searchFormation.trim().length >= 2,
  });

  // Fetch apprenants marqués "Déplacé à la prochaine session"
  // Source 1 : session_apprenants.presence_pratique = 'deplace' (candidats inscrits en session pratique)
  // Source 2 : apprenants.resultat_examen_pratique = 'deplace' (candidats sans session pratique, ex: Sarah)
  const { data: deplacementsSession } = useQuery({
    queryKey: ['deplaces-session-pratique', selectedExamDate],
    queryFn: async () => {
      const [sessionResult, apprenantsResult, reports] = await Promise.all([
        supabase
          .from('session_apprenants')
          .select('apprenant_id, session_id, sessions!inner(type_session)')
          .eq('presence_pratique', 'deplace')
          .in('sessions.type_session', PRATIQUE_TYPES),
        supabase
          .from('apprenants')
          .select('id')
          .eq('resultat_examen_pratique', 'deplace'),
        fetchAllRows<any>((from,to) => supabase.from('pratique_deplacements').select('id,apprenant_id,cible_examen,created_at').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to)),
      ]);
      if (sessionResult.error) throw sessionResult.error;
      if (apprenantsResult.error) throw apprenantsResult.error;
      const dataSession = sessionResult.data;
      const dataApprenants = apprenantsResult.data;
      const idsSession = (dataSession || []).map((d: any) => d.apprenant_id);
      const idsApprenants = (dataApprenants || []).map((d: any) => d.id);
      const dernier = new Map<string, string>();
      for (const r of reports) if (!dernier.has(r.apprenant_id)) dernier.set(r.apprenant_id, r.cible_examen);
      const cibles = [...dernier].filter(([,cible]) => cible === selectedExamDate).map(([id]) => id);
      return { ids: [...new Set([...idsSession, ...idsApprenants].filter(id => !dernier.has(id)).concat(cibles))], cibles };
    },
  });

  const deplacesSessionPratique = deplacementsSession?.ids;
  const deplacesNouvelleSession = new Set(deplacementsSession?.cibles ?? []);

  // Pratique effectuée = présence pratique + signature valide à la date de cette session.
  // Une présence administrative, une réservation ou une signature d'un autre jour ne suffisent pas.
  const { data: dejaFormesPratique, error: erreurPreuvesPratique } = useQuery({
    queryKey: ['deja-formes-pratique'],
    queryFn: async () => {
      const { data: inscriptions, error } = await supabase
        .from('session_apprenants')
        .select('apprenant_id, presence_pratique, sessions!inner(type_session, date_debut, date_fin)')
        .in('sessions.type_session', PRATIQUE_TYPES)
        .eq('presence_pratique', 'present');
      if (error) throw error;

      const presences = (inscriptions || []) as any[];
      const apprenantIds = [...new Set(presences.map((row) => row.apprenant_id).filter(Boolean))];
      const emargements: any[] = [];
      for (let index = 0; index < apprenantIds.length; index += 100) {
        const chunk = apprenantIds.slice(index, index + 100);
        const rows = await fetchAllRows<any>((from, to) => supabase
          .from('emargements_fc')
          .select('id, apprenant_id, date_emargement, signature_data_url, absent, masque')
          .in('apprenant_id', chunk)
          .order('id')
          .range(from, to));
        emargements.push(...rows);
      }
      return idsPratiquesEffectueesSignees(presences, emargements);
    },
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => queryClient.invalidateQueries({ queryKey: ['deja-formes-pratique'] }), 500);
    };
    const channel = supabase
      .channel('pratiques-effectuees-preuves-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'emargements_fc' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'session_apprenants' }, refresh)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  // Fetch reservations pratique
  const { data: reservationsPratique } = useQuery({
    queryKey: ['reservations-pratique-planning'],
    queryFn: async () => {
      return fetchAllRows<any>((from,to) => supabase.from('reservations_pratique_actives')
        .select('id, date_choisie, type_formation, apprenant_id, creneau, created_at').order('id').range(from,to));
    },
  });

  // Mise à jour en direct : dès qu'un élève choisit (ou qu'on supprime) une date, le planning se rafraîchit.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const ch = supabase
      .channel('reservations-pratique-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations_pratique' }, () => {
        if (t) clearTimeout(t);
        t = setTimeout(() => queryClient.invalidateQueries({ queryKey: ['reservations-pratique-planning'] }), 500);
      })
      .subscribe();
    return () => { if (t) clearTimeout(t); supabase.removeChannel(ch); };
  }, [queryClient]);


  // Apprenants déjà inscrits sur une session pratique (quel que soit le statut de présence)
  const { data: inscritsSessionPratique } = useQuery({
    queryKey: ['inscrits-session-pratique'],
    queryFn: async () => {
      const { data } = await supabase
        .from('session_apprenants')
        .select('apprenant_id, sessions!inner(type_session)')
        .in('sessions.type_session', PRATIQUE_TYPES);
      return [...new Set((data || []).map((d: any) => d.apprenant_id))];
    },
  });

  // Dates des sessions pratiques déjà suivies (pour afficher la coche verte même sans réservation)
  const { data: datesSessionPratique } = useQuery({
    queryKey: ['dates-session-pratique'],
    queryFn: async () => {
      const { data } = await supabase
        .from('session_apprenants')
        .select('apprenant_id, sessions!inner(type_session, date_debut)')
        .in('sessions.type_session', PRATIQUE_TYPES);
      const map = new Map<string, string>();
      for (const d of (data || []) as any[]) {
        const date = d?.sessions?.date_debut;
        if (!date) continue;
        const prev = map.get(d.apprenant_id);
        if (!prev || date < prev) map.set(d.apprenant_id, date);
      }
      return map;
    },
  });

  // Fetch existing sessions (théorique = formation continue, etc.) to auto-exclude from planning
  const { data: existingSessions } = useQuery({
    queryKey: ['sessions-for-planning-exclusion', planningStartDate, planningEndDate],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sessions')
        .select('id, date_debut, date_fin, type_session, nom')
        .not('type_session', 'in', PRATIQUE_TYPES)
        .gte('date_fin', planningStartDate)
        .lte('date_debut', planningEndDate);
      if (error) throw error;
      return data || [];
    },
  });

  // Compute days occupied by existing sessions (formation continue, théorique, etc.)
  const occupiedDays = useMemo(() => {
    if (!existingSessions) return new Set<string>();
    const days = new Set<string>();
    for (const session of existingSessions) {
      const start = new Date(session.date_debut + 'T00:00:00');
      const end = new Date(session.date_fin + 'T00:00:00');
      let cur = new Date(start);
      while (cur <= end) {
        if (cur.getDay() !== 0 && cur.getDay() !== 6) {
          const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
          days.add(key);
        }
        cur.setDate(cur.getDate() + 1);
      }
    }
    return days;
  }, [existingSessions]);

  // Les élèves retirés de la liste restent retirés pour cette session d'examen,
  // quelle que soit la période de pratique choisie (union de toutes les configurations).
  const planningLoadSeq = useRef(0);
  const loadRemovedUnion = async (examDate: string) => {
    const { data: rows } = await supabase
      .from('planning_pratique_config')
      .select('extra_candidats')
      .eq('exam_date', examDate);
    const removed = new Set<string>();
    const removedCMA = new Set<string>();
    (rows || []).forEach((r: any) => {
      const c = splitFormationCandidates(r.extra_candidats || []);
      c.removed.forEach((id) => removed.add(id));
      c.removedCMA.forEach((id) => removedCMA.add(id));
    });
    return { removed: [...removed], removedCMA: [...removedCMA] };
  };

  useEffect(() => { setCmaDeplacementSelection(new Set()); }, [selectedExamDate, selectedDatePratique]);

  // Charge uniquement la configuration exacte de la session et de la période choisies.
  // Une autre période enregistrée ne doit jamais remplacer le choix de l'utilisateur.
  useEffect(() => {
    if (!selectedExamDate || !selectedDatePratique) return;
    setLoadedPlanningKey(null);
    setPlanningSaveStatus('saved');
    planningBoundsEditedRef.current = false;
    const seq = ++planningLoadSeq.current;
    const requestedKey = `${selectedExamDate}::${selectedDatePratique}`;
    (async () => {
      const [union, configResult] = await Promise.all([
        loadRemovedUnion(selectedExamDate),
        supabase
        .from('planning_pratique_config')
        .select('*')
        .eq('exam_date', selectedExamDate)
        .eq('date_pratique', selectedDatePratique)
        .maybeSingle(),
      ]);

      if (seq !== planningLoadSeq.current) return;
      const { data, error } = configResult;
      if (error) {
        toast.error(`Planning non chargé : ${error.message}`);
        return;
      }
      planningRowExistsRef.current = !!data;
      if (data) {
        const resolvedBounds = resolvePlanningBounds(data);
        setPlanningStartDate(resolvedBounds?.start || "");
        setPlanningEndDate(resolvedBounds?.end || "");
        setExcludedDays(data.excluded_days || []);
        setExtraDays(data.extra_days || []);
        const formationCandidates = splitFormationCandidates(data.extra_candidats || []);
        setExtraCandidatsFormation(formationCandidates.extra);
        setRemovedCandidatsFormation([...new Set([...formationCandidates.removed, ...union.removed])]);
        setExtraCandidatsCMA(formationCandidates.extraCMA);
        setRemovedCandidatsCMA([...new Set([...formationCandidates.removedCMA, ...union.removedCMA])]);
        setMaxPerDay(data.max_per_day || 3);
        setMaxPerDayMap((data.max_per_day_map || {}) as Record<string, number>);
        setDayTimeSlots((data.day_time_slots || {}) as Record<string, { matin?: string; apresmidi?: string } | string>);
        setNoteLettreCMA(data.note_lettre_cma || "");
        setLettreExclusIds(data.lettre_exclus_ids || []);
      } else {
        const parsedRange = parsePratiquePeriod(selectedDatePratique);
        setPlanningStartDate(parsedRange?.start || "");
        setPlanningEndDate(parsedRange?.end || "");
        setExcludedDays([]);
        setExtraDays([]);
        setExtraCandidatsFormation([]);
        setRemovedCandidatsFormation(union.removed);
        setExtraCandidatsCMA([]);
        setRemovedCandidatsCMA(union.removedCMA);
        setMaxPerDay(3);
        setMaxPerDayMap({});
        setDayTimeSlots({});
        setNoteLettreCMA("");
        setLettreExclusIds([]);
      }

      setPlanningDatesUnlocked(false);
      setLoadedPlanningKey(requestedKey);
    })();
  }, [selectedExamDate, selectedDatePratique]);

  // Auto-save planning config to DB (debounced)
  useEffect(() => {
    const currentKey = `${selectedExamDate}::${selectedDatePratique}`;
    if (deplacementPratiqueEnCoursRef.current) return;
    if (loadedPlanningKey !== currentKey || !selectedExamDate || !selectedDatePratique) return;
    // Pas de planning enregistré et pas de dates valides : on ne crée rien (aucune écriture).
    if (!planningRowExistsRef.current && !isValidPlanningBounds(planningStartDate, planningEndDate)) return;
    setPlanningSaveStatus('saving');
    const timer = setTimeout(async () => {
      if (deplacementPratiqueEnCoursRef.current) return;
      const fields = {
        ...((planningBoundsEditedRef.current || !planningRowExistsRef.current ? planningBoundsPayload(planningStartDate, planningEndDate) : {}) as { planning_start_date: string; planning_end_date: string }),
        excluded_days: excludedDays,
        extra_days: extraDays,
        extra_candidats: joinFormationCandidates(extraCandidatsFormation, removedCandidatsFormation, extraCandidatsCMA, removedCandidatsCMA),
        max_per_day: maxPerDay,
        max_per_day_map: maxPerDayMap,
        day_time_slots: dayTimeSlots,
        note_lettre_cma: noteLettreCMA,
        lettre_exclus_ids: lettreExclusIds,
        updated_at: new Date().toISOString(),
      };
      // Ligne existante : simple mise à jour (un upsert sans dates « Du/Au » est refusé par la base).
      const { data, error } = planningRowExistsRef.current
        ? await supabase.from('planning_pratique_config').update(fields)
            .eq('exam_date', selectedExamDate).eq('date_pratique', selectedDatePratique).select('*').maybeSingle()
        : await supabase.from('planning_pratique_config').upsert({
            exam_date: selectedExamDate, date_pratique: selectedDatePratique, ...fields,
          }, { onConflict: 'exam_date,date_pratique' }).select('*').maybeSingle();
      if (loadedPlanningKeyRef.current !== currentKey) return;
      try {
        if (error) throw new Error(error.message);
        confirmerChoixPlanning(data, fields);
        planningRowExistsRef.current = true;
        setPlanningSaveStatus('saved');
      } catch (err) {
        setPlanningSaveStatus('error');
        toast.error('Choix non sauvegardés : ' + (err instanceof Error ? err.message : 'réessayez.'));
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [loadedPlanningKey, selectedExamDate, selectedDatePratique, planningStartDate, planningEndDate, excludedDays, extraDays, extraCandidatsFormation, removedCandidatsFormation, extraCandidatsCMA, removedCandidatsCMA, maxPerDay, maxPerDayMap, dayTimeSlots, noteLettreCMA, lettreExclusIds]);

  // Fetch uploaded PDF files
  const { data: examFiles, refetch: refetchFiles } = useQuery({
    queryKey: ['exam-result-files'],
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from('exam-results')
        .list('', { sortBy: { column: 'created_at', order: 'desc' } });
      if (error) throw error;
      return data || [];
    },
  });

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      toast.error("Seuls les fichiers PDF sont acceptés");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Le fichier ne doit pas dépasser 10 Mo");
      return;
    }
    setUploading(true);
    const fileName = `resultats-${Date.now()}-${file.name}`;
    const { error } = await supabase.storage
      .from('exam-results')
      .upload(fileName, file);
    setUploading(false);
    if (error) {
      toast.error("Erreur lors de l'upload : " + error.message);
    } else {
      toast.success("PDF uploadé avec succès");
      refetchFiles();
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDeleteFile = async (fileName: string) => {
    const { error } = await supabase.storage
      .from('exam-results')
      .remove([fileName]);
    if (error) {
      toast.error("Erreur lors de la suppression");
    } else {
      toast.success("Fichier supprimé");
      refetchFiles();
    }
  };

  const handleDownloadFile = async (fileName: string) => {
    const { data, error } = await supabase.storage
      .from('exam-results')
      .createSignedUrl(fileName, 60);
    if (error || !data?.signedUrl) {
      toast.error("Erreur lors du téléchargement");
      return;
    }
    await ouvrirPdfPriveUrl(data.signedUrl);
  };

  const handleAnalyzePdf = async (fileName: string, examType: 'admissibilite' | 'admission') => {
    setAnalyzing(true);
    setAnalyzingFile(fileName);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/parse-exam-results`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ fileName, examType }),
      });
      const result = await res.json();
      if (!res.ok || result.error) {
        toast.error("Erreur : " + (result.error || "Échec de l'analyse"));
      } else {
        const totalExtracted = result.totalExtracted || 0;
        const totalMatched = result.totalMatched || 0;
        const totalNotFound = result.totalNotFound || 0;
        const oui = result.matched?.filter((d: any) => d.resultat === 'oui').length || 0;
        const non = result.matched?.filter((d: any) => d.resultat === 'non').length || 0;
        const typeLabel = examType === 'admission' ? 'Admission (Pratique)' : 'Admissibilité (Théorie)';

        toast.success(
          `${typeLabel} : ${totalMatched} résultats mappés sur ${totalExtracted} candidats — ${totalNotFound} non trouvé(s)\n✅ ${oui} admis, ❌ ${non} ajourné(s)`,
          { duration: 10000 }
        );

        if (result.notFound?.length > 0) {
          const labels = result.notFound.map((n: any) => {
            const nom = `${n.nom || ''} ${n.prenom || ''}`.trim();
            return nom || (n.dossier ? `dossier ${n.dossier}` : 'ligne illisible');
          });
          const preview = labels.slice(0, 15).join(', ');
          const reste = labels.length > 15 ? ` … (+${labels.length - 15})` : '';
          toast.warning(`⚠️ ${labels.length} non rattaché(s) à un apprenant : ${preview}${reste}`, { duration: 15000 });
          console.log("Candidats non trouvés:", result.notFound);
        }

        if (result.ignored?.length > 0) {
          toast.warning(
            `⚠️ ${result.ignored.length} ligne(s) illisible(s) dans le PDF ont été ignorées, les autres ont bien été traitées.`,
            { duration: 12000 }
          );
          console.log("Lignes ignorées:", result.ignored);
        }

        queryClient.invalidateQueries({ queryKey: ['apprenants-examen', selectedExamDate] });
        queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
      }
    } catch (err: any) {
      toast.error("Erreur : " + err.message);
    } finally {
      setAnalyzing(false);
      setAnalyzingFile(null);
    }
  };

  const updateResultat = useMutation({
    mutationFn: async ({ id, resultat }: { id: string; resultat: string | null }) => {
      // Vérifier que l'apprenant a une date d'examen avant de le mettre en absent
      if (resultat === 'absent') {
        const apprenant = apprenants?.find(a => a.id === id);
        if (!apprenant?.date_examen_theorique) {
          throw new Error("Impossible de mettre en absent : l'apprenant n'est inscrit à aucune date d'examen");
        }
      }
      const { error } = await supabase
        .from('apprenants')
        .update({ resultat_examen: resultat } as any)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['apprenants-examen', selectedExamDate] });
      queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
      queryClient.invalidateQueries({ queryKey: ['reservations-pratique-planning'] });
      toast.success("Résultat mis à jour");
    },
    onError: (err: any) => {
      toast.error(err.message || "Erreur lors de la mise à jour");
    },
  });

  const filtered = tableApprenants?.filter(a => {
    if (candidatCible && a.id !== candidatCible) return false;
    if (!correspondTypeFormationExamen(a.type_apprenant, filterTypeFormation)) return false;
    const term = search.toLowerCase().trim();
    if (term) {
      const hay = `${a.nom || ''} ${a.prenom || ''} ${a.email || ''} ${a.telephone || ''}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    if (filterStatut !== 'all') {
      const st = statutsSession?.[a.id]?.statut ?? (a as any).statut_suivi ?? null;
      if (filterStatut === 'none' ? st !== null : st !== filterStatut) return false;
    }
    if (filterIdentifiants !== 'all') {
      const hasMdpCma = !!(a as any).mot_de_passe_cma;
      const t3p = nouveauxIdentifiantsT3P[a.id];
      const hasT3p = !!(t3p && (t3p.nouvel_email || t3p.nouveau_mot_de_passe));
      if (filterIdentifiants === 'avec_mdp' && !hasMdpCma) return false;
      if (filterIdentifiants === 'sans_mdp' && hasMdpCma) return false;
      if (filterIdentifiants === 'avec_identifiants' && !hasT3p) return false;
      if (filterIdentifiants === 'sans_identifiants' && hasT3p) return false;
    }
    if (filterModalite !== 'all') {
      const m = (a as any).modalite_formation ?? null;
      if (filterModalite === 'none' ? m !== null : m !== filterModalite) return false;
    }
    return true;
  });

  const hasActiveFilters = Boolean(candidatCible) || filterTypeFormation !== 'all' || filterStatut !== 'all' || filterIdentifiants !== 'all' || filterModalite !== 'all' || search.trim() !== '';
  const resetFilters = () => { setCandidatCible(null); setSearch(""); setFilterStatut("all"); setFilterIdentifiants("all"); setFilterModalite("all"); setFilterTypeFormation('all'); };

  const reussis = apprenants?.filter(a => (a as any).resultat_examen === 'oui') || [];
  const nonReussis = apprenants?.filter(a => (a as any).resultat_examen === 'non') || [];
  const absents = apprenants?.filter(a => (a as any).resultat_examen === 'absent') || [];

  const repassageCandidates = allApprenants?.filter(a =>
    !repassageList.includes(a.id) &&
    `${a.nom} ${a.prenom}`.toLowerCase().includes(repassageSearch.toLowerCase())
  ) || [];

  const repassageApprenants = allApprenants?.filter(a => repassageList.includes(a.id)) || [];

  const typeLabel: Record<string, string> = {
    'vtc': 'VTC', 'vtc-e': 'VTC E', 'vtc-e-presentiel': 'VTC E Présentiel',
    'taxi': 'TAXI', 'taxi-e': 'TAXI E', 'taxi-e-presentiel': 'TAXI E Présentiel',
    'ta': 'TA', 'ta-e': 'TA E', 'va': 'VA', 'va-e': 'VA E',
    'pa-vtc': 'PA VTC', 'pa-taxi': 'PA TAXI', 'rp-vtc': 'RP VTC', 'rp-taxi': 'RP TAXI',
    'continue-vtc': 'FC VTC', 'continue-taxi': 'FC TAXI',
  };

  const typeColor: Record<string, string> = {
    'vtc': 'bg-blue-100 text-blue-800', 'vtc-e': 'bg-blue-100 text-blue-800',
    'taxi': 'bg-amber-100 text-amber-800', 'taxi-e': 'bg-amber-100 text-amber-800',
    'ta': 'bg-purple-100 text-purple-800', 'ta-e': 'bg-purple-100 text-purple-800',
    'va': 'bg-green-100 text-green-800', 'va-e': 'bg-green-100 text-green-800',
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Source partagée calculée avant Lettre CMA et Candidats à former.
        // Tous les candidats à former : uniquement ceux qui ont réussi l'examen théorique.
        const dejaFormesSet = new Set(dejaFormesPratique || []);
        const inscritsPratiqueSet = new Set(inscritsSessionPratique || []);
        const removedFormationSet = new Set(removedCandidatsFormation);
        const paTypes = ['pa-vtc', 'pa-taxi'];
        const hasEligibleTheoryStatus = (resultat: string | null | undefined) => {
          const value = (resultat || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim()
            .replace(/[^a-z_]/g, '');
          return ['oui', 'admis', 'admise', 'reussi', 'reussie'].includes(value);
        };

        const reussisFormation = apprenants?.filter(a =>
          !(a as any).deleted_at &&
          hasEligibleTheoryStatus((a as any).resultat_examen) &&
          !dejaFormesSet.has(a.id) &&
          !removedFormationSet.has(a.id)
        ) || [];
        const paFormation = (allApprenants || []).filter(a =>
          paTypes.includes((a.type_apprenant || '').toLowerCase()) &&
          a.date_examen_theorique?.includes(selectedExamDate) &&
          !(a as any).deleted_at &&
          hasEligibleTheoryStatus((a as any).resultat_examen) &&
          !reussisFormation.some(r => r.id === a.id) &&
          !dejaFormesSet.has(a.id) &&
          !removedFormationSet.has(a.id)
        );
        // Les candidats déplacés sont retirés de la session actuelle.
        const deplacesFormation = (allApprenants ?? []).filter(a => deplacesNouvelleSession.has(a.id)
          && !reussisFormation.some(r => r.id === a.id) && !paFormation.some(r => r.id === a.id)
          && !dejaFormesSet.has(a.id) && !removedFormationSet.has(a.id) && !(a as any).deleted_at);
        // Candidats ayant échoué l'examen pratique (repassage pratique)
        // Mais s'ils ont déjà été présents en session pratique, on ne les remet pas à former
        const echouesPratiqueFormation = (allApprenants || []).filter(a =>
          (a as any).resultat_examen_pratique === 'non' &&
          hasEligibleTheoryStatus((a as any).resultat_examen) &&
          !reussisFormation.some(r => r.id === a.id) &&
          !paFormation.some(r => r.id === a.id) &&
          !deplacesFormation.some(r => r.id === a.id) &&
          !dejaFormesSet.has(a.id) &&
          !removedFormationSet.has(a.id)
        );
        // Extra candidats ajoutés manuellement
        const extraFormation = (allApprenants || []).filter(a =>
          extraCandidatsFormation.includes(a.id) &&
          !reussisFormation.some(r => r.id === a.id) &&
          !paFormation.some(r => r.id === a.id) &&
          !deplacesFormation.some(r => r.id === a.id) &&
          !echouesPratiqueFormation.some(r => r.id === a.id) &&
          !removedFormationSet.has(a.id)
        );
        // tousAFormer inclut les déplacés et les échoués pratique
        const tousAFormer = [...reussisFormation, ...paFormation, ...deplacesFormation, ...echouesPratiqueFormation, ...extraFormation];

  const fsRepassage = sectionFullscreen('repassage');
  const fsPdf = sectionFullscreen('pdf-resultats');

  return (
    <div className={fullscreen ? "fixed inset-0 z-40 min-w-0 space-y-6 overflow-auto bg-background p-6 animate-fade-in" : "min-w-0 space-y-6 overflow-x-clip animate-fade-in"} style={{ zoom }}>
      <ImportPlanningCmaDialog file={cmaPlanningFile} onClose={() => setCmaPlanningFile(null)} onImported={() => { queryClient.invalidateQueries({ queryKey: ['apprenants'] }); }} />
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold">Examen et Réussite</h1>
          <p className="text-sm text-muted-foreground">Suivi des examens théoriques</p>
        </div>
        <div className="flex w-full min-w-0 flex-col items-stretch gap-3 lg:w-auto lg:flex-row lg:items-center">
          <div className="flex items-center gap-1 self-start rounded-md border bg-muted/50 px-1.5 py-0.5">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={zoomOut} title="Dézoomer">
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>
            <span className="text-xs font-medium text-muted-foreground min-w-[2.5rem] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={zoomIn} title="Zoomer">
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={resetZoom} title="Réinitialiser">
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFullscreen(f => !f)}
            title={fullscreen ? "Quitter le plein écran" : "Plein écran"}
          >
            {fullscreen ? <Minimize2 className="w-4 h-4 mr-2" /> : <Maximize2 className="w-4 h-4 mr-2" />}
            {fullscreen ? "Réduire" : "Plein écran"}
          </Button>
          <Select value={selectedExamDate} onValueChange={handleExamDateChange}>
            <SelectTrigger className="w-full min-w-0 max-w-full lg:w-96">
              <SelectValue placeholder="Date d'examen" />
            </SelectTrigger>
            <SelectContent>
              {datesChoisissables.map(e => (
                <SelectItem key={e.date} value={e.date}>
                  {e.date} — {e.lieu}
                  {limiteCourte(e.date) && <span className="text-destructive font-semibold"> — {limiteCourte(e.date)}</span>}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative w-full min-w-0 lg:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>
      </div>

      {/* Quick navigation tabs */}
      <div className="sticky top-0 z-30 -mx-2 min-w-0 max-w-[calc(100%+1rem)] border-b bg-background/95 px-2 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="flex w-full min-w-0 max-w-full items-center gap-1.5 overflow-x-auto scrollbar-thin">
          {[
            { id: "anchor-recap", label: "Récapitulatif" },
            { id: "anchor-lettre-cma", label: "Lettre CMA" },
            { id: "anchor-candidats", label: "Candidats à former" },
            { id: "anchor-test", label: "TEST" },
            { id: "anchor-planning", label: "Planning pratique" },
            { id: "anchor-decales", label: "Décalés" },
            { id: "anchor-resultats-pratique", label: "Résultats pratique" },
            { id: "anchor-inscrits-theorique", label: "Inscrits théorique" },
            { id: "anchor-repassage", label: "Repassage" },
            { id: "anchor-pdf", label: "Dossier PDF" },
          ].map((t) => (
            <Button
              key={t.id}
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0"
              onClick={() => {
                document.getElementById(t.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      <div id="anchor-inscrits-theorique" className="scroll-mt-24" />
      {/* Main table — déplacé en haut de page */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5" />
              Résultats et inscriptions examen théorique - {showAllExamDates ? 'Toutes les dates' : selectedExamDate}
            </span>
            {!showAllExamDates && <span data-testid="date-limite-inscription-crm" className={trouverExamenTheorique(selectedExamDate)?.dateLimiteLibelle ? "text-destructive font-bold text-base uppercase" : "text-muted-foreground text-sm font-medium"}>
              {trouverExamenTheorique(selectedExamDate)?.dateLimiteLibelle
                ? `🔴 Date limite d'inscription : ${trouverExamenTheorique(selectedExamDate)?.dateLimiteLibelle}`
                : "Date limite d'inscription : non renseignée"}
            </span>}
            <Popover>
              <PopoverTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5 text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter un apprenant
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-3" align="end">
                <p className="text-xs font-medium mb-2">Inscrire un apprenant à l'examen du {selectedExamDate} :</p>
                <Input
                  placeholder="Nom ou prénom..."
                  value={searchInscritTheorique}
                  onChange={(e) => setSearchInscritTheorique(e.target.value)}
                  className="h-8 text-sm mb-2"
                />
                {searchInscritTheorique.trim().length >= 2 && (
                  <ScrollArea className="max-h-48">
                    <div className="space-y-1">
                      {(allApprenants || [])
                        .filter(a => `${a.nom} ${a.prenom}`.toLowerCase().includes(searchInscritTheorique.toLowerCase()))
                        .slice(0, 20)
                        .map(a => {
                          const alreadyListed = (filtered || []).some(r => r.id === a.id);
                          return (
                            <Button
                              key={a.id}
                              variant="ghost"
                              size="sm"
                              disabled={alreadyListed || addingInscritTheorique}
                              className="w-full justify-start text-xs h-auto py-1.5 disabled:opacity-60"
                              onClick={async () => {
                                try {
                                  setAddingInscritTheorique(true);
                                  const { error } = await supabase
                                    .from('apprenants')
                                    .update({ date_examen_theorique: selectedExamDate } as any)
                                    .eq('id', a.id);
                                  if (error) throw error;
                                  toast.success(`${a.nom} ${a.prenom} ajouté à l'examen du ${selectedExamDate}`);
                                  setSearchInscritTheorique("");
                                  queryClient.invalidateQueries({ queryKey: ['apprenants-examen', selectedExamDate] });
                                  queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
                                } catch (err: any) {
                                  toast.error(err.message || "Erreur lors de l'ajout");
                                } finally {
                                  setAddingInscritTheorique(false);
                                }
                              }}
                            >
                              <Plus className="h-3 w-3 mr-1.5 text-green-600" />
                              {a.nom} {a.prenom}
                              <Badge className="ml-auto text-[10px] bg-muted text-muted-foreground">
                                {alreadyListed ? 'déjà inscrit' : (a.type_apprenant || '-')}
                              </Badge>
                            </Button>
                          );
                        })}
                      {(allApprenants || []).filter(a => `${a.nom} ${a.prenom}`.toLowerCase().includes(searchInscritTheorique.toLowerCase())).length === 0 && (
                        <p className="text-xs text-muted-foreground py-2 text-center">Aucun résultat</p>
                      )}
                    </div>
                  </ScrollArea>
                )}
              </PopoverContent>
            </Popover>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Barre de filtres */}
          <div className="flex flex-wrap items-center gap-2 mb-4 p-3 rounded-lg border bg-muted/30">
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Nom ou prénom..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Select value={filterStatut} onValueChange={setFilterStatut}>
              <SelectTrigger className="h-8 w-56 text-xs">
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent className="z-[9999]">
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="none">Sans statut</SelectItem>
                {STATUT_SUIVI_OPTIONS.map(o => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterIdentifiants} onValueChange={setFilterIdentifiants}>
              <SelectTrigger className="h-8 w-64 text-xs">
                <SelectValue placeholder="Mot de passe / identifiants" />
              </SelectTrigger>
              <SelectContent className="z-[9999]">
                <SelectItem value="all">Tous (mot de passe / identifiants)</SelectItem>
                <SelectItem value="avec_mdp">🔑 Avec mot de passe CMA</SelectItem>
                <SelectItem value="sans_mdp">⚠️ Sans mot de passe CMA</SelectItem>
                <SelectItem value="avec_identifiants">🆔 Avec nouveaux identifiants</SelectItem>
                <SelectItem value="sans_identifiants">⚠️ Sans nouveaux identifiants</SelectItem>
              </SelectContent>
            </Select>
            <Select value={showAllExamDates ? 'all' : selectedExamDate} onValueChange={date => {
              if (date === 'all') setShowAllExamDates(true);
              else handleExamDateChange(date);
            }}>
              <SelectTrigger className="h-8 w-52 text-xs" aria-label="Session d’examen">
                <SelectValue placeholder="Session d’examen" />
              </SelectTrigger>
              <SelectContent className="z-[9999]">
                <SelectItem value="all">Toutes les dates</SelectItem>
                {datesChoisissables.map(e => (
                  <SelectItem key={e.date} value={e.date}>{e.date}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterTypeFormation} onValueChange={setFilterTypeFormation}>
              <SelectTrigger className="h-8 w-56 text-xs" aria-label="Type de formation">
                <SelectValue placeholder="Type de formation" />
              </SelectTrigger>
              <SelectContent className="z-[9999]">
                <SelectItem value="all">Tous les types de formation</SelectItem>
                {Array.from(new Set([
                  ...Object.keys(typeLabel).filter(type => !type.startsWith('continue-')),
                  ...(tableApprenants ?? []).flatMap(a => typesFormationExamen(a.type_apprenant)),
                  ...(filterTypeFormation !== 'all' && filterTypeFormation !== 'none' ? [filterTypeFormation] : []),
                ])).map(type => <SelectItem key={type} value={type}>{typeLabel[type] || type}</SelectItem>)}
                <SelectItem value="none">Type non renseigné</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterModalite} onValueChange={setFilterModalite}>
              <SelectTrigger className="h-8 w-56 text-xs" aria-label="Mode de formation">
                <SelectValue placeholder="Mode de formation" />
              </SelectTrigger>
              <SelectContent className="z-[9999]">
                <SelectItem value="all">Tous les modes de formation</SelectItem>
                <SelectItem value="presentielle">🏫 Présentielle</SelectItem>
                <SelectItem value="elearning_synchrone">🖥️ E-learning synchrone</SelectItem>
                <SelectItem value="elearning_asynchrone">🌐 E-learning asynchrone</SelectItem>
                <SelectItem value="none">⚠️ Non renseignée</SelectItem>
              </SelectContent>
            </Select>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" /> Réinitialiser
              </Button>
            )}
            <span className="ml-auto text-xs text-muted-foreground">
              {filtered?.length ?? 0} / {tableApprenants?.length ?? 0} apprenant(s)
            </span>
          </div>
          {filtered && filtered.length > 0 ? (
            <TopScrollContainer>
              <Table className="table-fixed text-[11px] [&_select]:min-w-0">
                <colgroup>
                  <col className="w-[7%]" />
                  <col className="w-[7%]" />
                  <col className="w-[5%]" />
                  <col className="w-[9%]" />
                  <col className="w-[8%]" />
                  <col className="w-[9%]" />
                  <col className="w-[14%]" />
                  <col className="w-[11%]" />
                  <col className="w-[8%]" />
                  <col className="w-[10%]" />
                  <col className="w-[8%]" />
                  <col className="w-[7%]" />
                  <col className="w-[6%]" />
                  <col className="w-[3%]" />
                </colgroup>
                <TableHeader>
                  <TableRow className="[&>th]:h-10 [&>th]:px-1.5 [&>th]:text-[10px] [&>th]:leading-tight">
                    <TableHead>Nom</TableHead>
                    <TableHead>Prénom</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-center">Admissibilité</TableHead>
                    <TableHead>N° dossier</TableHead>
                    <TableHead>Mot de passe</TableHead>
                    <TableHead>Nouveaux identifiants</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Tél.</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Modules terminés / total</TableHead>
                    <TableHead>Date d'inscription</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-center"><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((apprenant) => {
                    const tLabel = typeLabel[apprenant.type_apprenant || ''] || apprenant.type_apprenant || '-';
                    const tColor = typeColor[apprenant.type_apprenant || ''] || 'bg-gray-100 text-gray-800';
                    const resultat = (apprenant as any).resultat_examen || '';

                    return (
                      <TableRow key={apprenant.id} ref={apprenant.id === candidatCible ? candidatResultatRef : undefined} className="[&>td]:px-1.5 [&>td]:py-2">
                        <TableCell className={apprenant.id === candidatCible ? "font-medium ring-2 ring-inset ring-primary bg-primary/10 rounded-md" : "font-medium"} title={apprenant.nom || undefined}>
                          <div className="flex items-center gap-1 min-w-0">
                          {onNavigateToApprenant ? (
                            <button
                              type="button"
                              title="Ouvrir la fiche CRM"
                              onClick={() => onNavigateToApprenant(apprenant.id)}
                              className="block max-w-full truncate text-left text-primary hover:underline"
                            >
                              {apprenant.nom}
                            </button>
                          ) : <span className="truncate">{apprenant.nom}</span>}
                            <button
                              type="button"
                              title="Copier le nom"
                              aria-label="Copier le nom"
                              onClick={async (e) => {
                                e.stopPropagation();
                                try { await navigator.clipboard.writeText(apprenant.nom || ''); toast.success('Nom copié'); }
                                catch { toast.error('Copie impossible'); }
                              }}
                              className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <DossierBienvenueButton
                            apprenant={apprenant}
                            statutSuivi={statutsSession?.[apprenant.id]?.statut ?? (apprenant as any).statut_suivi ?? null}
                          />
                        </TableCell>
                        <TableCell title={apprenant.prenom || undefined}>
                          <div className="flex items-center gap-1 min-w-0">
                          {onNavigateToApprenant ? (
                            <button
                              type="button"
                              title="Ouvrir la fiche CRM"
                              onClick={() => onNavigateToApprenant(apprenant.id)}
                              className="block max-w-full truncate text-left text-primary hover:underline"
                            >
                              {apprenant.prenom}
                            </button>
                          ) : <span className="truncate">{apprenant.prenom}</span>}
                            <button
                              type="button"
                              title="Copier le prénom"
                              aria-label="Copier le prénom"
                              onClick={async (e) => {
                                e.stopPropagation();
                                try { await navigator.clipboard.writeText(apprenant.prenom || ''); toast.success('Prénom copié'); }
                                catch { toast.error('Copie impossible'); }
                              }}
                              className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </TableCell>
                        <TableCell><Badge className={`${tColor} max-w-full truncate px-1.5 text-[10px]`}>{tLabel}</Badge></TableCell>
                        <TableCell className="text-center">
                          <Select
                            value={resultat || "non_renseigne"}
                            onValueChange={(val) =>
                              updateResultat.mutate({
                                id: apprenant.id,
                                resultat: val === "non_renseigne" ? null : val,
                              })
                            }
                          >
                            <SelectTrigger className={`mx-auto h-8 w-full min-w-0 px-2 text-[10px] ${
                              resultat === 'oui' ? 'border-emerald-500 text-emerald-700 bg-emerald-50' :
                              resultat === 'non' || resultat === 'annule' ? 'border-red-500 text-red-700 bg-red-50' :
                              resultat === 'absent' || resultat === 'reporte' ? 'border-orange-500 text-orange-700 bg-orange-50' :
                              resultat === 'deplace' ? 'border-blue-500 text-blue-700 bg-blue-50' : ''
                            }`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="z-[9999] max-h-[320px] overflow-y-auto">
                              <SelectItem value="non_renseigne">-</SelectItem>
                              <SelectItem value="oui">✅ Admis</SelectItem>
                              <SelectItem value="non">❌ Ajourné</SelectItem>
                              <SelectItem value="reporte">📅 Reporté</SelectItem>
                              <SelectItem value="annule">🚫 Annulé</SelectItem>
                              <SelectItem value="absent">🔶 Absent</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <InlineDossierCma
                            apprenantId={apprenant.id}
                            value={apprenant.numero_dossier_cma}
                            onSaved={() => queryClient.invalidateQueries({ queryKey: ['apprenants-examen', selectedExamDate] })}
                          />
                        </TableCell>
                        <TableCell>
                          <InlineMotDePasseCma
                            apprenantId={apprenant.id}
                            value={(apprenant as any).mot_de_passe_cma ?? null}
                            onSaved={() => queryClient.invalidateQueries({ queryKey: ['apprenants-examen', selectedExamDate] })}
                          />
                        </TableCell>
                        <TableCell className="min-w-0">
                          <InlineIdentifiantsT3P
                            apprenantId={apprenant.id}
                            email={nouveauxIdentifiantsT3P[apprenant.id]?.nouvel_email ?? null}
                            motDePasse={nouveauxIdentifiantsT3P[apprenant.id]?.nouveau_mot_de_passe ?? null}
                            onSaved={() => queryClient.invalidateQueries({ queryKey: ['nouveaux-identifiants-t3p-examen'] })}
                          />
                        </TableCell>
                        <TableCell>
                          <InlineStatutSuivi
                            sessionApprenantId={statutsSession?.[apprenant.id]?.sessionApprenantId ?? null}
                            apprenantId={apprenant.id}
                            value={statutsSession?.[apprenant.id]?.statut ?? (apprenant as any).statut_suivi ?? null}
                            onSaved={() => {
                              queryClient.invalidateQueries({ queryKey: ['statuts-session-examen'] });
                              queryClient.invalidateQueries({ queryKey: ['session-apprenants'] });
                              queryClient.invalidateQueries({ queryKey: ['apprenants-examen', selectedExamDate] });
                            }}
                          />

                        </TableCell>
                        <TableCell className={`break-all ${!apprenant.telephone ? "text-destructive font-medium" : ""}`}>
                          {apprenant.telephone || "-"}
                        </TableCell>
                        <TableCell className={`min-w-0 ${!apprenant.email ? "text-destructive font-medium" : ""}`}>
                          <div className="flex items-center gap-1.5">
                            <InlineEmailApprenant
                              apprenantId={apprenant.id}
                              value={apprenant.email ?? null}
                              onSaved={() => queryClient.invalidateQueries({ queryKey: ['apprenants-examen', selectedExamDate] })}
                            />
                            {apprenant.email && (
                              <button
                                type="button"
                                title="Copier l'adresse email"
                                onClick={() => { navigator.clipboard.writeText(apprenant.email!); toast.success("Email copié"); }}
                                className="shrink-0 text-muted-foreground hover:text-primary transition-colors"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          {(() => {
                            const dossierEmail = dossierEmails?.[apprenant.id];
                            if (!dossierEmail || dossierEmail.toLowerCase() === (apprenant.email || '').toLowerCase()) return null;
                            return (
                              <div className="flex items-center gap-1.5">
                                <div className="truncate text-xs text-muted-foreground" title={dossierEmail}>
                                  {dossierEmail} <span className="italic">(dossier)</span>
                                </div>
                                <button
                                  type="button"
                                  title="Copier l'adresse email du dossier"
                                  onClick={() => { navigator.clipboard.writeText(dossierEmail); toast.success("Email dossier copié"); }}
                                  className="shrink-0 text-muted-foreground hover:text-primary transition-colors"
                                >
                                  <Copy className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })()}
                        </TableCell>

                        <TableCell><TauxElearningCell candidat={apprenant} /></TableCell>
                        <TableCell>
                          {(() => {
                            const ins = dateInscriptionAffichee(apprenant as any);
                            if (!ins) return <span className="text-xs text-muted-foreground">-</span>;
                            const tard = inscriptionRecente(ins.date);
                            const fmt = (v: string | null | undefined) => (v ? String(v).slice(0, 10).split("-").reverse().join("/") : null);
                            // Sous la date d'inscription : la date de début de formation du CRM (fiche apprenant).
                            const complement = fmt((apprenant as any).date_debut_formation);
                            return (
                              <span
                                title={`${ins.source === "cpf" ? "Acceptation CPF (import Excel)" : "Inscription CRM"}${tard ? " — inscrit depuis moins de 15 jours ouvrés" : ""}`}
                                className={tard ? "text-xs font-bold text-destructive whitespace-nowrap" : "text-xs whitespace-nowrap"}
                              >
                                {ins.date.split("-").reverse().join("/")}{ins.source === "cpf" ? " (CPF)" : ""}
                                {complement && (
                                  <span className="block text-[10px] font-normal text-muted-foreground whitespace-nowrap">{complement}</span>
                                )}
                              </span>
                            );
                          })()}
                        </TableCell>
                        <TableCell>
                          <Badge className="whitespace-normal break-words bg-primary/10 px-1.5 text-[10px] leading-tight text-primary">{apprenant.date_examen_theorique}</Badge>
                        </TableCell>
                        <TableCell className="text-center whitespace-nowrap">
                          <DecalerExamenButton apprenant={apprenant as any} />
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Retirer de cette liste d'examen"
                                className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Retirer {apprenant.prenom} {apprenant.nom} de cette liste ?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  L'apprenant ne sera plus inscrit à l'examen théorique du {selectedExamDate}.
                                  Sa fiche, ses résultats et sa progression sont conservés.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Annuler</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  onClick={async () => {
                                    try {
                                      const { error } = await supabase
                                        .from('apprenants')
                                        .update({ date_examen_theorique: null } as any)
                                        .eq('id', apprenant.id);
                                      if (error) throw error;
                                      toast.success(`${apprenant.prenom} ${apprenant.nom} retiré(e) de l'examen du ${selectedExamDate}`);
                                      queryClient.invalidateQueries({ queryKey: ['apprenants-examen', selectedExamDate] });
                                      queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
                                    } catch (err: any) {
                                      toast.error(err.message || "Erreur lors du retrait");
                                    }
                                  }}
                                >
                                  Retirer
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TopScrollContainer>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              Aucun apprenant trouvé
            </div>
          )}
          {tableApprenants && tableApprenants.length > 0 && (
            <div className="mt-4 text-sm text-muted-foreground">
              {hasActiveFilters
                ? `${filtered?.length ?? 0} apprenant(s) affiché(s) sur ${tableApprenants.length} inscrit(s)`
                : `Total : ${tableApprenants.length} apprenant(s) inscrit(s)`}
              {(() => {
                const r = candidatsAPayer(
                  tableApprenants as any[],
                  (a: any) => statutsSession?.[a.id]?.statut ?? a.statut_suivi ?? null,
                  (a: any) => a.type_apprenant,
                  (a: any) => a.date_examen_theorique ?? (showAllExamDates ? null : selectedExamDate),
                );
                return (
                  <Popover>
                    <PopoverTrigger asChild>
                      <button type="button" className="ml-3 font-semibold text-destructive underline underline-offset-2 hover:opacity-80">
                        — À payer : {r.nombre} candidat(s) — {r.montant.toLocaleString("fr-FR")} € ▾
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-96 max-h-96 overflow-auto p-3" align="start">
                      <p className="font-semibold mb-2">Candidats à payer ({r.nombre})</p>
                      <p className="text-xs text-muted-foreground mb-2">{FRAIS_EXAMEN_CMA_INFORMATION} Estimation selon la date d’examen ; date inconnue : base 2026 à vérifier. Paiements enregistrés inchangés.</p>
                      {r.liste.length === 0 ? (
                        <p className="text-muted-foreground text-sm">Aucun candidat.</p>
                      ) : (
                        <ul className="space-y-1 text-sm">
                          {r.liste.map((a: any) => (
                            <li key={a.id} className="flex justify-between gap-2 border-b border-border pb-1">
                              <PratiqueApprenantLink apprenant={a} onOuvrir={onNavigateToApprenant} />
                              <span className="text-muted-foreground">{a.type_apprenant} — {tarifExamen(a.type_apprenant, a.date_examen_theorique ?? (showAllExamDates ? null : selectedExamDate))} €</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </PopoverContent>
                  </Popover>
                );
              })()}
              {(() => {
                const sansValidation = (tableApprenants as any[]).filter((a: any) => {
                  const s = String(statutsSession?.[a.id]?.statut ?? a.statut_suivi ?? "").toLowerCase();
                  return !s.includes("inscription valid");
                });
                if (sansValidation.length === 0) return null;
                return (
                  <div className="mt-3">
                    <p className="font-semibold text-destructive mb-1">
                      Sans « Inscription validée » ({sansValidation.length}) :
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {sansValidation.map((a: any) => (
                        <span key={a.id} className="flex items-center gap-1">
                          <PratiqueApprenantLink apprenant={a} onOuvrir={onNavigateToApprenant} />
                          <span className="text-xs">({statutsSession?.[a.id]?.statut ?? a.statut_suivi ?? "aucun statut"})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        <Card className="border-l-4 border-l-emerald-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Examen réussi
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{reussis.length}</div>
            {reussis.length > 0 && (
              <div className="mt-2 space-y-1 max-h-64 overflow-y-auto pr-1">
                {reussis.map(a => (
                  <div key={a.id} className="text-xs text-muted-foreground flex justify-between items-center gap-2">
                    <span className="flex items-center gap-1 min-w-0">
                      {onNavigateToApprenant ? (
                        <button
                          type="button"
                          onClick={() => onNavigateToApprenant(a.id)}
                          className="underline-offset-2 hover:underline text-left truncate"
                          title="Ouvrir la fiche CRM de l'apprenant"
                        >
                          {a.nom} {a.prenom}
                        </button>
                      ) : (
                        <span className="truncate">{a.nom} {a.prenom}</span>
                      )}
                      <EdofValideBadge apprenantId={a.id} />
                    </span>
                    <Badge variant="outline" className="text-[10px] px-1">{a.date_examen_theorique}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-red-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <XCircle className="h-4 w-4 text-red-500" />
              Non réussi
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{nonReussis.length}</div>
            {nonReussis.length > 0 && (
              <div className="mt-2 space-y-1 max-h-64 overflow-y-auto pr-1">
                {nonReussis.map(a => (
                  <div key={a.id} className="text-xs text-muted-foreground flex justify-between items-start gap-2">
                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="flex items-center gap-1 min-w-0">
                        {onNavigateToApprenant ? (
                          <button
                            type="button"
                            onClick={() => onNavigateToApprenant(a.id)}
                            className="underline-offset-2 hover:underline text-left truncate"
                            title="Ouvrir la fiche CRM de l'apprenant"
                          >
                            {a.nom} {a.prenom}
                          </button>
                        ) : (
                          <span className="truncate">{a.nom} {a.prenom}</span>
                        )}
                        <EdofValideBadge apprenantId={a.id} />
                      </span>
                      <div className="flex flex-wrap gap-1 [&_*]:text-[10px]">
                        <ChoixPratiqueBadges apprenantId={a.id} />
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] px-1 shrink-0">{a.date_examen_theorique}</Badge>
                  </div>
                ))}
              </div>
            )}
            {nonReussis.length > 0 && (
              <>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button size="sm" variant="outline" disabled={sendingRepassage || sentRepassage} className={`mt-2 w-full gap-1.5 text-xs ${sentRepassage ? 'text-green-700 border-green-300' : ''}`}>
                    {sentRepassage ? <CheckCircle2 className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
                    {sendingRepassage ? 'Envoi...' : sentRepassage ? 'Envoyé ✓' : `Email repassage (filière inconnue) (${nonReussis.filter(a => a.email && filiereDepuisDossier(a.type_apprenant) === null).length})`}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Envoyer l'email de repassage théorique ?</AlertDialogTitle>
                    <AlertDialogDescription>
                      L'email "Repassage examen théorique" sera envoyé à {nonReussis.filter(a => a.email && filiereDepuisDossier(a.type_apprenant) === null).length} apprenant(s) en échec sans filière identifiable (VTC/TAXI reçoivent le mail avec choix pratique). Il contient le lien vers exament3p.fr et l'obligation de choisir le département 69.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                    <AlertDialogAction onClick={handleSendRepassageEmails}>Confirmer l'envoi</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <EnvoiEchecChoixPratiqueDialog candidats={nonReussis as any} />
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-orange-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <UserX className="h-4 w-4 text-orange-500" />
              Absent / Pas de n° dossier
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{absents.length}</div>
            {absents.length > 0 && (
              <div className="mt-2 space-y-1 max-h-64 overflow-y-auto pr-1">
                {absents.map(a => (
                  <div key={a.id} className="text-xs text-muted-foreground flex justify-between items-center gap-2">
                    <span className="flex items-center gap-1 min-w-0">
                      {onNavigateToApprenant ? (
                        <button
                          type="button"
                          onClick={() => onNavigateToApprenant(a.id)}
                          className="underline-offset-2 hover:underline text-left truncate"
                          title="Ouvrir la fiche CRM de l'apprenant"
                        >
                          {a.nom} {a.prenom}
                        </button>
                      ) : (
                        <span className="truncate">{a.nom} {a.prenom}</span>
                      )}
                      <EdofValideBadge apprenantId={a.id} />
                    </span>
                    {!a.numero_dossier_cma && <Badge variant="destructive" className="text-[10px] px-1">Pas de CMA</Badge>}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div id="anchor-recap" className="scroll-mt-24" />
      {/* Récapitulatif par catégorie */}
      {(() => {
        const inscrits = apprenants || [];
        const getCategorie = (type: string | null) => {
          if (!type) return 'Autre';
          const t = type.toLowerCase();
          if (['taxi', 'taxi-e', 'taxi-e-presentiel', 'ta', 'ta-e'].includes(t)) return 'TAXI';
          if (['vtc', 'vtc-e', 'vtc-e-presentiel', 'va-e'].includes(t)) return 'VTC';
          return 'Autre';
        };
        const taxis = inscrits.filter(a => getCategorie(a.type_apprenant) === 'TAXI');
        const vtcs = inscrits.filter(a => getCategorie(a.type_apprenant) === 'VTC');
        const autres = inscrits.filter(a => getCategorie(a.type_apprenant) === 'Autre');

        const renderGroup = (title: string, list: typeof inscrits, color: string, badgeClass: string) => (
          list.length > 0 && (
            <Card key={title} className={`border-l-4 ${color}`}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    {title}
                  </span>
                  <Badge className={badgeClass}>{list.length} apprenant(s)</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nom</TableHead>
                        <TableHead>Prénom</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Date d'examen</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {list.map(a => (
                        <TableRow key={a.id}>
                          <TableCell className="font-medium">
                            {onNavigateToApprenant ? (
                              <button
                                type="button"
                                title="Ouvrir la fiche CRM"
                                onClick={() => onNavigateToApprenant(a.id)}
                                className="text-primary hover:underline text-left"
                              >
                                {a.nom}
                              </button>
                            ) : a.nom}
                          </TableCell>
                          <TableCell>
                            {onNavigateToApprenant ? (
                              <button
                                type="button"
                                title="Ouvrir la fiche CRM"
                                onClick={() => onNavigateToApprenant(a.id)}
                                className="text-primary hover:underline text-left"
                              >
                                {a.prenom}
                              </button>
                            ) : a.prenom}
                          </TableCell>
                          <TableCell>
                            <Badge className={typeColor[a.type_apprenant || ''] || 'bg-gray-100 text-gray-800'}>
                              {typeLabel[a.type_apprenant || ''] || a.type_apprenant || '-'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{a.date_examen_theorique || '-'}</Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )
        );

        return (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Users className="h-5 w-5" />
              Récapitulatif des inscrits par catégorie — Total : {inscrits.length}
            </h2>
            {renderGroup('TAXI (Taxi, Taxi E, TA, TA E)', taxis, 'border-l-amber-500', 'bg-amber-100 text-amber-800')}
            {renderGroup('VTC (VTC, VTC E, VA E)', vtcs, 'border-l-blue-500', 'bg-blue-100 text-blue-800')}
            {renderGroup('Autre', autres, 'border-l-gray-400', 'bg-gray-100 text-gray-800')}
          </div>
        );
      })()}

      {/* Check if all results are filled */}
      {(() => {
        const totalInscrits = apprenants?.length || 0;
        const sansResultat = apprenants?.filter(a => !(a as any).resultat_examen) || [];
        const resultatsComplets = totalInscrits > 0 && sansResultat.length === 0;

        if (!resultatsComplets) {
          return (
            <Card className="border-l-4 border-l-orange-500 bg-orange-50">
              <CardContent className="pt-6">
                <div className="flex items-center gap-3">
                  <XCircle className="h-6 w-6 text-orange-600 flex-shrink-0" />
                  <div>
                    <p className="font-semibold text-orange-800">Résultats d'examen incomplets</p>
                    <p className="text-sm text-orange-700 mt-1">
                      {sansResultat.length} apprenant(s) sur {totalInscrits} n'ont pas encore de résultat renseigné.
                      Le planning de formation pratique et la lettre CMA ne seront disponibles qu'une fois tous les résultats saisis.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {sansResultat.slice(0, 10).map(a => (
                        <Badge key={a.id} variant="outline" className="text-orange-700 border-orange-300 text-xs">
                          {a.nom} {a.prenom}
                        </Badge>
                      ))}
                      {sansResultat.length > 10 && (
                        <Badge variant="outline" className="text-orange-700 border-orange-300 text-xs">
                          +{sansResultat.length - 10} autres
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        }

        return null;
      })()}

      <div id="anchor-lettre-cma" className="scroll-mt-24" />
      {/* Lettre CMA - Réussite examen */}
      {(() => {
        const totalInscrits = apprenants?.length || 0;
        const tousSansResultat = apprenants?.filter(a => !(a as any).resultat_examen) || [];
        const sansResultat = tousSansResultat.filter(a => !lettreExclusIds.includes(a.id));
        const exclusDeLettre = tousSansResultat.filter(a => lettreExclusIds.includes(a.id));
        const resultatsIncomplets = cmaLettreSources.isPending || !!cmaLettreSources.error;

        const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        // Find the default practical date for the current theoretical exam
        const currentTheorique = datesExamenTheorique.find(e => e.date === selectedExamDate);
        const defaultPratique = currentTheorique ? datesExamenPratique[currentTheorique.pratiqueIndex] : null;
        
        const parsePeriodRangeCMA = (period: string): { start: Date; end: Date } | null => {
          const norm = period.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
          const moisMap: Record<string, number> = { janvier: 0, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5, juillet: 6, aout: 7, septembre: 8, octobre: 9, novembre: 10, decembre: 11 };
          const match2 = norm.match(/du\s+(\d+)(?:er)?\s+(\w+)\s+au\s+(\d+)(?:er)?\s+(\w+)\s+(\d{4})/);
          if (match2) {
            const [, d1, m1, d2, m2, y] = match2;
            return { start: new Date(+y, moisMap[m1] ?? 0, +d1), end: new Date(+y, moisMap[m2] ?? 0, +d2) };
          }
          const match1 = norm.match(/du\s+(\d+)(?:er)?\s+au\s+(\d+)(?:er)?\s+(\w+)\s+(\d{4})/);
          if (match1) {
            const [, d1, d2, m, y] = match1;
            return { start: new Date(+y, moisMap[m] ?? 0, +d1), end: new Date(+y, moisMap[m] ?? 0, +d2) };
          }
          return null;
        };
        const isISODateCMA = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
        const periodRangeCMA = parsePeriodRangeCMA(selectedDatePratique);

        const matchPratique = (datePratique: string | null) => {
          if (!datePratique) {
            return defaultPratique ? normalize(defaultPratique) === normalize(selectedDatePratique) : false;
          }
          if (normalize(datePratique) === normalize(selectedDatePratique)) return true;
          if (isISODateCMA(datePratique) && periodRangeCMA) {
            const d = new Date(datePratique);
            return d >= periodRangeCMA.start && d <= periodRangeCMA.end;
          }
          return false;
        };

        // Candidats réussis de l'examen théorique (sans filtre sur la date pratique)
        const reussisTheorique = apprenants?.filter(a => 
          (a as any).resultat_examen === 'oui'
        ) || [];
        // PA et RP : inclus si leur date d'examen théorique correspond à la date sélectionnée
        const paRpTypes = ['pa-vtc', 'pa-taxi', 'rp-vtc', 'rp-taxi'];
        const paRpApprenants = (allApprenants || []).filter(a => 
          paRpTypes.includes((a.type_apprenant || '').toLowerCase()) && 
          a.date_examen_theorique?.includes(selectedExamDate) &&
          !reussisTheorique.some(r => r.id === a.id)
        );
        // Candidats déplacés à la prochaine session (depuis sessions pratiques précédentes)
        const deplacesApprenantsCMA = (allApprenants || []).filter(a =>
          (deplacesSessionPratique || []).includes(a.id) &&
          !reussisTheorique.some(r => r.id === a.id) &&
          !paRpApprenants.some(r => r.id === a.id)
        );
        // Candidats ayant échoué l'examen pratique à la session précédente
        const echouesPratiqueCMA = (allApprenants || []).filter(a =>
          (a as any).resultat_examen_pratique === 'non' &&
          !(a as any).deleted_at &&
          !reussisTheorique.some(r => r.id === a.id) &&
          !paRpApprenants.some(r => r.id === a.id) &&
          !deplacesApprenantsCMA.some(r => r.id === a.id)
        );
        // Extra candidats ajoutés manuellement
        const extraCMA = (allApprenants || []).filter(a =>
          extraCandidatsCMA.includes(a.id) &&
          !reussisTheorique.some(r => r.id === a.id) &&
          !paRpApprenants.some(r => r.id === a.id) &&
          !deplacesApprenantsCMA.some(r => r.id === a.id) &&
          !echouesPratiqueCMA.some(r => r.id === a.id)
        );
        const cmaSelection = selectionLettreCma(cmaLettreSources.data?.candidats ?? [], cmaLettreSources.data?.preuves ?? [], cmaLettreSources.data?.confirmations ?? [], selectedExamDate, selectedDatePratique, '69', removedCandidatsCMA);
        const representedIds = new Set(cmaSelection.aRepresenter.map(a=>a.id));
        const selectedIds = new Set([...cmaSelection.confirmes,...cmaSelection.aRepresenter].map(a=>a.id));
        const reussisLettreBase = [...cmaSelection.confirmes, ...cmaSelection.aRepresenter];
        const cmaSearchResults = mergeApprenantSearchResults(allApprenants, cmaDirectSearchResults, searchCMA);
        const candidatsAffichesCMA = listeCmaAffichee(cmaLettreSources.data?.candidats ?? allApprenants ?? [], cmaSelection, extraCandidatsCMA, removedCandidatsCMA);
        const candidatsSansPreuveCMA = candidatsAffichesCMA.filter(({ candidat }) => !selectedIds.has(candidat.id));


        const getCategorieCMA = categorieCma;
        const aFormerIds = new Set(tousAFormer.map(a => a.id));
        const aFormerHorsListeCMA = tousAFormer.filter(a => !candidatsAffichesCMA.some(r => r.candidat.id === a.id));
        const candidatsPourDeplacementCMA = [...new Map([
          ...candidatsAffichesCMA.map(({ candidat }) => candidat),
          ...aFormerHorsListeCMA,
        ].map(candidat => [candidat.id, candidat] as const)).values()];
        const candidatsSelectionnesDeplacement = candidatsPourDeplacementCMA.filter(candidat => cmaDeplacementSelection.has(candidat.id));
        const reussisLettreSelection = candidatsLettreAvecFormation(reussisLettreBase, tousAFormer);
        // La lettre suit la liste affichée : les ajouts manuels y figurent aussi (sans doublon).
        const reussisLettre = [...reussisLettreSelection, ...candidatsAffichesCMA.map(r => r.candidat).filter(c => !reussisLettreSelection.some(x => x.id === c.id))] as typeof reussisLettreSelection;
        const filieresInconnues = reussisLettre.filter(a => !getCategorieCMA(a.type_apprenant));
        const taxiReussis = reussisLettre.filter(a => getCategorieCMA(a.type_apprenant) === 'TAXI');
        const vtcReussis = reussisLettre.filter(a => getCategorieCMA(a.type_apprenant) === 'VTC');
        const maxRows = Math.max(taxiReussis.length, vtcReussis.length);

        const generateLettreHTML = (notes = candidateNotes.query.data, other = candidateNotes.otherQuery.data) => {
          if (filieresInconnues.length) throw new Error('Filière de certains candidats à former à vérifier avant génération.');
          const nameHTML = (a: { id: string; nom: string; prenom: string }) => pratiqueCandidateNameHTML(`${a.nom} ${a.prenom}`, candidateNotes.noteFor(a.id, notes, other)) + `<br/><small>${representedIds.has(a.id) ? 'Ajourné à représenter — inscription à confirmer' : 'Confirmé pour cette session'}</small>`;
          const rowHTML = (a: { id: string; nom: string; prenom: string }) => aFormerIds.has(a.id)
            ? `<tr><td style="padding:4px 8px;border:1px solid #ccc;color:#dc2626;font-weight:bold;">${pratiqueCandidateNameHTML(`${a.nom} ${a.prenom}`, candidateNotes.noteFor(a.id, notes, other))}<br/><small>À former — épreuve pratique${selectedIds.has(a.id) ? (representedIds.has(a.id) ? ' · Ajourné à représenter' : ' · Confirmé pour cette session') : ''}</small></td></tr>`
            : `<tr><td style="padding:4px 8px;border:1px solid #ccc;">${nameHTML(a)}</td></tr>`;
          const taxiRows = taxiReussis.map(rowHTML).join('');
          const vtcRows = vtcReussis.map(rowHTML).join('');
          const padTaxi = taxiReussis.length < maxRows ? Array(maxRows - taxiReussis.length).fill('<tr><td style="padding:4px 8px;border:1px solid #ccc;">&nbsp;</td></tr>').join('') : '';
          const padVtc = vtcReussis.length < maxRows ? Array(maxRows - vtcReussis.length).fill('<tr><td style="padding:4px 8px;border:1px solid #ccc;">&nbsp;</td></tr>').join('') : '';

          const dateDebutText = dateDebutPratique 
            ? formatDateFR(dateDebutPratique, { day: 'numeric', month: 'long', year: 'numeric' })
            : '';

          return `
            <div style="font-family:Arial,sans-serif;padding:40px;max-width:800px;margin:0 auto;font-size:13px;line-height:1.6;">
              <div style="text-align:right;margin-bottom:30px;">
                <p><strong>FTRANSPORT</strong><br/>
                Centre de formation<br/>
                Lyon</p>
                <p>Le ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
              </div>

              <div style="margin-bottom:20px;">
                <p><strong>A l'attention de :</strong><br/>
                Mme Audrey CREVIER<br/>
                Chambre des Metiers et de l'Artisanat<br/>
                Auvergne-Rhone-Alpes<br/>
                <a href="mailto:audrey.crevier@cma-auvergnerhonealpes.fr">audrey.crevier@cma-auvergnerhonealpes.fr</a></p>
              </div>

              <p><strong>Objet :</strong> Candidats confirmés et demandes de représentation aux épreuves pratiques — Examen du ${selectedExamDate}</p>
              <p><strong>Dates de passage pratique :</strong> ${selectedDatePratique}</p>
              ${dateDebutText ? `<p><strong>Début souhaité des passages :</strong> à partir du ${dateDebutText}</p>` : ''}

              <p>Madame,</p>
              <p>Veuillez trouver les candidats confirmés pour cette session et, distinctement identifiés, les candidats ajournés de la période précédente à représenter. Ces demandes de représentation ne constituent pas une inscription officiellement validée.</p>

              <div style="display:flex;gap:20px;margin:20px 0;">
                <div style="flex:1;">
                  <table style="width:100%;border-collapse:collapse;">
                    <thead>
                      <tr><th style="padding:6px 8px;border:1px solid #ccc;background:#fef3c7;text-align:left;">TAXI (${taxiReussis.length})</th></tr>
                    </thead>
                    <tbody>${taxiRows}${padTaxi}</tbody>
                    <tfoot>
                      <tr><td style="padding:6px 8px;border:1px solid #ccc;background:#fef9e7;font-weight:bold;">Total : ${taxiReussis.length}</td></tr>
                    </tfoot>
                  </table>
                </div>
                <div style="flex:1;">
                  <table style="width:100%;border-collapse:collapse;">
                    <thead>
                      <tr><th style="padding:6px 8px;border:1px solid #ccc;background:#dbeafe;text-align:left;">VTC (${vtcReussis.length})</th></tr>
                    </thead>
                    <tbody>${vtcRows}${padVtc}</tbody>
                    <tfoot>
                      <tr><td style="padding:6px 8px;border:1px solid #ccc;background:#eff6ff;font-weight:bold;">Total : ${vtcReussis.length}</td></tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <p><strong>Total general : ${reussisLettre.length} candidat(s)</strong> — ${taxiReussis.length} TAXI, ${vtcReussis.length} VTC</p>

              <p><strong>Important :</strong> Nous disposons d'un seul vehicule disponible pour les epreuves pratiques.</p>

              ${pratiqueNoteHTML(noteLettreCMA)}

              <p>Je reste a votre disposition pour toute information complementaire.</p>
              <p style="margin-top:30px;">Cordialement,<br/><br/><strong>FTRANSPORT</strong></p>
            </div>
          `;
        };

        const handlePrintLettre = async () => {
          const fresh = await cmaLettreSources.refetch();
          if (fresh.error || !fresh.data) { toast.error('Preuves CMA indisponibles'); return; }
          const freshSelection=selectionLettreCma(fresh.data.candidats,fresh.data.preuves,fresh.data.confirmations,selectedExamDate,selectedDatePratique,'69',removedCandidatsCMA);
          if (freshSelection.erreur || freshSelection.aVerifier.length || JSON.stringify([...freshSelection.confirmes,...freshSelection.aRepresenter])!==JSON.stringify([...cmaSelection.confirmes,...cmaSelection.aRepresenter])) { toast.error('La sélection doit être vérifiée ; consultez la liste actualisée avant de générer.'); return; }
          const printWindow = window.open('', '_blank');
          if (!printWindow) return;
          printWindow.document.write(`
            <html>
            <head><title>Lettre CMA - Résultats examen</title></head>
            <body>${generateLettreHTML()}</body>
            </html>
          `);
          printWindow.document.close();
          printWindow.print();
        };

        const handleSendCMAEmail = async (forcer = false) => {
          if (reussisLettre.length === 0) return;
          setSendingCMAEmail(true);
          try {
            const fresh = await cmaLettreSources.refetch();
            if (fresh.error || !fresh.data) throw new Error('Preuves CMA indisponibles');
            const freshSelection=selectionLettreCma(fresh.data.candidats,fresh.data.preuves,fresh.data.confirmations,selectedExamDate,selectedDatePratique,'69',removedCandidatsCMA);
            if (!forcer && (freshSelection.erreur || freshSelection.aVerifier.length) || JSON.stringify([...freshSelection.confirmes,...freshSelection.aRepresenter])!==JSON.stringify([...cmaSelection.confirmes,...cmaSelection.aRepresenter])) throw new Error('Sélection CMA modifiée ou à vérifier');
            if (reussisLettre.some(a => candidateNotes.draft(a.id) || candidateNotes.isSaving(a.id))) throw new Error("Enregistrez les notes avant l’envoi CMA.");
            const refreshed = await candidateNotes.query.refetch();
            if (refreshed.error) throw refreshed.error;
            const other = await candidateNotes.otherQuery.refetch();
            if (other.error) throw other.error;
            const htmlBody = generateLettreHTML(refreshed.data, other.data);
            const dateDebutText = dateDebutPratique 
              ? ` - Début souhaité : ${formatDateFR(dateDebutPratique, { day: 'numeric', month: 'long', year: 'numeric' })}`
              : '';
            const { data, error } = await supabase.functions.invoke('sync-outlook-emails', {
              body: {
                action: 'send',
                userEmail: 'contact@ftransport.fr',
                to: 'audrey.crevier@cma-auvergnerhonealpes.fr',
                subject: `Liste candidats inscrits épreuves pratiques - Examen du ${selectedExamDate}${dateDebutText}`,
                body: htmlBody,
                requestReadReceipt: true,
              },
            });
            if (error) {
              // Log alert in DB from frontend as fallback
              await supabase.from('alertes_systeme').insert({
                type: 'email_error',
                titre: 'Échec envoi Lettre CMA',
                message: `Erreur lors de l'envoi à audrey.crevier@cma-auvergnerhonealpes.fr : ${error.message || 'Erreur inconnue'}`,
                details: `Examen: ${selectedExamDate}\nCandidats: ${reussisLettre.length}`,
              });
              throw error;
            }
            if (data?.success) {
              // Copie archivée côté serveur (contenu exact + lien unique au suivi) : pas de seconde copie ici.
              toast.success('Email envoyé à la CMA avec accusé de réception demandé !');
            } else {
              await supabase.from('alertes_systeme').insert({
                type: 'email_error',
                titre: 'Échec envoi Lettre CMA',
                message: `L'envoi à audrey.crevier@cma-auvergnerhonealpes.fr a échoué.`,
                details: `Examen: ${selectedExamDate}\nCandidats: ${reussisLettre.length}`,
              });
              throw new Error('Échec de l\'envoi');
            }
          } catch (err) {
            console.error('Erreur envoi CMA:', err);
            toast.error('Erreur lors de l\'envoi — alerte ajoutée au tableau de bord');
          } finally {
            setSendingCMAEmail(false);
          }
        };

        const fsLettre = sectionFullscreen('lettre');

        return (
          <Card className={fsLettre.className("border-l-4 border-l-teal-500")}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Mail className="h-5 w-5 text-teal-600" />
                  Lettre CMA — Confirmés / à représenter
                </span>
                <div className="flex items-center gap-2">
                  {fsLettre.button}
                  <Button onClick={handlePrintLettre} disabled={reussisLettre.length === 0 || resultatsIncomplets || !!cmaSelection.erreur || cmaSelection.aVerifier.length > 0 || candidatsSansPreuveCMA.length > 0 || filieresInconnues.length > 0} variant="outline" className="gap-2">
                    <FileText className="h-4 w-4" />
                    Imprimer ({reussisLettre.length})
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button 
                        disabled={reussisLettre.length === 0 || sendingCMAEmail || resultatsIncomplets || !!cmaSelection.erreur || cmaSelection.aVerifier.length > 0 || candidatsSansPreuveCMA.length > 0 || filieresInconnues.length > 0}
                        className="gap-2"
                      >
                        <Mail className="h-4 w-4" />
                        {sendingCMAEmail ? 'Envoi...' : `Envoyer par email (${reussisLettre.length})`}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="max-w-3xl max-h-[95dvh] overflow-y-auto">
                      <AlertDialogHeader>
                        <AlertDialogTitle>Confirmer l'envoi à la CMA</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                          <div className="space-y-3 text-sm">
                            <p><strong>Destinataire :</strong> audrey.crevier@cma-auvergnerhonealpes.fr</p>
                            <p><strong>Objet :</strong> Candidats confirmés / à représenter — Examen du {selectedExamDate}</p>
                            <p><strong>Dates pratique :</strong> {selectedDatePratique}</p>
                            {dateDebutPratique && (
                              <p><strong>Début souhaité des passages :</strong> à partir du {formatDateFR(dateDebutPratique, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                            )}
                            <div className="flex gap-4">
                              <p><strong>TAXI :</strong> {taxiReussis.length} candidat(s)</p>
                              <p><strong>VTC :</strong> {vtcReussis.length} candidat(s)</p>
                            </div>
                            <p><strong>Total :</strong> {reussisLettre.length} candidat(s)</p>
                            <p className="text-xs text-muted-foreground mt-2">
                              ✓ Un accusé de réception sera demandé
                            </p>
                            <div className="rounded border bg-background"><p className="px-2 py-1 text-xs font-semibold text-foreground">Aperçu du mail envoyé</p>{(() => { try { return <iframe title="Aperçu du mail CMA" className="h-[50dvh] w-full border-t bg-white" sandbox="" srcDoc={generateLettreHTML()} />; } catch (e) { return <p className="px-2 pb-2 text-destructive">{(e as Error).message}</p>; } })()}</div>
                          </div>
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleSendCMAEmail(false)}>
                          Confirmer l'envoi
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  {reussisLettre.length > 0 && !sendingCMAEmail && (resultatsIncomplets || !!cmaSelection.erreur || cmaSelection.aVerifier.length > 0 || candidatsSansPreuveCMA.length > 0 || filieresInconnues.length > 0) && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="destructive" className="gap-2"><Mail className="h-4 w-4" />Envoyer quand même ({reussisLettre.length})</Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="max-w-3xl max-h-[95dvh] overflow-y-auto">
                        <AlertDialogHeader>
                          <AlertDialogTitle>Envoyer sans le contrôle ?</AlertDialogTitle>
                          <AlertDialogDescription asChild>
                            <div className="space-y-2 text-sm">
                              <p className="font-semibold text-destructive">Les vérifications (territoire, passage pratique, résultats manquants) ne sont pas terminées. La lettre partira telle qu'affichée, avec {reussisLettre.length} candidat(s).</p>
                              <p><strong>Destinataire :</strong> audrey.crevier@cma-auvergnerhonealpes.fr</p>
                              <p>Vérifiez la liste avant de confirmer : cet envoi ne peut pas être annulé.</p><div className="rounded border bg-background"><p className="px-2 py-1 text-xs font-semibold text-foreground">Aperçu du mail envoyé</p>{(() => { try { return <iframe title="Aperçu du mail CMA" className="h-[50dvh] w-full border-t bg-white" sandbox="" srcDoc={generateLettreHTML()} />; } catch (e) { return <p className="px-2 pb-2 text-destructive">{(e as Error).message}</p>; } })()}</div>
                            </div>
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuler</AlertDialogCancel>
                          <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => handleSendCMAEmail(true)}>Envoyer quand même</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </CardTitle>
              {resultatsIncomplets && sansResultat.length > 0 && (
                <div className="mt-3 p-4 bg-red-100 border-2 border-red-500 rounded-lg">
                  <p className="text-red-700 font-bold text-lg flex items-center gap-2">
                    <XCircle className="h-6 w-6" />
                    ⚠️ RÉSULTATS D'EXAMEN MANQUANTS — Impossible d'envoyer la lettre
                  </p>
                  <p className="text-red-600 text-sm mt-1">
                    {sansResultat.length} candidat(s) inscrit(s) à l'examen du {selectedExamDate} n'ont pas encore de résultat renseigné :
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sansResultat.map(a => (
                      <Badge key={a.id} className="bg-red-200 text-red-800 border-red-400 text-sm font-semibold px-3 py-1 flex items-center gap-2">
                        {a.nom} {a.prenom} — ☎️ {a.telephone || 'pas de tél'}
                        <button
                          type="button"
                          title="Retirer ce candidat de la lettre (réversible, aucune donnée supprimée)"
                          className="ml-1 rounded bg-red-700 text-white text-[10px] px-1.5 py-0.5 hover:bg-red-800"
                          onClick={() => setLettreExclusIds(prev => prev.includes(a.id) ? prev : [...prev, a.id])}
                        >
                          Retirer de la lettre
                        </button>
                      </Badge>
                    ))}
                  </div>
                  <p className="text-red-600 text-xs mt-2 italic">
                    Saisissez le résultat (Oui / Non / Absent) de chaque candidat dans le tableau ci-dessus avant d'envoyer la lettre, ou retirez-le de la lettre.
                  </p>
                </div>
              )}
              {exclusDeLettre.length > 0 && (
                <div className="mt-3 p-3 bg-muted/50 border border-muted rounded-lg">
                  <p className="text-sm font-medium text-muted-foreground">
                    {exclusDeLettre.length} candidat(s) retiré(s) de la lettre (conservés dans l'examen, rien n'est supprimé) :
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {exclusDeLettre.map(a => (
                      <Badge key={a.id} variant="outline" className="text-sm px-3 py-1 flex items-center gap-2 text-muted-foreground">
                        {a.nom} {a.prenom}
                        <button
                          type="button"
                          title="Remettre ce candidat dans la lettre"
                          className="ml-1 rounded bg-foreground text-background text-[10px] px-1.5 py-0.5 hover:opacity-80"
                          onClick={() => setLettreExclusIds(prev => prev.filter(id => id !== a.id))}
                        >
                          Rétablir
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardHeader>
            <CardContent>
              {(cmaSelection.erreur || cmaLettreSources.error || cmaSelection.aVerifier.length > 0) && (
                <div className="mb-4 border border-destructive p-3 text-sm" role="alert">
                  <p className="text-destructive">{cmaSelection.erreur || (cmaLettreSources.error ? 'Lecture des preuves CMA indisponible' : 'Territoire ou passage pratique à vérifier — génération suspendue')}</p>
                  {cmaSelection.aVerifier.length > 0 && (
                    <Dialog>
                      <Button asChild variant="link" className="h-auto max-w-full justify-start whitespace-normal px-0 py-1 text-left">
                        <DialogTrigger>
                          Voir les personnes à vérifier ({cmaSelection.aVerifier.length})
                        </DialogTrigger>
                      </Button>
                      <DialogContent className="flex max-h-[85dvh] max-w-2xl flex-col overflow-hidden">
                        <DialogHeader>
                          <DialogTitle>Personnes à vérifier ({cmaSelection.aVerifier.length})</DialogTitle>
                        </DialogHeader>
                        <div className="min-h-0 overflow-y-auto divide-y">
                          {cmaSelection.aVerifier.map(({ candidat, raison }) => (
                            <div key={candidat.id} className="space-y-1 py-3 pr-2">
                              <p className={`break-words font-medium ${reussisLettre.some(x => x.id === candidat.id) ? 'text-destructive font-bold' : ''}`}>{candidat.nom} {candidat.prenom}</p>
                              <p className="break-words text-sm text-muted-foreground">{raison}</p>
                              {reussisLettre.some(x => x.id === candidat.id) && <p className="text-sm font-semibold text-destructive">Inscrit quand même sur la liste de la lettre</p>}
                            </div>
                          ))}
                        </div>
                        <DialogFooter>
                          <DialogClose asChild><Button variant="outline">Fermer</Button></DialogClose>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  )}
                </div>
              )}
              <div className="flex items-center gap-4 mb-4 flex-wrap">
                <p className="text-sm text-muted-foreground">Dates de passage pratique :</p>
                <Select value={selectedDatePratique} onValueChange={setSelectedDatePratique}>
                  <SelectTrigger className="w-72 h-8 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {datesExamenPratique.map(d => (
                      <SelectItem key={d} value={d}>{d}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-sm text-muted-foreground">À partir du :</p>
                <Input 
                  type="date" 
                  value={dateDebutPratique} 
                  onChange={(e) => setDateDebutPratique(e.target.value)}
                  className="w-48 h-8 text-sm"
                  placeholder="Date de début souhaitée"
                />
              </div>
              {/* Ajouter un candidat manuellement ou déplacer une sélection */}
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button size="sm" variant="outline" className="gap-1.5 text-xs">
                      <Plus className="h-3.5 w-3.5" />
                      Ajouter un candidat
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-3" align="start">
                    <p className="text-xs font-medium mb-2">Rechercher un apprenant :</p>
                    <Input
                      placeholder="Nom ou prénom..."
                      value={searchCMA}
                      onChange={(e) => setSearchCMA(e.target.value)}
                      className="h-8 text-sm mb-2"
                    />
                    {searchCMA.trim().length >= 2 && (
                      <ScrollArea className="max-h-48">
                        <div className="space-y-1">
                          {cmaSearchResults.map(a => {
                            const alreadyListed = candidatsAffichesCMA.some(r => r.candidat.id === a.id);
                            const hasPassedPractice = a.resultat_examen_pratique === 'oui';
                            const disabled = alreadyListed || hasPassedPractice;

                            return (
                              <Button
                                key={a.id}
                                variant="ghost"
                                size="sm"
                                disabled={disabled}
                                className="w-full justify-start text-xs h-auto py-1.5 disabled:opacity-60"
                                onClick={() => handleAddToCMAList(a)}
                              >
                                <Plus className="h-3 w-3 mr-1.5 text-green-600" />
                                {a.nom} {a.prenom}
                                <Badge className="ml-auto text-[10px] bg-muted text-muted-foreground">
                                  {alreadyListed ? 'déjà dans la liste' : hasPassedPractice ? 'pratique réussi' : a.type_apprenant || '-'}
                                </Badge>
                              </Button>
                            );
                          })}
                          {cmaSearchResults.length === 0 && (
                            <p className="text-xs text-muted-foreground py-2 text-center">Aucun résultat</p>
                          )}
                        </div>
                      </ScrollArea>
                    )}
                  </PopoverContent>
                </Popover>
                <DeplacerPratiqueButton
                  groupe
                  candidats={candidatsSelectionnesDeplacement}
                  reservations={(reservationsPratique ?? []).filter(r => cmaDeplacementSelection.has(r.apprenant_id))}
                  sourceExamen={selectedExamDate}
                  sourcePeriode={selectedDatePratique}
                  cibleExamen={sessionExamenSuivante?.date ?? null}
                  onBusyChange={busy => { deplacementPratiqueEnCoursRef.current = busy; }}
                  onConfirmed={handleDeplacementPratiqueConfirme}
                />
              </div>
              <div className="space-y-4">
                {(['TAXI', 'VTC', 'Filière à vérifier'] as const).map(categorie => {
                  const lignes = candidatsAffichesCMA.filter(({ candidat }) => (categorieCma(candidat.type_apprenant) ?? 'Filière à vérifier') === categorie);
                  const lignesAFormer = aFormerHorsListeCMA.filter(a => (categorieCma(a.type_apprenant) ?? 'Filière à vérifier') === categorie);
                  if (categorie === 'Filière à vérifier' && lignes.length + lignesAFormer.length === 0) return null;
                  return (
                    <section key={categorie} aria-label={`Liste CMA ${categorie}`}>
                      <h4 className="mb-2 border-b pb-2 text-2xl font-bold">{categorie} ({lignes.length + lignesAFormer.length})</h4>
                      <div className="divide-y">
                        {lignes.map(({ candidat: a, statut }, index) => (
                          <div key={a.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                            <Checkbox
                              className="mt-1"
                              checked={cmaDeplacementSelection.has(a.id)}
                              onCheckedChange={checked => toggleCmaDeplacement(a.id, checked === true)}
                              aria-label={`Sélectionner ${a.nom} ${a.prenom} pour la session suivante`}
                            />
                            <div className="min-w-0 flex-1">
                              <span className={`break-words font-medium ${aFormerIds.has(a.id) ? 'font-bold text-destructive' : ''}`}><span className="mr-2 inline-block min-w-6 tabular-nums">{index + 1}.</span><a href={`/?section=crm&apprenant=${encodeURIComponent(String(a.id))}`} target="_blank" rel="noopener noreferrer" className="hover:underline" title="Ouvrir la fiche CRM" aria-label={`Ouvrir la fiche CRM de ${a.nom} ${a.prenom}`}>{a.nom} {a.prenom}</a></span>
                              <p className="break-words text-xs text-muted-foreground">{aFormerIds.has(a.id) ? 'À former — épreuve pratique · ' : ''}{statut}</p>
                              <PratiqueCandidateNote candidateId={a.id} candidateName={`${a.nom} ${a.prenom}`} notes={candidateNotes} />
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <DeplacerPratiqueButton
                                candidats={[a]}
                                reservations={(reservationsPratique ?? []).filter(r => r.apprenant_id === a.id)}
                                sourceExamen={selectedExamDate}
                                sourcePeriode={selectedDatePratique}
                                cibleExamen={sessionExamenSuivante?.date ?? null}
                                onBusyChange={busy => { deplacementPratiqueEnCoursRef.current = busy; }}
                                onConfirmed={handleDeplacementPratiqueConfirme}
                              />
                              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-destructive" aria-label={`Retirer ${a.nom} ${a.prenom} de la liste CMA`} title="Retirer ce candidat de la liste CMA" onClick={() => {
                                if (!window.confirm(`Retirer ${a.nom} ${a.prenom} de la liste CMA ?`)) return;
                                handleRemoveFromCMAList(a);
                              }}><X className="h-4 w-4" /></Button>
                            </div>
                          </div>
                        ))}
                        {lignesAFormer.map((a, index) => (
                          <div key={`af-${a.id}`} className="flex items-start justify-between gap-2 py-2 text-sm">
                            <Checkbox
                              className="mt-1"
                              checked={cmaDeplacementSelection.has(a.id)}
                              onCheckedChange={checked => toggleCmaDeplacement(a.id, checked === true)}
                              aria-label={`Sélectionner ${a.nom} ${a.prenom} pour la session suivante`}
                            />
                            <div className="min-w-0 flex-1">
                              <span className="break-words font-bold text-destructive"><span className="mr-2 inline-block min-w-6 tabular-nums">{lignes.length + index + 1}.</span><a href={`/?section=crm&apprenant=${encodeURIComponent(String(a.id))}`} target="_blank" rel="noopener noreferrer" className="hover:underline" title="Ouvrir la fiche CRM" aria-label={`Ouvrir la fiche CRM de ${a.nom} ${a.prenom}`}>{a.nom} {a.prenom}</a></span>
                              <p className="text-xs text-destructive">À former — épreuve pratique</p>
                              <PratiqueCandidateNote candidateId={a.id} candidateName={`${a.nom} ${a.prenom}`} notes={candidateNotes} />
                            </div>
                            <DeplacerPratiqueButton
                              candidats={[a]}
                                reservations={(reservationsPratique ?? []).filter(r => r.apprenant_id === a.id)}
                              sourceExamen={selectedExamDate}
                              sourcePeriode={selectedDatePratique}
                              cibleExamen={sessionExamenSuivante?.date ?? null}
                              onBusyChange={busy => { deplacementPratiqueEnCoursRef.current = busy; }}
                              onConfirmed={handleDeplacementPratiqueConfirme}
                            />
                          </div>
                        ))}
                        {lignes.length + lignesAFormer.length === 0 && <p className="py-2 text-sm text-muted-foreground">Aucun candidat</p>}
                      </div>
                    </section>
                  );
                })}
                {candidatsSansPreuveCMA.length > 0 && <p className="text-sm text-destructive">{candidatsSansPreuveCMA.length} candidat(s) à vérifier avant de générer ou envoyer la lettre.</p>}
              </div>
              <div className="mt-4">
                <Label className="text-sm font-medium">Note pour la lettre à la CMA</Label>
                <NoteLettreCmaField value={noteLettreCMA} onCommit={setNoteLettreCMA} />
                <p className="text-xs text-muted-foreground mt-1">Enregistrée automatiquement pour cette session d'examen et cette période pratique.</p>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      <div id="anchor-candidats" className="scroll-mt-24" />
      {/* Récapitulatif formation pratique */}
      {(() => {
        // La section est toujours affichée (même vide ou si des résultats manquent encore) :
        // seuls les candidats ayant réussi l'examen théorique de la session sélectionnée y figurent.

        const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const currentTheorique2 = datesExamenTheorique.find(e => e.date === selectedExamDate);
        const defaultPratique2 = getPratiqueDateForExam(currentTheorique2?.date);
        // Parse date range from period string like "Du 23 fevrier au 6 mars 2026"
        const parsePeriodRange = (period: string): { start: Date; end: Date } | null => {
          const norm = period.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
          const moisMap: Record<string, number> = { janvier: 0, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5, juillet: 6, aout: 7, septembre: 8, octobre: 9, novembre: 10, decembre: 11 };
          // Match "du X mois au Y mois annee" or "du X au Y mois annee"
          const match2 = norm.match(/du\s+(\d+)(?:er)?\s+(\w+)\s+au\s+(\d+)(?:er)?\s+(\w+)\s+(\d{4})/);
          if (match2) {
            const [, d1, m1, d2, m2, y] = match2;
            return { start: new Date(+y, moisMap[m1] ?? 0, +d1), end: new Date(+y, moisMap[m2] ?? 0, +d2) };
          }
          const match1 = norm.match(/du\s+(\d+)(?:er)?\s+au\s+(\d+)(?:er)?\s+(\w+)\s+(\d{4})/);
          if (match1) {
            const [, d1, d2, m, y] = match1;
            return { start: new Date(+y, moisMap[m] ?? 0, +d1), end: new Date(+y, moisMap[m] ?? 0, +d2) };
          }
          return null;
        };
        const isISODate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
        const periodRange = parsePeriodRange(selectedDatePratique);

        const matchPratiqueFormation = (datePratique: string | null) => {
          if (!datePratique) {
            return defaultPratique2 ? normalize(defaultPratique2) === normalize(selectedDatePratique) : false;
          }
          // Direct text match
          if (normalize(datePratique) === normalize(selectedDatePratique)) return true;
          // ISO date match within selected period range
          if (isISODate(datePratique) && periodRange) {
            const d = new Date(datePratique);
            return d >= periodRange.start && d <= periodRange.end;
          }
          return false;
        };

        const formationSearchResults = mergeApprenantSearchResults(allApprenants, formationDirectSearchResults, searchFormation);

        const vtcList = tousAFormer.filter(a => isPracticeVTCType(a.type_apprenant));
        const taxiList = tousAFormer.filter(a => isPracticeTAXIType(a.type_apprenant));
        const joursVTC = joursFormationPratique(vtcList.length, maxPerDay);
        const joursTAXI = joursFormationPratique(taxiList.length, maxPerDay);
        const maxRows = Math.max(vtcList.length, taxiList.length);

        // Compute VTC/TAXI date ranges from calendar
        const toKeyF = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const calWeekdays: Date[] = [];
        {
          const s = new Date(planningStartDate + 'T00:00:00');
          const e = new Date(planningEndDate + 'T00:00:00');
          let c = new Date(s);
          while (c <= e) {
            const k = toKeyF(c);
            if (c.getDay() !== 0 && c.getDay() !== 6 && !excludedDays.includes(k) && !occupiedDays.has(k)) {
              calWeekdays.push(new Date(c));
            }
            c.setDate(c.getDate() + 1);
          }
          if (calWeekdays.length === 0) {
            c = new Date(s);
            while (c <= e) {
              const k = toKeyF(c);
              if (c.getDay() !== 0 && c.getDay() !== 6 && !excludedDays.includes(k)) {
                calWeekdays.push(new Date(c));
              }
              c.setDate(c.getDate() + 1);
            }
          }
          extraDays.forEach(ed => {
            if (!calWeekdays.some(d => toKeyF(d) === ed)) {
              calWeekdays.push(new Date(ed + 'T00:00:00'));
            }
          });

          calWeekdays.sort((a, b) => a.getTime() - b.getTime());
        }
        const formatDateFr = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
        // Partitionne les jours du planning en respectant le type manuel (vtc/taxi/libre)
        // et complète les besoins restants sur les jours "auto/libre" (VTC d'abord, puis TAXI).
        const dayTypeOf = (d: Date): 'vtc' | 'taxi' | 'libre' | undefined => {
          const slot = dayTimeSlots[toKeyF(d)];
          const t = typeof slot === 'object' ? (slot as any)?.type : undefined;
          return t as any;
        };
        const manualVtc = calWeekdays.filter(d => dayTypeOf(d) === 'vtc');
        const manualTaxi = calWeekdays.filter(d => dayTypeOf(d) === 'taxi');
        const autoDays = calWeekdays.filter(d => {
          const t = dayTypeOf(d);
          return t === undefined || t === 'libre';
        });
        const needVtcAuto = Math.max(0, joursVTC - manualVtc.length);
        const needTaxiAuto = Math.max(0, joursTAXI - manualTaxi.length);
        const vtcAuto = autoDays.slice(0, needVtcAuto);
        const taxiAuto = autoDays.slice(needVtcAuto, needVtcAuto + needTaxiAuto);
        const vtcCalDays = [...manualVtc, ...vtcAuto].sort((a, b) => a.getTime() - b.getTime());
        const taxiCalDays = [...manualTaxi, ...taxiAuto].sort((a, b) => a.getTime() - b.getTime());
        const vtcDateRange = vtcCalDays.length > 0
          ? `du ${formatDateFr(vtcCalDays[0])} au ${formatDateFr(vtcCalDays[vtcCalDays.length - 1])}`
          : 'dates non définies';
        const taxiDateRange = taxiCalDays.length > 0
          ? `du ${formatDateFr(taxiCalDays[0])} au ${formatDateFr(taxiCalDays[taxiCalDays.length - 1])}`
          : 'dates non définies';
        const vtcCalendarDates = vtcCalDays.map(d => toKeyF(d));
        const taxiCalendarDates = taxiCalDays.map(d => toKeyF(d));
        const getBookingUrl = (apprenantId: string, type: 'vtc' | 'taxi') =>
          buildPratiqueReservationUrl(apprenantId, type, selectedExamDate, selectedDatePratique);
        const vtcPreviewBookingUrl = vtcList[0]?.id ? getBookingUrl(vtcList[0].id, 'vtc') : '';
        const taxiPreviewBookingUrl = taxiList[0]?.id ? getBookingUrl(taxiList[0].id, 'taxi') : '';

        const fsCandidats = sectionFullscreen('candidats');

        return (
          <Card className={fsCandidats.className("border-l-4 border-l-indigo-500")}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-indigo-600" />
                  Candidats à former
                  <span className="ml-2 rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
                    {reussis.length} réussi{reussis.length > 1 ? "s" : ""} à l'examen
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  {fsCandidats.button}
                  <Popover>
                  <PopoverTrigger asChild>
                    <Button size="sm" variant="outline" className="gap-1.5 text-xs">
                      <Plus className="h-3.5 w-3.5" />
                      Ajouter un candidat
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-3" align="end">
                    <p className="text-xs font-medium mb-2">Rechercher un apprenant :</p>
                    <Input
                      placeholder="Nom ou prénom..."
                      value={searchFormation}
                      onChange={(e) => setSearchFormation(e.target.value)}
                      className="h-8 text-sm mb-2"
                    />
                    {searchFormation.trim().length >= 2 && (
                      <ScrollArea className="max-h-48">
                        <div className="space-y-1">
                          {formationSearchResults.map(a => {
                            const alreadyListed = tousAFormer.some(r => r.id === a.id);
                            const hasPassedPractice = a.resultat_examen_pratique === 'oui';
                            const hasPassedTheory = hasEligibleTheoryStatus(a.resultat_examen);
                            const disabled = alreadyListed;

                            return (
                              <Button
                                key={a.id}
                                variant="ghost"
                                size="sm"
                                disabled={disabled}
                                className="w-full justify-start text-xs h-auto py-1.5 disabled:opacity-60"
                                onClick={() => handleAddToFormationList(a)}
                              >
                                <Plus className="h-3 w-3 mr-1.5 text-green-600" />
                                {a.nom} {a.prenom}
                                <Badge className="ml-auto text-[10px] bg-muted text-muted-foreground">
                                  {alreadyListed ? 'déjà dans la liste' : hasPassedPractice ? 'pratique réussi' : !hasPassedTheory ? 'théorie non réussie' : a.type_apprenant || '-'}
                                </Badge>
                              </Button>
                            );
                          })}
                          {formationSearchResults.length === 0 && (
                            <p className="text-xs text-muted-foreground py-2 text-center">Aucun résultat</p>
                          )}
                        </div>
                      </ScrollArea>
                    )}
                  </PopoverContent>
                </Popover>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="mb-5 space-y-2">
                <Label htmlFor="periode-formation-pratique">Période d’entraînement pratique</Label>
                <Select
                  value={periodesFormationPratique().some(p => p.examenTheorique === selectedExamDate && p.examenPratique === selectedDatePratique) ? selectedExamDate : ''}
                  onValueChange={handleExamDateChange}
                >
                  <SelectTrigger id="periode-formation-pratique" className="h-auto min-h-10 w-full whitespace-normal text-left" aria-label="Période d’entraînement pratique">
                    <SelectValue placeholder="Dates de période non confirmées" />
                  </SelectTrigger>
                  <SelectContent>
                    {periodesFormationPratique().map(p => (
                      <SelectItem key={p.examenTheorique} value={p.examenTheorique}>
                        Du {formatDateFR(p.debut)} au {formatDateFR(p.fin)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="mb-5">
                <CapacitePratiqueSelect id="capacite-candidats-formation" value={maxPerDay} disabled={loadedPlanningKey !== `${selectedExamDate}::${selectedDatePratique}`} onChange={handleCapacityChange} />
              </div>
              <div className="grid grid-cols-1 gap-6">
                {/* VTC */}
                <div className="space-y-3">
                  <h4 className="text-xl font-extrabold tracking-tight text-blue-700">VTC <span className="text-sm font-semibold">(Présentiel, E-learning, VA, PA VTC)</span></h4>
                  <div className="flex flex-wrap gap-2">
                    <MailTestPratiqueDialog type="vtc" />
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" disabled={vtcList.length === 0 || sendingVTCPratique || sentVTCPratique} className={`gap-1.5 text-xs ${sentVTCPratique ? 'text-green-700 border-green-300' : ''}`}>
                          {sentVTCPratique ? <CheckCircle2 className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
                          {sendingVTCPratique ? 'Envoi...' : sentVTCPratique ? 'Envoyé ✓' : `Email dates (${vtcList.filter(a => a.email).length})`}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                        <AlertDialogHeader>
                          <AlertDialogTitle>Envoyer les emails VTC - Dates pratique</AlertDialogTitle>
                          <AlertDialogDescription asChild>
                            <div className="space-y-3 text-sm">
                              <p>Envoyer l'email "Félicitations VTC - Choix date pratique" à {vtcList.filter(a => a.email).length} candidat(s) ayant un email renseigné ?</p>
                              <p className="font-medium text-blue-700">📅 Entraînement VTC : {vtcDateRange}</p>
                              <details className="border rounded-lg">
                                <summary className="cursor-pointer px-3 py-2 text-xs font-semibold bg-muted/50 rounded-t-lg hover:bg-muted">👁️ Aperçu de l'email (exemple avec {vtcList[0]?.prenom || 'Prénom'})</summary>
                                <div className="p-4 bg-white border-t text-xs space-y-1 text-foreground">
                                  <p className="font-semibold text-muted-foreground">Objet : Félicitations - Choix de votre date de formation pratique VTC - {vtcList[0]?.prenom || 'Prénom'} {vtcList[0]?.nom || 'Nom'}</p>
                                  <hr className="my-2" />
                                  <div className="space-y-2 leading-relaxed" dangerouslySetInnerHTML={{ __html: pratiqueNoteHTML(candidateNotes.noteFor(vtcList[0]?.id ?? "")) + `Bonjour ${vtcList[0]?.prenom || 'Prénom'},<br><br>Félicitations, vous venez de réussir votre épreuve d'admissibilité, face à l'épreuve d'admission.<br><br>Vous devrez choisir une journée complète d'entraînement pratique (accueil à 8h45, jusqu'à 16h).<br><br>👉 <a href="${vtcPreviewBookingUrl}" target="_blank" style="color:#2563eb;font-weight:bold">CHOISISSEZ VOTRE DATE ICI</a><br><br>⚠️ Attention : vous ne pouvez choisir qu'UNE SEULE date. Tout créneau choisi ne pourra pas être modifié.<br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique VTC" : Quizz Lyon et Questions à apprendre.<br>Ou cliquez sur le lien suivant : <a href="https://app.formative.com/join/DNFDZS">https://app.formative.com/join/DNFDZS</a><br><br>⚠️ Attention, si vous n'effectuez pas les exercices et que vous n'apprenez pas les éléments de la ville, vous risquez fortement d'échouer votre examen pratique.<br><br>🍽️ Vous aurez une pause à Confluences aux alentours de 12h jusqu'à 13h.<br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous` }} />
                                </div>
                              </details>
                            </div>
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuler</AlertDialogCancel>
                          <AlertDialogAction onClick={async () => {
                            const candidates = vtcList.filter(a => a.email);
                            if (candidates.length === 0) return;
                            setSendingVTCPratique(true);
                            let sent = 0;
                            for (const a of candidates) {
                              const bookingUrl = getBookingUrl(a.id, 'vtc');
                              const subject = `Félicitations - Choix de votre date de formation pratique VTC - ${a.prenom} ${a.nom}`;
                              const body = `Bonjour ${a.prenom},<br><br>Félicitations, vous venez de réussir votre épreuve d'admissibilité, face à l'épreuve d'admission.<br><br>Vous devrez choisir une journée complète d'entraînement pratique (accueil à 8h45, jusqu'à 16h).<br><br>👉 <a href="${bookingUrl}">CHOISISSEZ VOTRE DATE ICI</a><br><br>⚠️ Attention : vous ne pouvez choisir qu'UNE SEULE date. Tout créneau choisi ne pourra pas être modifié.<br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique VTC" : Quizz Lyon et Questions à apprendre.<br>Ou cliquez sur le lien suivant : <a href="https://app.formative.com/join/DNFDZS">https://app.formative.com/join/DNFDZS</a><br><br>⚠️ Attention, si vous n'effectuez pas les exercices et que vous n'apprenez pas les éléments de la ville, vous risquez fortement d'échouer votre examen pratique.<br><br>🍽️ Vous aurez une pause à Confluences aux alentours de 12h jusqu'à 13h.<br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous`;
                              try {
                                const noteHTML = await candidateNotes.emailNote(a.id);
                                const { error } = await supabase.functions.invoke('sync-outlook-emails', {
                                  body: { action: 'send', userEmail: 'contact@ftransport.fr', to: a.email, subject, body: noteHTML + body, apprenantId: a.id }
                                });
                                if (!error) sent++;
                              } catch {}
                            }
                            setSendingVTCPratique(false);
                            setSentVTCPratique(true);
                            toast.success(`${sent}/${candidates.length} email(s) VTC envoyé(s)`);
                          }}>Envoyer</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    {/* Relancer VTC */}
                    {(() => {
                      const vtcSansResa = vtcList.filter(a => a.email && !reservationsPratique?.some(r => r.apprenant_id === a.id) && !inscritsPratiqueSet.has(a.id));
                      return vtcSansResa.length > 0 ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="sm" variant="outline" disabled={sendingVTCRelance || sentVTCRelance} className={`gap-1.5 text-xs ${sentVTCRelance ? 'text-green-700 border-green-300' : 'text-orange-700 border-orange-300'}`}>
                              {sentVTCRelance ? <CheckCircle2 className="h-3 w-3" /> : <RotateCcw className="h-3 w-3" />}
                              {sendingVTCRelance ? 'Envoi...' : sentVTCRelance ? 'Relancé ✓' : `Relancer (${vtcSansResa.length})`}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Relancer les VTC sans réservation</AlertDialogTitle>
                              <AlertDialogDescription asChild>
                                <div className="space-y-2 text-sm">
                                  <p>Envoyer un rappel à <strong>{vtcSansResa.length}</strong> candidat(s) VTC qui n'ont pas encore choisi de créneau :</p>
                                  <ul className="list-disc pl-4">{vtcSansResa.map(a => <li key={a.id}>{a.nom} {a.prenom}</li>)}</ul>
                                </div>
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Annuler</AlertDialogCancel>
                              <AlertDialogAction onClick={async () => {
                                setSendingVTCRelance(true);
                                let sent = 0;
                                for (const a of vtcSansResa) {
                                  const bookingUrl = getBookingUrl(a.id, 'vtc');
                                  const subject = `RAPPEL - Choisissez votre date de formation pratique VTC - ${a.prenom} ${a.nom}`;
                                  const body = `Bonjour ${a.prenom},<br><br>Nous n'avons pas encore reçu votre choix de date pour la formation pratique VTC.<br><br>⚠️ Il est impératif de réserver votre créneau au plus vite.<br><br>👉 <a href="${bookingUrl}">CHOISISSEZ VOTRE DATE ICI</a><br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique VTC" : Quizz Lyon et Questions à apprendre.<br>Ou cliquez sur le lien suivant : <a href="https://app.formative.com/join/DNFDZS">https://app.formative.com/join/DNFDZS</a><br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie (accueil à 8h45, jusqu'à 16h).<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous`;
                                  try {
                                    const noteHTML = await candidateNotes.emailNote(a.id);
                                    const { error } = await supabase.functions.invoke('sync-outlook-emails', {
                                      body: { action: 'send', userEmail: 'contact@ftransport.fr', to: a.email, subject, body: noteHTML + body, apprenantId: a.id }
                                    });
                                    if (!error) sent++;
                                  } catch {}
                                }
                                setSendingVTCRelance(false);
                                setSentVTCRelance(true);
                                toast.success(`${sent}/${vtcSansResa.length} rappel(s) VTC envoyé(s)`);
                              }}>Envoyer les rappels</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : null;
                    })()}
                    {/* SMS VTC */}
                    {(() => {
                      const vtcSansResa = vtcList.filter(a => a.telephone && !reservationsPratique?.some(r => r.apprenant_id === a.id) && !inscritsPratiqueSet.has(a.id));
                      return vtcSansResa.length > 0 ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="sm" variant="outline" disabled={sendingVTCSMS || sentVTCSMS} className={`gap-1.5 text-xs ${sentVTCSMS ? 'text-green-700 border-green-300' : 'text-purple-700 border-purple-300'}`}>
                              {sentVTCSMS ? <CheckCircle2 className="h-3 w-3" /> : <MessageSquare className="h-3 w-3" />}
                              {sendingVTCSMS ? 'Envoi...' : sentVTCSMS ? 'SMS ✓' : `SMS (${vtcSansResa.length})`}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Relancer par SMS les VTC sans réservation</AlertDialogTitle>
                              <AlertDialogDescription asChild>
                                <div className="space-y-2 text-sm">
                                  <p>Envoyer un SMS à <strong>{vtcSansResa.length}</strong> candidat(s) VTC :</p>
                                  <ul className="list-disc pl-4">{vtcSansResa.map(a => <li key={a.id}>{a.nom} {a.prenom} — {a.telephone}</li>)}</ul>
                                  <div className="bg-muted p-3 rounded text-xs mt-2">
                                    <p className="font-medium mb-1">Message (personnalisé par candidat) :</p>
                                    <p>Bonjour, vous n'avez pas encore choisi votre date de formation pratique VTC. Reservez ici: [lien personnalisé]. Attention, il n'y aura pas d'autres dates. Tel: 04.28.29.60.91</p>
                                  </div>
                                </div>
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Annuler</AlertDialogCancel>
                              <AlertDialogAction onClick={async () => {
                                setSendingVTCSMS(true);
                                let sent = 0;
                                try {
                                  for (const a of vtcSansResa) {
                                    const bookingUrl = getBookingUrl(a.id, 'vtc');
                                    const message = `Bonjour, vous n'avez pas encore choisi votre date de formation pratique VTC. Reservez ici: ${bookingUrl} Attention, il n'y aura pas d'autres dates. Tel: 04.28.29.60.91`;
                                    const { data, error } = await supabase.functions.invoke('send-sms-ovh', {
                                      body: { receivers: [a.telephone!], message, sender: 'FTRANSPORT' },
                                    });
                                    if (!error && data?.success) sent++;
                                  }
                                  setSentVTCSMS(true);
                                  toast.success(`${sent}/${vtcSansResa.length} SMS VTC envoyé(s)`);
                                } catch (err: any) {
                                  toast.error('Erreur SMS: ' + (err.message || 'Échec'));
                                } finally {
                                  setSendingVTCSMS(false);
                                }
                              }}>Envoyer les SMS</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : null;
                    })()}
                  </div>
                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-8">#</TableHead>
                          <TableHead>Nom Prénom</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Modules à réaliser</TableHead>
                          <TableHead>Examen théorique</TableHead>
                          <TableHead className="text-center w-20">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                         {vtcList.map((a, i) => {
                           const borneChoix = planningStartDate || new Date().toISOString().slice(0, 10);
                           const reservation = reservationsPratique?.find(r => r.apprenant_id === a.id && !!r.date_choisie && r.date_choisie >= borneChoix);
                           const dateSessionPratiqueBrute = datesSessionPratique?.get(a.id);
                           const dateSessionPratique = dateSessionPratiqueBrute && dateSessionPratiqueBrute >= borneChoix ? dateSessionPratiqueBrute : undefined;
                           const hasReservation = !!reservation || !!dateSessionPratique;
                           const surPlanning = (reservationsPratique || []).some(r => r.apprenant_id === a.id && !!r.date_choisie && (!planningStartDate || r.date_choisie >= planningStartDate) && (!planningEndDate || r.date_choisie <= planningEndDate));
                          const isDecale = (a as any).resultat_examen_pratique === 'deplace' || (deplacesSessionPratique || []).includes(a.id);
                          return (
                          <TableRow key={a.id} className={!surPlanning ? "outline outline-2 -outline-offset-2 outline-destructive bg-destructive/5" : undefined}>
                            <TableCell className="text-muted-foreground text-xs">{i + 1}</TableCell>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                {!hasReservation && <X className="h-4 w-4 text-red-500 shrink-0" />}
                                {hasReservation && <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />}
                                 <a href={`/?section=crm&apprenant=${encodeURIComponent(String(a.id))}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline" title="Ouvrir la fiche CRM">{a.nom} {a.prenom}</a>
                                 {hasReservation && <span className="text-xs font-semibold text-emerald-700">({formatDateFR(String(reservation?.date_choisie ?? dateSessionPratique))})</span>}
                               </div>
                               <div className={`text-sm mt-0.5 ${a.telephone ? 'text-foreground' : 'text-destructive'}`}>📞 {a.telephone ? <a href={`tel:${a.telephone}`} className="hover:underline">{a.telephone}</a> : 'pas de téléphone'}</div>
                               {isDecale && (
                                 <div className="text-[11px] font-semibold text-orange-600 mt-0.5">📅 Décalé à la session suivante</div>
                               )}
                               <PratiqueCandidateNote candidateId={a.id} candidateName={`${a.nom} ${a.prenom}`} notes={candidateNotes} />
                             </TableCell>

                             <TableCell>
                               <Badge className="bg-blue-100 px-3 py-1 text-base font-extrabold text-blue-800">
                                {typeLabel[a.type_apprenant || ''] || a.type_apprenant || '-'}
                              </Badge>
                            </TableCell>
                            <TableCell>{estCandidatElearning(a) ? <TauxElearningCell candidat={a} contexte="pratique" /> : <span className="text-xs text-muted-foreground">Présentiel</span>}</TableCell>
                            <TableCell>
                              <DateExamenTheoriqueSelect
                                apprenantId={a.id}
                                candidatNom={`${a.prenom} ${a.nom}`}
                                value={a.date_examen_theorique}
                                dates={datesExamenTheorique.map((exam) => exam.date)}
                                onSaved={() => {
                                  queryClient.invalidateQueries({ queryKey: ['apprenants-examen'] });
                                  queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
                                }}
                              />
                            </TableCell>
                            <TableCell className="text-center">
                              <div className="flex items-center justify-center gap-1">
                                {a.email && (
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-7 w-7" title={`Email à ${a.prenom}`}>
                                        <Mail className="h-3.5 w-3.5 text-blue-600" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent className="max-w-lg">
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Envoyer l'email VTC à {a.prenom} {a.nom}</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          Envoyer l'email "Félicitations VTC - Choix date pratique" à <strong>{a.email}</strong> ?
                                          {candidateNotes.noteFor(a.id) && <span className="block whitespace-pre-wrap mt-2">Note : {candidateNotes.noteFor(a.id)}</span>}
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                                        <AlertDialogAction onClick={async () => {
                                          const bookingUrl = getBookingUrl(a.id, 'vtc');
                                          const subject = `Félicitations - Choix de votre date de formation pratique VTC - ${a.prenom} ${a.nom}`;
                                          const body = `Bonjour ${a.prenom},<br><br>Félicitations, vous venez de réussir votre épreuve d'admissibilité, face à l'épreuve d'admission.<br><br>Vous devrez choisir une journée complète d'entraînement pratique (accueil à 8h45, jusqu'à 16h).<br><br>👉 <a href="${bookingUrl}">CHOISISSEZ VOTRE DATE ICI</a><br><br>⚠️ Attention : vous ne pouvez choisir qu'UNE SEULE date. Tout créneau choisi ne pourra pas être modifié.<br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique VTC" : Quizz Lyon et Questions à apprendre.<br>Ou cliquez sur le lien suivant : <a href="https://app.formative.com/join/DNFDZS">https://app.formative.com/join/DNFDZS</a><br><br>⚠️ Attention, si vous n'effectuez pas les exercices et que vous n'apprenez pas les éléments de la ville, vous risquez fortement d'échouer votre examen pratique.<br><br>🍽️ Vous aurez une pause à Confluences aux alentours de 12h jusqu'à 13h.<br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous`;
                                          try {
                                            const noteHTML = await candidateNotes.emailNote(a.id);
                                            const { error } = await supabase.functions.invoke('sync-outlook-emails', {
                                              body: { action: 'send', userEmail: 'contact@ftransport.fr', to: a.email, subject, body: noteHTML + body, apprenantId: a.id }
                                            });
                                            if (error) throw error;
                                            toast.success(`Email envoyé à ${a.prenom} ${a.nom}`);
                                          } catch (err: any) {
                                            toast.error(`Erreur: ${err.message || 'Échec envoi'}`);
                                          }
                                        }}>Envoyer</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                                {a.telephone && !hasReservation && (
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-7 w-7" title={`SMS à ${a.prenom}`}>
                                        <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent className="max-w-lg">
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Envoyer un SMS VTC à {a.prenom} {a.nom}</AlertDialogTitle>
                                        <AlertDialogDescription asChild>
                                          <div className="space-y-2 text-sm">
                                            <p>Envoyer un SMS de relance à <strong>{a.telephone}</strong> ?</p>
                                            <div className="bg-muted p-3 rounded text-xs">
                                              <p className="font-medium mb-1">Message :</p>
                                              <p>Bonjour, vous n'avez pas encore choisi votre date de formation pratique VTC. Reservez ici: [lien]. Attention, il n'y aura pas d'autres dates. Tel: 04.28.29.60.91</p>
                                            </div>
                                          </div>
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                                        <AlertDialogAction onClick={async () => {
                                          try {
                                            const bookingUrl = getBookingUrl(a.id, 'vtc');
                                            const message = `Bonjour, vous n'avez pas encore choisi votre date de formation pratique VTC. Reservez ici: ${bookingUrl} Attention, il n'y aura pas d'autres dates. Tel: 04.28.29.60.91`;
                                            const { data, error } = await supabase.functions.invoke('send-sms-ovh', {
                                              body: { receivers: [a.telephone!], message, sender: 'FTRANSPORT' },
                                            });
                                            if (error || !data?.success) throw new Error(error?.message || 'Échec SMS');
                                            toast.success(`SMS envoyé à ${a.prenom} ${a.nom}`);
                                          } catch (err: any) {
                                            toast.error(`Erreur SMS: ${err.message || 'Échec'}`);
                                          }
                                        }}>Envoyer le SMS</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                                {extraCandidatsFormation.includes(a.id) && (
                                  <Button variant="ghost" size="icon" className="h-7 w-7" title="Retirer" onClick={() => handleRemoveExtraFromFormationList(a)}>
                                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                  </Button>
                                )}
                                {!extraCandidatsFormation.includes(a.id) && (
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-7 w-7" title={`Retirer ${a.prenom} ${a.nom} de la liste`}>
                                        <UserX className="h-3.5 w-3.5 text-red-500" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Retirer {a.prenom} {a.nom} ?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          Cette action retire <strong>{a.nom} {a.prenom}</strong> uniquement de la liste des candidats à former pour cette période. L'apprenant reste dans le CRM et ses résultats ne sont pas modifiés.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                                        <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => handleRemoveFromFormationList(a)}>Retirer</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                                 {reservation && (
                                   <AlertDialog>
                                     <AlertDialogTrigger asChild>
                                       <Button variant="ghost" size="icon" className="h-7 w-7" title="Annuler la réservation">
                                         <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                       </Button>
                                     </AlertDialogTrigger>
                                     <AlertDialogContent>
                                       <AlertDialogHeader>
                                         <AlertDialogTitle>Annuler la réservation ?</AlertDialogTitle>
                                         <AlertDialogDescription>
                                           Supprimer la réservation du {reservation.date_choisie} pour <strong>{a.nom} {a.prenom}</strong> ? L'élève pourra rechoisir une date.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Non</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => handleCancelReservation(a.id, `${a.nom} ${a.prenom}`)}>Oui, annuler</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                                <FormationPratiqueDateSelect
                                  dates={vtcCalendarDates}
                                  value={reservation?.date_choisie ?? dateSessionPratique}
                                  nom={`${a.prenom} ${a.nom}`}
                                  onConfirm={date => handleAssignDate(a.id, `${a.nom} ${a.prenom}`, date, 'vtc')}
                                />
                              </div>
                            </TableCell>
                          </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="mt-3 p-3 bg-blue-50 rounded-lg space-y-1">
                    <p className="text-sm font-bold text-blue-800">Total VTC à former : {vtcList.length}</p>
                    <p className="text-sm text-blue-700">{maxPerDay} candidats/jour → <strong>{joursVTC} jour(s)</strong> de formation nécessaires</p>
                  </div>
                </div>

                {/* TAXI */}
                <div className="space-y-3">
                  <h4 className="text-xl font-extrabold tracking-tight text-amber-700">TAXI <span className="text-sm font-semibold">(Présentiel, E-learning, TA, PA TAXI)</span></h4>
                  <div className="flex flex-wrap gap-2">
                    <MailTestPratiqueDialog type="taxi" />
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" disabled={taxiList.length === 0 || sendingTAXIPratique || sentTAXIPratique} className={`gap-1.5 text-xs ${sentTAXIPratique ? 'text-green-700 border-green-300' : ''}`}>
                          {sentTAXIPratique ? <CheckCircle2 className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
                          {sendingTAXIPratique ? 'Envoi...' : sentTAXIPratique ? 'Envoyé ✓' : `Email dates (${taxiList.filter(a => a.email).length})`}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                        <AlertDialogHeader>
                          <AlertDialogTitle>Envoyer les emails TAXI - Dates pratique</AlertDialogTitle>
                          <AlertDialogDescription asChild>
                            <div className="space-y-3 text-sm">
                              <p>Envoyer l'email "Félicitations TAXI - Choix date pratique" à {taxiList.filter(a => a.email).length} candidat(s) ayant un email renseigné ?</p>
                              <p className="font-medium text-amber-700">📅 Entraînement TAXI : {taxiDateRange}</p>
                              <details className="border rounded-lg">
                                <summary className="cursor-pointer px-3 py-2 text-xs font-semibold bg-muted/50 rounded-t-lg hover:bg-muted">👁️ Aperçu de l'email (exemple avec {taxiList[0]?.prenom || 'Prénom'})</summary>
                                <div className="p-4 bg-white border-t text-xs space-y-1 text-foreground">
                                  <p className="font-semibold text-muted-foreground">Objet : Félicitations - Choix de votre date de formation pratique TAXI - {taxiList[0]?.prenom || 'Prénom'} {taxiList[0]?.nom || 'Nom'}</p>
                                  <hr className="my-2" />
                                  <div className="space-y-2 leading-relaxed" dangerouslySetInnerHTML={{ __html: pratiqueNoteHTML(candidateNotes.noteFor(taxiList[0]?.id ?? "")) + `Bonjour ${taxiList[0]?.prenom || 'Prénom'},<br><br>Félicitations, vous venez de réussir votre épreuve d'admissibilité, face à l'épreuve d'admission.<br><br>Vous devrez choisir une journée complète d'entraînement pratique (accueil à 8h45, jusqu'à 17h).<br><br>👉 <a href="${taxiPreviewBookingUrl}" target="_blank" style="color:#2563eb;font-weight:bold">CHOISISSEZ VOTRE DATE ICI</a><br><br>⚠️ Attention : vous ne pouvez choisir qu'UNE SEULE date. Tout créneau choisi ne pourra pas être modifié.<br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique TAXI" : QCM Taximètre, Cas pratique, Quizz Lyon et Questions à apprendre.<br>Ou cliquez ici : <a href="https://app.formative.com/join/ZT924H">https://app.formative.com/join/ZT924H</a><br><br>⚠️ Attention, si vous n'effectuez pas les exercices et que vous n'apprenez pas les éléments de la ville, vous risquez fortement d'échouer votre examen pratique.<br><br>🍽️ Vous aurez une pause à Confluences aux alentours de 12h jusqu'à 13h.<br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous` }} />
                                </div>
                              </details>
                            </div>
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuler</AlertDialogCancel>
                          <AlertDialogAction onClick={async () => {
                            const candidates = taxiList.filter(a => a.email);
                            if (candidates.length === 0) return;
                            setSendingTAXIPratique(true);
                            let sent = 0;
                            for (const a of candidates) {
                              const bookingUrl = getBookingUrl(a.id, 'taxi');
                              const subject = `Félicitations - Choix de votre date de formation pratique TAXI - ${a.prenom} ${a.nom}`;
                              const body = `Bonjour ${a.prenom},<br><br>Félicitations, vous venez de réussir votre épreuve d'admissibilité, face à l'épreuve d'admission.<br><br>Vous devrez choisir une journée complète d'entraînement pratique (accueil à 8h45, jusqu'à 17h).<br><br>👉 <a href="${bookingUrl}">CHOISISSEZ VOTRE DATE ICI</a><br><br>⚠️ Attention : vous ne pouvez choisir qu'UNE SEULE date. Tout créneau choisi ne pourra pas être modifié.<br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique TAXI" : QCM Taximètre, Cas pratique, Quizz Lyon et Questions à apprendre.<br>Ou cliquez ici : <a href="https://app.formative.com/join/ZT924H">https://app.formative.com/join/ZT924H</a><br><br>⚠️ Attention, si vous n'effectuez pas les exercices et que vous n'apprenez pas les éléments de la ville, vous risquez fortement d'échouer votre examen pratique.<br><br>🍽️ Vous aurez une pause à Confluences aux alentours de 12h jusqu'à 13h.<br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous`;
                              try {
                                const noteHTML = await candidateNotes.emailNote(a.id);
                                const { error } = await supabase.functions.invoke('sync-outlook-emails', {
                                  body: { action: 'send', userEmail: 'contact@ftransport.fr', to: a.email, subject, body: noteHTML + body, apprenantId: a.id }
                                });
                                if (!error) sent++;
                              } catch {}
                            }
                            setSendingTAXIPratique(false);
                            setSentTAXIPratique(true);
                            toast.success(`${sent}/${candidates.length} email(s) TAXI envoyé(s)`);
                          }}>Envoyer</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    {/* Relancer TAXI */}
                    {(() => {
                      const taxiSansResa = taxiList.filter(a => a.email && !reservationsPratique?.some(r => r.apprenant_id === a.id) && !inscritsPratiqueSet.has(a.id));
                      return taxiSansResa.length > 0 ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="sm" variant="outline" disabled={sendingTAXIRelance || sentTAXIRelance} className={`gap-1.5 text-xs ${sentTAXIRelance ? 'text-green-700 border-green-300' : 'text-orange-700 border-orange-300'}`}>
                              {sentTAXIRelance ? <CheckCircle2 className="h-3 w-3" /> : <RotateCcw className="h-3 w-3" />}
                              {sendingTAXIRelance ? 'Envoi...' : sentTAXIRelance ? 'Relancé ✓' : `Relancer (${taxiSansResa.length})`}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Relancer les TAXI sans réservation</AlertDialogTitle>
                              <AlertDialogDescription asChild>
                                <div className="space-y-2 text-sm">
                                  <p>Envoyer un rappel à <strong>{taxiSansResa.length}</strong> candidat(s) TAXI qui n'ont pas encore choisi de créneau :</p>
                                  <ul className="list-disc pl-4">{taxiSansResa.map(a => <li key={a.id}>{a.nom} {a.prenom}</li>)}</ul>
                                </div>
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Annuler</AlertDialogCancel>
                              <AlertDialogAction onClick={async () => {
                                setSendingTAXIRelance(true);
                                let sent = 0;
                                for (const a of taxiSansResa) {
                                  const bookingUrl = getBookingUrl(a.id, 'taxi');
                                  const subject = `RAPPEL - Choisissez votre date de formation pratique TAXI - ${a.prenom} ${a.nom}`;
                                  const body = `Bonjour ${a.prenom},<br><br>Nous n'avons pas encore reçu votre choix de date pour la formation pratique TAXI.<br><br>⚠️ Il est impératif de réserver votre créneau au plus vite.<br><br>👉 <a href="${bookingUrl}">CHOISISSEZ VOTRE DATE ICI</a><br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique TAXI" : QCM Taximètre, Cas pratique, Quizz Lyon et Questions à apprendre.<br>Ou cliquez ici : <a href="https://app.formative.com/join/ZT924H">https://app.formative.com/join/ZT924H</a><br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous`;
                                  try {
                                    const noteHTML = await candidateNotes.emailNote(a.id);
                                    const { error } = await supabase.functions.invoke('sync-outlook-emails', {
                                      body: { action: 'send', userEmail: 'contact@ftransport.fr', to: a.email, subject, body: noteHTML + body, apprenantId: a.id }
                                    });
                                    if (!error) sent++;
                                  } catch {}
                                }
                                setSendingTAXIRelance(false);
                                setSentTAXIRelance(true);
                                toast.success(`${sent}/${taxiSansResa.length} rappel(s) TAXI envoyé(s)`);
                              }}>Envoyer les rappels</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : null;
                    })()}
                    {/* SMS TAXI */}
                    {(() => {
                      const taxiSansResa = taxiList.filter(a => a.telephone && !reservationsPratique?.some(r => r.apprenant_id === a.id) && !inscritsPratiqueSet.has(a.id));
                      return taxiSansResa.length > 0 ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="sm" variant="outline" disabled={sendingTAXISMS || sentTAXISMS} className={`gap-1.5 text-xs ${sentTAXISMS ? 'text-green-700 border-green-300' : 'text-purple-700 border-purple-300'}`}>
                              {sentTAXISMS ? <CheckCircle2 className="h-3 w-3" /> : <MessageSquare className="h-3 w-3" />}
                              {sendingTAXISMS ? 'Envoi...' : sentTAXISMS ? 'SMS ✓' : `SMS (${taxiSansResa.length})`}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Relancer par SMS les TAXI sans réservation</AlertDialogTitle>
                              <AlertDialogDescription asChild>
                                <div className="space-y-2 text-sm">
                                  <p>Envoyer un SMS à <strong>{taxiSansResa.length}</strong> candidat(s) TAXI :</p>
                                  <ul className="list-disc pl-4">{taxiSansResa.map(a => <li key={a.id}>{a.nom} {a.prenom} — {a.telephone}</li>)}</ul>
                                  <div className="bg-muted p-3 rounded text-xs mt-2">
                                    <p className="font-medium mb-1">Message (personnalisé par candidat) :</p>
                                    <p>Bonjour, vous n'avez pas encore choisi votre date de formation pratique TAXI. Reservez ici: [lien personnalisé]. Attention, il n'y aura pas d'autres dates. Tel: 04.28.29.60.91</p>
                                  </div>
                                </div>
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Annuler</AlertDialogCancel>
                              <AlertDialogAction onClick={async () => {
                                setSendingTAXISMS(true);
                                let sent = 0;
                                try {
                                  for (const a of taxiSansResa) {
                                    const bookingUrl = getBookingUrl(a.id, 'taxi');
                                    const message = `Bonjour, vous n'avez pas encore choisi votre date de formation pratique TAXI. Reservez ici: ${bookingUrl} Attention, il n'y aura pas d'autres dates. Tel: 04.28.29.60.91`;
                                    const { data, error } = await supabase.functions.invoke('send-sms-ovh', {
                                      body: { receivers: [a.telephone!], message, sender: 'FTRANSPORT' },
                                    });
                                    if (!error && data?.success) sent++;
                                  }
                                  setSentTAXISMS(true);
                                  toast.success(`${sent}/${taxiSansResa.length} SMS TAXI envoyé(s)`);
                                } catch (err: any) {
                                  toast.error('Erreur SMS: ' + (err.message || 'Échec'));
                                } finally {
                                  setSendingTAXISMS(false);
                                }
                              }}>Envoyer les SMS</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : null;
                    })()}
                  </div>
                  <div className="overflow-x-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-8">#</TableHead>
                          <TableHead>Nom Prénom</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Modules à réaliser</TableHead>
                          <TableHead>Examen théorique</TableHead>
                          <TableHead className="text-center w-20">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                         {taxiList.map((a, i) => {
                           const borneChoix = planningStartDate || new Date().toISOString().slice(0, 10);
                           const reservation = reservationsPratique?.find(r => r.apprenant_id === a.id && !!r.date_choisie && r.date_choisie >= borneChoix);
                           const dateSessionPratiqueBrute = datesSessionPratique?.get(a.id);
                           const dateSessionPratique = dateSessionPratiqueBrute && dateSessionPratiqueBrute >= borneChoix ? dateSessionPratiqueBrute : undefined;
                           const hasReservation = !!reservation || !!dateSessionPratique;
                           const surPlanning = (reservationsPratique || []).some(r => r.apprenant_id === a.id && !!r.date_choisie && (!planningStartDate || r.date_choisie >= planningStartDate) && (!planningEndDate || r.date_choisie <= planningEndDate));
                          const isDecale = (a as any).resultat_examen_pratique === 'deplace' || (deplacesSessionPratique || []).includes(a.id);
                          return (
                          <TableRow key={a.id} className={!surPlanning ? "outline outline-2 -outline-offset-2 outline-destructive bg-destructive/5" : undefined}>
                            <TableCell className="text-muted-foreground text-xs">{i + 1}</TableCell>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2">
                                {!hasReservation && <X className="h-4 w-4 text-red-500 shrink-0" />}
                                {hasReservation && <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />}
                                 <a href={`/?section=crm&apprenant=${encodeURIComponent(String(a.id))}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline" title="Ouvrir la fiche CRM">{a.nom} {a.prenom}</a>
                                 {hasReservation && <span className="text-xs font-semibold text-emerald-700">({formatDateFR(String(reservation?.date_choisie ?? dateSessionPratique))})</span>}
                               </div>
                               <div className={`text-sm mt-0.5 ${a.telephone ? 'text-foreground' : 'text-destructive'}`}>📞 {a.telephone ? <a href={`tel:${a.telephone}`} className="hover:underline">{a.telephone}</a> : 'pas de téléphone'}</div>
                               {isDecale && (
                                 <div className="text-[11px] font-semibold text-orange-600 mt-0.5">📅 Décalé à la session suivante</div>
                               )}
                               <PratiqueCandidateNote candidateId={a.id} candidateName={`${a.nom} ${a.prenom}`} notes={candidateNotes} />
                             </TableCell>

                              <TableCell>
                               <Badge className="bg-amber-100 px-3 py-1 text-base font-extrabold text-amber-800">
                                {typeLabel[a.type_apprenant || ''] || a.type_apprenant || '-'}
                              </Badge>
                            </TableCell>
                            <TableCell>{estCandidatElearning(a) ? <TauxElearningCell candidat={a} contexte="pratique" /> : <span className="text-xs text-muted-foreground">Présentiel</span>}</TableCell>
                            <TableCell>
                              <DateExamenTheoriqueSelect
                                apprenantId={a.id}
                                candidatNom={`${a.prenom} ${a.nom}`}
                                value={a.date_examen_theorique}
                                dates={datesExamenTheorique.map((exam) => exam.date)}
                                onSaved={() => {
                                  queryClient.invalidateQueries({ queryKey: ['apprenants-examen'] });
                                  queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
                                }}
                              />
                            </TableCell>
                            <TableCell className="text-center">
                              <div className="flex items-center justify-center gap-1">
                                {a.email && (
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-7 w-7" title={`Email à ${a.prenom}`}>
                                        <Mail className="h-3.5 w-3.5 text-amber-600" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent className="max-w-lg">
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Envoyer l'email TAXI à {a.prenom} {a.nom}</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          Envoyer l'email "Félicitations TAXI - Choix date pratique" à <strong>{a.email}</strong> ?
                                          {candidateNotes.noteFor(a.id) && <span className="block whitespace-pre-wrap mt-2">Note : {candidateNotes.noteFor(a.id)}</span>}
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                                        <AlertDialogAction onClick={async () => {
                                          const bookingUrl = getBookingUrl(a.id, 'taxi');
                                          const subject = `Félicitations - Choix de votre date de formation pratique TAXI - ${a.prenom} ${a.nom}`;
                                          const body = `Bonjour ${a.prenom},<br><br>Félicitations, vous venez de réussir votre épreuve d'admissibilité, face à l'épreuve d'admission.<br><br>Vous devrez choisir une journée complète d'entraînement pratique (accueil à 8h45, jusqu'à 17h).<br><br>👉 <a href="${bookingUrl}">CHOISISSEZ VOTRE DATE ICI</a><br><br>⚠️ Attention : vous ne pouvez choisir qu'UNE SEULE date. Tout créneau choisi ne pourra pas être modifié.<br><br>📚 Merci de bien réviser le cours sur la pratique et d'effectuer les exercices.<br><br>Notamment les exercices suivants dans "Formation Pratique TAXI" : QCM Taximètre, Cas pratique, Quizz Lyon et Questions à apprendre.<br>Ou cliquez ici : <a href="https://app.formative.com/join/ZT924H">https://app.formative.com/join/ZT924H</a><br><br>⚠️ Attention, si vous n'effectuez pas les exercices et que vous n'apprenez pas les éléments de la ville, vous risquez fortement d'échouer votre examen pratique.<br><br>🍽️ Vous aurez une pause à Confluences aux alentours de 12h jusqu'à 13h.<br><br>📍 RDV au 86 Route de Genas 69003 Lyon à la date que vous aurez choisie.<br><br>Cordialement,<br><br>FTRANSPORT<br>Centre de formation<br>86 Route de Genas 69003 Lyon<br>📞 04.28.29.60.91<br>Sur rendez-vous`;
                                          try {
                                            const noteHTML = await candidateNotes.emailNote(a.id);
                                            const { error } = await supabase.functions.invoke('sync-outlook-emails', {
                                              body: { action: 'send', userEmail: 'contact@ftransport.fr', to: a.email, subject, body: noteHTML + body, apprenantId: a.id }
                                            });
                                            if (error) throw error;
                                            toast.success(`Email envoyé à ${a.prenom} ${a.nom}`);
                                          } catch (err: any) {
                                            toast.error(`Erreur: ${err.message || 'Échec envoi'}`);
                                          }
                                        }}>Envoyer</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                                {a.telephone && !hasReservation && (
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-7 w-7" title={`SMS à ${a.prenom}`}>
                                        <MessageSquare className="h-3.5 w-3.5 text-amber-600" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent className="max-w-lg">
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Envoyer un SMS TAXI à {a.prenom} {a.nom}</AlertDialogTitle>
                                        <AlertDialogDescription asChild>
                                          <div className="space-y-2 text-sm">
                                            <p>Envoyer un SMS de relance à <strong>{a.telephone}</strong> ?</p>
                                            <div className="bg-muted p-3 rounded text-xs">
                                              <p className="font-medium mb-1">Message :</p>
                                              <p>Bonjour, vous n'avez pas encore choisi votre date de formation pratique TAXI. Reservez ici: [lien]. Attention, il n'y aura pas d'autres dates. Tel: 04.28.29.60.91</p>
                                            </div>
                                          </div>
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                                        <AlertDialogAction onClick={async () => {
                                          try {
                                            const bookingUrl = getBookingUrl(a.id, 'taxi');
                                            const message = `Bonjour, vous n'avez pas encore choisi votre date de formation pratique TAXI. Reservez ici: ${bookingUrl} Attention, il n'y aura pas d'autres dates. Tel: 04.28.29.60.91`;
                                            const { data, error } = await supabase.functions.invoke('send-sms-ovh', {
                                              body: { receivers: [a.telephone!], message, sender: 'FTRANSPORT' },
                                            });
                                            if (error || !data?.success) throw new Error(error?.message || 'Échec SMS');
                                            toast.success(`SMS envoyé à ${a.prenom} ${a.nom}`);
                                          } catch (err: any) {
                                            toast.error(`Erreur SMS: ${err.message || 'Échec'}`);
                                          }
                                        }}>Envoyer le SMS</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                                {extraCandidatsFormation.includes(a.id) && (
                                  <Button variant="ghost" size="icon" className="h-7 w-7" title="Retirer" onClick={() => handleRemoveExtraFromFormationList(a)}>
                                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                  </Button>
                                )}
                                {!extraCandidatsFormation.includes(a.id) && (
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-7 w-7" title={`Retirer ${a.prenom} ${a.nom} de la liste`}>
                                        <UserX className="h-3.5 w-3.5 text-red-500" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Retirer {a.prenom} {a.nom} ?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          Cette action retire <strong>{a.nom} {a.prenom}</strong> uniquement de la liste des candidats à former pour cette période. L'apprenant reste dans le CRM et ses résultats ne sont pas modifiés.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                                        <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => handleRemoveFromFormationList(a)}>Retirer</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                                 {reservation && (
                                   <AlertDialog>
                                     <AlertDialogTrigger asChild>
                                       <Button variant="ghost" size="icon" className="h-7 w-7" title="Annuler la réservation">
                                         <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                       </Button>
                                     </AlertDialogTrigger>
                                     <AlertDialogContent>
                                       <AlertDialogHeader>
                                         <AlertDialogTitle>Annuler la réservation ?</AlertDialogTitle>
                                         <AlertDialogDescription>
                                           Supprimer la réservation du {reservation.date_choisie} pour <strong>{a.nom} {a.prenom}</strong> ? L'élève pourra rechoisir une date.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Non</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => handleCancelReservation(a.id, `${a.nom} ${a.prenom}`)}>Oui, annuler</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                )}
                                <FormationPratiqueDateSelect
                                  dates={taxiCalendarDates}
                                  value={reservation?.date_choisie ?? dateSessionPratique}
                                  nom={`${a.prenom} ${a.nom}`}
                                  onConfirm={date => handleAssignDate(a.id, `${a.nom} ${a.prenom}`, date, 'taxi')}
                                />
                              </div>
                            </TableCell>
                          </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="mt-3 p-3 bg-amber-50 rounded-lg space-y-1">
                    <p className="text-sm font-bold text-amber-800">Total TAXI à former : {taxiList.length}</p>
                    <p className="text-sm text-amber-700">{maxPerDay} candidats/jour → <strong>{joursTAXI} jour(s)</strong> de formation nécessaires</p>
                  </div>
                </div>
              </div>

              {erreurPreuvesPratique && (
                <p role="alert" className="mt-4 rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
                  Les signatures pratiques n'ont pas pu être relues. Rechargez la page avant de classer ou contacter les candidats.
                </p>
              )}
              <div className="mt-4 p-4 bg-muted/50 rounded-lg flex items-center justify-between">
                <p className="text-sm font-semibold">Total général : {tousAFormer.length} candidat(s) à former</p>
                <p className="text-sm text-muted-foreground">
                  {vtcList.length} VTC ({joursVTC}j) + {taxiList.length} TAXI ({joursTAXI}j)
                </p>
              </div>
              {(() => {
                const horsListe = (apprenants || []).filter(a =>
                  !(a as any).deleted_at &&
                  hasEligibleTheoryStatus((a as any).resultat_examen) &&
                  !tousAFormer.some(r => r.id === a.id)
                );
                if (horsListe.length === 0) return null;
                const nbDeja = horsListe.filter(a => dejaFormesSet.has(a.id)).length;
                const nbRetires = horsListe.filter(a => !dejaFormesSet.has(a.id) && removedFormationSet.has(a.id)).length;
                const nbAutre = horsListe.length - nbDeja - nbRetires;
                return (
                  <details open className="mt-3 p-4 rounded-lg border bg-muted/30">
                    <summary className="cursor-pointer text-sm font-semibold">
                      {tousAFormer.length + horsListe.length} réussis = {tousAFormer.length} à former + {horsListe.length} non inclus
                      {' '}({nbDeja} pratique déjà faite, {nbRetires} retiré(s) manuellement, {nbAutre} autre filière)
                    </summary>
                    <ul className="mt-2 space-y-1 text-sm">
                      {horsListe.map(a => (
                        <li key={a.id} className="flex justify-between gap-2 border-b py-1">
                          <span>{a.nom} {a.prenom} <span className="text-muted-foreground">({a.type_apprenant})</span></span>
                          <span className="text-muted-foreground">
                            {dejaFormesSet.has(a.id) ? 'Pratique déjà effectuée (signée)' : removedFormationSet.has(a.id) ? 'Retiré manuellement' : 'Filière hors VTC/TAXI'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })()}
            </CardContent>
          </Card>
        );
      })()}

      <div id="anchor-test" className="scroll-mt-24" />
      {selectedExamDate && (
        <TestReservationPratique
          examDate={selectedExamDate}
          datePratique={selectedDatePratique}
          buildUrl={(id, type) => buildPratiqueReservationUrl(id, type, selectedExamDate, selectedDatePratique)}
        />
      )}

      <div id="anchor-planning" className="scroll-mt-24" />
      {/* Planning formation pratique - from reservations + computed fallback */}
      {(() => {
        // Le planning est toujours affiché, même vide ou si des résultats manquent encore.

        const dayNames = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
        const monthNames = ['jan', 'fév', 'mar', 'avr', 'mai', 'jun', 'jul', 'aoû', 'sep', 'oct', 'nov', 'déc'];

        // Build apprenant map
        const appMap: Record<string, { id: string; nom: string; prenom: string; type_apprenant: string | null; telephone?: string | null; email?: string | null }> = {};
        (allApprenants || []).forEach(a => { appMap[a.id] = a; });
        // Élève fictif TEST (masqué des listes par la règle des comptes de test) : afficher son nom dans le planning.
        if (!appMap[TEST_PRATIQUE.id]) appMap[TEST_PRATIQUE.id] = { id: TEST_PRATIQUE.id, nom: TEST_PRATIQUE.nom, prenom: TEST_PRATIQUE.prenom, type_apprenant: 'vtc', email: TEST_PRATIQUE.email, telephone: '' };

        // Reuse the same candidate list as "Candidats à former" section: only theory successes.
        const dejaFormesSetP = new Set(dejaFormesPratique || []);
        const removedFormationSetP = new Set(removedCandidatsFormation);
        const paTypesP = ['pa-vtc', 'pa-taxi'];
        const rpTypesP = ['rp-vtc', 'rp-taxi'];
        const hasEligibleTheoryStatusP = (resultat: string | null | undefined) => {
          const value = (resultat || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim()
            .replace(/[^a-z_]/g, '');
          return ['oui', 'admis', 'admise', 'reussi', 'reussie'].includes(value);
        };
        const reussisFormationP = apprenants?.filter(a => 
          (a as any).resultat_examen === 'oui' && 
          !rpTypesP.includes((a.type_apprenant || '').toLowerCase()) &&
          !dejaFormesSetP.has(a.id) &&
          !removedFormationSetP.has(a.id)
        ) || [];
        const paFormationP = (allApprenants || []).filter(a => 
          paTypesP.includes((a.type_apprenant || '').toLowerCase()) && 
          a.date_examen_theorique?.includes(selectedExamDate) &&
          (a as any).resultat_examen === 'oui' &&
          !reussisFormationP.some(r => r.id === a.id) &&
          !dejaFormesSetP.has(a.id) &&
          !removedFormationSetP.has(a.id)
        );
        const deplacesFormationP = (allApprenants ?? []).filter(a => deplacesNouvelleSession.has(a.id)
          && !reussisFormationP.some(r => r.id === a.id) && !paFormationP.some(r => r.id === a.id)
          && !dejaFormesSetP.has(a.id) && !removedFormationSetP.has(a.id) && !(a as any).deleted_at);
        const echouesPratiqueFormationP = (allApprenants || []).filter(a =>
          (a as any).resultat_examen_pratique === 'non' &&
          hasEligibleTheoryStatusP((a as any).resultat_examen) &&
          !reussisFormationP.some(r => r.id === a.id) &&
          !paFormationP.some(r => r.id === a.id) &&
          !deplacesFormationP.some(r => r.id === a.id) &&
          !dejaFormesSetP.has(a.id) &&
          !removedFormationSetP.has(a.id)
        );
        const extraFormationP = (allApprenants || []).filter(a =>
          extraCandidatsFormation.includes(a.id) &&
          !reussisFormationP.some(r => r.id === a.id) &&
          !paFormationP.some(r => r.id === a.id) &&
          !deplacesFormationP.some(r => r.id === a.id) &&
          !echouesPratiqueFormationP.some(r => r.id === a.id) &&
          !removedFormationSetP.has(a.id)
        );
        const tousPlanning = [...reussisFormationP, ...paFormationP, ...deplacesFormationP, ...echouesPratiqueFormationP, ...extraFormationP];
        const tousPlanningIds = new Set(tousPlanning.map(a => a.id));

        // IDs who have a reservation — only keep those still in tousPlanning (for unreserved count)
        const filteredReservations = (reservationsPratique || []).filter(r => tousPlanningIds.has(r.apprenant_id));
        const reservedIds = new Set(filteredReservations.map(r => r.apprenant_id));

        // Group ALL reservations by date (do NOT filter — admin must see every reserved candidate,
        // even those not currently in tousPlanning, to detect overbookings / forgotten people)
        const byDate: Record<string, { vtc: any[]; taxi: any[] }> = {};
        (reservationsPratique || []).forEach(r => {
          if (!byDate[r.date_choisie]) byDate[r.date_choisie] = { vtc: [], taxi: [] };
          const baseApp = appMap[r.apprenant_id] || { id: r.apprenant_id, nom: '?', prenom: '?', type_apprenant: null, telephone: '', email: '' };
          const app = { ...baseApp, _creneau: (r as any).creneau || 'journee', _createdAt: (r as any).created_at || null };
          if (String(r.type_formation).toLowerCase() === 'vtc') {
            byDate[r.date_choisie].vtc.push(app);
          } else {
            byDate[r.date_choisie].taxi.push(app);
          }
        });
        // Ordre d'inscription (les derniers inscrits en bas de liste)
        Object.values(byDate).forEach(d => {
          const byCreated = (a: any, b: any) => new Date(a._createdAt || 0).getTime() - new Date(b._createdAt || 0).getTime();
          d.vtc.sort(byCreated);
          d.taxi.sort(byCreated);
        });

        // Count unreserved candidates
        const unreservedVTCCount = tousPlanning.filter(a => isPracticeVTCType(a.type_apprenant) && !reservedIds.has(a.id)).length;
        const unreservedTAXICount = tousPlanning.filter(a => isPracticeTAXIType(a.type_apprenant) && !reservedIds.has(a.id)).length;

        // Generate weekdays from configurable date range
        const toKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const weekdays: Date[] = [];
        const start = new Date(planningStartDate + 'T00:00:00');
        const end = new Date(planningEndDate + 'T00:00:00');
        let cur = new Date(start);
        while (cur <= end) {
          const key = toKey(cur);
          if (!excludedDays.includes(key) && !occupiedDays.has(key)) {
            weekdays.push(new Date(cur));
          }
          cur.setDate(cur.getDate() + 1);
        }
        if (weekdays.length === 0) {
          cur = new Date(start);
          while (cur <= end) {
            const key = toKey(cur);
            if (!excludedDays.includes(key)) {
              weekdays.push(new Date(cur));
            }
            cur.setDate(cur.getDate() + 1);
          }
        }
        // Add extra days (priorité absolue : même si exclus ou occupés)
        extraDays.forEach(ed => {
          if (!weekdays.some(d => toKey(d) === ed)) {
            weekdays.push(new Date(ed + 'T00:00:00'));
          }
        });

        weekdays.sort((a, b) => a.getTime() - b.getTime());

        const totalVTC = tousPlanning.filter(a => isPracticeVTCType(a.type_apprenant)).length;
        const totalTAXI = tousPlanning.filter(a => isPracticeTAXIType(a.type_apprenant)).length;
        const totalReserved = (reservationsPratique || []).length;

        // Helper: get max for a specific day
        const getMax = (key: string) => maxPerDayMap[key] || maxPerDay;

        // Auto-assign day types: VTC first, then TAXI based on candidate counts
        // With per-day max, we greedily assign days
        // Manual overrides (set via per-day type selector) take precedence
        const getOverride = (key: string): 'vtc' | 'taxi' | 'libre' | undefined => {
          const v = dayTimeSlots[key];
          if (v && typeof v === 'object' && (v as any).type) {
            const t = (v as any).type;
            if (t === 'vtc' || t === 'taxi' || t === 'libre') return t;
          }
          return undefined;
        };
        const hasManualVTC = weekdays.some(d => getOverride(toKey(d)) === 'vtc');
        const hasManualTAXI = weekdays.some(d => getOverride(toKey(d)) === 'taxi');
        let vtcRemaining = totalVTC;
        let taxiRemaining = totalTAXI;
        const dayTypeMap: Record<string, 'vtc' | 'taxi' | 'libre'> = {};
        const dayCapacity: Record<string, number> = {};
        let vtcPlaces = 0;
        let taxiPlaces = 0;

        // Pass 0: apply manual overrides and subtract their capacity
        for (const d of weekdays) {
          const key = toKey(d);
          const cap = getMax(key);
          dayCapacity[key] = cap;
          const ov = getOverride(key);
          if (ov) {
            dayTypeMap[key] = ov;
            if (ov === 'vtc') { vtcPlaces += cap; vtcRemaining -= cap; }
            else if (ov === 'taxi') { taxiPlaces += cap; taxiRemaining -= cap; }
          }
        }
        // First pass: assign VTC days only when no manual VTC day was chosen.
        // If admin selected VTC days in the "Formation" dropdown, those are definitive.
        for (const d of weekdays) {
          const key = toKey(d);
          if (dayTypeMap[key]) continue;
          const cap = dayCapacity[key];
          if (!hasManualVTC && vtcRemaining > 0) {
            dayTypeMap[key] = 'vtc';
            vtcPlaces += cap;
            vtcRemaining -= cap;
          }
        }
        // Second pass: assign TAXI days only when no manual TAXI day was chosen.
        // If admin selected TAXI days in the "Formation" dropdown, those are definitive.
        for (const d of weekdays) {
          const key = toKey(d);
          if (dayTypeMap[key]) continue;
          const cap = dayCapacity[key];
          if (!hasManualTAXI && taxiRemaining > 0) {
            dayTypeMap[key] = 'taxi';
            taxiPlaces += cap;
            taxiRemaining -= cap;
          } else {
            dayTypeMap[key] = 'libre';
          }
        }
        
        const vtcDaysNeeded = joursFormationPratique(totalVTC, maxPerDay);
        const taxiDaysNeeded = joursFormationPratique(totalTAXI, maxPerDay);
        const ecartsJours = ecartsJoursPratique(Object.values(dayTypeMap), vtcDaysNeeded, taxiDaysNeeded);
        const numerosJours = numerosJoursPratique(dayTypeMap);
        const vtcRestant = Math.max(0, totalVTC - vtcPlaces);
        const taxiRestant = Math.max(0, totalTAXI - taxiPlaces);

        // Group by week
        const weeks: Date[][] = [];
        let currentWeek: Date[] = [];
        weekdays.forEach((d, i) => {
          currentWeek.push(d);
          if (d.getDay() === 0 || i === weekdays.length - 1) {
            weeks.push(currentWeek);
            currentWeek = [];
          }
        });

        const formatDateLabel = (dateStr: string) => {
          const d = new Date(dateStr + 'T00:00:00');
          return `${dayNames[d.getDay()]} ${d.getDate()} ${monthNames[d.getMonth()]}`;
        };

        const fsPlanning = sectionFullscreen('planning');
        const compactDayKey = weekdays.some(day => toKey(day) === planningCompactDayKey)
          ? planningCompactDayKey
          : (weekdays[0] ? toKey(weekdays[0]) : "");
        const compactDayIndex = Math.max(0, weekdays.findIndex(day => toKey(day) === compactDayKey));
        const selectCompactDay = (index: number) => {
          const day = weekdays[index];
          if (day) setPlanningCompactDayKey(toKey(day));
        };

        return (
          <Card data-planning-section className={fsPlanning.className("min-w-0 border-l-4 border-l-emerald-500")}>
            <CardHeader className="p-4 sm:p-6">
              <CardTitle className="flex items-start justify-between gap-3 lg:items-center">
                <span className="flex min-w-0 items-center gap-2 text-lg leading-tight sm:text-2xl lg:leading-none">
                  <Calendar className="h-5 w-5 shrink-0 text-emerald-600" />
                  Planning formation pratique
                </span>
                {fsPlanning.button}
              </CardTitle>
              <p role="status" className={`text-xs ${planningSaveStatus === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>
                {loadedPlanningKey !== `${selectedExamDate}::${selectedDatePratique}` ? 'Chargement des choix…' : planningSaveStatus === 'saving' ? 'Enregistrement des choix…' : planningSaveStatus === 'error' ? 'Choix non enregistrés — réessayez votre choix' : 'Choix enregistrés'}
              </p>
              <p className="text-sm text-muted-foreground">
                VTC : {totalVTC} candidats ({vtcDaysNeeded}j) • TAXI : {totalTAXI} candidats ({taxiDaysNeeded}j) • {weekdays.length} jours disponibles • {totalReserved} réservation(s) • {vtcPlaces} places VTC / {taxiPlaces} places TAXI
              </p>
              {(vtcRestant > 0 || taxiRestant > 0) && (
                <p className="text-sm font-bold text-destructive mt-1">
                  ⚠️ Seulement {weekdays.length} jours au calendrier ({vtcDaysNeeded + taxiDaysNeeded}j nécessaires) — 
                  {vtcRestant > 0 && <span> {vtcRestant} VTC</span>}
                  {vtcRestant > 0 && taxiRestant > 0 && <span> et</span>}
                  {taxiRestant > 0 && <span> {taxiRestant} TAXI</span>}
                  {' '}ne rentrent pas dans le planning !
                </p>
              )}
            </CardHeader>
            <CardContent className="min-w-0 space-y-6 p-4 pt-0 sm:p-6 sm:pt-0">
              {/* Date range controls */}
              <div className="min-w-0 rounded-lg bg-muted/30 p-3 space-y-3 sm:p-4">
                <CapacitePratiqueSelect id="capacite-planning-formation" value={maxPerDay} disabled={loadedPlanningKey !== `${selectedExamDate}::${selectedDatePratique}`} onChange={handleCapacityChange} />
                <p className="text-sm font-semibold flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Configuration des dates de formation
                </p>
                <div className="flex min-w-0 flex-col items-stretch gap-3 lg:flex-row lg:items-center lg:flex-wrap">
                  <div className="flex min-w-0 flex-col items-stretch gap-1.5 lg:flex-row lg:items-center lg:gap-2">
                    <Label className="text-xs whitespace-nowrap">Du</Label>
                    <Input 
                      type="date" 
                      value={planningStartDate} 
                      disabled={!planningDatesUnlocked}
                      onChange={(e) => { planningBoundsEditedRef.current = true; setPlanningStartDate(e.target.value); }}
                      className="h-10 w-full min-w-0 text-sm lg:h-8 lg:w-40"
                    />
                  </div>
                  <div className="flex min-w-0 flex-col items-stretch gap-1.5 lg:flex-row lg:items-center lg:gap-2">
                    <Label className="text-xs whitespace-nowrap">Au</Label>
                    <Input 
                      type="date" 
                      value={planningEndDate} 
                      disabled={!planningDatesUnlocked}
                      onChange={(e) => { planningBoundsEditedRef.current = true; setPlanningEndDate(e.target.value); }}
                      className="h-10 w-full min-w-0 text-sm lg:h-8 lg:w-40"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={planningDatesUnlocked ? "default" : "outline"}
                    className="h-10 w-full lg:h-8 lg:w-auto"
                    onClick={() => setPlanningDatesUnlocked((v) => !v)}
                  >
                    {planningDatesUnlocked ? "🔓 Figer les dates" : "🔒 Dates figées — Modifier"}
                  </Button>
                  {!isValidPlanningBounds(planningStartDate, planningEndDate) && (
                    <span className="text-xs font-semibold text-destructive">
                      Dates non enregistrées : la date « Du » doit être avant la date « Au ».
                    </span>
                  )}
                  <div className="flex min-w-0 flex-col items-stretch gap-1.5 lg:flex-row lg:items-center lg:gap-2">
                    <Label className="text-xs whitespace-nowrap">Ajouter un jour :</Label>
                    <Input 
                      type="date" 
                      value={newExtraDay} 
                      onChange={(e) => setNewExtraDay(e.target.value)}
                      className="h-10 w-full min-w-0 text-sm lg:h-8 lg:w-40"
                    />
                    <Button 
                      size="sm" 
                      variant="outline" 
                      className="h-10 w-full gap-1 text-sm lg:h-8 lg:w-auto lg:text-xs"
                      disabled={!newExtraDay}
                      onClick={() => {
                        if (newExtraDay && !extraDays.includes(newExtraDay)) {
                          setExtraDays(prev => [...prev, newExtraDay]);
                          // Un jour ajouté manuellement prime sur un jour supprimé
                          setExcludedDays(prev => prev.filter(x => x !== newExtraDay));
                          setNewExtraDay("");
                          toast.success(`Jour ajouté : ${formatDateLabel(newExtraDay)}`);
                        }
                      }}

                    >
                      <Plus className="h-3 w-3" /> Ajouter
                    </Button>
                  </div>
                </div>
                {/* Show excluded days */}
                {excludedDays.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="text-xs text-muted-foreground">Jours supprimés :</span>
                    {excludedDays.map(d => (
                      <Badge key={d} variant="outline" className="text-xs gap-1 border-red-300 text-red-700">
                        {formatDateLabel(d)}
                        <button onClick={() => setExcludedDays(prev => prev.filter(x => x !== d))} className="hover:text-red-900">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
                {/* Show extra days */}
                {extraDays.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    <span className="text-xs text-muted-foreground">Jours ajoutés :</span>
                    {extraDays.map(d => (
                      <Badge key={d} variant="outline" className="text-xs gap-1 border-green-300 text-green-700">
                        {formatDateLabel(d)}
                        <button onClick={() => setExtraDays(prev => prev.filter(x => x !== d))} className="hover:text-green-900">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
                {/* Show occupied days (sessions existantes) */}
                {occupiedDays.size > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    <span className="text-xs text-muted-foreground">Jours occupés (sessions existantes) :</span>
                    {[...occupiedDays].sort().filter(d => {
                      const dd = new Date(d + 'T00:00:00');
                      return dd >= new Date(planningStartDate + 'T00:00:00') && dd <= new Date(planningEndDate + 'T00:00:00');
                    }).map(d => {
                      const session = existingSessions?.find(s => {
                        const sd = new Date(s.date_debut + 'T00:00:00');
                        const ed = new Date(s.date_fin + 'T00:00:00');
                        const dd = new Date(d + 'T00:00:00');
                        return dd >= sd && dd <= ed;
                      });
                      return (
                        <Badge key={d} variant="outline" className="text-xs gap-1 border-orange-300 text-orange-700">
                          {formatDateLabel(d)} {session?.nom ? `(${session.nom})` : ''}
                        </Badge>
                      );
                    })}
                  </div>
                )}
              </div>

              <EntrainementSansExamenAlerte reservations={reservationsPratique as any} debut={planningStartDate} fin={planningEndDate} />

              {weekdays.length > 0 && (
                <nav aria-label="Navigation entre les journées du planning" className="min-w-0 space-y-3 rounded-lg border bg-muted/20 p-3 lg:hidden">
                  <div className="min-w-0 space-y-1.5">
                    <Label htmlFor="planning-compact-day">Journée affichée</Label>
                    <select
                      id="planning-compact-day"
                      aria-label="Choisir une journée du planning"
                      value={compactDayKey}
                      onChange={(event) => setPlanningCompactDayKey(event.target.value)}
                      className="h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {weekdays.map((day, index) => {
                        const key = toKey(day);
                        return (
                          <option key={key} value={key}>
                            {index + 1}/{weekdays.length} — {new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(day)}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 min-w-0 px-2 text-sm"
                      disabled={compactDayIndex === 0}
                      onClick={() => selectCompactDay(compactDayIndex - 1)}
                    >
                      ← Précédente
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 min-w-0 px-2 text-sm"
                      disabled={compactDayIndex >= weekdays.length - 1}
                      onClick={() => selectCompactDay(compactDayIndex + 1)}
                    >
                      Suivante →
                    </Button>
                  </div>
                  <p aria-live="polite" className="text-center text-xs text-muted-foreground">
                    Journée {compactDayIndex + 1} sur {weekdays.length}
                  </p>
                </nav>
              )}

              {weeks.map((week, wi) => (
                <div key={wi} className={week.some(day => toKey(day) === compactDayKey) ? "min-w-0 lg:block" : "hidden min-w-0 lg:block"}>
                  <h4 className="mb-2 hidden text-sm font-semibold text-muted-foreground lg:block">Semaine {wi + 1}</h4>
                  <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-7 lg:gap-2">
                    {Array.from({ length: ((week[0].getDay() + 6) % 7) }).map((_, i) => (
                      <div key={`empty-start-${i}`} className="hidden rounded-lg bg-muted/20 lg:block" />
                    ))}
                    {week.map(day => {
                      const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
                      const dayData = byDate[key];
                      const vtcReserved = dayData?.vtc || [];
                      const taxiReserved = dayData?.taxi || [];
                      const expectedType = dayTypeMap[key];
                      const hasReservations = vtcReserved.length > 0 || taxiReserved.length > 0;
                      const dayMax = maxPerDayMap[key] || maxPerDay;
                      const vtcOverbooked = vtcReserved.length > dayMax;
                      const taxiOverbooked = taxiReserved.length > dayMax;
                      const daySlot = typeof dayTimeSlots[key] === 'object' ? (dayTimeSlots[key] as any) : {};
                      const horairesFeuille = creneauxFeuillePratique(dayTimeSlots[key]);
                      const dayFormateur: string | undefined = daySlot?.formateur;
                       const dayScheduleMode = (daySlot?.horaireMode && daySlot.horaireMode !== '9-12_13-17' ? daySlot.horaireMode : null) || (
                         (daySlot?.matin || '9h-12h') === '9h-12h' && (daySlot?.apresmidi || '13h-16h') === '13h-16h'
                           ? '9-12_13-16'
                           : 'custom'
                       );
                      const downloadEmargement = async (formation: 'vtc' | 'taxi', candidats: any[]) => {
                        const sigs = await fetchPratiqueSignatures(
                          key,
                          candidats.map((c) => c.apprenant_id || c.id).filter(Boolean),
                        );
                        generateEmargementPratiquePDF(
                          new Date(key + 'T00:00:00'),
                          formation,
                          candidats.map((c) => ({
                            nom: c.nom || '',
                            prenom: c.prenom || '',
                            telephone: c.telephone || '',
                            email: c.email || '',
                            signatureMatin: sigs[c.apprenant_id || c.id]?.matin || null,
                            signatureApresMidi: sigs[c.apprenant_id || c.id]?.apres_midi || null,
                            absentMatin: sigs[c.apprenant_id || c.id]?.matinAbsent,
                            absentApresMidi: sigs[c.apprenant_id || c.id]?.apresMidiAbsent,
                          })),
                          resolvePratiqueDayCreneaux(dayTimeSlots[key], formation),
                          dayFormateur || 'Naoufal GUENICHI'
                        );
                      };

                      return (
                        <div data-testid={`planning-day-${key}`} data-planning-day={key} key={key} className={`group/day relative min-h-[120px] w-full min-w-0 rounded-lg border p-4 lg:p-2 ${key === compactDayKey ? "block" : "hidden"} lg:block ${(hasReservations || expectedType !== 'libre') ? 'bg-background' : 'bg-muted/30'} ${(vtcOverbooked || taxiOverbooked) ? 'border-destructive bg-destructive/5' : ''}`}>
                          <div className="mb-2 flex items-center justify-center gap-2 border-b pb-2 text-center text-sm font-bold lg:mb-1 lg:gap-1 lg:pb-1 lg:text-xs">
                            <span className="min-w-0">{new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(day)}</span>
                            <button 
                              onClick={() => {
                                setExcludedDays(prev => [...prev, key]);
                                toast.success(`Jour supprimé : ${dayNames[day.getDay()]} ${day.getDate()} ${monthNames[day.getMonth()]}`);
                              }}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-destructive transition-opacity hover:bg-destructive/10 lg:h-4 lg:w-4 lg:rounded-none lg:text-red-400 lg:opacity-0 lg:hover:bg-transparent lg:hover:text-red-600 lg:group-hover/day:opacity-100"
                              title="Supprimer ce jour"
                              aria-label={`Supprimer la journée du ${formatDateLabel(key)}`}
                            >
                              <X className="h-4 w-4 lg:h-3 lg:w-3" />
                            </button>
                          </div>

                          <div className="mb-3 text-center text-sm font-semibold text-foreground lg:mb-2 lg:text-xs">
                            {expectedType === 'libre' ? 'Jour libre' : `${numerosJours[key] === 1 ? '1er' : `${numerosJours[key]}e`} jour ${expectedType.toUpperCase()}`}
                          </div>

                          {/* Résumé occupation & créneaux */}
                          {(() => {
                            const all = [...vtcReserved, ...taxiReserved];
                            const total = all.length;
                            const restantes = Math.max(0, dayMax - total);
                            const nbMatin = all.filter((a: any) => a._creneau === 'matin' || !a._creneau || a._creneau === 'journee').length;
                            const nbPm = all.filter((a: any) => a._creneau === 'apresmidi' || !a._creneau || a._creneau === 'journee').length;
                            const pct = Math.min(100, Math.round((total / Math.max(1, dayMax)) * 100));
                            const full = total >= dayMax;
                            return (
                              <div className="mb-3 space-y-2 rounded-md border bg-muted/40 px-3 py-2 lg:mb-1.5 lg:space-y-1 lg:px-1.5 lg:py-1">
                                <div className="flex items-center justify-between gap-2 text-xs font-semibold lg:text-[9px]">
                                  <span className="text-muted-foreground">{total}/{dayMax} inscrits</span>
                                  <span className={total > dayMax ? "text-destructive" : full ? "text-orange-600" : "text-emerald-600"}>
                                    {total > dayMax ? "Surbooké" : full ? "Complet" : `${restantes} place${restantes > 1 ? "s" : ""}`}
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-background overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${total > dayMax ? "bg-destructive" : full ? "bg-orange-500" : "bg-emerald-500"}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground lg:text-[9px]">
                                  {horairesFeuille.matin && <span>☀️ {horairesFeuille.matin} · {nbMatin}</span>}
                                  {horairesFeuille.apresmidi && <span>🌙 {horairesFeuille.apresmidi} · {nbPm}</span>}
                                </div>
                              </div>
                            );
                          })()}


                          {/* Per-day max + formation type + time slot */}
                          <div className="mb-4 flex w-full min-w-0 flex-col items-stretch gap-3 lg:mb-1 lg:flex-row lg:items-center lg:justify-center lg:gap-2 lg:flex-wrap">
                            <div className="flex w-full min-w-0 flex-col items-stretch gap-1.5 lg:w-auto lg:flex-row lg:items-center lg:gap-1">
                              <Label className="text-xs text-muted-foreground lg:text-[9px]"><span className="lg:hidden">Capacité maximale</span><span className="hidden lg:inline">Max:</span></Label>
                              <input
                                type="number"
                                min={1}
                                max={10}
                                value={maxPerDayMap[key] || maxPerDay}
                                onChange={(e) => {
                                  const val = Math.max(1, parseInt(e.target.value) || 1);
                                  setMaxPerDayMap(prev => ({ ...prev, [key]: val }));
                                }}
                                aria-label={`Capacité maximale du ${formatDateLabel(key)}`}
                                className="h-10 w-full min-w-0 rounded border bg-muted/50 px-3 text-left text-sm focus:outline-none focus:ring-1 focus:ring-primary lg:h-5 lg:w-10 lg:px-0 lg:text-center lg:text-[10px]"
                              />
                            </div>
                            <div className="flex w-full min-w-0 flex-col items-stretch gap-1.5 lg:w-auto lg:flex-row lg:items-center lg:gap-1">
                              <Label className="text-xs font-semibold text-foreground lg:text-[8px]"><span className="lg:hidden">Formation</span><span className="hidden lg:inline">Formation:</span></Label>
                              <select
                                value={(typeof dayTimeSlots[key] === 'object' ? (dayTimeSlots[key] as any)?.type : '') || ''}
                                onChange={(e) => setDayTimeSlots(prev => {
                                  const current = typeof prev[key] === 'object' ? { ...(prev[key] as any) } : {};
                                  if (e.target.value) current.type = e.target.value;
                                  else delete current.type;
                                  const next = { ...prev, [key]: current };
                                  void saveDayTimeSlotsNow(next);
                                  return next;
                                })}
                                className="h-10 w-full min-w-0 rounded border bg-background px-3 text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-primary lg:h-5 lg:min-w-[72px] lg:px-1 lg:text-[9px]"
                                title="Choisir la formation de ce jour"
                                aria-label={`Formation du ${formatDateLabel(key)}`}
                              >
                                <option value="">Auto</option>
                                <option value="vtc">VTC</option>
                                <option value="taxi">TAXI</option>
                                <option value="libre">Libre</option>
                              </select>
                            </div>
                            <div className="flex w-full min-w-0 flex-col items-stretch gap-1.5 lg:flex-row lg:items-center lg:gap-1">
                              <Label className="text-xs text-muted-foreground lg:text-[8px]"><span className="lg:hidden">Horaires</span><span className="hidden lg:inline">Horaires:</span></Label>
                              <select
                                value={dayScheduleMode}
                                onChange={(e) => setDayTimeSlots(prev => {
                                  const current = typeof prev[key] === 'object' ? prev[key] as any : {};
                                  const mode = e.target.value;
                                  const hours = mode === '9-12_13-16'
                                      ? { matin: '9h-12h', apresmidi: '13h-16h' }
                                      : creneauxFeuillePratique(current);
                                  const next = { ...prev, [key]: { ...current, ...hours, horaireMode: mode } };
                                  void saveDayTimeSlotsNow(next);
                                  return next;
                                })}
                                className="h-10 w-full min-w-0 rounded border bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary lg:h-6 lg:flex-1 lg:px-1 lg:text-[9px]"
                                title="Choisir les horaires de cette journée"
                                aria-label={`Horaires du ${formatDateLabel(key)}`}
                              >
                                <option value="9-12_13-16">9h–12h / 13h–16h</option>
                                <option value="custom">Horaires personnalisés</option>
                              </select>
                            </div>
                            {dayScheduleMode === 'custom' && (
                              <div className="grid w-full min-w-0 grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-1">
                                <input
                                  type="text"
                                  aria-label={`Horaire du matin ${key}`}
                                  placeholder="Matin, ex. 9h-12h"
                                  value={daySlot?.matin || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDayTimeSlots(prev => {
                                      const current = typeof prev[key] === 'object' ? prev[key] as any : {};
                                      const next = { ...prev, [key]: { ...current, matin: val, horaireMode: 'custom' } };
                                      saveDayTimeSlotsDebounced(next);
                                      return next;
                                    });
                                  }}
                                  className="h-10 min-w-0 rounded border bg-muted/50 px-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary lg:h-6 lg:px-1 lg:text-[9px]"
                                />
                                <input
                                  type="text"
                                  aria-label={`Horaire de l'après-midi ${key}`}
                                  placeholder="Après-midi, ex. 13h-16h"
                                  value={daySlot?.apresmidi || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDayTimeSlots(prev => {
                                      const current = typeof prev[key] === 'object' ? prev[key] as any : {};
                                      const next = { ...prev, [key]: { ...current, apresmidi: val, horaireMode: 'custom' } };
                                      saveDayTimeSlotsDebounced(next);
                                      return next;
                                    });
                                  }}
                                  className="h-10 min-w-0 rounded border bg-muted/50 px-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary lg:h-6 lg:px-1 lg:text-[9px]"
                                />
                              </div>
                            )}
                          </div>

                            <div className="mb-3 flex w-full min-w-0 flex-col items-stretch gap-1.5 lg:mb-0 lg:flex-row lg:items-center lg:gap-1">
                              <Label className="text-xs text-muted-foreground lg:text-[8px]"><span className="lg:hidden">Formateur</span><span className="hidden lg:inline">Formateur:</span></Label>
                              <select
                                value={dayFormateur || 'Naoufal GUENICHI'}
                                onChange={(e) => setDayTimeSlots(prev => {
                                  const current = typeof prev[key] === 'object' ? prev[key] as any : {};
                                  const next = { ...prev, [key]: { ...current, formateur: e.target.value || undefined } };
                                  void saveDayTimeSlotsNow(next);
                                  return next;
                                })}
                                className="h-10 w-full min-w-0 rounded border bg-muted/50 px-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary lg:h-5 lg:flex-1 lg:px-0.5 lg:text-[9px]"
                                title="Choisir le formateur pour l'émargement"
                                aria-label={`Formateur du ${formatDateLabel(key)}`}
                              >
                                <option value="">Auto</option>
                                <option value="Naoufal GUENICHI">Naoufal GUENICHI</option>
                                <option value="Rim TOUIL">Rim TOUIL</option>
                                <option value="Ismail AMAR">Ismail AMAR</option>
                                <option value="Mohamed DIALLO">Mohamed DIALLO</option>
                              </select>
                            </div>

                          {(typeof dayTimeSlots[key] === 'object' && (dayTimeSlots[key] as any)?.type) && (
                            <div className="mb-2 text-center text-xs font-semibold text-primary lg:mb-1 lg:text-[9px]">
                              Choix manuel : {String((dayTimeSlots[key] as any).type).toUpperCase()}
                            </div>
                          )}

                          {(vtcOverbooked || taxiOverbooked) && (
                            <div className="mb-1 space-y-1">
                              <div className="text-[10px] font-bold text-destructive text-center">
                                ⚠️ Max {dayMax} dépassé
                              </div>
                              {vtcOverbooked && (
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  className="h-10 w-full text-sm lg:h-6 lg:text-[9px]"
                                  onClick={() => handleReleaseSurplus(key, 'vtc', vtcReserved, dayMax)}
                                  title="Annule la réservation des derniers inscrits et leur demande de choisir une autre date"
                                >
                                  Libérer {vtcReserved.length - dayMax} VTC en trop
                                </Button>
                              )}
                              {taxiOverbooked && (
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  className="h-10 w-full text-sm lg:h-6 lg:text-[9px]"
                                  onClick={() => handleReleaseSurplus(key, 'taxi', taxiReserved, dayMax)}
                                  title="Annule la réservation des derniers inscrits et leur demande de choisir une autre date"
                                >
                                  Libérer {taxiReserved.length - dayMax} TAXI en trop
                                </Button>
                              )}
                            </div>
                          )}

                          {(expectedType === 'vtc' || vtcReserved.length > 0) && (
                            <div className="mb-2 space-y-1">
                              {vtcReserved.length > 0 && (
                                <>
                                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-blue-700 lg:text-[9px]">
                                    <span>VTC</span>
                                    <span>{vtcReserved.length}/{dayMax}</span>
                                  </div>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-10 w-full gap-2 text-sm lg:h-6 lg:gap-1 lg:text-[10px]"
                                    onClick={() => downloadEmargement('vtc', vtcReserved)}
                                  >
                                    <Download className="h-3 w-3" /> Émargement VTC
                                  </Button>
                                  <DeplacerPratiqueButton groupe candidats={vtcReserved.filter((a:any) => cmaDeplacementSelection.has(a.id))}
                                    reservations={(reservationsPratique ?? []).filter(r => vtcReserved.some((a:any) => a.id === r.apprenant_id && cmaDeplacementSelection.has(a.id)))}
                                    sourceExamen={selectedExamDate} sourcePeriode={selectedDatePratique} cibleExamen={sessionExamenSuivante?.date ?? null}
                                    onBusyChange={busy => { deplacementPratiqueEnCoursRef.current = busy; }} onConfirmed={handleDeplacementPratiqueConfirme} />
                                </>
                              )}
                              {vtcReserved.length > 0 ? vtcReserved.map((a: any, idx: number) => (
                                <div key={a.id} className={`mb-2 w-full min-w-0 rounded border p-3 text-sm lg:mb-1 lg:px-1.5 lg:py-1 lg:text-[11px] ${vtcOverbooked && idx >= dayMax ? 'bg-destructive/10 border-destructive/40 text-destructive' : 'bg-blue-100 border-blue-200'}`}>
                                  <div className="flex min-w-0 items-start gap-2 lg:gap-1">
                                    <span className="mt-[2px] shrink-0 text-xs font-bold opacity-60 lg:mt-[1px] lg:text-[9px]">{idx + 1}.</span>
                                    <Checkbox aria-label={`Sélectionner ${a.prenom} ${a.nom} pour déplacement`} checked={cmaDeplacementSelection.has(a.id)} onCheckedChange={checked => toggleCmaDeplacement(a.id, checked === true)} />
                                    <PratiqueApprenantLink apprenant={a} onOuvrir={onNavigateToApprenant} />
                                    <DeplacerPratiqueButton candidats={[a]} reservations={(reservationsPratique ?? []).filter(r => r.apprenant_id === a.id)}
                                      sourceExamen={selectedExamDate} sourcePeriode={selectedDatePratique} cibleExamen={sessionExamenSuivante?.date ?? null}
                                      onBusyChange={busy => { deplacementPratiqueEnCoursRef.current = busy; }} onConfirmed={handleDeplacementPratiqueConfirme} />
                                    <EdofValideBadge apprenantId={a.id} />
                                    <button onClick={() => handleCancelReservation(a.id, `${a.nom} ${a.prenom}`)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-red-500 hover:bg-destructive/10 hover:text-red-700 lg:h-4 lg:w-4 lg:rounded-none lg:hover:bg-transparent" title="Annuler" aria-label={`Annuler la réservation de ${a.nom} ${a.prenom}`}>
                                      <X className="h-4 w-4 lg:h-3 lg:w-3" />
                                    </button>
                                  </div>
                                  <div className="mt-2 flex min-w-0 items-center gap-2 lg:mt-1 lg:gap-1">
                                    <select
                                      value={a._creneau || 'journee'}
                                      onChange={(e) => handleAssignDate(a.id, `${a.nom} ${a.prenom}`, key, 'vtc', e.target.value as any)}
                                      className="h-10 min-w-0 flex-1 rounded border bg-white/80 px-2 text-sm lg:h-auto lg:px-1 lg:py-0 lg:text-[9px]"
                                      title="Créneau"
                                      aria-label={`Créneau de ${a.nom} ${a.prenom}`}
                                    >
                                      <option value="journee">Journée</option>
                                      <option value="matin">Matin</option>
                                      <option value="apresmidi">Après-midi</option>
                                    </select>
                                    <span className="text-[9px] shrink-0">{idx >= dayMax ? '⛔' : '✓'}</span>
                                  </div>
                                </div>
                              )) : (
                                <div className="text-xs text-muted-foreground italic lg:text-[10px]">En attente (max {dayMax})</div>
                              )}
                            </div>
                          )}

                          {(expectedType === 'taxi' || taxiReserved.length > 0) && (
                            <div className="mb-2 space-y-1">
                              {taxiReserved.length > 0 && (
                                <>
                                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-amber-700 lg:text-[9px]">
                                    <span>TAXI</span>
                                    <span>{taxiReserved.length}/{dayMax}</span>
                                  </div>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-10 w-full gap-2 text-sm lg:h-6 lg:gap-1 lg:text-[10px]"
                                    onClick={() => downloadEmargement('taxi', taxiReserved)}
                                  >
                                    <Download className="h-3 w-3" /> Émargement TAXI
                                  </Button>
                                  <DeplacerPratiqueButton groupe candidats={taxiReserved.filter((a:any) => cmaDeplacementSelection.has(a.id))}
                                    reservations={(reservationsPratique ?? []).filter(r => taxiReserved.some((a:any) => a.id === r.apprenant_id && cmaDeplacementSelection.has(a.id)))}
                                    sourceExamen={selectedExamDate} sourcePeriode={selectedDatePratique} cibleExamen={sessionExamenSuivante?.date ?? null}
                                    onBusyChange={busy => { deplacementPratiqueEnCoursRef.current = busy; }} onConfirmed={handleDeplacementPratiqueConfirme} />
                                </>
                              )}

                              {taxiReserved.length > 0 ? taxiReserved.map((a: any, idx: number) => (
                                <div key={a.id} className={`mb-2 w-full min-w-0 rounded border p-3 text-sm lg:mb-1 lg:px-1.5 lg:py-1 lg:text-[11px] ${taxiOverbooked && idx >= dayMax ? 'bg-destructive/10 border-destructive/40 text-destructive' : 'bg-amber-100 border-amber-200'}`}>
                                  <div className="flex min-w-0 items-start gap-2 lg:gap-1">
                                    <span className="mt-[2px] shrink-0 text-xs font-bold opacity-60 lg:mt-[1px] lg:text-[9px]">{idx + 1}.</span>
                                    <Checkbox aria-label={`Sélectionner ${a.prenom} ${a.nom} pour déplacement`} checked={cmaDeplacementSelection.has(a.id)} onCheckedChange={checked => toggleCmaDeplacement(a.id, checked === true)} />
                                    <PratiqueApprenantLink apprenant={a} onOuvrir={onNavigateToApprenant} />
                                    <DeplacerPratiqueButton candidats={[a]} reservations={(reservationsPratique ?? []).filter(r => r.apprenant_id === a.id)}
                                      sourceExamen={selectedExamDate} sourcePeriode={selectedDatePratique} cibleExamen={sessionExamenSuivante?.date ?? null}
                                      onBusyChange={busy => { deplacementPratiqueEnCoursRef.current = busy; }} onConfirmed={handleDeplacementPratiqueConfirme} />
                                    <EdofValideBadge apprenantId={a.id} />
                                    <button onClick={() => handleCancelReservation(a.id, `${a.nom} ${a.prenom}`)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-red-500 hover:bg-destructive/10 hover:text-red-700 lg:h-4 lg:w-4 lg:rounded-none lg:hover:bg-transparent" title="Annuler" aria-label={`Annuler la réservation de ${a.nom} ${a.prenom}`}>
                                      <X className="h-4 w-4 lg:h-3 lg:w-3" />
                                    </button>
                                  </div>
                                  <div className="mt-2 flex min-w-0 items-center gap-2 lg:mt-1 lg:gap-1">
                                    <select
                                      value={a._creneau || 'journee'}
                                      onChange={(e) => handleAssignDate(a.id, `${a.nom} ${a.prenom}`, key, 'taxi', e.target.value as any)}
                                      className="h-10 min-w-0 flex-1 rounded border bg-white/80 px-2 text-sm lg:h-auto lg:px-1 lg:py-0 lg:text-[9px]"
                                      title="Créneau"
                                      aria-label={`Créneau de ${a.nom} ${a.prenom}`}
                                    >
                                      <option value="journee">Journée</option>
                                      <option value="matin">Matin</option>
                                      <option value="apresmidi">Après-midi</option>
                                    </select>
                                    <span className="text-[9px] shrink-0">{idx >= dayMax ? '⛔' : '✓'}</span>
                                  </div>
                                </div>
                              )) : (
                                <div className="text-xs text-muted-foreground italic lg:text-[10px]">En attente (max {dayMax})</div>
                              )}

                            </div>
                          )}
                          {expectedType === 'libre' && !hasReservations && (
                            <div className="mt-4 text-center text-sm text-muted-foreground lg:text-[10px]">Libre</div>
                          )}

                          {/* Manual add candidate to this day */}
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="mt-2 h-10 w-full gap-2 text-sm text-primary hover:bg-primary/10 lg:mt-1 lg:h-6 lg:gap-1 lg:text-[10px]"
                              >
                                <Plus className="h-3 w-3" /> Ajouter
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-72 p-2" align="start">
                              <AddCandidateToDayPicker
                                allApprenants={allApprenants || []}
                                reservationsPratique={reservationsPratique || []}
                                defaultType={(expectedType === 'taxi' ? 'taxi' : 'vtc') as 'vtc' | 'taxi'}
                                onPick={(apprenant, typeFormation, creneau) =>
                                  handleAssignDate(apprenant.id, `${apprenant.nom} ${apprenant.prenom}`, key, typeFormation, creneau)
                                }
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                      );
                    })}
                    {Array.from({ length: 5 - week.length }).map((_, i) => (
                      <div key={`empty-${i}`} className="hidden min-h-[120px] rounded-lg border bg-muted/10 p-2 lg:block" />
                    ))}
                  </div>
                </div>
              ))}

              <div className="p-4 bg-success/10 rounded-lg flex flex-wrap gap-3 items-center justify-between">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-bold text-foreground">
                    VTC : {totalVTC} candidats ({vtcDaysNeeded}j) • TAXI : {totalTAXI} candidats ({taxiDaysNeeded}j) • {weekdays.length} jour(s) de formation
                  </p>
                  {(() => {
                    const besoin = (vtcDaysNeeded || 0) + (taxiDaysNeeded || 0);
                    const diff = weekdays.length - besoin;
                    return (
                      <p className={`text-sm font-semibold ${diff < 0 ? 'text-destructive' : 'text-foreground'}`}>
                        Besoin : {besoin} jour(s) • Planning : {weekdays.length} jour(s) •{' '}
                        {diff < 0 ? `Il manque ${-diff} jour(s)` : diff > 0 ? `${diff} jour(s) en trop` : 'Planning juste'}
                      </p>
                    );
                  })()}
                  {([
                    { formation: 'VTC', besoin: vtcDaysNeeded, planifies: ecartsJours.vtc, ecart: ecartsJours.ecartVtc },
                    { formation: 'TAXI', besoin: taxiDaysNeeded, planifies: ecartsJours.taxi, ecart: ecartsJours.ecartTaxi },
                  ]).map(({ formation, besoin, planifies, ecart }) => (
                    <p key={formation} className={`text-sm font-semibold ${ecart < 0 ? 'text-destructive' : 'text-foreground'}`}>
                      {formation} : {besoin} jour(s) nécessaires • {planifies} jour(s) planifiés •{' '}
                      {ecart < 0 ? `${-ecart} jour(s) manquant(s)` : ecart > 0 ? `${ecart} jour(s) en trop` : 'Aucun jour en trop ni manquant'}
                    </p>
                  ))}
                  {ecartsJours.libres > 0 && <p className="text-sm text-muted-foreground">{ecartsJours.libres} jour(s) libre(s), non attribué(s) aux VTC ou TAXI</p>}
                  <p className="text-xs text-muted-foreground">

                    {totalReserved > 0 ? `${totalReserved} réservation(s) confirmée(s)` : 'Aucune réservation confirmée — les noms apparaîtront quand les candidats choisiront leur date'}
                  </p>
                </div>
                <Badge variant="secondary" className="text-sm px-3 py-1">
                  {totalVTC + totalTAXI} candidat(s) à former
                </Badge>
              </div>
            </CardContent>
          </Card>
        );
      })()}

      <div id="anchor-decales" className="scroll-mt-24" />
      {selectedExamDate && <DecalesExamenTheorique dateExamen={selectedExamDate} />}
      {/* Décalés à la prochaine session */}
      {(() => {
        const deplacesAff = (allApprenants || []).filter(a =>
          (deplacesSessionPratique || []).includes(a.id)
        );

        const isVTC = (type: string | null) => {
          if (!type) return false;
          const t = type.toLowerCase();
          return t.includes('vtc') || t === 'va' || t === 'pa-vtc';
        };
        const isTAXI = (type: string | null) => {
          if (!type) return false;
          const t = type.toLowerCase();
          return t.includes('taxi') || t.includes('ta') || t === 'pa-taxi';
        };

        const typeColor: Record<string, string> = {
          'vtc': 'bg-blue-100 text-blue-800', 'vtc-e': 'bg-blue-100 text-blue-800',
          'taxi': 'bg-amber-100 text-amber-800', 'taxi-e': 'bg-amber-100 text-amber-800',
          'ta': 'bg-orange-100 text-orange-800', 'va': 'bg-purple-100 text-purple-800',
          'pa-vtc': 'bg-sky-100 text-sky-800', 'pa-taxi': 'bg-yellow-100 text-yellow-800',
          'rp-vtc': 'bg-indigo-100 text-indigo-800', 'rp-taxi': 'bg-red-100 text-red-800',
        };

        if (!selectedExamDate) return null;

        const fsDecales = sectionFullscreen('decales');

        return (
          <Card data-testid="pratique-deplaces-session" className={fsDecales.className("border-orange-200 bg-orange-50/30")}>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-orange-700">
                <span className="flex items-center gap-2">
                  <CalendarPlus className="h-5 w-5" />
                  Décalés à la prochaine session
                  {deplacesAff.length > 0 && (
                    <Badge className="bg-orange-100 text-orange-800 ml-2">{deplacesAff.length}</Badge>
                  )}
                </span>
                {fsDecales.button}
              </CardTitle>
              <p className="text-xs text-orange-600 mt-1">
                Ces candidats sont automatiquement inclus dans la lettre CMA et dans les « Candidats à former » de la prochaine session.
              </p>
            </CardHeader>
            <CardContent>
              {deplacesAff.length === 0 ? (
                <p className="text-sm text-muted-foreground italic text-center py-4">Aucun candidat décalé pour cette session.</p>
              ) : (
                <div className="grid grid-cols-2 gap-6">
                  {/* VTC */}
                  <div>
                    <h4 className="text-sm font-bold text-blue-700 mb-2">VTC</h4>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-6">#</TableHead>
                          <TableHead>Nom Prénom</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead className="w-20">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {deplacesAff.filter(a => isVTC(a.type_apprenant)).map((a, i) => (
                          <TableRow key={a.id} className="bg-orange-50/50">
                            <TableCell className="text-muted-foreground text-xs">{i + 1}</TableCell>
                            <TableCell className="font-medium text-sm">
                              {a.nom} {a.prenom}
                              <Badge className="ml-2 bg-orange-100 text-orange-800 text-[10px]">📅 Décalé</Badge>
                            </TableCell>
                            <TableCell>
                              <Badge className={`text-[10px] ${typeColor[a.type_apprenant?.toLowerCase() || ''] || 'bg-gray-100 text-gray-800'}`}>
                                {a.type_apprenant?.toUpperCase()}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-xs text-red-600 hover:text-red-800 hover:bg-red-50 gap-1 h-7 px-2"
                                disabled={deplacesNouvelleSession.has(a.id)}
                                title={deplacesNouvelleSession.has(a.id) ? 'Report historisé : aucune annulation des preuves ni restauration automatique de la réservation' : undefined}
                                onClick={() => handleAnnulerDeplace(a.id, `${a.nom} ${a.prenom}`)}
                              >
                                <X className="h-3 w-3" /> Annuler
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                        {deplacesAff.filter(a => isVTC(a.type_apprenant)).length === 0 && (
                          <TableRow><TableCell colSpan={4} className="text-xs text-muted-foreground italic">Aucun</TableCell></TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                  {/* TAXI */}
                  <div>
                    <h4 className="text-sm font-bold text-amber-700 mb-2">TAXI</h4>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-6">#</TableHead>
                          <TableHead>Nom Prénom</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead className="w-20">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {deplacesAff.filter(a => isTAXI(a.type_apprenant)).map((a, i) => (
                          <TableRow key={a.id} className="bg-orange-50/50">
                            <TableCell className="text-muted-foreground text-xs">{i + 1}</TableCell>
                            <TableCell className="font-medium text-sm">
                              {a.nom} {a.prenom}
                              <Badge className="ml-2 bg-orange-100 text-orange-800 text-[10px]">📅 Décalé</Badge>
                            </TableCell>
                            <TableCell>
                              <Badge className={`text-[10px] ${typeColor[a.type_apprenant?.toLowerCase() || ''] || 'bg-gray-100 text-gray-800'}`}>
                                {a.type_apprenant?.toUpperCase()}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-xs text-red-600 hover:text-red-800 hover:bg-red-50 gap-1 h-7 px-2"
                                disabled={deplacesNouvelleSession.has(a.id)}
                                title={deplacesNouvelleSession.has(a.id) ? 'Report historisé : aucune annulation des preuves ni restauration automatique de la réservation' : undefined}
                                onClick={() => handleAnnulerDeplace(a.id, `${a.nom} ${a.prenom}`)}
                              >
                                <X className="h-3 w-3" /> Annuler
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                        {deplacesAff.filter(a => isTAXI(a.type_apprenant)).length === 0 && (
                          <TableRow><TableCell colSpan={4} className="text-xs text-muted-foreground italic">Aucun</TableCell></TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })()}

      <div id="anchor-resultats-pratique" className="scroll-mt-24" />
       {(() => {
        // Filter candidates by selected practical exam period
        const selectedPeriodBounds = parsePratiquePeriod(selectedResultsPratiqueDate);
        const candidatsPratique = (allApprenants || []).filter(a => {
          if (a.resultat_examen_pratique === 'deplace' || (deplacesSessionPratique || []).includes(a.id)) return false;
          if (!a.date_examen_pratique) return false;
          if (!selectedPeriodBounds) return true;
          return a.date_examen_pratique >= selectedPeriodBounds.start && a.date_examen_pratique <= selectedPeriodBounds.end;
        });
        
        const getCategoriePratique = (type: string | null) => {
          if (!type) return null;
          const t = type.toLowerCase();
          if (['taxi', 'taxi-e', 'taxi-e-presentiel', 'ta', 'ta-e', 'pa-taxi', 'rp-taxi'].includes(t)) return 'TAXI';
          if (['vtc', 'vtc-e', 'vtc-e-presentiel', 'va-e', 'pa-vtc', 'rp-vtc'].includes(t)) return 'VTC';
          return null;
        };

        const taxiPratique = candidatsPratique.filter(a => getCategoriePratique(a.type_apprenant) === 'TAXI');
        const vtcPratique = candidatsPratique.filter(a => getCategoriePratique(a.type_apprenant) === 'VTC');

        const updateResultatPratique = async (id: string, resultat: string | null) => {
          try {
            // Get current result before update to avoid re-sending
            const candidat = candidatsPratique.find(a => a.id === id);
            const previousResult = (candidat as any)?.resultat_examen_pratique;

            if (resultat === 'deplace') {
              // This selector belongs to the results period, not the training planning
              // currently open in another tab. Never persist that unrelated planning.
              await enregistrerDeplacementPratique(id);
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['deplaces-session-pratique'] }),
                queryClient.invalidateQueries({ queryKey: ['all-apprenants'] }),
              ]);
              toast.success('Candidat déplacé à la prochaine session — retiré de la liste actuelle');
              return;
            }

            // Update resultat_examen_pratique in apprenants
            const { error } = await supabase
              .from('apprenants')
              .update({ resultat_examen_pratique: resultat } as any)
              .eq('id', id);
            if (error) throw error;

            toast.success("Résultat pratique mis à jour");

            // Send satisfaction questionnaire email when result changes to "oui"
            // L'enquête de satisfaction est envoyée par le serveur (déclencheur
            // trg_zz_enquete_satisfaction_pratique), une seule fois et après contrôle.
            if (resultat === 'oui' && previousResult !== 'oui' && candidat) {
              toast.info("📋 Enquête de satisfaction : envoi contrôlé par le serveur (une seule fois si éligible)");
            }

            queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
          } catch (err: any) {
            // Refresh even after a partial refusal: never display an old result
            // while an earlier, confirmed status write already succeeded.
            queryClient.invalidateQueries({ queryKey: ['deplaces-session-pratique'] });
            queryClient.invalidateQueries({ queryKey: ['all-apprenants'] });
            toast.error(err.message || "Erreur");
          }
        };

        const renderPratiqueTable = (list: typeof candidatsPratique) => (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">#</TableHead>
                  <TableHead>Nom Prénom</TableHead>
                  <TableHead>N° Dossier</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Heure</TableHead>
                  <TableHead className="text-center w-44">Résultat / Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((a, i) => {
                  const resultatP = (a as any).resultat_examen_pratique || '';
                  return (
                    <TableRow key={a.id} className={resultatP === 'deplace' ? 'bg-orange-50/50' : ''}>
                      <TableCell className="text-muted-foreground text-xs">{i + 1}</TableCell>
                      <TableCell>
                        <div className="font-medium text-sm">
                          {a.nom} {a.prenom}
                          {resultatP === 'deplace' && (
                            <Badge className="ml-2 bg-orange-100 text-orange-800 text-[10px]">📅 Déplacé</Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5 space-y-0">
                          {a.email && <div>📧 {a.email}</div>}
                          {a.telephone && <div>📞 {a.telephone}</div>}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {(a as any).numero_dossier_cma ? (
                          <Badge variant="outline" className="font-mono text-[11px]">{(a as any).numero_dossier_cma}</Badge>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">{a.date_examen_pratique ? formatDateShortFR(a.date_examen_pratique) : '-'}</TableCell>
                      <TableCell className="text-xs">{(a as any).heure_examen_pratique || '-'}</TableCell>
                      <TableCell className="text-center">
                        <Select
                          value={resultatP || "non_renseigne"}
                          onValueChange={(val) => updateResultatPratique(a.id, val === "non_renseigne" ? null : val)}
                        >
                          <SelectTrigger className={`w-44 mx-auto text-xs ${
                            resultatP === 'oui' || resultatP === 'reussite' ? 'border-emerald-500 text-emerald-700 bg-emerald-50' :
                            resultatP === 'non' || resultatP === 'annule' ? 'border-red-500 text-red-700 bg-red-50' :
                            resultatP === 'deplace' || resultatP === 'reporte' || resultatP === 'reporte_sans_examen' ? 'border-orange-500 text-orange-700 bg-orange-50' : ''
                          }`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="z-[100]">
                            <SelectItem value="non_renseigne">-</SelectItem>
                            <SelectItem value="oui">✅ Admis</SelectItem>
                            <SelectItem value="non">❌ Ajourné</SelectItem>
                            <SelectItem value="reporte">📅 Reporté</SelectItem>
                            <SelectItem value="deplace">📅 Déplacé prochaine session</SelectItem>
                            <SelectItem value="reporte_sans_examen">📋 Reporté sans examen</SelectItem>
                            <SelectItem value="reussite">🏆 Réussite</SelectItem>
                            <SelectItem value="annule">🚫 Annulé</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        );

        const reussisPratique = candidatsPratique.filter(a => (a as any).resultat_examen_pratique === 'oui').length;
        const echouesPratique = candidatsPratique.filter(a => (a as any).resultat_examen_pratique === 'non').length;
        const deplacesPratique = candidatsPratique.filter(a => (a as any).resultat_examen_pratique === 'deplace').length;
        const enAttentePratique = candidatsPratique.filter(a => !(a as any).resultat_examen_pratique).length;
        const tauxPratique = (liste: any[]) => {
          const ok = liste.filter(a => a.resultat_examen_pratique === 'oui').length;
          const ko = liste.filter(a => a.resultat_examen_pratique === 'non').length;
          return { ok, total: ok + ko, taux: ok + ko > 0 ? Math.round((ok / (ok + ko)) * 100) : null };
        };
        const tauxTaxiPratique = tauxPratique(taxiPratique as any[]);
        const tauxVtcPratique = tauxPratique(vtcPratique as any[]);

        return (
          <Card className={pratiqueFullscreen ? "fixed inset-0 z-40 overflow-auto rounded-none border-l-4 border-l-rose-500 bg-background p-6" : "border-l-4 border-l-rose-500"} style={{ zoom }}>
            <CardHeader>
               <CardTitle className="flex flex-col gap-3">
                 <div className="flex items-center justify-between">
                   <span className="flex items-center gap-2">
                     <ClipboardCheck className="h-5 w-5 text-rose-600" />
                     Résultats examen pratique — Inscrits CMA
                   </span>
                   <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPratiqueFullscreen(f => !f)}
                        title={pratiqueFullscreen ? "Quitter le plein écran" : "Plein écran"}
                      >
                        {pratiqueFullscreen ? <Minimize2 className="w-4 h-4 mr-2" /> : <Maximize2 className="w-4 h-4 mr-2" />}
                        {pratiqueFullscreen ? "Réduire" : "Plein écran"}
                      </Button>
                     <Badge className="bg-emerald-100 text-emerald-800">✅ {reussisPratique}</Badge>
                     <Badge className="bg-red-100 text-red-800">❌ {echouesPratique}</Badge>
                     {deplacesPratique > 0 && (
                       <Badge className="bg-orange-100 text-orange-800">📅 {deplacesPratique} déplacé(s)</Badge>
                     )}
                     <Badge variant="outline">En attente : {enAttentePratique}</Badge>
                   </div>
                 </div>
                 <div className="flex items-center gap-2">
                   <Calendar className="h-4 w-4 text-rose-500" />
                   <Select value={selectedResultsPratiqueDate} onValueChange={setSelectedResultsPratiqueDate}>
                     <SelectTrigger className="w-[320px] h-8 text-xs">
                       <SelectValue placeholder="Sélectionner une période" />
                     </SelectTrigger>
                     <SelectContent>
                       {ALL_DATES_EXAMEN_PRATIQUE_NO_ACCENT.map(d => (
                         <SelectItem key={d} value={d}>{d}</SelectItem>
                       ))}
                     </SelectContent>
                   </Select>
                 </div>
               </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={pratiqueFullscreen ? "grid grid-cols-1 xl:grid-cols-2 gap-6" : "grid grid-cols-2 gap-6"}>
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-amber-700">TAXI ({taxiPratique.length})</h4>
                  {taxiPratique.length > 0 ? renderPratiqueTable(taxiPratique) : (
                    <p className="text-xs text-muted-foreground">Aucun candidat TAXI inscrit</p>
                  )}
                </div>
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-blue-700">VTC ({vtcPratique.length})</h4>
                  {vtcPratique.length > 0 ? renderPratiqueTable(vtcPratique) : (
                    <p className="text-xs text-muted-foreground">Aucun candidat VTC inscrit</p>
                  )}
                </div>
              </div>
              <div className="mt-4 p-3 bg-rose-50 rounded-lg flex items-center justify-between">
                <p className="text-sm font-bold text-rose-800">Total inscrits CMA : {candidatsPratique.length}</p>
                <p className="text-sm font-bold text-rose-800">
                  Taux de réussite TAXI : {tauxTaxiPratique.taux === null ? '—' : `${tauxTaxiPratique.taux} % (${tauxTaxiPratique.ok}/${tauxTaxiPratique.total})`}
                  {' • '}VTC : {tauxVtcPratique.taux === null ? '—' : `${tauxVtcPratique.taux} % (${tauxVtcPratique.ok}/${tauxVtcPratique.total})`}
                </p>
                <p className="text-sm text-rose-700">
                  {reussisPratique} réussi(s) • {echouesPratique} échoué(s) • {deplacesPratique > 0 ? `${deplacesPratique} déplacé(s) • ` : ''}{enAttentePratique} en attente
                </p>
              </div>
              {deplacesPratique > 0 && (
                <div className="mt-3 p-3 bg-orange-50 border border-orange-200 rounded-lg flex items-start gap-2">
                  <CalendarPlus className="h-4 w-4 text-orange-600 mt-0.5 shrink-0" />
                  <p className="text-sm text-orange-800">
                    <strong>{deplacesPratique} candidat(s) déplacé(s)</strong> sont automatiquement inclus dans la lettre CMA et la liste des candidats à former pour la prochaine session.
                  </p>
                </div>
              )}


              {/* Mails Types — Résultats pratique */}
              <div className="mt-4 p-4 bg-purple-50 border border-purple-200 rounded-lg space-y-3">
                <h4 className="font-semibold text-purple-800 flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-purple-600" />
                  📧 Mails Types — Résultats pratique
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  {/* Félicitations */}
                  {(() => {
                    const reussisEmail = candidatsPratique.filter(a => (a as any).resultat_examen_pratique === 'oui' && a.email);
                    return (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            <span className="text-sm font-semibold text-emerald-800">Félicitations — Admis</span>
                            <Badge className="bg-emerald-100 text-emerald-800 text-[10px]">{reussisEmail.length}</Badge>
                          </div>
                          <Button size="sm" disabled={reussisEmail.length === 0 || sendingFelicitations || sentFelicitations} className={`gap-1.5 text-xs ${sentFelicitations ? 'bg-emerald-600' : ''}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              console.log('[MAIL TYPE] Clic Félicitations', { count: reussisEmail.length });
                              const defaultSubject = `Félicitations - Vous êtes professionnel du transport de personnes`;
                              const defaultBody = `Bonjour,\n\nFélicitations, vous êtes maintenant professionnel du transport de personnes.\n\nNous vous remercions de votre confiance et nous vous souhaitons une belle aventure dans ce secteur d'activité.\n\nAvant de vous donner la procédure pour effectuer la demande de carte professionnelle, nous vous demanderons de bien vouloir rédiger un avis sur le centre de formation sur google et réaliser une très courte évaluation concernant la formation sur le compte CPF.\n\nVoici le lien pour mettre un avis sur google :\n[Cliquez ici](https://www.google.fr/search?q=ftransport#lrd=0x47f4c1cfb1d26135:0x7b288437c427e7b9,3,,,)\n\nVoici la démarche pour évaluer la formation sur le CPF :\n1. Connectez-vous sur le site www.moncompteformation.gouv.fr\n2. Connectez-vous avec France connect\n3. Cliquez sur dossier\n4. Cliquez sur la formation que vous avez réalisée\n5. Cliquez sur évaluer ma formation\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n🚖 NOUVEAU : Faites établir votre carte professionnelle VTC directement chez nous pour 30 € !\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\nNous nous occupons de toute la démarche pour vous. Il vous suffit de nous apporter les 3 documents suivants :\n\n1. Un justificatif de domicile de moins de 3 mois\n2. Votre attestation de réussite de la CMA\n3. Le certificat médical établi par un médecin agréé par la préfecture\n\n📋 Liste officielle des médecins agréés (à jour) :\n[Cliquez ici](${LISTE_MEDECINS_AGREES_URL})\n\n📅 Prendre rendez-vous au centre pour faire établir votre carte VTC :\n[Cliquez ici](https://gestion.ftransport.fr/reservation-carte-vtc)\n\n(ou contactez-nous directement au 04.28.29.60.91)\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\nAprès avoir effectué ces deux tâches (avis Google + évaluation CPF), merci de nous contacter pour que l'on puisse vous informer de la démarche à suivre pour la demande de carte professionnelle.\n\nCordialement.\n\nFTRANSPORT\nCentre de formation\n86 Route de genas 69003 Lyon\n04.28.29.60.91\nDe 9h à 17h sur rendez-vous`;
                              setPreviewMailType('felicitations');
                              setPreviewSubject(defaultSubject);
                              setPreviewBody(defaultBody);
                              setPreviewRecipients(reussisEmail);
                              setPreviewOpen(true);
                            }}>
                            {sentFelicitations ? <CheckCircle2 className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            {sendingFelicitations ? 'Envoi...' : sentFelicitations ? 'Envoyé ✓' : `Envoyer (${reussisEmail.length})`}
                          </Button>
                        </div>
                        <p className="text-[11px] text-emerald-700">Avis Google + évaluation CPF + carte pro 30 € au centre (médecin agréé + RDV)</p>
                      </div>
                    );
                  })()}

                  {/* Repassage pratique */}
                  {(() => {
                    const echouesEmail = candidatsPratique.filter(a => (a as any).resultat_examen_pratique === 'non' && a.email);
                    return (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-lg space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <XCircle className="h-4 w-4 text-red-600" />
                            <span className="text-sm font-semibold text-red-800">Repassage — Ajourné</span>
                            <Badge className="bg-red-100 text-red-800 text-[10px]">{echouesEmail.length}</Badge>
                          </div>
                          <Button size="sm" variant="destructive" disabled={echouesEmail.length === 0 || sendingRepassagePratique || sentRepassagePratique} className={`gap-1.5 text-xs ${sentRepassagePratique ? 'bg-green-600' : ''}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              console.log('[MAIL TYPE] Clic Repassage', { count: echouesEmail.length });
                              const defaultSubject = `Réinscription à l'examen pratique T3P`;
                              const defaultBody = `Bonjour {{prenom}},\n\nSuite à votre précédent examen pratique, vous devez procéder à une nouvelle inscription pour repasser l'examen pratique.\n\n📌 ÉTAPES À SUIVRE :\n\n1️⃣ Rendez-vous sur le site :\n👉 www.exament3p.fr\n\n2️⃣ Connectez-vous avec :\n• Login : votre adresse email\n• Mot de passe : cliquez sur "Mot de passe oublié" pour en créer un nouveau\n\n3️⃣ Une fois connecté(e), procédez à votre réinscription à l'examen pratique en suivant les instructions du site.\n\n⚠️ IMPORTANT — Département 69 obligatoire :\n🔴 ATTENTION : Lors de votre réinscription, vous devez IMPÉRATIVEMENT sélectionner le département 69 (Rhône), même si vous résidez dans un autre département. Si vous choisissez un autre département, nous ne pourrons pas vous former ni vous louer un véhicule pour l'examen pratique.\n\n<div style="background:#fee2e2;border:2px solid #dc2626;padding:14px;border-radius:8px;margin:12px 0"><span style="color:#b91c1c;font-size:20px;font-weight:900;text-transform:uppercase;display:block;margin-bottom:6px">⚠️ ÉTAPE OBLIGATOIRE</span><span style="color:#b91c1c;font-size:17px;font-weight:800;line-height:1.5">Une fois votre réinscription effectuée ET le paiement réalisé sur exament3p.fr, vous DEVEZ nous recontacter IMMÉDIATEMENT au 04 28 29 60 91 pour que nous puissions finaliser votre dossier. Sans cet appel après paiement, votre dossier ne pourra pas être pris en charge.</span></div>\n\n📞 Tél : 04 28 29 60 91\n📧 Email : contact@ftransport.fr\n\nN'hésitez pas à nous contacter si vous rencontrez des difficultés lors de votre réinscription.\n\nCordialement,\nL'équipe Ftransport\n86 Route de Genas, 69003 Lyon`;
                              setPreviewMailType('repassage_pratique');
                              setPreviewSubject(defaultSubject);
                              setPreviewBody(defaultBody);
                              setPreviewRecipients(echouesEmail);
                              setPreviewOpen(true);
                            }}>
                            {sentRepassagePratique ? <CheckCircle2 className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            {sendingRepassagePratique ? 'Envoi...' : sentRepassagePratique ? 'Envoyé ✓' : `Envoyer (${echouesEmail.length})`}
                          </Button>
                        </div>
                        <p className="text-[11px] text-red-700">Réinscription exament3p.fr + département 69 obligatoire</p>
                      </div>
                    );
                  })()}
                </div>

                {/* Dernière relance — échoués pratique */}
                {(() => {
                  const echouesRelance = candidatsPratique.filter(a => (a as any).resultat_examen_pratique === 'non' && a.email);
                  return (
                    <div className="mt-3 p-3 bg-orange-50 border border-orange-200 rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-orange-600" />
                          <span className="text-sm font-semibold text-orange-800">Dernière relance — Réinscription</span>
                          <Badge className="bg-orange-100 text-orange-800 text-[10px]">{echouesRelance.length}</Badge>
                        </div>
                        <Button size="sm" variant="outline" disabled={echouesRelance.length === 0 || sendingDerniereRelance || sentDerniereRelance} className={`gap-1.5 text-xs ${sentDerniereRelance ? 'text-green-700 border-green-300' : 'border-orange-300 text-orange-700'}`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            console.log('[MAIL TYPE] Clic Dernière relance', { count: echouesRelance.length });
                            if (echouesRelance.length === 0) return;
                            const defaultSubject = `DERNIÈRE RELANCE — Réinscription examen pratique T3P`;
                            const defaultBody = `Bonjour {{prenom}},\n\nCe message constitue une dernière relance concernant votre réinscription à l'examen pratique T3P.\n\nSi vous souhaitez vous réinscrire, voici les deux options :\n\n📌 Option 1 — En ligne :\n👉 Rendez-vous sur www.exament3p.fr\n• Cliquez sur "Examen VTC" ou "Examen TAXI" selon votre formation\n• Créez un compte\n• Sélectionnez le département 69 - Rhône (⚠️ ATTENTION : choisissez toujours le département 69 même si vous habitez dans un autre département)\n• Cochez la case "J'ai échoué à mon épreuve pratique VTC/TAXI et je souhaite la repasser"\n• Remplissez les informations demandées\n• Cliquez sur "Mot de passe oublié" si vous avez déjà un compte pour réinitialiser votre accès\n\n📌 Option 2 — Sur place :\nRendez-vous à notre bureau dans les 48 heures avec les documents suivants :\n• Votre ancienne convocation\n• Un justificatif de domicile de moins de 3 mois\n• Votre carte bleue (pour le règlement)\n\n🕐 Horaires du bureau : ouvert toute la journée, fermé entre 12h et 13h.\n\n⚠️ Il n'est pas nécessaire d'appeler le bureau, présentez-vous directement.\n\n<div style="background:#fee2e2;border:2px solid #dc2626;padding:14px;border-radius:8px;margin:12px 0"><span style="color:#b91c1c;font-size:20px;font-weight:900;text-transform:uppercase;display:block;margin-bottom:6px">⚠️ ÉTAPE OBLIGATOIRE APRÈS RÉINSCRIPTION</span><span style="color:#b91c1c;font-size:17px;font-weight:800;line-height:1.5">Dès que vous serez RÉINSCRIT(E) ET QUE VOUS AUREZ PAYÉ sur exament3p.fr, vous DEVEZ nous appeler IMMÉDIATEMENT au 04 28 29 60 91 pour finaliser votre dossier. Sans cet appel après paiement, nous ne pourrons pas prendre en charge votre repassage.</span></div>\n\n📍 Si vous êtes déjà réinscrit(e) ET que vous nous avez déjà contactés après paiement, merci de ne pas tenir compte de ce message.\n\nCordialement,\nL'équipe Ftransport\n86 Route de Genas, 69003 Lyon\n📞 04 28 29 60 91 — 📧 contact@ftransport.fr`;
                            setPreviewMailType('derniere_relance');
                            setPreviewSubject(defaultSubject);
                            setPreviewBody(defaultBody);
                            setPreviewRecipients(echouesRelance);
                            setPreviewOpen(true);
                          }}>
                          {sentDerniereRelance ? <CheckCircle2 className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                          {sendingDerniereRelance ? 'Envoi...' : sentDerniereRelance ? 'Envoyé ✓' : `Envoyer (${echouesRelance.length})`}
                        </Button>
                      </div>
                      <p className="text-[11px] text-orange-700">Relance réinscription exament3p.fr pour les échoués pratique</p>
                    </div>
                  );
                })()}

                {/* Carte pro VTC & TAXI — sélection des candidats */}
                {(() => {
                  const admisVtc = candidatsPratique.filter(a => (a as any).resultat_examen_pratique === 'oui' && a.email && getCategoriePratique(a.type_apprenant) === 'VTC');
                  const admisTaxi = candidatsPratique.filter(a => (a as any).resultat_examen_pratique === 'oui' && a.email && getCategoriePratique(a.type_apprenant) === 'TAXI');

                  const carteVtcSubject = `Demande de carte professionnelle VTC`;
                  const carteVtcBody = `Bonjour {{prenom}},

Félicitations, vous êtes maintenant chauffeur VTC. Nous tenions encore une fois à vous féliciter et à vous remercier pour votre persévérance, votre patience et toute la confiance que vous nous avez accordée.

Il faudra maintenant attendre l'attestation de réussite que vous enverra la chambre des métiers et de l'artisanat par voie postale, et demander votre carte professionnelle en cliquant sur le lien correspondant à votre département de résidence :

🔗 Demande de carte VTC — Rhône (69) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F31482)

🔗 Demande de carte VTC — Isère (38) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F31482)

🔗 Demande de carte VTC — Loire (42) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F31482)

🔗 Demande de carte VTC — Haute-Savoie (74) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F31482)

⚠️ Si vous résidez dans un autre département, contactez la préfecture de votre département.

⚠️ Avant d'effectuer votre demande de carte professionnelle, vous devez obtenir un rendez-vous auprès d'un médecin agréé conduite pour l'obtention d'un certificat médical.

📋 Liste officielle des médecins agréés :
[Cliquez ici](${LISTE_MEDECINS_AGREES_URL})

Vous devez également répondre au mail envoyé par l'Imprimerie Nationale en envoyant une photo et une signature depuis votre téléphone portable ou ordinateur.

N'oubliez pas de faire tamponner votre certificat médical après réception de la carte professionnelle.

⭐ Nous vous serions très reconnaissants de laisser un avis Google sur notre page :
[Cliquez ici pour laisser un avis](https://www.google.fr/search?q=ftransport)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚖 Si vous trouvez des difficultés pour demander votre carte professionnelle, nous pouvons le faire à votre place. Nous procédons aussi à l'inscription au registre des VTC, le tout pour 30 €.
📞 Contactez-nous directement par téléphone au 04.28.29.60.91
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Nous vous souhaitons prospérité et bonheur dans votre nouvelle activité.

Cordialement,
FTRANSPORT
Centre de formation
86 Route de Genas 69003 Lyon
📞 04.28.29.60.91
De 9h à 17h sur rendez-vous`;

                  const carteTaxiSubject = `Demande de carte professionnelle TAXI`;
                  const carteTaxiBody = `Bonjour {{prenom}},

Félicitations, vous êtes maintenant chauffeur TAXI. Nous tenions encore une fois à vous féliciter et à vous remercier pour votre persévérance, votre patience et toute la confiance que vous nous avez accordée.

Il faudra maintenant attendre l'attestation de réussite que vous enverra la chambre des métiers et de l'artisanat par voie postale, et demander votre carte professionnelle en cliquant sur le lien suivant :

🔗 Demande de carte TAXI — Rhône (69) :
[Cliquez ici pour la démarche officielle](https://www.service-public.fr/particuliers/vosdroits/F2010)

⚠️ Vous devez demander votre carte TAXI sur le département du Rhône, même si vous résidez dans un autre département. Votre carte professionnelle est rattachée au département où vous passez l'examen et n'est valide que pour exercer votre activité dans ce département.

⚠️ Avant d'effectuer votre demande de carte professionnelle, vous devez :
1️⃣ Obtenir un rendez-vous auprès d'un médecin agréé conduite pour un certificat médical
2️⃣ Passer une formation PSC1

🔗 Réserver une formation PSC1 — Croix Rouge :
[Cliquez ici](https://www.croix-rouge.fr/formation/psc1)

🔗 Réserver une formation PSC1 — Protection Civile :
[Cliquez ici](https://www.protection-civile.org/formations/grand-public/premiers-secours-psc1/)

📋 Liste officielle des médecins agréés :
[Cliquez ici](${LISTE_MEDECINS_AGREES_URL})

Vous devez également répondre au mail envoyé par l'Imprimerie Nationale en envoyant une photo et une signature depuis votre téléphone portable ou ordinateur.

N'oubliez pas de faire tamponner votre certificat médical après réception de la carte professionnelle.

⭐ Nous vous serions très reconnaissants de laisser un avis Google sur notre page :
[Cliquez ici pour laisser un avis](https://www.google.fr/search?q=ftransport)

🚖 Pour l'achat ou la location d'une licence TAXI, n'hésitez pas à vous renseigner auprès de :
• Le Bon Coin
• Mingat (Vaulx-en-Velin)
• Taxi Lyonnais
• Allo Taxi Genas

━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚕 Sachez que nous pouvons vous aider pour l'attribution de la carte professionnelle.
📞 Contactez-nous directement au 04.28.29.60.91
━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Nous vous souhaitons un excellent début d'aventure !

Cordialement,
FTRANSPORT
Centre de formation
86 Route de Genas 69003 Lyon
📞 04.28.29.60.91
De 9h à 17h sur rendez-vous`;

                  return (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      {/* Carte pro VTC */}
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Car className="h-4 w-4 text-blue-600" />
                            <span className="text-sm font-semibold text-blue-800">Carte Pro — VTC</span>
                            <Badge className="bg-blue-100 text-blue-800 text-[10px]">{admisVtc.length}</Badge>
                          </div>
                          <Button size="sm" disabled={admisVtc.length === 0 || sendingCarteVtc || sentCarteVtc}
                            className={`gap-1.5 text-xs ${sentCarteVtc ? 'bg-blue-600' : 'bg-blue-600 hover:bg-blue-700'}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setPreviewMailType('carte_pro_vtc');
                              setPreviewSubject(carteVtcSubject);
                              setPreviewBody(carteVtcBody);
                              setPreviewRecipients(admisVtc);
                              setSelectedRecipientIds(new Set(admisVtc.map(a => a.id)));
                              setPreviewOpen(true);
                            }}>
                            {sentCarteVtc ? <CheckCircle2 className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            {sendingCarteVtc ? 'Envoi...' : sentCarteVtc ? 'Envoyé ✓' : `Envoyer (${admisVtc.length})`}
                          </Button>
                        </div>
                        <p className="text-[11px] text-blue-700">Procédure carte pro VTC + médecin agréé + département de résidence (sélection candidats)</p>
                      </div>

                      {/* Carte pro TAXI */}
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <IdCard className="h-4 w-4 text-amber-600" />
                            <span className="text-sm font-semibold text-amber-800">Carte Pro — TAXI</span>
                            <Badge className="bg-amber-100 text-amber-800 text-[10px]">{admisTaxi.length}</Badge>
                          </div>
                          <Button size="sm" disabled={admisTaxi.length === 0 || sendingCarteTaxi || sentCarteTaxi}
                            className={`gap-1.5 text-xs ${sentCarteTaxi ? 'bg-amber-600' : 'bg-amber-600 hover:bg-amber-700 text-white'}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setPreviewMailType('carte_pro_taxi');
                              setPreviewSubject(carteTaxiSubject);
                              setPreviewBody(carteTaxiBody);
                              setPreviewRecipients(admisTaxi);
                              setSelectedRecipientIds(new Set(admisTaxi.map(a => a.id)));
                              setPreviewOpen(true);
                            }}>
                            {sentCarteTaxi ? <CheckCircle2 className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            {sendingCarteTaxi ? 'Envoi...' : sentCarteTaxi ? 'Envoyé ✓' : `Envoyer (${admisTaxi.length})`}
                          </Button>
                        </div>
                        <p className="text-[11px] text-amber-700">Procédure carte pro TAXI (Rhône) + PSC1 + médecin agréé (sélection candidats)</p>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </CardContent>
          </Card>
        );
      })()}

      {/* (Section "Inscrits à l'examen théorique" déplacée en haut de la page) */}

      <div id="anchor-repassage" className="scroll-mt-24" />
      {/* Repassage examen théorique */}

      <Card className={fsRepassage.className("border-l-4 border-l-violet-500")}>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-violet-500" />
              Repassage examen théorique
            </span>
            {fsRepassage.button}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Search & add */}
          <div className="divide-y rounded-md border">
            {nonReussis.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="font-medium">{a.nom} {a.prenom}</span>
                <ReinscriptionExamenBadge apprenantId={a.id} dateExamen={a.date_examen_theorique} />
              </div>
            ))}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher un apprenant à ajouter..."
              value={repassageSearch}
              onChange={(e) => setRepassageSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {repassageSearch.length >= 2 && repassageCandidates.length > 0 && (
            <div className="border rounded-md max-h-40 overflow-y-auto divide-y">
              {repassageCandidates.slice(0, 8).map(a => (
                <button
                  key={a.id}
                  onClick={() => {
                    setRepassageList(prev => [...prev, a.id]);
                    setRepassageSearch("");
                    toast.success(`${a.nom} ${a.prenom} ajouté au repassage`);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 hover:bg-muted/50 text-sm transition-colors"
                >
                  <span className="font-medium">{a.nom} {a.prenom}</span>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">
                      {typeLabel[a.type_apprenant || ''] || a.type_apprenant || '-'}
                    </Badge>
                    <Plus className="h-4 w-4 text-violet-500" />
                  </div>
                </button>
              ))}
            </div>
            )}
          {repassageApprenants.length === 0 && (
            <div className="text-sm text-muted-foreground text-center py-4">
              Aucun apprenant ajouté au repassage. Utilisez la recherche ci-dessus pour en ajouter.
            </div>
          )}
          {repassageApprenants.length > 0 && (
            <div className="text-sm text-muted-foreground">
              {repassageApprenants.length} apprenant(s) en repassage
            </div>
          )}
        </CardContent>
      </Card>
      <div id="anchor-pdf" className="scroll-mt-24" />
      {/* PDF Résultats d'examen */}
      <Card className={fsPdf.className("border-l-4 border-l-sky-500")}>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-sky-500" />
              Dossier PDF - Résultats d'examen
            </span>
            {fsPdf.button}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Uploadez le PDF des résultats d'examen, puis cliquez sur "Analyser" en choisissant le type d'épreuve (Admissibilité = théorie, Admission = pratique). Les résultats seront mappés automatiquement par Nom + Prénom.
          </p>
          <div className="flex items-center gap-3">
            <input
              type="file"
              accept="application/pdf"
              ref={fileInputRef}
              onChange={handleUploadPdf}
              className="hidden"
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="gap-2"
            >
              <Upload className="h-4 w-4" />
              {uploading ? "Upload en cours..." : "Ajouter un PDF"}
            </Button>
          </div>

          {examFiles && examFiles.length > 0 ? (
            <div className="rounded-md border divide-y">
              {examFiles.map((file) => (
                <div key={file.name} className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-sky-500" />
                    <div>
                      <p className="text-sm font-medium">{file.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {file.created_at ? new Date(file.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="default"
                          size="sm"
                          className="gap-1"
                          disabled={analyzingFile === file.name}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {analyzingFile === file.name ? "Analyse..." : "Analyser les résultats"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-56 p-2 z-[9999]" align="end" sideOffset={5} onOpenAutoFocus={(e) => e.preventDefault()}>
                        <p className="text-xs font-medium text-muted-foreground mb-2">Type d'épreuve :</p>
                        <div className="space-y-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="w-full justify-start gap-2 text-xs"
                            onClick={(e) => { e.stopPropagation(); handleAnalyzePdf(file.name, 'admissibilite'); }}
                          >
                            📝 Admissibilité (Théorie)
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="w-full justify-start gap-2 text-xs"
                            onClick={(e) => { e.stopPropagation(); handleAnalyzePdf(file.name, 'admission'); }}
                          >
                            🚗 Admission (Pratique)
                          </Button>
                        </div>
                      </PopoverContent>
                    </Popover>
                    <Button variant="outline" size="icon" onClick={() => handleDownloadFile(file.name)} title="Télécharger">
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDeleteFile(file.name)} title="Supprimer">
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground text-sm">
              Aucun PDF uploadé. Cliquez sur "Ajouter un PDF" pour commencer.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Email Preview/Edit Dialog */}
      <HistoriqueDeplacementsPratique session={selectedExamDate} />

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              {previewMailType === 'felicitations' ? '📧 Aperçu — Félicitations (Admis)'
                : previewMailType === 'derniere_relance' ? '📧 Aperçu — Dernière relance (Repassage)'
                : previewMailType === 'carte_pro_vtc' ? '📧 Aperçu — Carte Pro VTC (Admis)'
                : previewMailType === 'carte_pro_taxi' ? '📧 Aperçu — Carte Pro TAXI (Admis)'
                : '📧 Aperçu — Repassage pratique (Ajourné)'}
            </DialogTitle>
          </DialogHeader>

          {(() => {
            const isCartePro = previewMailType === 'carte_pro_vtc' || previewMailType === 'carte_pro_taxi';
            const selectedCount = isCartePro ? selectedRecipientIds.size : previewRecipients.length;
            const allSelected = isCartePro && selectedRecipientIds.size === previewRecipients.length && previewRecipients.length > 0;
            return (
              <>
                <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    <span><strong>{selectedCount}</strong> / {previewRecipients.length} destinataire(s){isCartePro ? ' sélectionné(s)' : ''}</span>
                  </div>
                  {isCartePro && (
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" className="h-7 text-xs"
                        onClick={() => setSelectedRecipientIds(allSelected ? new Set() : new Set(previewRecipients.map(r => r.id)))}>
                        {allSelected ? 'Tout désélectionner' : 'Tout sélectionner'}
                      </Button>
                    </div>
                  )}
                </div>

                <div className={`${isCartePro ? 'max-h-64' : 'max-h-24'} overflow-y-auto border rounded-md p-2 text-xs space-y-0.5`}>
                  {previewRecipients.map(a => {
                    const checked = selectedRecipientIds.has(a.id);
                    return (
                      <div key={a.id} className={`flex items-center justify-between py-1 px-1 rounded ${isCartePro ? 'hover:bg-accent cursor-pointer' : ''}`}
                        onClick={() => {
                          if (!isCartePro) return;
                          setSelectedRecipientIds(prev => {
                            const next = new Set(prev);
                            if (next.has(a.id)) next.delete(a.id); else next.add(a.id);
                            return next;
                          });
                        }}>
                        <div className="flex items-center gap-2">
                          {isCartePro && <Checkbox checked={checked} />}
                          <span className="font-medium">{a.nom} {a.prenom}</span>
                        </div>
                        <span className="text-muted-foreground">{a.email}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}

          <Tabs value={previewTab} onValueChange={setPreviewTab} className="flex-1 flex flex-col min-h-0">
            <TabsList className="w-fit">
              <TabsTrigger value="preview" className="gap-1.5"><Eye className="h-3.5 w-3.5" /> Aperçu</TabsTrigger>
              <TabsTrigger value="edit" className="gap-1.5"><Edit className="h-3.5 w-3.5" /> Modifier</TabsTrigger>
            </TabsList>

            <TabsContent value="preview" className="flex-1 min-h-0 mt-3">
              <div className="border rounded-lg p-4 bg-white space-y-3 overflow-y-auto max-h-[45vh]">
                <div className="border-b pb-2">
                  <p className="text-xs text-muted-foreground">Objet :</p>
                  <p className="font-semibold text-sm">{previewSubject}{previewMailType === 'felicitations' ? ' - {{prenom}} {{nom}}' : ' - {{prenom}} {{nom}}'}</p>
                </div>
                <div className="text-sm whitespace-pre-wrap leading-relaxed" dangerouslySetInnerHTML={{ __html: previewBody.replace(/\n/g, '<br>').replace(/{{prenom}}/g, '<span class="bg-blue-100 text-blue-800 px-1 rounded text-xs">{{prénom}}</span>').replace(/{{nom}}/g, '<span class="bg-blue-100 text-blue-800 px-1 rounded text-xs">{{nom}}</span>') }} />
              </div>
              <p className="text-[11px] text-muted-foreground mt-2">
                💡 Les variables <span className="bg-blue-100 text-blue-800 px-1 rounded">{'{{prénom}}'}</span> et <span className="bg-blue-100 text-blue-800 px-1 rounded">{'{{nom}}'}</span> seront remplacées automatiquement pour chaque destinataire.
              </p>
            </TabsContent>

            <TabsContent value="edit" className="flex-1 min-h-0 mt-3 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="mail-subject" className="text-sm font-medium">Objet du mail</Label>
                <Input id="mail-subject" value={previewSubject} onChange={e => setPreviewSubject(e.target.value)} />
              </div>
              <div className="space-y-2 flex-1">
                <Label htmlFor="mail-body" className="text-sm font-medium">Corps du message</Label>
                <Textarea id="mail-body" value={previewBody} onChange={e => setPreviewBody(e.target.value)} className="min-h-[35vh] font-mono text-xs" />
                <p className="text-[11px] text-muted-foreground">
                  💡 Utilisez {'{{prenom}}'} et {'{{nom}}'} pour personnaliser le message. Les retours à la ligne seront convertis en HTML.
                </p>
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="gap-2 pt-2">
            <DialogClose asChild>
              <Button variant="outline">Annuler</Button>
            </DialogClose>
            <Button
              disabled={
                (previewMailType === 'felicitations' && (sendingFelicitations || sentFelicitations)) ||
                (previewMailType === 'repassage_pratique' && (sendingRepassagePratique || sentRepassagePratique)) ||
                (previewMailType === 'derniere_relance' && (sendingDerniereRelance || sentDerniereRelance)) ||
                (previewMailType === 'carte_pro_vtc' && (sendingCarteVtc || sentCarteVtc || selectedRecipientIds.size === 0)) ||
                (previewMailType === 'carte_pro_taxi' && (sendingCarteTaxi || sentCarteTaxi || selectedRecipientIds.size === 0))
              }
              variant={previewMailType === 'repassage_pratique' || previewMailType === 'derniere_relance' ? 'destructive' : 'default'}
              className="gap-1.5"
              onClick={async () => {
                const isCartePro = previewMailType === 'carte_pro_vtc' || previewMailType === 'carte_pro_taxi';
                const recipients = isCartePro
                  ? previewRecipients.filter(r => selectedRecipientIds.has(r.id))
                  : previewRecipients;
                const linkify = (txt: string) => txt
                  .replace(
                    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
                    '<a href="$2" target="_blank" style="color:#2563eb;text-decoration:underline;font-weight:600">$1</a>'
                  )
                  .replace(
                    /(?<!["'>=])(https?:\/\/[^\s<]+)/g,
                    '<a href="$1" target="_blank" style="color:#2563eb;text-decoration:underline;font-weight:600">Cliquez ici</a>'
                  );
                const buildBody = (a: any) => linkify(
                  previewBody
                    .replace(/{{prenom}}/g, a.prenom || '')
                    .replace(/{{nom}}/g, a.nom || '')
                ).replace(/\n/g, '<br>');

                const sendBatch = async (label: string, setSending: (b: boolean) => void, setSent: (b: boolean) => void) => {
                  setSending(true);
                  setPreviewOpen(false);
                  let sent = 0;
                  let failed = 0;
                  for (const a of recipients) {
                    const subject = `${previewSubject} - ${a.prenom} ${a.nom}`;
                    const body = buildBody(a);
                    try {
                      const { data, error } = await supabase.functions.invoke('sync-outlook-emails', { body: { action: 'send', userEmail: 'contact@ftransport.fr', to: a.email, subject, body, apprenantId: a.id } });
                      if (error || data?.success !== true) throw error || new Error(data?.error || 'Envoi non confirmé');
                      sent++;
                    } catch (e) { failed++; console.error(e); }
                  }
                  setSending(false);
                  setSent(failed === 0);
                  failed === 0
                    ? toast.success(`📧 ${sent}/${recipients.length} email(s) "${label}" envoyé(s)`)
                    : toast.error(`⚠️ ${sent}/${recipients.length} email(s) envoyé(s), ${failed} échec(s)`);
                };

                if (previewMailType === 'felicitations') await sendBatch('Félicitations', setSendingFelicitations, setSentFelicitations);
                else if (previewMailType === 'derniere_relance') await sendBatch('Dernière relance', setSendingDerniereRelance, setSentDerniereRelance);
                else if (previewMailType === 'carte_pro_vtc') await sendBatch('Carte Pro VTC', setSendingCarteVtc, setSentCarteVtc);
                else if (previewMailType === 'carte_pro_taxi') await sendBatch('Carte Pro TAXI', setSendingCarteTaxi, setSentCarteTaxi);
                else await sendBatch('Repassage pratique', setSendingRepassagePratique, setSentRepassagePratique);
              }}
            >
              <Mail className="h-4 w-4" />
              Confirmer l'envoi ({(previewMailType === 'carte_pro_vtc' || previewMailType === 'carte_pro_taxi') ? selectedRecipientIds.size : previewRecipients.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
