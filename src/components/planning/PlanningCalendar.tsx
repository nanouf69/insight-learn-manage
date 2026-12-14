import { ChevronLeft, ChevronRight, Download, RefreshCw, CalendarDays, Settings2, Users, AlertTriangle, CheckCircle2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { RapprochementAttenteCmaDialog } from "./RapprochementAttenteCmaDialog";
import { cibleCma, lireCmaEffectif, type AttenteCma } from './cmaReconciliation';
import { lireRendezVousCma, rendezVousDeLigne, libelleCreneauJury, libelleRendezVous, libelleLieu, type RendezVousCma } from './cmaRendezVous';
import { PlanningForm } from "./PlanningForm";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { generateEmargementPratiquePDF } from "@/lib/pdf/emargement-pratique";
import { fetchPratiqueSignatures } from "@/lib/pratiqueEmargements";
import { saveEmargementToCRMForMany } from "@/lib/saveEmargementToCRM";
import PlanningMensuelFormateurs from "@/components/agenda/PlanningMensuelFormateurs";
import { DayConfigDialog, type DayType } from "./DayConfigDialog";
import { syncPratiqueSessionsFromPlanning, checkPratiqueSessionsCoherence, type PratiqueCoherenceReport } from "@/lib/syncPratiqueSessions";
import { resolvePratiqueSlotParts, normalizePratiqueCreneau, normalizePratiqueType } from "@/lib/pratiqueSlots";
import { creneauxFeuillePratique } from '@/lib/emargementPratiqueCreneaux';
import { fetchAllRows } from '@/lib/supabase/fetch-all-rows';
import { PRATIQUE_TYPES } from "@/lib/sessionTypes";
import { EntrainementSansExamenAlerte } from "@/components/examens/EntrainementSansExamenAlerte";


const DAY_NAMES = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const MONTH_NAMES = ['jan', 'fév', 'mar', 'avr', 'mai', 'jun', 'jul', 'aoû', 'sep', 'oct', 'nov', 'déc'];
const MONTH_NAMES_FULL = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

/**
 * Génère tous les jours du mois donné, week-end inclus.
 */
function generateDaysForMonth(year: number, month: number): Date[] {
  const days: Date[] = [];
  const last = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= last; d++) {
    days.push(new Date(year, month, d));
  }
  return days;
}

type CandidateInfo = {
  apprenantId?: string;
  name: string;
  type: string;
  nom: string;
  prenom: string;
  telephone: string;
  email: string;
  heure?: string;
  creneau?: string;
  pasInscritExamen?: boolean;
};

type ExamCandidate = {
  apprenantId?: string;
  /** Ligne du PDF CMA non rattachée (aucune fiche) : affichée « À rapprocher ». */
  attente?: { id: string; candidatsIds: string[]; raison: string | null; prenom: string; nom: string };
  cma?: AttenteCma[];
  /** Heure différente entre fiche et PDF : à vérifier, rien n'est écrasé. */
  conflitHeure?: string;
  /** Rendez-vous de la convocation CMA, par ligne du planning : affichage seul, distinct du créneau jury. */
  rdvCma?: RendezVousCma[];
  name: string;
  type: string;
  heure: string;
  telephone?: string;
};

type DayInfo = {
  date: Date;
  dateKey: string;
  label: string;
  expectedType: 'vtc' | 'taxi' | 'examen';
  reservedCandidates: CandidateInfo[];
  examCandidates: ExamCandidate[];
  creneaux?: { matin?: string; apresmidi?: string };
};

type WeekInfo = {
  label: string;
  days: DayInfo[];
};

// Mapping formation date → exam date (based on the planning schedule)
// VTC: Feb 16-24 → Mar 2-6 exams, TAXI: Feb 25-27 → Mar 5-6 exams
const FORMATION_TO_EXAM_MAP: Record<string, { date: string; heure: string }[]> = {
  // VTC training → exam dates (each training day maps to an exam day)
  '2026-02-16': [{ date: '2026-03-02', heure: '08:30' }, { date: '2026-03-02', heure: '10:00' }, { date: '2026-03-02', heure: '11:30' }, { date: '2026-03-02', heure: '13:30' }],
  '2026-02-17': [{ date: '2026-03-03', heure: '08:30' }, { date: '2026-03-03', heure: '10:00' }, { date: '2026-03-03', heure: '11:30' }, { date: '2026-03-03', heure: '13:30' }],
  '2026-02-18': [{ date: '2026-03-04', heure: '08:30' }, { date: '2026-03-04', heure: '10:00' }, { date: '2026-03-04', heure: '11:30' }, { date: '2026-03-04', heure: '13:30' }],
  '2026-02-19': [{ date: '2026-03-05', heure: '08:30' }, { date: '2026-03-05', heure: '10:00' }, { date: '2026-03-05', heure: '11:30' }, { date: '2026-03-05', heure: '13:30' }],
  '2026-02-20': [{ date: '2026-03-06', heure: '08:30' }, { date: '2026-03-06', heure: '10:00' }, { date: '2026-03-06', heure: '11:30' }, { date: '2026-03-06', heure: '13:30' }],
  '2026-02-23': [{ date: '2026-03-02', heure: '08:30' }, { date: '2026-03-02', heure: '10:00' }, { date: '2026-03-02', heure: '11:30' }, { date: '2026-03-02', heure: '13:30' }],
  '2026-02-24': [{ date: '2026-03-03', heure: '08:30' }, { date: '2026-03-03', heure: '10:00' }, { date: '2026-03-03', heure: '11:30' }, { date: '2026-03-03', heure: '13:30' }],
  // TAXI training → exam dates
  '2026-02-25': [{ date: '2026-03-05', heure: '08:30' }, { date: '2026-03-05', heure: '10:00' }, { date: '2026-03-05', heure: '11:30' }, { date: '2026-03-05', heure: '13:30' }],
  '2026-02-26': [{ date: '2026-03-06', heure: '08:30' }, { date: '2026-03-06', heure: '10:00' }, { date: '2026-03-06', heure: '11:30' }, { date: '2026-03-06', heure: '13:30' }],
  '2026-02-27': [{ date: '2026-03-06', heure: '08:30' }, { date: '2026-03-06', heure: '10:00' }, { date: '2026-03-06', heure: '11:30' }, { date: '2026-03-06', heure: '13:30' }],
};

