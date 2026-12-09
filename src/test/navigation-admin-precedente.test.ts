import { describe, expect, it } from 'vitest';
import { empilerDestinationPrecedente, retirerDestinationPrecedente, retourFicheApprenant, type DestinationAdmin } from '@/lib/navigationAdmin';

const liste: DestinationAdmin = { page: 'crm', apprenantId: null };
const ficheA: DestinationAdmin = { page: 'crm', apprenantId: 'apprenant-a' };
const ficheB: DestinationAdmin = { page: 'crm', apprenantId: 'apprenant-b' };

describe('Flèche Précédent du CRM', () => {
  it('revient à la dernière fiche consultée plutôt qu’à la liste', () => {
    const historique = empilerDestinationPrecedente([liste], ficheA, ficheB);
    expect(retirerDestinationPrecedente(historique)).toEqual({ destination: ficheA, historique: [liste] });
  });

  it('conserve les retours successifs jusqu’à la liste', () => {
    const historique = empilerDestinationPrecedente([liste], ficheA, ficheB);
    const premierRetour = retirerDestinationPrecedente(historique);
    expect(premierRetour?.destination).toEqual(ficheA);
    if (!premierRetour) throw new Error('Retour attendu');
    expect(retirerDestinationPrecedente(premierRetour.historique)).toEqual({ destination: liste, historique: [] });
  });

  it('ne duplique pas une fiche déjà affichée', () => {
    expect(empilerDestinationPrecedente([], ficheA, ficheA)).toEqual([]);
  });

  it('la flèche de la fiche revient au tableau de bord d’origine', () => {
    const dashboard = { page: 'dashboard', apprenantId: null, search: '?section=dashboard' };
    expect(retourFicheApprenant([dashboard])).toEqual({ destination: dashboard, historique: [], url: null });
  });

  it('la flèche de la fiche revient à la fiche précédente', () => {
    expect(retourFicheApprenant([liste, ficheA])).toEqual({ destination: ficheA, historique: [liste], url: null });
  });

  it('conserve les paramètres de la page précédente', () => {
    const examens = { page: 'examens', apprenantId: null, search: '?section=examens&onglet=pratique' };
    expect(retourFicheApprenant([examens]).destination).toEqual(examens);
  });

  it('revient à la session exacte après une ouverture hors du tableau de bord', () => {
    expect(retourFicheApprenant([], '/sessions/session-fictive?onglet=absents').url).toBe('/sessions/session-fictive?onglet=absents');
  });

  it('une fiche ouverte directement revient à la liste sans quitter le CRM', () => {
    expect(retourFicheApprenant([]).destination).toEqual(liste);
    expect(retourFicheApprenant([], 'https://example.com').url).toBeNull();
    expect(retourFicheApprenant([], '//example.com').url).toBeNull();
  });
});
