import { describe, it, expect } from 'vitest';
import { MODELES_EMAIL_ENTRAINEMENT } from '@/lib/modelesEmailEntrainement';

// Règle du 17/12/2026 (dirigeant) : entraînement pratique non effectué
// → contact UNIQUEMENT par e-mail, délai maximum de deux mois.

const modele = MODELES_EMAIL_ENTRAINEMENT.find(t => t.id === 'entrainement-pratique-non-effectue');

describe('Modèle « Entraînement pratique non effectué »', () => {
  it('existe dans la liste des modèles', () => {
    expect(modele).toBeDefined();
    expect(modele?.label).toContain('Entraînement pratique non effectué');
  });

  it('rappelle un délai maximum de deux mois', () => {
    const corps = modele?.getBody({ prenom: 'Seydou', nom: 'DIALLO' }) ?? '';
    expect(corps).toContain('délai maximum de deux mois');
  });

  it('demande un contact uniquement par e-mail, jamais par téléphone', () => {
    const corps = modele?.getBody({ prenom: 'Seydou', nom: 'DIALLO' }) ?? '';
    expect(corps).toContain('uniquement par e-mail');
    expect(corps).toContain('contact@ftransport.fr');
    expect(corps).not.toContain('04 28 29 60 91');
    expect(corps).not.toContain('04.28.29.60.91');
    expect(corps.toLowerCase()).not.toContain('appeler');
    expect(corps.toLowerCase()).not.toContain('tél');
  });

  it('reprend le prénom et le nom dans l’objet', () => {
    expect(modele?.getSubject({ prenom: 'Seydou', nom: 'DIALLO' })).toBe(
      'Entraînement pratique non effectué - Seydou DIALLO',
    );
  });

  it('ne fabrique pas de salut quand le prénom manque', () => {
    const corps = modele?.getBody({ prenom: null, nom: null }) ?? '';
    expect(corps.startsWith('Bonjour ,')).toBe(false);
  });
});