export function PlanningCalendar({ onNavigateToApprenant }: { onNavigateToApprenant: (id: string) => void }) {
  const renderCandidateName = (candidate: { apprenantId?: string; name: string }) => {
    if (!candidate.apprenantId) return candidate.name;
    const apprenantId = candidate.apprenantId;
    return (
      <Button
        variant="link"
        className="h-auto max-w-full whitespace-normal p-0 text-left text-xs leading-tight text-inherit underline-offset-2"
        aria-label={`Ouvrir la fiche CRM de ${candidate.name}`}
        title={`Ouvrir la fiche CRM de ${candidate.name}`}
        onClick={() => onNavigateToApprenant(apprenantId)}
      >
        {candidate.name}
      </Button>
    );
  };
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const currentMonth = `${MONTH_NAMES_FULL[viewMonth]} ${viewYear}`;
  const [weeks, setWeeks] = useState<WeekInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncingSessions, setSyncingSessions] = useState(false);
  const [isPlanningMensuelOpen, setIsPlanningMensuelOpen] = useState(false);
  const [configDay, setConfigDay] = useState<DayInfo | null>(null);
  const [rapprochement, setRapprochement] = useState<ExamCandidate | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Aligne les sessions "pratique" sur le planning : crée les sessions manquantes
  // et inscrit tous les candidats réservés qui n'y figurent pas encore.
  const handleSyncSessions = async () => {
    setSyncingSessions(true);
    try {
      const res = await syncPratiqueSessionsFromPlanning();
      if (res.errors.length > 0) {
        toast.warning(
          `Sync partielle : ${res.sessionsCreated} session(s) créée(s), ${res.apprenantsAdded} apprenant(s) ajouté(s). Erreurs : ${res.errors.slice(0, 2).join(' | ')}`
        );
      } else {
        toast.success(
          `✅ Sessions alignées sur le planning : ${res.sessionsCreated} session(s) créée(s), ${res.apprenantsAdded} apprenant(s) ajouté(s) sur ${res.datesChecked} date(s)`
        );
      }
      setRefreshKey(k => k + 1);
    } catch (err: any) {
      toast.error("Erreur de synchronisation : " + (err?.message || 'Échec'));
    } finally {
      setSyncingSessions(false);
    }
  };

  // Vérification de cohérence planning ↔ sessions (lecture seule, avant affichage)
  const [coherence, setCoherence] = useState<PratiqueCoherenceReport | null>(null);
  const [checkingCoherence, setCheckingCoherence] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setCheckingCoherence(true);
    checkPratiqueSessionsCoherence()
      .then((rep) => { if (!cancelled) setCoherence(rep); })
      .catch(() => { if (!cancelled) setCoherence(null); })
      .finally(() => { if (!cancelled) setCheckingCoherence(false); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  // Le planning et ses compteurs suivent aussi les changements faits depuis
  // une autre page (réservation publique, Sessions ou fiche apprenant).
  useEffect(() => {
    const refresh = () => setRefreshKey(k => k + 1);
    window.addEventListener('cma-rattachement-change', refresh);
    window.addEventListener('focus', refresh);
    return () => { window.removeEventListener('cma-rattachement-change', refresh); window.removeEventListener('focus', refresh); };
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setRefreshKey(k => k + 1), 600);
    };
    const channel = supabase.channel(`planning-pratique-live-${Math.random().toString(36).slice(2)}`);
    for (const table of ['reservations_pratique', 'session_apprenants', 'sessions', 'planning_pratique_config']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh);
    }
    channel.subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, []);




  const goPreviousMonth = () => {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  };
  const goNextMonth = () => {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  };
  const goToday = () => {
    const t = new Date();
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
  };

  const toLocalDateKey = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // Sync exam dates from planning: for each apprenant with a training reservation,
  // automatically assign date_examen_pratique and heure_examen_pratique based on their slot position
  const handleSyncExamDates = async () => {
    setSyncing(true);
    try {
      // Fetch all reservations
      const { data: reservations, error: resError } = await supabase
        .from("reservations_pratique_actives")
        .select("date_choisie, type_formation, apprenant_id, created_at");
      if (resError) throw resError;

      // Group reservations by date, sorted by created_at (first come = first slot)
      const byDate: Record<string, { apprenant_id: string; created_at: string }[]> = {};
      (reservations || []).forEach(r => {
        if (!byDate[r.date_choisie]) byDate[r.date_choisie] = [];
        byDate[r.date_choisie].push({ apprenant_id: r.apprenant_id, created_at: r.created_at });
      });
      // Sort each day's candidates by creation date
      Object.values(byDate).forEach(list => list.sort((a, b) => a.created_at.localeCompare(b.created_at)));

      let updated = 0;
      let skipped = 0;
      for (const [date, candidates] of Object.entries(byDate)) {
        const examSlots = FORMATION_TO_EXAM_MAP[date];
        if (!examSlots) { skipped += candidates.length; continue; }
        for (let i = 0; i < candidates.length; i++) {
          const slot = examSlots[Math.min(i, examSlots.length - 1)];
          const { error } = await supabase
            .from("apprenants")
            .update({ date_examen_pratique: slot.date, heure_examen_pratique: slot.heure } as any)
            .eq("id", candidates[i].apprenant_id);
          if (!error) updated++;
        }
      }
      toast.success(`✅ ${updated} apprenant(s) mis à jour${skipped > 0 ? ` (${skipped} sans correspondance)` : ''}`);
      // Refresh planning
      setLoading(true);
    } catch (err: any) {
      toast.error("Erreur lors de la synchronisation : " + (err.message || 'Échec'));
    } finally {
      setSyncing(false);
    }
  };


  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      setLoading(true);

      // Plage du mois affiché
      const monthStart = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(viewYear, viewMonth + 1, 0).getDate();
      const monthEnd = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

      // Réservations (table reservations_pratique) sur le mois
      const { data: reservations, error: reservationError } = await supabase
        .from("reservations_pratique_actives")
        .select("date_choisie, type_formation, apprenant_id, creneau")
        .gte("date_choisie", monthStart)
        .lte("date_choisie", monthEnd);
      if (reservationError) throw reservationError;

      const released = await fetchAllRows<any>((from,to) => supabase.from('pratique_deplacements')
        .select('id,reservations_originales').order('id').range(from,to));
      const releasedDays = new Set<string>(released.flatMap(r => (r.reservations_originales ?? []).map((x:any) => `${x.apprenant_id}:${x.date_choisie}`)));

      // Sessions pratiques du mois (créées via import planning, etc.) + leurs apprenants
      const { data: sessionsData } = await supabase
        .from("sessions")
        .select("id, nom, type_session, date_debut, date_fin, session_apprenants(apprenant_id, heure_debut_personnalisee)")
        .in("type_session", PRATIQUE_TYPES)
        .gte("date_debut", monthStart)
        .lte("date_debut", monthEnd);

      // Charger tous les apprenants : l'API limite chaque réponse à 1 000 lignes.
      // Sans pagination, les candidats plus anciens/récents hors de cette première
      // page (par exemple HAMID ARGA) sont enregistrés mais invisibles au planning.
      const allApprenants: Array<{
        id: string;
        nom: string;
        prenom: string;
        telephone: string | null;
        email: string | null;
        date_examen_pratique: string | null;
        heure_examen_pratique: string | null;
        formation_choisie: string | null;
      }> = [];
      const pageSize = 1000;
      let pageStart = 0;
      while (true) {
        const { data: apprenantsPage, error: apprenantsError } = await supabase
          .from("apprenants")
          .select("id, nom, prenom, telephone, email, date_examen_pratique, heure_examen_pratique, formation_choisie")
          .is("deleted_at", null)
          .order("id")
          .range(pageStart, pageStart + pageSize - 1);
        if (apprenantsError) throw apprenantsError;
        if (!apprenantsPage || apprenantsPage.length === 0) break;
        allApprenants.push(...apprenantsPage);
        if (apprenantsPage.length < pageSize) break;
        pageStart += pageSize;
      }

      const appMap: Record<string, { nom: string; prenom: string; telephone: string; email: string; dateExam: string; formation: string }> = {};
      allApprenants.forEach(a => {
        appMap[a.id] = {
          nom: a.nom,
          prenom: a.prenom,
          telephone: a.telephone || '',
          email: a.email || '',
          dateExam: a.date_examen_pratique || '',
          formation: (a.formation_choisie || '').toLowerCase(),
        };
      });

      // Réservations groupées par date
      const byDate: Record<string, CandidateInfo[]> = {};
      (reservations || []).forEach(r => {
        if (!byDate[r.date_choisie]) byDate[r.date_choisie] = [];
        const app = appMap[r.apprenant_id];
        if (app) {
          byDate[r.date_choisie].push({
            apprenantId: r.apprenant_id,
            name: `${app.nom} ${app.prenom}`,
            type: r.type_formation,
            nom: app.nom,
            prenom: app.prenom,
            telephone: app.telephone,
            email: app.email,
            creneau: (r as any).creneau || undefined,
            pasInscritExamen: false,
          });
        }
      });

      // Type attendu par jour basé sur les sessions de la base + ajout des apprenants des sessions
      const sessionTypeByDate: Record<string, 'vtc' | 'taxi'> = {};
      (sessionsData || []).forEach((s: any) => {
        const nom = (s.nom || '').toLowerCase();
        const type: 'vtc' | 'taxi' = nom.includes('taxi') && !nom.includes('vtc') ? 'taxi' : 'vtc';
        const start = new Date(s.date_debut + 'T00:00:00');
        const end = new Date(s.date_fin + 'T00:00:00');
        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
          const k = toLocalDateKey(d);
          sessionTypeByDate[k] = type;
          // Injecter les apprenants liés à la session si pas déjà présents via reservations
          (s.session_apprenants || []).forEach((sa: any) => {
            const app = appMap[sa.apprenant_id];
            if (!app || releasedDays.has(`${sa.apprenant_id}:${k}`)) return;
            if (!byDate[k]) byDate[k] = [];
            const already = byDate[k].some(c => c.nom === app.nom && c.prenom === app.prenom);
            if (!already) {
              byDate[k].push({
                apprenantId: sa.apprenant_id,
                name: `${app.nom} ${app.prenom}`,
                type,
                nom: app.nom,
                prenom: app.prenom,
                telephone: app.telephone,
                email: app.email,
                pasInscritExamen: false,
                heure: sa.heure_debut_personnalisee || undefined,
              });
            }
          });
        }
      });

      // Candidats examen par date — inscription automatique dès qu'une date d'examen pratique
      // est renseignée (via import planning CMA, saisie manuelle ou document CMA).
      // L'heure par défaut est "À définir" si elle n'a pas encore été extraite/saisie.
      const examByDate: Record<string, ExamCandidate[]> = {};
      allApprenants.forEach(a => {
        if (a.date_examen_pratique) {
          if (!examByDate[a.date_examen_pratique]) examByDate[a.date_examen_pratique] = [];
          const type = (a.formation_choisie || '').toLowerCase().includes('taxi') ? 'TAXI' : 'VTC';
          examByDate[a.date_examen_pratique].push({
            apprenantId: a.id,
            name: `${a.prenom} ${a.nom}`,
            type,
            heure: a.heure_examen_pratique || 'À définir',
            telephone: a.telephone || '',
          });
        }
      });
      // Lignes du planning CMA importées depuis le PDF (ajout seul, fiches inchangées).
      const cmaLignes = await lireCmaEffectif(monthStart, monthEnd);
      const appById = new Map(allApprenants.map((a: any) => [a.id, a]));
      // Rendez-vous de convocation : une lecture en échec n'est jamais prise pour « aucun rendez-vous ».
      let rdvParLigne: Awaited<ReturnType<typeof lireRendezVousCma>> = new Map();
      if ((cmaLignes || []).length > 0) {
        try { rdvParLigne = await lireRendezVousCma(cmaLignes.map(l => l.id)); }
        catch { if (!cancelled) toast.error('Rendez-vous CMA non lus : seuls les créneaux jury sont affichés.'); }
      }
      (cmaLignes || []).forEach((l: any) => {
        const a: any = appById.get(l.apprenant_id);
        const list = examByDate[l.date_examen] || (examByDate[l.date_examen] = []);
        const nom = a ? `${a.prenom} ${a.nom}` : `${l.prenom_pdf} ${l.nom_pdf}`;
        // Dédoublonnage par identifiant de fiche uniquement (jamais par nom : homonymes).
        const existant = list.find(c => c.apprenantId === l.apprenant_id);
        const rdv = rendezVousDeLigne(l, rdvParLigne);
        if (existant) {
          if (rdv) existant.rdvCma = [...(existant.rdvCma ?? []), rdv];
          existant.cma = [...(existant.cma ?? []), cibleCma(l)];
          if (!existant.heure || existant.heure === 'À définir') existant.heure = l.heure;
          else if (existant.heure.slice(0, 5) !== l.heure) existant.conflitHeure = `PDF CMA : ${l.heure} (fiche : ${existant.heure})`;
          return;
        }
        list.push({ apprenantId: l.apprenant_id, cma: [cibleCma(l)], rdvCma: rdv ? [rdv] : undefined, name: nom, type: l.filiere === 'TAXI' ? 'TAXI' : 'VTC', heure: l.heure, telephone: a?.telephone || '' });
      });
      // Lignes du PDF non rattachées : visibles « À rapprocher » tant qu'aucun rattachement admin n'existe.
      const [{ data: attentes }, { data: rattachements }] = await Promise.all([
        supabase.from("cma_planning_attente").select("id, date_examen, heure, filiere, prenom_pdf, nom_pdf, raison, candidats_ids")
          .gte("date_examen", monthStart).lte("date_examen", monthEnd),
        supabase.from("cma_planning_attente_rattachements").select("attente_id"),
      ]);
      const rattachees = new Set((rattachements || []).map((r: any) => r.attente_id));
      (attentes || []).forEach((l: any) => {
        if (rattachees.has(l.id)) return;
        const list = examByDate[l.date_examen] || (examByDate[l.date_examen] = []);
        list.push({
          attente: { id: l.id, candidatsIds: l.candidats_ids || [], raison: l.raison, prenom: l.prenom_pdf, nom: l.nom_pdf },
          name: `${l.prenom_pdf} ${l.nom_pdf}`, type: l.filiere === 'TAXI' ? 'TAXI' : 'VTC', heure: l.heure,
        });
      });
      Object.values(examByDate).forEach(list => list.sort((a, b) => a.heure.localeCompare(b.heure)));

      // Fetch all planning configs and merge their day_time_slots (per-day AM/PM creneaux)
      const configs = await fetchAllRows<any>((from, to) => supabase.from('planning_pratique_config').select('id,day_time_slots,updated_at').order('updated_at', { ascending: false }).order('id').range(from, to));
      const creneauxByDate: Record<string, { matin?: string; apresmidi?: string }> = {};
      (configs || []).forEach((c: any) => {
        const slots = c.day_time_slots || {};
        Object.entries(slots).forEach(([k, v]: [string, any]) => {
          if (!Object.prototype.hasOwnProperty.call(creneauxByDate, k)) creneauxByDate[k] = creneauxFeuillePratique(v);
        });
      });

      // Construire les semaines pour le mois affiché
      const days = generateDaysForMonth(viewYear, viewMonth);
      const builtWeeks: WeekInfo[] = [];
      let currentWeek: DayInfo[] = [];
      let weekNum = 1;

      // Heuristique de fallback pour les types de jours (Fév 2026 hardcodé d'origine)
      const inferType = (d: Date, key: string): 'vtc' | 'taxi' | 'examen' => {
        if (sessionTypeByDate[key]) return sessionTypeByDate[key];
        if (examByDate[key]?.length) return 'examen';
        // Fallback : VTC par défaut, TAXI si réservations TAXI majoritaires
        const reserved = byDate[key] || [];
        if (reserved.length > 0) {
          const taxiCount = reserved.filter(c => (c.type || '').toLowerCase().includes('taxi')).length;
          return taxiCount > reserved.length / 2 ? 'taxi' : 'vtc';
        }
        return 'vtc';
      };

      days.forEach((d, i) => {
        const key = toLocalDateKey(d);
        currentWeek.push({
          date: d,
          dateKey: key,
          label: `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`,
          expectedType: inferType(d, key),
          reservedCandidates: byDate[key] || [],
          examCandidates: examByDate[key] || [],
          creneaux: creneauxByDate[key],
        });

        if (d.getDay() === 0 || i === days.length - 1) {
          builtWeeks.push({ label: `Semaine ${weekNum}`, days: currentWeek });
          currentWeek = [];
          weekNum++;
        }
      });

      if (cancelled) return;
      setWeeks(builtWeeks);
      setLoading(false);
    }
    fetchData().catch(() => { if (!cancelled) { setLoading(false); toast.error('Impossible de lire le planning CMA : aucun rapprochement effectué.'); } });
    return () => { cancelled = true; };
  }, [viewYear, viewMonth, refreshKey]);

  // Impression d'une semaine entière (7 jours) en une seule page
  const handlePrintWeek = (week: WeekInfo) => {
    const esc = (s: string) => (s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));
    const dayHtml = (day: DayInfo) => {
      // Une journée peut porter à la fois des examens et une formation pratique : les deux blocs sont imprimés.
      const blocExamens = () => {
        const sorted = [...day.examCandidates].sort((a, b) => a.heure.localeCompare(b.heure));
        const rows = sorted.length
          ? sorted
              .map(
                (c) =>
                  `<tr><td class="h">${esc(c.heure)}</td><td>${esc(c.name)} <span class="t">(${esc(c.type)})</span>${(c.rdvCma ?? []).map(r => `<br><span class="t">${esc(libelleCreneauJury(r))} · <b>${esc(libelleRendezVous(r))}</b>${r.lieu ? ` · ${esc(libelleLieu(r))}` : ''}</span>`).join('')}</td><td class="tel">${esc(c.telephone || '')}</td></tr>`
              )
              .join('')
          : '<tr><td colspan="3" class="empty">Aucun candidat programmé</td></tr>';
        return `<div class="dt">Examens pratiques</div><table>${rows}</table>`;
      };
      const blocFormation = () => {
        const sorted = [...day.reservedCandidates].sort((a, b) => (a.heure || '').localeCompare(b.heure || ''));
        const rows = sorted.length
          ? sorted
              .map(
                (c) =>
                  `<tr><td class="h">${esc((c.heure || '').slice(0, 5))}</td><td>${esc(c.name)}</td><td class="tel">${esc(c.telephone || '')}</td></tr>`
              )
              .join('')
          : '<tr><td colspan="3" class="empty">Aucune réservation</td></tr>';
        return `<div class="dt">Formation pratique ${day.expectedType === 'vtc' ? 'VTC' : 'TAXI'}</div><table>${rows}</table>`;
      };
      const blocs = [
        day.expectedType === 'examen' || day.examCandidates.length > 0 ? blocExamens() : '',
        day.expectedType !== 'examen' ? blocFormation() : '',
      ].join('');
      return `<div class="day"><div class="dh">${esc(day.label)}</div>${blocs}</div>`;
    };
    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Planning ${esc(week.label)}</title>
