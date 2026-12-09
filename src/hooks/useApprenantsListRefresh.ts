import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { actualiserListesApprenants } from '@/components/apprenants/actualiserListesApprenants';

/** Event-driven reads only; never remount a form or poll the database. */
export function useApprenantsListRefresh(active: boolean) {
  const client = useQueryClient();
  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (disposed || document.visibilityState === 'hidden' || timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (!disposed) actualiserListesApprenants(client);
      }, 300);
    };
    const stopQueries = client.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.query.queryKey[0] === 'apprenant-detail'
        && (event.action.type === 'success' || event.action.type === 'invalidate')) refresh();
    });
    const stopMutations = client.getMutationCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
      const key = event.mutation.options.mutationKey?.[0];
      const variables = event.mutation.state.variables;
      const owner = typeof variables === 'object' && variables !== null
        ? variables as Record<string, unknown> : {};
      if ((typeof key === 'string' && key.startsWith('apprenant'))
        || typeof owner.apprenantId === 'string' || typeof owner.apprenant_id === 'string') refresh();
    });
    // Already published enrollment events; apprenants itself is not published.
    const channel = supabase.channel(`apprenants-list-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'session_apprenants' }, refresh)
      .subscribe((status) => { if (status === 'SUBSCRIBED') refresh(); });
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
      stopQueries();
      stopMutations();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
      void supabase.removeChannel(channel);
    };
  }, [active, client]);
}