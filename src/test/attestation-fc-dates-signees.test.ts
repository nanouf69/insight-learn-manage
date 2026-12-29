import { describe, expect, it, vi, beforeEach } from 'vitest';
const rpc = vi.fn();
const single = vi.fn();
const eq = vi.fn(() => ({ single }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args), from: () => ({ select: () => ({ eq }) }) } }));
import { chargerDatesPresenceAttestationFC, datesPresenceFCControlees } from '@/lib/attestationFcVerrou';

const controle = { autorise: true, requis: 4, signes: 4, session_id: 'fc', manquants: [] };
describe('Dates signées de l’attestation FC', () => {
  beforeEach(() => { vi.clearAllMocks(); rpc.mockResolvedValue({ data: controle, error: null }); single.mockResolvedValue({ data: { date_debut: '2026-12-23', date_fin: '2026-12-24' }, error: null }); });
  it('quatre signatures : exactement les deux dates de présence', async () => {
    expect(await chargerDatesPresenceAttestationFC('eleve', 'fc')).toEqual(['2026-12-23', '2026-12-24']);
    expect(eq).toHaveBeenCalledWith('id', 'fc');
  });
  it('trois signatures ne permettent pas de certifier deux jours', () => {
    expect(() => datesPresenceFCControlees({ ...controle, signes: 3 }, '2026-12-23', '2026-12-24')).toThrow('Deux signatures par jour');
  });
  it('ne remplit pas les jours non signés du week-end entre vendredi et lundi', () => {
    expect(datesPresenceFCControlees(controle, '2026-12-25', '2026-12-28')).toEqual(['2026-12-25', '2026-12-28']);
  });
  it('refuse une autre session au lieu de reprendre ses signatures', async () => {
    await expect(chargerDatesPresenceAttestationFC('eleve', 'autre')).rejects.toThrow('ne correspond pas');
    expect(single).not.toHaveBeenCalled();
  });
  it('refuse une lecture impossible, sans dates de remplacement', async () => {
    single.mockResolvedValue({ data: null, error: { message: 'réseau' } });
    await expect(chargerDatesPresenceAttestationFC('eleve')).rejects.toThrow('Lecture des dates');
  });
  it('respecte un refus serveur', async () => {
    rpc.mockResolvedValue({ data: { ...controle, autorise: false, signes: 3, manquants: [{ date: '2026-12-24', creneau: 'apres_midi' }] }, error: null });
    await expect(chargerDatesPresenceAttestationFC('eleve')).rejects.toThrow('24/12/2026 après-midi');
    expect(single).not.toHaveBeenCalled();
  });
  it('refuse une date impossible', () => {
    expect(() => datesPresenceFCControlees(controle, '2026-02-30', '2026-03-02')).toThrow('invalides');
  });
});