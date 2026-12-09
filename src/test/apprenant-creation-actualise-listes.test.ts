import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { actualiserListesApprenants } from '@/components/apprenants/actualiserListesApprenants';

describe('Nouvelle inscription : listes actualisées immédiatement', () => {
  it('relit la liste CRM encore fraîche et remonte le nouveau dossier sans recharger la page', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ancien = { id: 'ancien', created_at: '2026-12-08T16:00:00Z' };
    const nouveau = { id: 'nouveau', created_at: '2026-12-09T09:01:49Z' };
    client.setQueryData(['apprenants-crm'], [ancien]);
    const lire = vi.fn(async () => [nouveau, ancien]);
    const observer = new QueryObserver(client, { queryKey: ['apprenants-crm'], queryFn: lire, staleTime: 60_000 });
    const stop = observer.subscribe(() => undefined);
    expect(lire).not.toHaveBeenCalled();
    actualiserListesApprenants(client);
    await vi.waitFor(() => expect(client.getQueryData(['apprenants-crm'])).toEqual([nouveau, ancien]));
    expect(lire).toHaveBeenCalledTimes(1);
    stop(); client.clear();
  });
  it('invalide aussi les autres listes sans modifier une fiche ou ses preuves', () => {
    const client = new QueryClient();
    for (const key of ['apprenants-crm', 'apprenants', 'apprenants-examen']) client.setQueryData([key], []);
    const preuve = { notes: [12], signature: 'image-existante' };
    client.setQueryData(['apprenant-detail', 'ancien'], preuve);
    actualiserListesApprenants(client);
    for (const key of ['apprenants-crm', 'apprenants', 'apprenants-examen']) expect(client.getQueryState([key])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['apprenant-detail', 'ancien'])?.isInvalidated).toBe(false);
    expect(client.getQueryData(['apprenant-detail', 'ancien'])).toEqual(preuve);
    client.clear();
  });
});