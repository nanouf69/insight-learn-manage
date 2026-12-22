import { useEffect, useState } from "react";
import { GraduationCap, UserPlus, FileCheck, CreditCard, CheckCircle, AlertTriangle, CalendarCheck, Receipt, Mail, Send, LogIn, FileUp, FileSignature } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";

interface Activity {
  id: string;
  apprenantId: string;
  type: string;
  message: string;
  target: string;
  time: string;
  icon: typeof UserPlus;
  iconBg: string;
  iconColor: string;
}

interface RecentActivityProps {
  onNavigateToApprenant?: (apprenantId: string) => void;
}

const getFormationLabel = (code: string): string => {
  const labels: Record<string, string> = {
    'formation-continue-vtc': 'Formation Continue VTC — 200€',
    'formation-continue-taxi': 'Formation Continue TAXI — 299€',
    'continue-vtc': 'Formation Continue VTC — 200€',
    'continue-taxi': 'Formation Continue TAXI — 299€',
    'vtc': 'Formation VTC',
    'taxi': 'Formation TAXI',
    'vtc-exam': 'Formation VTC avec examen',
    'taxi-exam': 'Formation TAXI avec examen',
    'passage-pratique': 'Passage examen pratique',
    'repassage-pratique': 'Repassage examen pratique',
  };
  return labels[code] || code;
};

/** Formation continue, quelle que soit l'origine de la fiche (CRM, inscription publique, devis). */
export const estFormationContinue = (code?: string | null) => /(^|[\s+])(formation[- ])?continue[- ](vtc|taxi)/i.test(code || "");

const LIBELLES_DEVIS: Record<string, string> = {
  signe: "Devis signé", en_attente: "Devis envoyé, en attente de signature", telecharge: "Devis rempli, non signé", envoye: "Devis envoyé, en attente de signature",
};

