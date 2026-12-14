import { describe, expect, it } from 'vitest';
import { calculerTauxPresenceHeures } from '@/components/crm/TauxPresenceSessionsCard';
import { tauxTotalPresence } from '@/lib/tauxTotalPresence';

const theory = { sessions: { id: 't', type_session: 'theorique', nom: 'Session TAXI et TA', types_apprenant: ['TAXI', 'TA'], date_debut: '2026-10-26', date_fin: '2026-11-16' } };
const practice = (id: string, date: string) => ({ sessions: { id, type_session: 'pratique_taxi', nom: 'Formation pratique TAXI', date_debut: date, date_fin: date, heures_total: 6 } });
const image = 'data:image/png;base64,' + 'A'.repeat(400);
const signatures = (date: string) => ['matin', 'apres_midi'].map(demi_journee => ({ date_emargement: date, demi_journee, signature_data_url: image, masque: false, absent: false }));
const rows = [theory, practice('p1', '2026-12-11'), practice('p2', '2026-12-14'), practice('p3', '2026-12-14')];
const calc = (em: any[], ins = rows) => calculerTauxPresenceHeures(em, ins, 'taxi');

describe('TAXI initial : 90 h théorie + 6 h pratique, preuves intactes', () => {
  it('trois inscriptions pratiques ne créent pas 18 h obligatoires', () => {
    const r = calc([]);
    expect(r.session.prevues).toBe(90);
    expect(r.pratique.prevues).toBe(6);
    expect(tauxTotalPresence(r)?.prevues).toBe(96);
  });
  it('6 h signées donnent 100 % pratique sans inventer la théorie', () => {
    const r = calc(signatures('2026-12-11'));
    expect(r.pratique).toMatchObject({ faites: 6, prevues: 6 });
    expect(r.session.faites).toBe(0);
    expect(tauxTotalPresence(r)?.pct).toBe(6 / 96 * 100);
  });
  it('deux journées signées gardent les 6 h supplémentaires séparées et toutes les sources intactes', () => {
    const em = [...signatures('2026-12-11'), ...signatures('2026-12-14')];
    const before = JSON.stringify({ em, rows });
    const r = calc(em);
    expect(r.pratique).toMatchObject({ faites: 6, prevues: 6, supplementaires: 6 });
    expect(r.signees).toBe(12);
    expect(JSON.stringify({ em, rows })).toBe(before);
  });
  it('sans signature, aucun taux complet', () => {
    expect(calc([]).pratique.faites).toBe(0);
    expect(tauxTotalPresence(calc([]))?.pct).toBe(0);
  });
  it('une pratique seule garde sa durée configurée', () => {
    expect(calc([], [practice('seule', '2026-12-11')]).pratique.prevues).toBe(6);
    expect(calc([], [{ sessions: { ...practice('seule', '2026-12-11').sessions, heures_total: 4 } }]).pratique.prevues).toBe(4);
  });
});