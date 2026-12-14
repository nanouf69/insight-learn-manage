import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { RapprochementAttenteCmaDialog } from '@/components/planning/RapprochementAttenteCmaDialog';
import { lireCmaEffectif, type AttenteCma } from '@/components/planning/cmaReconciliation';
import { supabase } from "@/integrations/supabase/client";
import { anomaliesEntrainementExamen, type AttenteLite, type ReservationLite } from "@/lib/entrainementSansExamen";

const fr = (d: string) => d.split("-").reverse().join("/");

/** Affichage seul : élèves inscrits à un entraînement pratique sans examen pratique au planning CRM (ou examen avant l'entraînement). */
export function EntrainementSansExamenAlerte({ reservations, debut = "planning", fin = "planning", onNavigateToApprenant }: { reservations?: ReservationLite[]; debut?: string; fin?: string; onNavigateToApprenant?: (id: string) => void }) {
  const queryClient = useQueryClient();
  const [cible, setCible] = useState<AttenteCma | null>(null);
  useEffect(() => {
    const refresh = () => { queryClient.invalidateQueries({ queryKey: ['entrainement-sans-examen'] }); };
    window.addEventListener('cma-rattachement-change', refresh);
    return () => window.removeEventListener('cma-rattachement-change', refresh);
  }, [queryClient]);
  // Entraînements récents (60 j) et à venir, quelle que soit la période affichée.
  const depuis = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const { data: reservationsPlanning, isError: erreurReservations } = useQuery({
    queryKey: ['entrainement-reservations-alerte', depuis],
    enabled: reservations === undefined,
    queryFn: async () => {
      const rows: ReservationLite[] = [];
      for (let offset = 0; ; offset += 500) {
        const result = await supabase.from('reservations_pratique_actives')
          .select('apprenant_id,date_choisie').gte('date_choisie', depuis)
          .order('id').range(offset, offset + 499);
        if (result.error) throw result.error;
        rows.push(...(result.data ?? []));
        if ((result.data?.length ?? 0) < 500) return rows;
      }
    },
  });
  const visibles = (reservations ?? reservationsPlanning ?? []).filter((r) => r.date_choisie && r.date_choisie >= depuis && !!debut && !!fin);
  const ids = [...new Set(visibles.map((r) => r.apprenant_id))];
  const { data, isError: erreurExamen } = useQuery({
    queryKey: ["entrainement-sans-examen", ids.sort().join(","), visibles.map((r) => `${r.apprenant_id}:${r.date_choisie}`).sort().join(","), "noms-pdf"],
    enabled: ids.length > 0,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const lireAttentes = async (): Promise<AttenteLite[]> => {
        const rows: AttenteLite[] = [];
        const premierEntrainement = visibles.map((r) => r.date_choisie ?? "").sort()[0];
        if (!premierEntrainement) return rows;
        for (let offset = 0; ; offset += 500) {
          const result = await supabase.from("cma_planning_attente")
            .select("id, date_examen, heure, candidats_ids, statut_rapprochement, prenom_pdf, nom_pdf, filiere")
            .gte("date_examen", premierEntrainement).order("id").range(offset, offset + 499);
          if (result.error) throw result.error;
          rows.push(...(result.data ?? []));
          if ((result.data?.length ?? 0) < 500) return rows;
        }
      };
      const [apps, cma, attente] = await Promise.all([
        supabase.from("apprenants").select("id, prenom, nom, date_examen_pratique").in("id", ids),
        lireCmaEffectif(),
        lireAttentes(),
      ]);
      if (apps.error) throw apps.error;
      return anomaliesEntrainementExamen(visibles, apps.data ?? [], cma, [...attente,
        ...cma.map((l) => ({ ...l, ligne_id: l.id, candidats_ids: [], statut_rapprochement: "fiche_a_confirmer" })),
      ]);
    },
  });
  if (erreurReservations || erreurExamen) return <p role="alert" className="text-destructive font-semibold">Impossible de vérifier les inscrits à l’entraînement sans examen pratique.</p>;
  if (!data?.length) return null;
  return (
    <div className="rounded-md border border-destructive bg-destructive/5 p-3 mb-3">
      <p className="text-sm font-bold text-destructive mb-1">
        Contrôle entraînement / examen pratique — absents, antérieurs ou à rapprocher ({data.length})
      </p>
      <ul className="text-sm text-destructive font-semibold space-y-0.5">
        {data.map((a) => (
          <li key={a.id}>
            {a.prenom} {a.nom.toUpperCase()} — entraînement le {a.dateEntrainement.split("-").reverse().join("/")}
            {a.categorie === "a_rapprocher"
              ? ` · examen au planning CMA à rapprocher : ${a.aRapprocher.map((t) => `${fr(t.date)} ${t.heure.replace(":", "h")}${t.nbCandidats > 1 ? ` (${t.nbCandidats} fiches possibles)` : " (fiche à confirmer)"}`).join(", ")}`
              : a.dateExamen ? ` · examen le ${fr(a.dateExamen)} (avant l'entraînement)` : " · aucun examen pratique"}
            {a.aRapprocher.map(t => t.source.id && <Button key={`${t.source.ligne_id ?? 'attente'}:${t.source.id}`} variant="link"
              className="h-auto px-1 py-0 text-destructive whitespace-normal text-left"
              onClick={() => setCible({ id: t.source.id ?? '', ligneId: t.source.ligne_id,
                actuelId: t.source.apprenant_id, revision: t.source.revision, candidatsIds: [...new Set([a.id, ...(t.source.candidats_ids ?? []), ...(t.source.apprenant_id ? [t.source.apprenant_id] : [])])],
                prenom: t.source.prenom_pdf ?? '', nom: t.source.nom_pdf ?? '', raison: 'Vérifier les fiches candidates ; aucune identité déduite du nom seul.', date: t.date, heure: t.heure })}>
              Rapprocher / vérifier la fiche · {fr(t.date)} {t.heure}
            </Button>)}
          </li>
        ))}
      </ul>
      <RapprochementAttenteCmaDialog attente={cible} onClose={() => setCible(null)} onDone={() => undefined} onNavigateToApprenant={onNavigateToApprenant} />
    </div>
  );
}
