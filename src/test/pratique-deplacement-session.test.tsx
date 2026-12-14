import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DeplacerPratiqueButton } from '@/components/examens/DeplacerPratiqueButton';
import { deplacerCandidatsPratique } from '@/lib/pratiqueDeplacementSession';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error } }));

const candidats = [
  { id: '11111111-1111-1111-1111-111111111111', nom: 'DUPONT', prenom: 'Jean' },
  { id: '22222222-2222-2222-2222-222222222222', nom: 'MARTIN', prenom: 'Léa' },
];

describe('Report pratique à la session suivante', () => {
  it('refuse une confirmation portant sur un autre candidat', async () => {
    mocks.rpc.mockResolvedValue({data:{ids:[candidats[1].id],deplaces:1,rejeu:false},error:null});
    await expect(deplacerCandidatsPratique({operationId:'op',apprenantIds:[candidats[0].id],sourceExamen:'26 janvier 2027',sourcePeriode:'Période',cibleExamen:'30 mars 2027'})).rejects.toThrow('pas confirmé');
  });
  beforeEach(() => { vi.clearAllMocks(); });

  it('n’écrit qu’après confirmation et transmet la source, la cible et tous les identifiants', async () => {
    mocks.rpc.mockResolvedValue({ data: { deplaces: 2, ids: candidats.map(c => c.id), rejeu: false }, error: null });
    const confirmed = vi.fn();
    render(<DeplacerPratiqueButton candidats={candidats} sourceExamen="26 janvier 2027" sourcePeriode="Du 22 fevrier au 5 mars 2027" cibleExamen="30 mars 2027" onConfirmed={confirmed} groupe />);
    fireEvent.click(screen.getByRole('button', { name: 'Déplacer 2 candidats à la session suivante' }));
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(screen.getByText('Nouvelle session :')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer le déplacement' }));
    await waitFor(() => expect(confirmed).toHaveBeenCalledWith(candidats.map(c => c.id)));
    expect(mocks.rpc).toHaveBeenCalledWith('deplacer_candidats_pratique_v2', expect.objectContaining({
      p_apprenant_ids: candidats.map(c => c.id), p_source_examen: '26 janvier 2027',
      p_source_periode: 'Du 22 fevrier au 5 mars 2027', p_cible_examen: '30 mars 2027',
    }));
    expect(mocks.success.mock.calls[0][0]).toContain('Aucun e-mail envoyé');
  });

  it('transmet la réservation affichée pour la libérer après confirmation seulement', async () => {
    const reservation = { id:'resa-1', apprenant_id:candidats[0].id, date_choisie:'2027-02-24', type_formation:'vtc', creneau:'journee' };
    mocks.rpc.mockResolvedValue({ data:{deplaces:1,ids:[candidats[0].id],rejeu:false}, error:null });
    render(<DeplacerPratiqueButton candidats={[candidats[0]]} reservations={[reservation]} sourceExamen="26 janvier 2027" sourcePeriode="Du 22 fevrier au 5 mars 2027" cibleExamen="30 mars 2027" onConfirmed={vi.fn()} />);
    fireEvent.click(screen.getByRole('button',{name:'Déplacer Jean DUPONT à la session suivante'}));
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(screen.getByText(/Places à libérer/)).toHaveTextContent('24/02/2027');
    fireEvent.click(screen.getByRole('button',{name:'Confirmer le déplacement'}));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('deplacer_candidats_pratique_v2',expect.objectContaining({p_reservations:[reservation]})));
  });

  it('annule sans aucun appel et refuse une cible inconnue', () => {
    const { unmount } = render(<DeplacerPratiqueButton candidats={[candidats[0]]} sourceExamen="26 janvier 2027" sourcePeriode="Période" cibleExamen="30 mars 2027" onConfirmed={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Déplacer Jean DUPONT à la session suivante' }));
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(mocks.rpc).not.toHaveBeenCalled();
    unmount();
    render(<DeplacerPratiqueButton candidats={[candidats[0]]} sourceExamen="7 décembre 2027" sourcePeriode="Période" cibleExamen={null} onConfirmed={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Déplacer Jean DUPONT à la session suivante' })).toBeDisabled();
  });

  it('affiche le refus du serveur sans confirmer de changement local', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'REPORT_REFUSE: réservation conservée' } });
    const confirmed = vi.fn();
    render(<DeplacerPratiqueButton candidats={[candidats[0]]} sourceExamen="26 janvier 2027" sourcePeriode="Période" cibleExamen="30 mars 2027" onConfirmed={confirmed} />);
    fireEvent.click(screen.getByRole('button', { name: 'Déplacer Jean DUPONT à la session suivante' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer le déplacement' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalled());
    expect(confirmed).not.toHaveBeenCalled();
    expect(mocks.error.mock.calls[0][0]).toContain('Aucun candidat du groupe n’a été déplacé');
  });
});
