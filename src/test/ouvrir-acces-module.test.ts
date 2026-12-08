import { beforeEach, describe, expect, it, vi } from 'vitest';

const etat = vi.hoisted(() => ({ lignes: [] as { apprenant_id: string; module_id: number; motif: string }[], tables: [] as string[] }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      etat.tables.push(table);
      return {
        insert: async (ligne: { apprenant_id: string; module_id: number; motif: string }) => {
          if (etat.lignes.some(l => l.apprenant_id === ligne.apprenant_id && l.module_id === ligne.module_id)) {
            return { error: { code: '23505', message: 'duplicate' } };
          }
          etat.lignes.push(ligne);
          return { error: null };
        },
        select: () => ({
          eq: async (_c: string, id: string) => ({ data: etat.lignes.filter(l => l.apprenant_id === id).map(l => ({ module_id: l.module_id })), error: null }),
        }),
      };
    },
  },
}));
import { ouvrirAccesModule } from '@/lib/moduleAccessDerogation';

describe('Débloquer un module depuis la fiche : accès seul', () => {
  beforeEach(() => { etat.lignes = []; etat.tables = []; });

  it("ouvre un seul module, pour un seul élève, sans écrire de réalisation", async () => {
    expect(await ouvrirAccesModule('eleve-fictif-a', 5, 'motif de test')).toBe(true);
    expect(etat.lignes).toEqual([{ apprenant_id: 'eleve-fictif-a', module_id: 5, motif: 'motif de test' }]);
    expect(new Set(etat.tables)).toEqual(new Set(['module_acces_derogations']));
  });

  it("ne crée pas de doublon quand l'accès est déjà ouvert", async () => {
    await ouvrirAccesModule('eleve-fictif-a', 5, 'motif de test');
    expect(await ouvrirAccesModule('eleve-fictif-a', 5, 'motif de test')).toBe(false);
    expect(etat.lignes).toHaveLength(1);
  });

  it("n'ouvre rien à un autre élève", async () => {
    await ouvrirAccesModule('eleve-fictif-a', 5, 'motif de test');
    expect(etat.lignes.filter(l => l.apprenant_id === 'eleve-fictif-b')).toEqual([]);
  });
});
