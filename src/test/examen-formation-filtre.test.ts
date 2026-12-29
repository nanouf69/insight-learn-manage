import { describe, expect, it } from 'vitest';
import { correspondTypeFormationExamen, typesFormationExamen } from '@/lib/examenFormationFiltre';

describe('Recherche par type de formation dans les inscriptions examen', () => {
  it.each(['vtc', 'taxi', 'ta', 'va', 'vtc-e', 'taxi-e', 'ta-e', 'va-e', 'rp-vtc', 'rp-taxi'])('sélectionne uniquement le type %s', type => {
    expect(correspondTypeFormationExamen(type, type)).toBe(true);
    expect(correspondTypeFormationExamen('inconnu', type)).toBe(false);
  });
  it('garde un dossier multiformation dans chacun de ses types sans le modifier', () => {
    const type = ' VTC + TAXI ';
    expect(typesFormationExamen(type)).toEqual(['vtc', 'taxi']);
    expect(correspondTypeFormationExamen(type, 'vtc')).toBe(true);
    expect(correspondTypeFormationExamen(type, 'taxi')).toBe(true);
    expect(correspondTypeFormationExamen(type, 'ta')).toBe(false);
    expect(type).toBe(' VTC + TAXI ');
  });
  it('ne confond pas un parcours initial avec sa variante e-learning', () => {
    expect(correspondTypeFormationExamen('vtc-e', 'vtc')).toBe(false);
    expect(correspondTypeFormationExamen('taxi', 'ta')).toBe(false);
  });
  it('permet tous les types et les types non renseignés', () => {
    expect(correspondTypeFormationExamen(null, 'all')).toBe(true);
    expect(correspondTypeFormationExamen('vtc', 'all')).toBe(true);
    expect(correspondTypeFormationExamen(' ', 'none')).toBe(true);
    expect(correspondTypeFormationExamen('vtc', 'none')).toBe(false);
  });
});