// Banc d'essai (test uniquement, données fictives) : le vrai écran du Bilan examen dans un vrai navigateur.
// Le serveur est simulé dans la page avec la même règle de révision que le vrai ; rien n'est écrit en base.
import { createRoot } from 'react-dom/client';
import { supabase } from '@/integrations/supabase/client';
import { BilanFutureExam } from '@/components/cours-en-ligne/BilanFutureExam';
import '@/index.css';
const questions = [
  { id: 71, enonce: 'Question fictive une', choix: [{ lettre: 'A', texte: 'Oui' }, { lettre: 'B', texte: 'Non' }, { lettre: 'C', texte: 'Autre' }] },
  { id: 72, enonce: 'Question fictive deux', choix: [{ lettre: 'A', texte: 'Choix A' }, { lettre: 'B', texte: 'Choix B' }] },
];
const srv = { horsLigne: false, muet: false, delai: 150, refus: 0, rev: {} as Record<string, number>, drafts: {} as Record<string, string[]> };
(window as any).serveurFictif = srv;
(supabase as any).rpc = async (name: string, a: any) => {
  if (name === 'bilan_future_open') return { data: { id: 'recu-fictif', version_id: 'version-fictive' } };
  if (name === 'bilan_future_questions') return { data: { version_id: 'version-fictive', questions } };
  if (name === 'bilan_future_resume') return { data: { version_id: 'version-fictive', answers: Object.fromEntries(Object.entries(srv.drafts).map(([k, v]) => [k, { answer: v, revision: srv.rev[k] }])), submitted: false } };
  if (name === 'bilan_future_save_draft') {
    if (srv.muet) return new Promise(() => {});
    await new Promise(r => setTimeout(r, srv.delai));
    if (srv.horsLigne) return { data: null, error: { message: 'Failed to fetch' } };
    const k = String(a.p_question);
    if (a.p_revision !== (srv.rev[k] ?? 0) + 1) { srv.refus++; return { data: null, error: { code: 'P0493', message: 'stale' } }; }
    srv.rev[k] = a.p_revision; srv.drafts[k] = a.p_answer;
    return { data: null, error: null };
  }
  return { data: null, error: { code: '42883', message: 'absent' } };
};
(supabase as any).from = () => { const q: any = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }), then: (f: any) => f({ data: [], error: null }) }; return q; };
const root = document.getElementById('root'); if (root) createRoot(root).render(<BilanFutureExam moduleId={5} ownerId="compte-fictif" />);
