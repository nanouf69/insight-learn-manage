// @vitest-environment node
// Export 30/11 : comptes divergents sous écritures concurrentes. Le périmètre est figé par la
// clé maximale observée au début ; une insertion au-delà relève de l'export suivant, une
// insertion DANS le périmètre derrière le curseur reste signalée (jamais masquée).
import { describe, expect, it } from 'vitest';
import { harness, jeuFictif } from './sauvegarde-cle-reprise-07nov.test';

const JOUR = '2026-11-07';
const JOURNAL = 'reponses_apprenants_journal';
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('Export sous écritures concurrentes (02/12)', () => {
  it('insertions au-delà de la borne pendant l’export : ni trou ni doublon, périmètre exact, réussite', async () => {
    const rows = jeuFictif(4500);
    let fait = false;
    const h = harness({ rows, echec: ({ table, kind, gt }) => {
      if (!fait && table === JOURNAL && kind === 'read' && gt === uuid(2000)) {
        fait = true;
        for (let i = 5000; i < 5300; i++) rows[JOURNAL].push({ id: uuid(i), valeur: 'nouveau' });
      }
      return null;
    } });
    const fin = await h.run();
    const ids = h.parts(`${JOUR}/${JOURNAL}/`).map((r: any) => r.id);
    expect(fait).toBe(true);
    expect(ids).toHaveLength(4500);
    expect(new Set(ids).size).toBe(4500);
    expect(ids).toEqual(rows[JOURNAL].slice(0, 4500).map((r) => r.id));
    expect(fin.ok).toBe(true);
    expect(h.objects.get(`${JOUR}/_export_termine.json`).observations[JOURNAL]).toMatchObject({ debut: 4500, fin: 4500, borne: uuid(4500) });
  });
  it('insertion dans le périmètre derrière le curseur : divergence signalée, ok:false, _incomplet conservé', async () => {
    const rows = jeuFictif(4500);
    let fait = false;
    const h = harness({ rows, echec: ({ table, kind, gt }) => {
      if (!fait && table === JOURNAL && kind === 'read' && gt === uuid(2000)) { fait = true; rows[JOURNAL].push({ id: `${uuid(1500)}a`, valeur: 'tardif' }); }
      return null;
    } });
    const fin = await h.run();
    expect(fin.ok).toBe(false);
    expect(fin.erreurs.join(' ')).toMatch(/comptes divergents \(4500 exportées, 4500 au début, 4501 à la fin\)/);
    expect(h.objects.has(`${JOUR}/_incomplet.json`)).toBe(true);
    expect(h.objects.has(`${JOUR}/_export_termine.json`)).toBe(false);
  });
  it('UUIDv4 aléatoires : la borne n’est PAS un instantané — insertions derrière le curseur = échec signalé, devant = incluses', async () => {
    let graine = 42;
    const alea = () => { graine = (graine * 1103515245 + 12345) % 2 ** 31; return graine / 2 ** 31; };
    const hex = (n: number) => Array.from({ length: n }, () => Math.floor(alea() * 16).toString(16)).join('');
    const v4 = () => `${hex(8)}-${hex(4)}-4${hex(3)}-8${hex(3)}-${hex(12)}`;
    const rows = jeuFictif(0);
    rows[JOURNAL] = Array.from({ length: 4500 }, (_, i) => ({ id: v4(), valeur: `r${i}` }));
    const initiaux = new Set(rows[JOURNAL].map((r) => r.id));
    const borne = [...initiaux].sort().at(-1)!;
    const tri = [...initiaux].sort();
    const curseurPanne = tri[1999];
    const nouveaux: string[] = [];
    let fait = false;
    const h = harness({ rows, echec: ({ table, kind, gt }) => {
      if (!fait && table === JOURNAL && kind === 'read' && gt === curseurPanne) {
        fait = true;
        for (let i = 0; i < 300; i++) { const id = v4(); nouveaux.push(id); rows[JOURNAL].push({ id, valeur: 'concurrent' }); }
      }
      return null;
    } });
    const fin = await h.run();
    const ids = h.parts(`${JOUR}/${JOURNAL}/`).map((r: any) => r.id);
    const derriere = nouveaux.filter((id) => id <= curseurPanne).length;
    const devant = nouveaux.filter((id) => id > curseurPanne && id <= borne).length;
    expect(fait).toBe(true);
    // Avec des UUID aléatoires presque toutes les insertions tombent DANS le périmètre.
    expect(derriere + devant).toBeGreaterThan(250);
    expect(new Set(ids).size).toBe(ids.length);           // jamais de doublon
    expect(ids.every((id: string) => id <= borne)).toBe(true);
    expect(ids.filter((id: string) => !initiaux.has(id))).toHaveLength(devant); // lignes postérieures incluses : pas un instantané
    expect([...initiaux].every((id) => ids.includes(id))).toBe(true); // aucune ligne initiale perdue
    expect(fin.ok).toBe(false);                              // les insertions derrière le curseur sont détectées, jamais masquées
    expect(h.objects.has(`${JOUR}/_export_termine.json`)).toBe(false);
  });
});
