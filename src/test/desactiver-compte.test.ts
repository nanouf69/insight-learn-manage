import { beforeEach, describe, expect, it, vi } from 'vitest';
const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
import { desactiverCompte, reactiverCompte, reouvrirApresConfiguration } from '@/components/crm/apprenant-sections/desactiverCompte';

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

describe('Réactivation depuis la fiche, sans e-mail', () => {
  beforeEach(() => invoke.mockReset());
  it('demande la réactivation du seul dossier et relit le statut', async () => {
    invoke.mockResolvedValueOnce({ data: { success: true, etat: 'debloque' } })
      .mockResolvedValueOnce({ data: { found: true, banned: false } });
    await reactiverCompte('dossier-fictif', 'compte-fictif');
    expect(invoke.mock.calls).toEqual([
      ['delete-apprenant-account', { body: { apprenant_id: 'dossier-fictif', action: 'reactiver' } }],
      ['apprenant-auth-status', { body: { auth_user_id: 'compte-fictif' } }],
    ]);
  });
  it('affiche le refus du serveur (compte fermé après attestation)', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'non-2xx', context: { json: async () => ({ error: 'Ce compte a été fermé après l\'envoi de l\'attestation' }) } } });
    await expect(reactiverCompte('dossier-fictif', 'compte-fictif')).rejects.toThrow('attestation');
    expect(invoke).toHaveBeenCalledTimes(1);
  });
  it('ne déclare pas réactivé un compte encore bloqué', async () => {
    invoke.mockResolvedValueOnce({ data: { success: true } }).mockResolvedValueOnce({ data: { found: true, banned: true } });
    await expect(reactiverCompte('dossier-fictif', 'compte-fictif')).rejects.toThrow('encore bloqué');
  });
});


describe('« Configurer l\'accès » rouvre un compte désactivé à la main', () => {
  beforeEach(() => invoke.mockReset());
  it('compte actif : aucune réactivation demandée', async () => {
    invoke.mockResolvedValueOnce({ data: { found: true, banned: false } });
    expect(await reouvrirApresConfiguration('d', 'c')).toEqual({ ok: true, message: 'Accès cours mis à jour' });
    expect(invoke).toHaveBeenCalledTimes(1);
  });
  it('compte bloqué : réactivé et annoncé', async () => {
    invoke.mockResolvedValueOnce({ data: { found: true, banned: true } })
      .mockResolvedValueOnce({ data: { success: true } })
      .mockResolvedValueOnce({ data: { found: true, banned: false } });
    const issue = await reouvrirApresConfiguration('d', 'c');
    expect(issue.ok).toBe(true); expect(issue.message).toContain('compte réactivé');
    expect(invoke.mock.calls[1]).toEqual(['delete-apprenant-account', { body: { apprenant_id: 'd', action: 'reactiver' } }]);
  });
  it('refus du serveur : jamais annoncé comme réactivé', async () => {
    invoke.mockResolvedValueOnce({ data: { found: true, banned: true } })
      .mockResolvedValueOnce({ data: { error: 'fermé après attestation' } });
    const issue = await reouvrirApresConfiguration('d', 'c');
    expect(issue.ok).toBe(false); expect(issue.message).toContain('reste bloqué');
  });
});
