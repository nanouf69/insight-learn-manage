import { describe, it, expect } from 'vitest';
import { fusionnerModelesManuels, MODELES_MANUELS, remplirModeleManuel } from '@/lib/catalogueMailsTypes';
import { MODELES_RESULTATS_PRATIQUE } from '@/lib/modelesResultatsPratique';

describe('Catalogue des mails manuels', () => {
  it('réunit les modèles CPF, entraînement et résultats pratiques sans doublon', () => {
    const rows = fusionnerModelesManuels([]);
    expect(rows.some(t => t.id === 'cpf-vtc-journee')).toBe(true);
    expect(rows.some(t => t.id === 'entrainement-pratique-non-effectue')).toBe(true);
    expect(rows.filter(t => t.id.startsWith('resultat-pratique-'))).toHaveLength(5);
    expect(new Set(rows.map(t => t.id)).size).toBe(rows.length);
  });
  it('utilise les modifications enregistrées et ne restaure pas le texte par défaut', () => {
    const saved = { ...MODELES_MANUELS[0], subject_template: 'Objet modifié', body_template: 'Texte modifié' };
    expect(fusionnerModelesManuels([saved]).find(t => t.id === saved.id)).toEqual(saved);
  });
  it('conserve les modèles enregistrés sans équivalent dans le code', () => {
    const saved = { ...MODELES_MANUELS[0], id: 'personnalise' };
    expect(fusionnerModelesManuels([saved])).toContainEqual(saved);
  });
  it('remplit les coordonnées, formation et liens avec le destinataire actuel', () => {
    const t = MODELES_MANUELS.find(t => t.id === 'devis-personnel')!;
    const body = remplirModeleManuel(t.body_template, { id: 'eleve-fictif', prenom: 'Awa', type_apprenant: 'taxi', adresse: 'Adresse test' });
    expect(body).toContain('Bonjour Awa');
    expect(body).toContain('formation <strong>TAXI</strong>');
    expect(body).toContain('https://gestion.ftransport.fr/devis-personnel?type=taxi');
    expect(body).not.toContain('{{');
  });
  it('conserve le lien personnel de réservation pour le bon dossier', () => {
    const t = MODELES_MANUELS.find(t => t.id === 'felicitations-vtc-pratique')!;
    expect(remplirModeleManuel(t.body_template, { id: 'dossier-test' })).toContain('reservation-pratique?id=dossier-test');
  });
  it('ne fige pas la date du jour dans le modèle de formation continue', () => {
    expect(MODELES_MANUELS.find(t => t.id === 'confirmation-formation-continue')!.body_template).toContain('{{date_jour}}');
  });
  it('préserve les liens officiels et la forme des modèles des résultats', () => {
    expect(MODELES_RESULTATS_PRATIQUE.find(t => t.id === 'resultat-pratique-carte_pro_taxi')!.body_template).toContain('https://www.service-public.fr/particuliers/vosdroits/F2010');
    expect(MODELES_RESULTATS_PRATIQUE.find(t => t.id === 'resultat-pratique-repassage_pratique')!.body_template).toContain('Bonjour {{prenom}}');
  });
});