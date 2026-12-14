import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/supabase/fetch-all-rows';

export function HistoriqueDeplacementsPratique({ session }: { session: string }) {
  const { data, error } = useQuery({
    queryKey: ['historique-deplacements-pratique', session],
    queryFn: async () => {
      const reports = await fetchAllRows<any>((from,to) => supabase.from('pratique_deplacements')
        .select('id,apprenant_id,source_examen,cible_examen,reservations_originales,created_at')
        .or(`source_examen.eq.${session},cible_examen.eq.${session}`)
        .order('created_at',{ascending:false}).order('id').range(from,to));
      const names = new Map<string,string>();
      const ids = [...new Set<string>(reports.map(r => r.apprenant_id))];
      for (let i=0;i<ids.length;i+=100) {
        const {data: apps,error} = await supabase.from('apprenants').select('id,nom,prenom').in('id',ids.slice(i,i+100));
        if(error) throw error;
        for(const a of apps ?? []) names.set(a.id, `${a.prenom} ${a.nom}`);
      }
      return reports.map(r => ({...r,nom:names.get(r.apprenant_id) ?? 'Fiche non disponible'}));
    },
  });
  if(error) return <p role="alert">Historique des déplacements indisponible : réessayez.</p>;
  if(!data?.length) return null;
  return <section className="rounded border p-3 space-y-2">
    <h3 className="font-semibold">Historique des déplacements pratiques</h3>
    {data.map(r => <div key={r.id} className="text-sm border-t pt-2">
      <strong>{r.nom}</strong> · {r.source_examen} → {r.cible_examen} · {new Date(r.created_at).toLocaleString('fr-FR',{timeZone:'Europe/Paris'})}
      {(r.reservations_originales ?? []).map((s:any) => <p key={s.id}>Place libérée : {s.date_choisie.split('-').reverse().join('/')} · {s.type_formation.toUpperCase()} · {s.creneau}. Réservation originale conservée ; signatures consultables dans le dossier et la session d’origine.</p>)}
    </div>)}
  </section>;
}
