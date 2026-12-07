import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportDocumentsMultiples } from '@/components/crm/apprenant-sections/ImportDocumentsMultiples';

const h = vi.hoisted(() => ({
  limit: vi.fn(), single: vi.fn(), upload: vi.fn(), download: vi.fn(), callback: vi.fn(), success: vi.fn(), info: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const chain: any = {};
      chain.select = () => chain;
      chain.eq = () => chain;
      chain.limit = h.limit;
      chain.insert = () => chain;
      chain.single = h.single;
      return chain;
    },
    storage: { from: () => ({ upload: h.upload, download: h.download, getPublicUrl: (path: string) => ({ data: { publicUrl: `https://fictif.local/${path}` } }) }) },
  },
}));
vi.mock('sonner', () => ({ toast: { success: h.success, info: h.info } }));
vi.mock('@/components/crm/apprenant-sections/LocationPdfPreview', () => ({
  LocationPdfPreview: ({ url }: { url: string }) => <div data-testid="lecteur-pdf" data-url={url} />,
}));

const fichier = (nom: string, contenu: string, type = 'application/pdf') => new File([contenu], nom, { type });
const ouvrir = () => render(<ImportDocumentsMultiples open onOpenChange={vi.fn()} apprenantId="11111111-1111-1111-1111-111111111111" onDocumentEnregistre={h.callback} />);
const selectionner = async (files: File[]) => {
  fireEvent.change(screen.getByLabelText('Sélectionner plusieurs documents'), { target: { files } });
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Valider le classement et enregistrer' })).toHaveLength(files.length));
  await waitFor(() => files.forEach((_, index) => expect(screen.getByTestId(`ligne-import-${index}`).getAttribute('data-pret')).toBe('true')));
};
const classer = async (index: number, categorie: string) => {
  const selects = screen.getAllByRole('combobox');
  fireEvent.click(selects[index]);
  const option = await screen.findByRole('option', { name: categorie });
  fireEvent.click(option);
};
const valider = (index: number) => fireEvent.click(within(screen.getByTestId(`ligne-import-${index}`)).getByRole('button', { name: 'Valider le classement et enregistrer' }));

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn((file: File) => `blob:${file.name}-${Math.random()}`) });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  h.limit.mockResolvedValue({ data: [], error: null });
  h.single.mockResolvedValue({ data: { id: crypto.randomUUID() }, error: null });
  h.upload.mockResolvedValue({ error: null });
  h.download.mockResolvedValue({ data: null, error: null });
  h.callback.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('file CRM d’import multiple', () => {
  it('enregistre deux fichiers dans la même catégorie seulement après confirmation individuelle', async () => {
    ouvrir();
    await selectionner([fichier('document-a.pdf', 'A'), fichier('document-b.pdf', 'B')]);
    expect(h.upload).not.toHaveBeenCalled();
    await classer(0, 'Justificatif de domicile');
    await classer(1, 'Justificatif de domicile');
    valider(0);
    await waitFor(() => expect(h.upload).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(h.callback).toHaveBeenCalledTimes(1));
    valider(1);
    await waitFor(() => expect(h.upload).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(h.callback).toHaveBeenCalledTimes(2));
    expect(h.upload.mock.calls.every(call => call[2]?.upsert === false)).toBe(true);
    expect(h.upload.mock.calls[0][0]).not.toBe(h.upload.mock.calls[1][0]);
    expect(screen.getAllByText('Document enregistré et dossier actualisé.')).toHaveLength(2);
  });

  it('conserve une erreur individuelle, enregistre le voisin puis permet la reprise', async () => {
    h.upload.mockResolvedValueOnce({ error: { message: 'Stockage momentanément indisponible' } }).mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: null });
    ouvrir();
    await selectionner([fichier('document-a.pdf', 'A'), fichier('document-b.pdf', 'B')]);
    await classer(0, 'Permis de conduire');
    await classer(1, 'Permis de conduire');
    valider(0);
    await waitFor(() => expect(screen.getByText('Stockage momentanément indisponible')).toBeTruthy());
    valider(1);
    await waitFor(() => expect(h.callback).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer ce document' }));
    await waitFor(() => expect(h.callback).toHaveBeenCalledTimes(2));
    expect(h.upload).toHaveBeenCalledTimes(3);
    expect(screen.queryByText('Stockage momentanément indisponible')).toBeNull();
  });

  it('reprend après rechargement sans renvoyer ni dupliquer un document déjà confirmé', async () => {
    const premier = ouvrir();
    await selectionner([fichier('permis.pdf', 'MÊME CONTENU')]);
    valider(0);
    await waitFor(() => expect(h.single).toHaveBeenCalledTimes(1));
    premier.unmount();
    h.limit.mockResolvedValue({ data: [{ id: 'deja-present' }], error: null });
    ouvrir();
    await selectionner([fichier('permis.pdf', 'MÊME CONTENU')]);
    valider(0);
    await waitFor(() => expect(screen.getByText('Déjà enregistré — aucun doublon créé.')).toBeTruthy());
    expect(h.upload).toHaveBeenCalledTimes(1);
    expect(h.single).toHaveBeenCalledTimes(1);
  });

  it('reprend une confirmation interrompue après dépôt sans écraser le fichier', async () => {
    h.single.mockResolvedValueOnce({ data: null, error: { message: 'Confirmation interrompue' } }).mockResolvedValueOnce({ data: { id: 'confirme' }, error: null });
    h.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'La ressource existe déjà' } });
    h.download.mockResolvedValue({ data: fichier('permis.pdf', 'CONTENU'), error: null });
    ouvrir();
    await selectionner([fichier('permis.pdf', 'CONTENU')]);
    valider(0);
    await waitFor(() => expect(screen.getByText('Confirmation interrompue')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer ce document' }));
    await waitFor(() => expect(h.callback).toHaveBeenCalledTimes(1));
    expect(h.upload).toHaveBeenCalledTimes(2);
    expect(h.upload.mock.calls[0][0]).toBe(h.upload.mock.calls[1][0]);
    expect(h.upload.mock.calls.every(call => call[2]?.upsert === false)).toBe(true);
    expect(h.single).toHaveBeenCalledTimes(2);
  });

  it('affiche le PDF dans la fenêtre d’import sans ouvrir un onglet bloqué par le navigateur', async () => {
    const ouvertureOnglet = vi.spyOn(window, 'open').mockImplementation(() => null);
    ouvrir();
    await selectionner([fichier('justificatif.pdf', 'PDF FICTIF')]);

    fireEvent.click(screen.getByRole('button', { name: 'Aperçu' }));

    const visionneuse = screen.getByRole('region', { name: 'Aperçu du document justificatif.pdf' });
    expect(visionneuse.tagName).toBe('SECTION');
    expect(screen.getByTestId('lecteur-pdf').getAttribute('data-url')).toContain('blob:justificatif.pdf-');
    expect(screen.getByText('Aperçu : justificatif.pdf')).toBeTruthy();
    expect(ouvertureOnglet).not.toHaveBeenCalled();
    expect(h.upload).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Retour aux documents' }));
    expect(screen.getByRole('button', { name: 'Valider le classement et enregistrer' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Aperçu du document justificatif.pdf' })).toBeNull();
    ouvertureOnglet.mockRestore();
  });

  it('accepte le glisser-déposer, affiche un aperçu et laisse le classement manuel', async () => {
    ouvrir();
    const image = fichier('inconnu.jpg', 'IMAGE', 'image/jpeg');
    fireEvent.drop(screen.getByRole('button', { name: 'Déposer plusieurs documents' }), { dataTransfer: { files: [image] } });
    await waitFor(() => expect(screen.getByAltText('Aperçu de inconnu.jpg')).toBeTruthy());
    await classer(0, 'Autre document');
    valider(0);
    await waitFor(() => expect(h.upload).toHaveBeenCalledTimes(1));
    expect(h.single).toHaveBeenCalledTimes(1);
  });

  it('refuse un fichier supérieur à 10 Mo sans aucun appel réseau', async () => {
    ouvrir();
    const gros = fichier('gros.pdf', 'x');
    Object.defineProperty(gros, 'size', { value: 10 * 1024 * 1024 + 1 });
    fireEvent.change(screen.getByLabelText('Sélectionner plusieurs documents'), { target: { files: [gros] } });
    await waitFor(() => expect(screen.getByText('Fichier trop volumineux (max 10 Mo)')).toBeTruthy());
    expect(h.upload).not.toHaveBeenCalled();
    expect(h.single).not.toHaveBeenCalled();
  });
});
