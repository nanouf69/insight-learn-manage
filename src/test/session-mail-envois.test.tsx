import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { dernierEnvoiSession } from '@/lib/sessionMailEnvois';
import { DateEnvoiMail } from '@/components/sessions/DateEnvoiMail';

describe('Dates des mails de session', () => {
  const attestation = (s: string) => s.startsWith('Votre attestation de formation continue');
  it('sépare les dossiers et les types de mails et retient le dernier renvoi daté', () => {
    expect(dernierEnvoiSession([
      { apprenant_id: 'a', subject: 'Votre attestation de formation continue VTC', sent_at: '2026-12-24T16:10:00Z' },
      { apprenant_id: 'a', subject: 'Votre attestation de formation continue VTC', sent_at: '2026-12-24T15:00:00Z' },
      { apprenant_id: 'b', subject: 'Votre attestation de formation continue VTC', sent_at: '2026-12-25T16:00:00Z' },
      { apprenant_id: 'a', subject: 'Votre facture 1 - FC', sent_at: '2026-12-26T16:00:00Z' },
      { apprenant_id: 'a', subject: 'Votre attestation de formation continue VTC', sent_at: 'invalide' },
    ], 'a', attestation)).toBe('2026-12-24T16:10:00Z');
  });
  it('ne fabrique aucune date sans preuve datée', () => {
    expect(dernierEnvoiSession([{ apprenant_id: 'a', subject: 'Votre attestation de formation continue TAXI', sent_at: null }], 'a', attestation)).toBeNull();
    const { container } = render(<DateEnvoiMail date={null} />);
    expect(container.textContent).toBe('');
  });
  it('affiche la date complète et l’heure de Paris', () => {
    render(<DateEnvoiMail date="2026-12-24T16:10:00Z" />);
    expect(screen.getByText('· Envoyé le 24/12/2026 à 17:10')).toBeInTheDocument();
  });
});