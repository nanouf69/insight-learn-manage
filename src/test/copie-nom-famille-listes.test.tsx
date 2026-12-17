import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoutonCopierNomFamille } from '@/components/apprenants/BoutonCopierNomFamille';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Copie du nom de famille dans les listes du tableau de bord", () => {
  it("copie uniquement le nom de famille, jamais le prénom", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<BoutonCopierNomFamille nom="AKSU" prenom="Harun" />);
    fireEvent.click(screen.getByRole('button', { name: 'Copier le nom de famille de Harun AKSU' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith('AKSU'));
  });

  it("n'ouvre pas la fiche apprenant quand on copie le nom", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const ouvrir = vi.fn();
    render(<div onClick={ouvrir}><BoutonCopierNomFamille nom="ARNOTTI" prenom="Philippe" /></div>);
    fireEvent.click(screen.getByRole('button', { name: 'Copier le nom de famille de Philippe ARNOTTI' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledExactlyOnceWith('ARNOTTI'));
    expect(ouvrir).not.toHaveBeenCalled();
  });

  it("reste désactivé quand le nom de famille est absent", () => {
    render(<BoutonCopierNomFamille nom={null} prenom="Harun" />);
    expect(screen.getByRole('button', { name: 'Copier le nom de famille de Harun' })).toBeDisabled();
  });

  it("est présent sur chaque carte de la liste « Formations à 100 % »", () => {
    const source = readFileSync('src/components/dashboard/ApprenantsTauxComplets.tsx', 'utf8');
    expect(source.match(/<BoutonCopierNomFamille/g)).toHaveLength(1);
  });
});
