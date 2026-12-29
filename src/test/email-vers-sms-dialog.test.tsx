// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmailVersSmsDialog } from '@/components/crm/apprenant-sections/EmailVersSmsDialog';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));

describe('Fenêtre mail vers SMS', () => {
  it('ouvre un texte adapté, borné à 480 caractères, sans envoi', () => {
    const lien = 'https://gestion.ftransport.fr/bienvenue?dossier=fictif';
    render(<EmailVersSmsDialog
      email={{
        subject: 'Bienvenue chez Ftransport - Randa BELHADI',
        body_html: `<p>Bonjour Randa BELHADI,</p><p>🚨 IMPORTANT : Afin de valider définitivement votre inscription à l'examen, merci de cliquer sur le lien ci-dessous et de suivre les étapes. Sans cela, vous ne serez pas inscrit à l'examen.</p><p><a href="${lien}">CLIQUEZ ICI POUR COMPLÉTER VOTRE DOSSIER D'INSCRIPTION</a></p><p>⚠️ Ce dossier est OBLIGATOIRE. Sans celui-ci complété, vous ne pourrez pas effectuer votre formation.</p><p>Cordialement,<br>L'équipe Ftransport</p>`,
        body_preview: null,
        has_attachments: false,
      }}
      telephone="0763747447"
      nom="Randa BELHADI"
    />);
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer par SMS' }));
    const texte = screen.getByLabelText('Texte du SMS') as HTMLTextAreaElement;
    expect(texte.value.length).toBeLessThanOrEqual(480);
    expect(texte.value).toContain(lien);
    expect(texte.value).toContain("Complétez votre dossier pour valider votre inscription à l'examen.");
    expect(texte).toHaveAttribute('maxlength', '480');
    expect(screen.getByText(/Texte adapté au SMS/)).toBeTruthy();
  });
});