<style>
@page { size: A4 landscape; margin: 10mm; }
body { font-family: Arial, Helvetica, sans-serif; color:#111; }
h1 { font-size: 16px; margin: 0 0 8px; }
.grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
.day { border: 1px solid #999; border-radius: 4px; padding: 5px; page-break-inside: avoid; }
.dh { font-weight: bold; font-size: 11px; text-align:center; border-bottom:1px solid #ccc; padding-bottom:3px; margin-bottom:3px; }
.dt { font-size: 9px; font-weight: bold; color:#b91c1c; margin-bottom:3px; }
table { width:100%; border-collapse: collapse; }
td { font-size: 9px; padding: 1px 2px; vertical-align: top; border-bottom: 1px dotted #ddd; }
td.h { width: 30px; font-weight: bold; color:#444; }
td.tel { white-space: nowrap; font-variant-numeric: tabular-nums; }
.t { color:#666; }
.empty { font-style: italic; color:#888; }
</style></head><body><h1>${esc(currentMonth)} — ${esc(week.label)}</h1><div class="grid">${week.days.map(dayHtml).join('')}</div>
<script>window.onload=function(){window.print();}<\/script></body></html>`;
    const win = window.open('', '_blank', 'width=1200,height=800');
    if (!win) {
      toast.error("Autorisez les fenêtres pop-up pour imprimer le planning");
      return;
    }
    win.document.write(html);
    win.document.close();
  };

  if (loading) {
    return <div className="flex items-center justify-center p-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  }

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-semibold text-foreground capitalize">{currentMonth}</h2>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={goPreviousMonth} aria-label="Mois précédent">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={goNextMonth} aria-label="Mois suivant">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <Button variant="outline" size="sm" onClick={goToday}>Aujourd'hui</Button>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsPlanningMensuelOpen(true)}
            className="gap-1.5 text-xs"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Planning mensuel formateurs
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSyncExamDates}
            disabled={syncing}
            className="gap-1.5 text-xs"
            title="Assigner automatiquement les dates et heures d'examen pratique à chaque apprenant selon le planning"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Synchronisation...' : 'Sync dates examen'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSyncSessions}
            disabled={syncingSessions}
            className="gap-1.5 text-xs"
            title="Créer/compléter les sessions pratiques pour qu'elles correspondent exactement au planning"
          >
            <Users className={`h-3.5 w-3.5 ${syncingSessions ? 'animate-pulse' : ''}`} />
            {syncingSessions ? 'Synchronisation...' : 'Sync sessions ↔ planning'}
          </Button>
          <PlanningForm />

        </div>
      </div>

      <EntrainementSansExamenAlerte onNavigateToApprenant={onNavigateToApprenant} />

      {!checkingCoherence && coherence && coherence.total > 0 && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-destructive font-semibold text-sm">
              <AlertTriangle className="h-4 w-4" />
              Incohérences planning ↔ sessions ({coherence.total})
            </div>
            <Button
              size="sm"
              variant="outline"
              className="text-xs h-7"
              onClick={handleSyncSessions}
              disabled={syncingSessions}
            >
              {syncingSessions ? 'Correction...' : 'Corriger automatiquement'}
            </Button>
          </div>

          {coherence.datesSansSession.length > 0 && (
            <div className="text-xs space-y-1">
              <p className="font-medium text-foreground">Journées réservées sans session créée :</p>
              {coherence.datesSansSession.map((d) => (
                <p key={d.date} className="text-muted-foreground">
                  • {d.label} — {d.reservations} candidat{d.reservations > 1 ? 's' : ''} au planning, aucune session
                </p>
              ))}
            </div>
          )}

          {coherence.apprenantsManquants.length > 0 && (
            <div className="text-xs space-y-1">
              <p className="font-medium text-foreground">Apprenants du planning absents de la session :</p>
              {coherence.apprenantsManquants.map((d) => (
                <p key={d.date} className="text-muted-foreground">
                  • {d.label} — {d.sessionNom} : {d.apprenants.join(', ')}
                </p>
              ))}
            </div>
          )}

          {coherence.sessionsHorsCalendrier.length > 0 && (
            <div className="text-xs space-y-1">
              <p className="font-medium text-foreground">Sessions hors calendrier (aucune réservation ce jour) :</p>
              {coherence.sessionsHorsCalendrier.map((d) => (
                <p key={d.date} className="text-muted-foreground">
                  • {d.label} — {d.sessionNom} ({d.inscrits} inscrit{d.inscrits > 1 ? 's' : ''})
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {!checkingCoherence && coherence && coherence.total === 0 && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 px-4 py-2 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Planning et sessions cohérents : tous les candidats réservés sont inscrits.
        </div>
      )}


      {weeks.map((week) => (
        <div key={week.label} className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-foreground italic">{week.label}</h3>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => handlePrintWeek(week)}
              title="Imprimer les 7 jours de la semaine en une seule fois"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimer la semaine
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-3">
            {week.days.map((day) => (
              <div
                key={day.dateKey}
                className="bg-card border border-border rounded-lg p-3 min-h-[180px] flex flex-col"
              >
                <div className="text-sm font-semibold text-foreground mb-2 text-center border-b border-border pb-2">
                  {day.label}
                </div>
                <div className="flex flex-col gap-1 flex-1">
                  {(day.expectedType === 'examen' || day.examCandidates.length > 0) && (
                    <>
                      <span className="text-xs font-bold text-destructive">📋 Examens pratiques</span>
                      {day.examCandidates.length > 0 ? (
                        (() => {
                          const byTime: Record<string, ExamCandidate[]> = {};
                          day.examCandidates.forEach(c => {
                            if (!byTime[c.heure]) byTime[c.heure] = [];
                            byTime[c.heure].push(c);
                          });
                          return Object.entries(byTime).sort(([a], [b]) => a.localeCompare(b)).map(([heure, candidates]) => (
                            <div key={heure} className="mt-1">
                              <span className="text-[10px] font-bold text-muted-foreground uppercase">{heure}</span>
                              {candidates.map((c, i) => (
                                <span key={i} className={`text-xs leading-tight block ${c.type === 'TAXI' ? 'text-amber-600' : 'text-primary'}`}>
                                  {renderCandidateName(c)} <span className="text-[10px] font-medium">({c.type})</span>
                                  {c.attente && (
                                    <Button variant="link" className="h-auto p-0 text-[10px] font-bold text-destructive whitespace-normal"
                                      onClick={(e) => { e.stopPropagation(); setRapprochement(c); }}>À rapprocher</Button>
                                  )}
                                  {c.cma?.map(t => <Button key={t.id} variant="link"
                                    className="block h-auto p-0 text-left text-[10px] font-bold text-destructive whitespace-normal"
                                    onClick={() => setRapprochement({ ...c, attente: t })}>
                                    Rapprocher / vérifier la fiche{c.cma && c.cma.length > 1 ? ` · ${t.heure}` : ''}
                                  </Button>)}
                                  {c.rdvCma?.map(r => (
                                    <span key={r.ligneId} data-testid="rdv-cma" className="mt-0.5 block rounded bg-muted/50 py-0.5 sm:border sm:border-border sm:px-1 text-[10px] leading-snug text-foreground whitespace-normal break-words">
                                      <span className="block">{libelleCreneauJury(r)}</span>
                                      <span className="block font-bold">{libelleRendezVous(r)}</span>
                                      {r.lieu && <span className="block">{libelleLieu(r)}</span>}
                                    </span>
                                  ))}
                                  {c.conflitHeure && <span className="block text-[10px] font-bold text-destructive">À vérifier — {c.conflitHeure}</span>}
                                  {c.telephone && (
                                    <span className="block text-[10px] text-muted-foreground font-medium">☎ {c.telephone}</span>
                                  )}
                                </span>
                              ))}
                            </div>
                          ));
                        })()
                      ) : (
                        <span className="text-xs text-muted-foreground italic mt-1">Aucun candidat programmé</span>
                      )}
                    </>
                  )}
                  {day.expectedType !== 'examen' && (
                    <>
                      <span className={`text-xs font-bold ${day.expectedType === 'vtc' ? 'text-primary' : 'text-amber-600'}`}>
                        Formation pratique {day.expectedType === 'vtc' ? 'VTC' : 'TAXI'}
                      </span>
                      {(() => {
                        const parts = resolvePratiqueSlotParts(day.creneaux, day.expectedType as 'vtc' | 'taxi', 'journee');
                        if (parts.length === 0) return null;
                        return (
                          <span className="text-[10px] font-semibold text-muted-foreground block">
                            🕒 {parts.map(p => p.label).join(' / ')}
                          </span>
                        );
                      })()}
                      {day.reservedCandidates.length > 0 ? (
                        (() => {
                          const withTime = day.reservedCandidates.filter(c => c.heure);
                          const withoutTime = day.reservedCandidates.filter(c => !c.heure);
                          const byTime: Record<string, CandidateInfo[]> = {};
                          withTime.forEach(c => {
                            const h = (c.heure || '').slice(0, 5);
                            if (!byTime[h]) byTime[h] = [];
                            byTime[h].push(c);
                          });
                          return (
                            <>
                              {Object.entries(byTime).sort(([a], [b]) => a.localeCompare(b)).map(([heure, candidates]) => (
                                <div key={heure} className="mt-1">
                                  <span className="text-[10px] font-bold text-muted-foreground uppercase">{heure}</span>
                                  {candidates.map((c, i) => (
                                    <span key={i} className={`text-xs leading-tight block ${c.pasInscritExamen ? 'text-destructive font-bold' : 'text-foreground'}`}>
                                      {c.pasInscritExamen && '⚠️ '}{renderCandidateName(c)}
                                      {c.telephone && <span className="block text-[10px] text-muted-foreground font-medium">☎ {c.telephone}</span>}
                                      {c.pasInscritExamen && <span className="block text-[10px] text-destructive font-normal">Non inscrit à l'examen</span>}
                                    </span>
                                  ))}
                                </div>
                              ))}
                              {withoutTime.map((c, i) => {
                                const parts = resolvePratiqueSlotParts(
                                  day.creneaux,
                                  normalizePratiqueType(c.type || day.expectedType),
                                  normalizePratiqueCreneau(c.creneau),
                                );
                                const hoursLabel = parts.map(p => p.label).join(' + ');
                                return (
                                  <span key={`nt-${i}`} className={`text-xs leading-tight block ${c.pasInscritExamen ? 'text-destructive font-bold' : 'text-foreground'}`}>
                                    {c.pasInscritExamen && '⚠️ '}{renderCandidateName(c)}
                                    {hoursLabel && <span className="text-[10px] text-muted-foreground font-medium"> ({hoursLabel})</span>}
                                    {c.telephone && <span className="block text-[10px] text-muted-foreground font-medium">☎ {c.telephone}</span>}
                                    {c.pasInscritExamen && <span className="block text-[10px] text-destructive font-normal">Non inscrit à l'examen</span>}
                                  </span>
                                );
                              })}
                            </>
                          );
                        })()
                      ) : (
                        <span className="text-xs text-muted-foreground italic mt-1">En attente de réservations</span>
                      )}
                    </>
                  )}
                </div>
                <div className="mt-2 flex flex-col gap-1">
                  {day.expectedType !== 'examen' && day.reservedCandidates.length > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full gap-1 text-xs h-7"
                      onClick={async () => {
                        const sigs = await fetchPratiqueSignatures(
                          day.dateKey,
                          day.reservedCandidates.map(c => c.apprenantId).filter((x): x is string => !!x),
                        );
                        const result = generateEmargementPratiquePDF(
                          day.date,
                          day.expectedType as 'vtc' | 'taxi',
                          day.reservedCandidates.map(c => ({
                            nom: c.nom,
                            prenom: c.prenom,
                            telephone: c.telephone,
                            email: c.email,
                            signatureMatin: (c.apprenantId && sigs[c.apprenantId]?.matin) || null,
                            signatureApresMidi: (c.apprenantId && sigs[c.apprenantId]?.apres_midi) || null,
                            absentMatin: c.apprenantId ? sigs[c.apprenantId]?.matinAbsent : undefined,
                            absentApresMidi: c.apprenantId ? sigs[c.apprenantId]?.apresMidiAbsent : undefined,
                          })),
                          day.creneaux
                        );
                        toast.success("Feuille d'émargement téléchargée");
                        try {
                          const ids = day.reservedCandidates
                            .map(c => c.apprenantId)
                            .filter((x): x is string => !!x);
                          if (result?.blob && ids.length > 0) {
                            const dateRef = day.dateKey;
                            const saved = await saveEmargementToCRMForMany(
                              ids,
                              result.fileName,
                              result.blob,
                              `Feuille d'émargement pratique ${day.expectedType?.toUpperCase()} — ${dateRef}`,
                              dateRef,
                            );
                            if (saved > 0) toast.success(`Enregistrée dans ${saved} dossier(s) apprenant`);
                          }
                        } catch (e) {
                          console.error('[Planning] save emargement error', e);
                        }
                      }}
                    >
                      <Download className="h-3 w-3" />
                      Émargement
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full gap-1 text-xs h-7"
                    onClick={() => setConfigDay(day)}
                  >
                    <Settings2 className="h-3 w-3" />
                    Configurer
                  </Button>
                </div>
              </div>
            ))}
            {Array.from({ length: 7 - week.days.length }).map((_, i) => (
              <div key={`empty-${i}`} className="border rounded-lg p-3 min-h-[180px] bg-muted/10" />
            ))}
          </div>
        </div>
      ))}

      <div className="flex items-center gap-6 text-sm">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded bg-primary" />
          <span className="text-muted-foreground">VTC</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded bg-amber-500" />
          <span className="text-muted-foreground">TAXI</span>
        </div>
      </div>

      <PlanningMensuelFormateurs
        open={isPlanningMensuelOpen}
        onClose={() => setIsPlanningMensuelOpen(false)}
      />

      {configDay && (
        <DayConfigDialog
          open={!!configDay}
          onClose={() => setConfigDay(null)}
          date={configDay.date}
          initialType={
            configDay.expectedType === 'examen'
              ? (configDay.examCandidates.some(c => c.type === 'TAXI') ? 'examen_taxi' : 'examen_vtc')
              : (configDay.expectedType === 'taxi' ? 'formation_taxi' : 'formation_vtc')
          }
          initialSlots={
            configDay.expectedType === 'examen'
              ? configDay.examCandidates.filter(c => !c.attente).map(c => {
                  const parts = c.name.split(' ');
                  return { apprenant_id: c.apprenantId ?? '', nom: parts.slice(1).join(' '), prenom: parts[0], heure: c.heure };
                })
              : configDay.reservedCandidates.map(c => ({
                  apprenant_id: c.apprenantId ?? '',
                  nom: c.nom,
                  prenom: c.prenom,
                  heure: (c.heure || '08:30').slice(0, 5),
                }))
          }
          onSaved={() => setRefreshKey(k => k + 1)}
        />
      )}
      <RapprochementAttenteCmaDialog attente={rapprochement?.attente ?? null}
        onNavigateToApprenant={onNavigateToApprenant}
        onClose={() => setRapprochement(null)} onDone={() => setRefreshKey(k => k + 1)} />
    </div>
  );
}
