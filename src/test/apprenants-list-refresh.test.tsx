import { act, cleanup, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useApprenantsListRefresh } from '@/hooks/useApprenantsListRefresh';

const h = vi.hoisted(() => ({ events: [] as (() => void)[], statuses: [] as ((s: string) => void)[], remove: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  channel: () => {
    const channel = {
      on: (_type: string, _filter: unknown, callback: () => void) => { h.events.push(callback); return channel; },
      subscribe: (callback: (s: string) => void) => { h.statuses.push(callback); return channel; },
    };
    return channel;
  }, removeChannel: h.remove,
} }));
let client: QueryClient;
beforeEach(() => {
  vi.useFakeTimers(); h.events = []; h.statuses = []; h.remove.mockClear();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  for (const key of ['apprenants-crm', 'apprenants', 'apprenants-examen']) client.setQueryData([key], []);
});
afterEach(() => { cleanup(); client.clear(); vi.useRealTimers(); vi.restoreAllMocks(); });
const mount = (active = true) => renderHook(({ active }) => useApprenantsListRefresh(active), {
  initialProps: { active }, wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
});
describe('Actualisation automatique de la liste CRM', () => {
  it('relit les trois listes au retour sur la fenêtre et regroupe les événements sans répétition périodique', () => {
    mount(); const invalidate = vi.spyOn(client, 'invalidateQueries');
    act(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); vi.advanceTimersByTime(300); });
    expect(invalidate).toHaveBeenCalledTimes(3);
    expect(client.getQueryState(['apprenants-crm'])?.isInvalidated).toBe(true);
    act(() => vi.advanceTimersByTime(120_000));
    expect(invalidate).toHaveBeenCalledTimes(3);
  });
  it('relit après une inscription publiée ou une reconnexion temps réel', () => {
    mount(); const invalidate = vi.spyOn(client, 'invalidateQueries');
    act(() => { h.events[0](); h.statuses[0]('SUBSCRIBED'); vi.advanceTimersByTime(300); });
    expect(invalidate).toHaveBeenCalledTimes(3);
  });
  it('relit après une fiche confirmée, sans boucle provoquée par les listes elles-mêmes', () => {
    mount(); const invalidate = vi.spyOn(client, 'invalidateQueries');
    act(() => { client.setQueryData(['apprenant-detail', 'fictif'], { nom: 'Modifié' }); vi.advanceTimersByTime(300); });
    expect(invalidate).toHaveBeenCalledTimes(3);
    act(() => vi.advanceTimersByTime(300));
    expect(invalidate).toHaveBeenCalledTimes(3);
  });
  it('ne remonte pas les éditeurs et ignore les événements après fermeture de la liste', () => {
    const { rerender } = mount(); const old = h.events[0];
    act(() => old()); rerender({ active: false });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    act(() => { old(); window.dispatchEvent(new Event('focus')); vi.advanceTimersByTime(300); });
    expect(invalidate).not.toHaveBeenCalled(); expect(h.remove).toHaveBeenCalledTimes(1);
  });
  it('ne relit pas en arrière-plan, puis relit quand la fenêtre redevient visible', () => {
    mount(); vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    act(() => { h.events[0](); vi.advanceTimersByTime(300); });
    expect(invalidate).not.toHaveBeenCalled();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); vi.advanceTimersByTime(300); });
    expect(invalidate).toHaveBeenCalledTimes(3);
  });
  it('relit après une modification apprenant confirmée, jamais après un refus ou une autre opération', async () => {
    mount(); const invalidate = vi.spyOn(client, 'invalidateQueries');
    const failed = client.getMutationCache().build(client, {
      mutationFn: async (_v: { apprenantId: string }) => { throw new Error('refus fictif'); }, retry: false,
    });
    await act(async () => { await failed.execute({ apprenantId: 'fictif' }).catch(() => undefined); });
    act(() => vi.advanceTimersByTime(300));
    expect(invalidate).not.toHaveBeenCalled();
    const unrelated = client.getMutationCache().build(client, { mutationFn: async () => 'ok' });
    await act(async () => { await unrelated.execute(undefined); });
    act(() => vi.advanceTimersByTime(300));
    expect(invalidate).not.toHaveBeenCalled();
    const saved = client.getMutationCache().build(client, { mutationFn: async (_v: { apprenantId: string }) => 'ok' });
    await act(async () => { await saved.execute({ apprenantId: 'fictif' }); });
    act(() => vi.advanceTimersByTime(300));
    expect(invalidate).toHaveBeenCalledTimes(3);
  });
});