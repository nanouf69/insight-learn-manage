import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { anomaliesEntrainementExamen, type AttenteLite, type ReservationLite } from "@/lib/entrainementSansExamen";

const fr = (d: string) => d.split("-").reverse().join("/");

/** Affichage seul : élèves inscrits à un entraînement pratique sans examen pratique au planning CRM (ou examen avant l'entraînement). */
export function EntrainementSansExamenAlerte({ reservations, debut = "planning", fin = "planning" }: { reservations?: ReservationLite[]; debut?: string; fin?: string }) {
  // Entraînements récents (60 j) et à venir, quelle que soit la période affichée.
  const depuis = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const { data: reservationsPlanning, isError: erreurReservations } = useQuery({
    queryKey: ['entrainement-reservations-alerte', depuis],
    enabled: reservations === undefined,
    queryFn: async () => {
      const rows: ReservationLite[] = [];
      for (let offset = 0; ; offset += 500) {
        const result = await supabase.from('reservations_pratique')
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
            .select("date_examen, heure, candidats_ids, statut_rapprochement, prenom_pdf, nom_pdf, filiere")
            .gte("date_examen", premierEntrainement).order("id").range(offset, offset + 499);
          if (result.error) throw result.error;
          rows.push(...(result.data ?? []));
          if ((result.data?.length ?? 0) < 500) return rows;
        }
      };
      const lireLignes = async () => {
        const rows: Array<{ apprenant_id: string; date_examen: string; heure: string; filiere: string; prenom_pdf: string; nom_pdf: string }> = [];
        for (let offset = 0; ; offset += 500) {
          const result = await supabase.from("cma_planning_lignes")
            .select("apprenant_id, date_examen, heure, filiere, prenom_pdf, nom_pdf")
            .order("id").range(offset, offset + 499);
          if (result.error) throw result.error;
          rows.push(...(result.data ?? []));
          if ((result.data?.length ?? 0) < 500) return rows;
        }
      };
      const [apps, cma, attente] = await Promise.all([
        supabase.from("apprenants").select("id, prenom, nom, date_examen_pratique").in("id", ids),
        lireLignes(),
        lireAttentes(),
      ]);
      if (apps.error) throw apps.error;
      return anomaliesEntrainementExamen(visibles, apps.data ?? [], cma, [...attente,
        ...cma.map((l) => ({ ...l, candidats_ids: [], statut_rapprochement: "fiche_a_confirmer" })),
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
          </li>
        ))}
      </ul>
    </div>
  );
}
