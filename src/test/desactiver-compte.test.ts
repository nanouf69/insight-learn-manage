import { beforeEach, describe, expect, it, vi } from 'vitest';
const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
import { desactiverCompte } from '@/components/crm/apprenant-sections/desactiverCompte';

describe('Désactivation individuelle sans suppression ni e-mail', () => {
  beforeEach(() => invoke.mockReset());
  it('appelle seulement le blocage existant du dossier demandé et relit le statut', async () => {
    invoke.mockResolvedValueOnce({ data: { found: true, banned: false } })
      .mockResolvedValueOnce({ data: { success: true } })
      .mockResolvedValueOnce({ data: { found: true, banned: true } });
    await desactiverCompte('dossier-fictif', 'compte-fictif');
    expect(invoke.mock.calls).toEqual([
      ['apprenant-auth-status', { body: { auth_user_id: 'compte-fictif' } }],
      ['delete-apprenant-account', { body: { apprenant_id: 'dossier-fictif' } }],
      ['apprenant-auth-status', { body: { auth_user_id: 'compte-fictif' } }],
    ]);
  });
  it('ne réexécute rien pour un compte déjà bloqué', async () => {
    invoke.mockResolvedValue({ data: { found: true, banned: true } });
    await desactiverCompte('dossier-fictif', 'compte-fictif');
    expect(invoke).toHaveBeenCalledTimes(1);
  });
  it('refuse une lecture impossible sans demander de blocage', async () => {
    invoke.mockResolvedValue({ error: { message: 'Lecture refusée' } });
    await expect(desactiverCompte('dossier-fictif', 'compte-fictif')).rejects.toThrow('Lecture refusée');
    expect(invoke).toHaveBeenCalledTimes(1);
  });
  it('ne déclare pas désactivé un compte encore actif après la demande', async () => {
    invoke.mockResolvedValueOnce({ data: { found: true, banned: false } })
      .mockResolvedValueOnce({ data: { success: true } })
      .mockResolvedValueOnce({ data: { found: true, banned: false } });
    await expect(desactiverCompte('dossier-fictif', 'compte-fictif')).rejects.toThrow('statut non confirmé');
  });
});