export function RecentActivity({ onNavigateToApprenant }: RecentActivityProps) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timeoutId = setTimeout(() => {
      if (!active) return;
      setError("Activité indisponible pour le moment");
      setLoading(false);
    }, 10000);

    const fetchActivities = async () => {
      try {
        // Fetch system alerts (email failures, etc.)
        const [alertesRes, completedRes, reservationsRes, newRes, facturesRes, emailsRes, sentEmailsRes, devisRes] = await Promise.all([
          supabase
            .from('alertes_systeme')
            .select('*')
            .eq('lu', false)
            .order('created_at', { ascending: false })
            .limit(5),
          supabase
            .from('apprenants')
            .select('id, nom, prenom, updated_at, formation_choisie')
            .eq('documents_complets', true)
            .order('updated_at', { ascending: false })
            .limit(5),
          supabase
            .from('reservations_pratique_actives')
            .select('id, apprenant_id, date_choisie, type_formation, created_at')
            .order('created_at', { ascending: false })
            .limit(10),
          supabase
            .from('apprenants')
            .select('id, nom, prenom, created_at, formation_choisie')
            .order('created_at', { ascending: false })
            .limit(5),
          supabase
            .from('fournisseur_factures')
            .select('*, fournisseurs!inner(nom)')
            .order('created_at', { ascending: false })
            .limit(5),
          supabase
            .from('emails')
            .select('id, subject, sender_name, sender_email, received_at, created_at, type, apprenant_id')
            .eq('type', 'received')
            .order('received_at', { ascending: false })
            .limit(5),
          supabase
            .from('emails')
            .select('id, subject, sent_at, created_at, type, apprenant_id')
            .eq('type', 'sent')
            .not('apprenant_id', 'is', null)
            .order('sent_at', { ascending: false })
            .limit(10),
          supabase
            .from('devis_envois')
            .select('id, apprenant_id, formation, montant, statut, created_at, signed_at, client_nom')
            .order('created_at', { ascending: false })
            .limit(5),
        ]);

        const alertes = alertesRes.data || [];
        const completedApprenants = completedRes.data || [];
        const reservations = reservationsRes.data || [];
        const newApprenants = newRes.data || [];
        const fournisseurFactures = facturesRes.data || [];
        const recentEmails = emailsRes.data || [];
        const sentEmails = sentEmailsRes.data || [];
        const devisRecents = devisRes.data || [];

        // Fetch apprenant names for reservations
        const resApprenantIds = [...new Set(reservations?.map(r => r.apprenant_id) || [])];
        let resApprenantMap: Record<string, { nom: string; prenom: string }> = {};
        if (resApprenantIds.length > 0) {
          const { data: resApprenants } = await supabase
            .from('apprenants')
            .select('id, nom, prenom')
            .in('id', resApprenantIds);
          resApprenants?.forEach(a => { resApprenantMap[a.id] = a; });
        }

        const activityList: Activity[] = [];

        // Add system alerts first (priority)
        alertes?.forEach((a) => {
          const isConnexion = a.type === 'connexion_apprenant';
          const isDocUpload = a.type === 'document_upload';
          const isDevisSigne = a.type === 'devis_signe';
          activityList.push({
            apprenantId: '',
            id: `alert-${a.id}`,
            type: isConnexion ? "connexion" : isDocUpload ? "document" : isDevisSigne ? "devis_signe" : "alert",
            message: a.titre,
            target: a.message,
            time: formatDistanceToNow(new Date(a.created_at), { addSuffix: true, locale: fr }),
            icon: isConnexion ? LogIn : isDocUpload ? FileUp : isDevisSigne ? FileSignature : AlertTriangle,
            iconBg: isConnexion ? "bg-green-500/10" : isDocUpload ? "bg-blue-500/10" : isDevisSigne ? "bg-violet-500/10" : "bg-destructive/10",
            iconColor: isConnexion ? "text-green-600" : isDocUpload ? "text-blue-600" : isDevisSigne ? "text-violet-600" : "text-destructive",
          });
        });

        // Add completed onboarding activities
        completedApprenants?.forEach((a) => {
          activityList.push({
            apprenantId: a.id,
            id: `completed-${a.id}`,
            type: "onboarding_complete",
            message: `${a.prenom} ${a.nom} a terminé son dossier Bienvenue`,
            target: a.formation_choisie || "",
            time: formatDistanceToNow(new Date(a.updated_at), { addSuffix: true, locale: fr }),
            icon: CheckCircle,
            iconBg: "bg-success/10",
            iconColor: "text-success",
          });
        });

        // Add new inscription activities (exclude those already in completed)
        const completedIds = new Set(completedApprenants?.map(a => a.id) || []);
        newApprenants?.filter(a => !completedIds.has(a.id)).forEach((a) => {
          const isFormationContinue = estFormationContinue(a.formation_choisie);
          const formationLabel = getFormationLabel(a.formation_choisie || "");
          activityList.push({
            apprenantId: a.id,
            id: `new-${a.id}`,
            type: isFormationContinue ? "formation_continue" : "inscription",
            message: isFormationContinue 
              ? `📋 ${a.prenom} ${a.nom} — nouvelle inscription Formation Continue`
              : `${a.prenom} ${a.nom} a été inscrit`,
            target: formationLabel,
            time: formatDistanceToNow(new Date(a.created_at), { addSuffix: true, locale: fr }),
            icon: isFormationContinue ? GraduationCap : UserPlus,
            iconBg: isFormationContinue ? "bg-blue-500/10" : "bg-primary/10",
            iconColor: isFormationContinue ? "text-blue-600" : "text-primary",
          });
        });

        // Devis : visibles comme devis, jamais comme inscription confirmée.
        if (devisRecents.length > 0) {
          const ids = [...new Set(devisRecents.map(d => d.apprenant_id).filter(Boolean))] as string[];
          const noms: Record<string, string> = {};
          if (ids.length > 0) {
            const { data: fiches } = await supabase.from('apprenants').select('id, nom, prenom').in('id', ids);
            fiches?.forEach(f => { noms[f.id] = `${f.prenom ?? ''} ${f.nom ?? ''}`.trim(); });
          }
          devisRecents.forEach((d) => {
            const qui = (d.apprenant_id && noms[d.apprenant_id]) || d.client_nom || 'Client';
            const signe = d.statut === 'signe';
            activityList.push({
              apprenantId: d.apprenant_id || '',
              id: `devis-${d.id}`,
              type: "devis",
              message: `🧾 ${LIBELLES_DEVIS[d.statut || ''] || `Devis (${d.statut || 'statut inconnu'})`} — ${qui}`,
              target: [d.formation, d.montant].filter(Boolean).join(' • '),
              time: formatDistanceToNow(new Date((signe && d.signed_at) || d.created_at), { addSuffix: true, locale: fr }),
              icon: FileSignature,
              iconBg: signe ? "bg-violet-500/10" : "bg-amber-500/10",
              iconColor: signe ? "text-violet-600" : "text-amber-600",
            });
          });
        }

        // Add practical training reservation activities
        reservations?.forEach((r) => {
          const app = resApprenantMap[r.apprenant_id];
          if (app) {
            activityList.push({
              apprenantId: r.apprenant_id,
              id: `resa-${r.id}`,
              type: "reservation",
              message: `${app.prenom} ${app.nom} a choisi sa date pratique`,
              target: `${r.type_formation.toUpperCase()} — ${new Date(r.date_choisie).toLocaleDateString('fr-FR')}`,
              time: formatDistanceToNow(new Date(r.created_at), { addSuffix: true, locale: fr }),
              icon: CalendarCheck,
              iconBg: "bg-emerald-500/10",
              iconColor: "text-emerald-600",
            });
          }
        });

        fournisseurFactures?.forEach((f: any) => {
          activityList.push({
            apprenantId: '',
            id: `facture-fournisseur-${f.id}`,
            type: "facture_fournisseur",
            message: `📄 Facture déposée par ${f.fournisseurs?.nom || 'Fournisseur'}`,
            target: `→ ${f.destinataire}${f.montant ? ` — ${Number(f.montant).toLocaleString('fr-FR')}€` : ''}`,
            time: formatDistanceToNow(new Date(f.created_at), { addSuffix: true, locale: fr }),
            icon: Receipt,
            iconBg: "bg-orange-500/10",
            iconColor: "text-orange-600",
          });
        });

        recentEmails?.forEach((e) => {
          const sender = e.sender_name || e.sender_email || 'Inconnu';
          activityList.push({
            apprenantId: e.apprenant_id || '',
            id: `email-${e.id}`,
            type: "email_received",
            message: `✉️ Email reçu de ${sender}`,
            target: e.subject,
            time: formatDistanceToNow(new Date(e.received_at || e.created_at), { addSuffix: true, locale: fr }),
            icon: Mail,
            iconBg: "bg-indigo-500/10",
            iconColor: "text-indigo-600",
          });
        });

        // Fetch apprenant names for sent emails
        const sentApprenantIds = [...new Set(sentEmails?.map(e => e.apprenant_id).filter(Boolean) || [])];
        let sentApprenantMap: Record<string, { nom: string; prenom: string }> = {};
        if (sentApprenantIds.length > 0) {
          const { data: sentApprenants } = await supabase
            .from('apprenants')
            .select('id, nom, prenom')
            .in('id', sentApprenantIds);
          sentApprenants?.forEach(a => { sentApprenantMap[a.id] = a; });
        }

        sentEmails?.forEach((e) => {
          const app = e.apprenant_id ? sentApprenantMap[e.apprenant_id] : null;
          const recipientName = app ? `${app.prenom} ${app.nom}` : 'apprenant';
          activityList.push({
            apprenantId: e.apprenant_id || '',
            id: `email-sent-${e.id}`,
            type: "email_sent",
            message: `📤 Email envoyé à ${recipientName}`,
            target: e.subject,
            time: formatDistanceToNow(new Date(e.sent_at || e.created_at), { addSuffix: true, locale: fr }),
            icon: Send,
            iconBg: "bg-green-500/10",
            iconColor: "text-green-600",
          });
        });
        // Alerts stay on top, sort rest by most recent
        const alerts = activityList.filter(a => a.type === 'alert' || a.type === 'devis_signe');
        const rest = activityList.filter(a => a.type !== 'alert' && a.type !== 'devis_signe');
        if (active) {
          setActivities([...alerts, ...rest].slice(0, 10));
          setError(null);
        }
      } catch (err) {
        console.error('Error fetching activities:', err);
        if (active) setError("Activité indisponible pour le moment");
      } finally {
        clearTimeout(timeoutId);
        if (active) setLoading(false);
      }
    };

    fetchActivities();
    // Retour sur l'écran : l'activité est relue (au plus une fois toutes les 30 s), sans rechargement de page.
    let derniereLecture = Date.now();
    const surRetour = () => {
      if (!active || document.visibilityState !== "visible" || Date.now() - derniereLecture < 30000) return;
      derniereLecture = Date.now();
      fetchActivities();
    };
    window.addEventListener("focus", surRetour);
    document.addEventListener("visibilitychange", surRetour);
    return () => {
      active = false;
      clearTimeout(timeoutId);
      window.removeEventListener("focus", surRetour);
      document.removeEventListener("visibilitychange", surRetour);
    };
  }, []);

  if (loading) {
    return (
      <div className="stat-card">
        <h3 className="text-lg font-semibold text-foreground mb-4">Activité récente</h3>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-start gap-3 opacity-60">
              <div className="w-8 h-8 rounded-lg bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-muted rounded w-3/4" />
                <div className="h-3 bg-muted rounded w-1/4" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="stat-card">
      <h3 className="text-lg font-semibold text-foreground mb-4">Activité récente</h3>
      <div className="space-y-4">
        {error ? (
          <p className="text-sm text-muted-foreground">{error}</p>
        ) : activities.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune activité récente</p>
        ) : (
          activities.map((activity) => (
            <div 
              key={activity.id} 
              className="flex items-start gap-3 cursor-pointer hover:bg-muted/50 rounded-lg p-2 -mx-2 transition-colors"
              onClick={() => onNavigateToApprenant?.(activity.apprenantId)}
            >
              <div className={`p-2 rounded-lg ${activity.iconBg}`}>
                <activity.icon className={`w-4 h-4 ${activity.iconColor}`} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-foreground">
                  {activity.message}
                  {activity.target && (
                    <> — <span className="font-medium">{activity.target}</span></>
                  )}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">{activity.time}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
