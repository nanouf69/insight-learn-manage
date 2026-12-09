import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PratiqueApprenantLink } from '@/components/examens/PratiqueApprenantLink';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe('Planning pratique — accès CRM', () => {
  it('opens the immutable learner ID, not a name or reservation', () => {
    const ouvrir = vi.fn();
    render(<PratiqueApprenantLink apprenant={{ id: 'fixture-learner', nom: 'Martin', prenom: 'Camille' }} onOuvrir={ouvrir} />);
    const link = screen.getByRole('button', { name: 'Ouvrir la fiche CRM de MARTIN Camille' });
    expect(link).toHaveAttribute('type', 'button');
    fireEvent.click(link);
    expect(ouvrir).toHaveBeenCalledExactlyOnceWith('fixture-learner');
  });
  it('stays non-interactive without CRM navigation', () => {
    render(<PratiqueApprenantLink apprenant={{ id: 'fixture', nom: 'Martin' }} />);
    expect(screen.queryByRole('button', { name: /Ouvrir la fiche CRM/ })).not.toBeInTheDocument();
    expect(screen.getByText('MARTIN')).toBeInTheDocument();
  });
  it('copies the full displayed name without opening or changing the reservation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const ouvrir = vi.fn();
    render(<PratiqueApprenantLink apprenant={{ id: 'fixture', nom: 'Martin', prenom: 'Camille' }} onOuvrir={ouvrir} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copier le nom de MARTIN Camille' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith('MARTIN Camille'));
    expect(ouvrir).not.toHaveBeenCalled();
  });
  it('both VTC and TAXI use the existing admin callback', () => {
    const source = readFileSync('src/components/examens/ExamenReussitePage.tsx', 'utf8');
    // Both theoretical result tables and both practical track tables use it.
    expect(source.match(/<PratiqueApprenantLink apprenant=\{a\} onOuvrir=\{onNavigateToApprenant\}/g)).toHaveLength(4);
    expect(readFileSync('src/pages/Index.tsx', 'utf8')).toContain('onNavigateToApprenant={handleNavigateToApprenant}');
  });
});