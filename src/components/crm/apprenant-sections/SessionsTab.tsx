import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar, ExternalLink, Users, MapPin, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { lireDossiersPersonne } from "@/lib/inscriptionsMultiples";

type SessionRow = {
  id: string;
  nom: string | null;
  type_session: string | null;
  date_debut: string | null;
  date_fin: string | null;
  lieu: string | null;
  heure_debut: string | null;
  heure_fin: string | null;
};

export function SessionsTab({ apprenant }: { apprenant: { id: string; dossier_principal_id?: string | null } }) {
  const navigate = useNavigate();
  const { data: sessions = [], isLoading: loading, isError, refetch } = useQuery({
    queryKey: ["crm-sessions-personne", apprenant.id, apprenant.dossier_principal_id ?? null],
    queryFn: async () => {
      const dossiers = await lireDossiersPersonne(apprenant.id, apprenant.dossier_principal_id ?? null);
      const uniq = new Map<string, SessionRow>();
      for (const id of new Set([apprenant.id, ...dossiers.map((d) => d.id)])) {
        let offset = 0;
        while (true) {
          const { data: links, error } = await supabase
            .from("session_apprenants")
            .select("session_id, sessions:session_id(id, nom, type_session, date_debut, date_fin, lieu, heure_debut, heure_fin)")
            .eq("apprenant_id", id).order("session_id").range(offset, offset + 499);
          if (error) throw error;
          if (!links?.length) break;
          for (const l of links as any[]) {
            if (!l.sessions?.id) throw new Error("Session inscrite non lisible");
            uniq.set(l.sessions.id, l.sessions);
          }
          offset += links.length;
        }
      }
      const list = await Promise.all(Array.from(uniq.values()).map(async (s) => {
        const { count, error } = await supabase.from("session_apprenants")
          .select("session_id", { count: "exact", head: true }).eq("session_id", s.id);
        if (error || count == null) throw error ?? new Error("Effectif non lisible");
        return { ...s, participants: count };
      }));
      return list.sort((a, b) => (b.date_debut || "").localeCompare(a.date_debut || "") || a.id.localeCompare(b.id));
    },
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Chargement des sessions...
      </div>
    );
  }

  if (isError) {
    return <Card className="p-6 text-sm text-destructive">
      Impossible de lire toutes les sessions de cette personne. La liste n’est pas confirmée.
      <Button variant="outline" className="ml-3" onClick={() => void refetch()}>Réessayer</Button>
    </Card>;
  }

  if (sessions.length === 0) {
    return (
      <Card className="p-6 text-center text-sm text-muted-foreground">
        Cet apprenant n'est inscrit à aucune session.
      </Card>
    );
  }

  const fmt = (d?: string | null) => (d ? format(new Date(d), "dd MMM yyyy", { locale: fr }) : "-");

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{sessions.length} session{sessions.length > 1 ? "s" : ""} d’inscription — tous les dossiers liés de cette personne</p>
      {sessions.map((s) => (
        <Card
          key={s.id}
          className="p-4 hover:shadow-md transition cursor-pointer"
          onClick={() => navigate(`/sessions/${s.id}`, { state: { from: window.location.search.includes("section=") ? window.location.pathname + window.location.search : "/?section=apprenants" } })}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-base">{s.nom || "Session sans nom"}</h3>
                {s.type_session && <Badge variant="secondary">{s.type_session}</Badge>}
              </div>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4" />
                  {fmt(s.date_debut)} → {fmt(s.date_fin)}
                  {s.heure_debut && s.heure_fin && (
                    <span className="ml-1">({s.heure_debut.slice(0, 5)}-{s.heure_fin.slice(0, 5)})</span>
                  )}
                </div>
                {s.lieu && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4" />
                    {s.lieu}
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  {s.participants} apprenant{s.participants > 1 ? "s" : ""}
                </div>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/sessions/${s.id}`, { state: { from: window.location.search.includes("section=") ? window.location.pathname + window.location.search : "/?section=apprenants" } });
              }}
            >
              <ExternalLink className="w-3.5 h-3.5 mr-1" />
              Ouvrir
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
