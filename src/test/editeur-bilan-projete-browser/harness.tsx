import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ModuleDetailView from '@/components/cours-en-ligne/ModuleDetailView';
import { supabase } from '@/integrations/supabase/client';
import { Toaster } from '@/components/ui/sonner';
import '@/index.css';

// Banc isolé : aucun appel réseau réel. La « base » est un objet en mémoire
// alimenté par une fixture ; l'écran monté est le véritable éditeur Admin.
const params = new URLSearchParams(location.search);
const moduleId = Number(params.get('module') ?? 81);
const fixtureUrl = params.get('fixture') ?? './fixture.json';
const delaiMs = Number(params.get('delai') ?? 0);
const echec = params.get('echec') === '1';
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const fixture = (await import(/* @vite-ignore */ new URL(fixtureUrl, import.meta.url).href)).default;
  // La « base » fictive survit à l'actualisation de la page (localStorage du banc).
  const CLE = 'banc-editeur-bilan-base';
  if (params.get('reset') === '1') localStorage.removeItem(CLE);
  const memo = localStorage.getItem(CLE);
  const etat: { base: Record<number, any>; liaisons: any[]; banque: any[] } = memo ? JSON.parse(memo) : { base: {}, liaisons: fixture.liaisons ?? [], banque: fixture.banque ?? [] };
  if (!memo) for (const [cle, data] of Object.entries(fixture)) {
    if (!/^m\d+$/.test(cle)) continue;
    const id = Number(String(cle).slice(1));
    etat.base[id] = { module_id: id, module_data: data, deleted_cours: [], deleted_exercices: [], source_fingerprint: null, updated_at: '2026-01-01T00:00:00.000Z' };
  }
  const base = etat.base;
  const persister = () => localStorage.setItem(CLE, JSON.stringify(etat));
  persister();
  const calls: Array<{ name: string; args: any }> = [];
  Object.assign(window, { testCalls: calls, getBase: () => JSON.parse(JSON.stringify(base)), getBanque: () => JSON.parse(JSON.stringify(etat.banque)), setEchec: (v: boolean) => { (window as any).__echec = v; } });
  (window as any).__echec = echec;
  (supabase.auth as any).getSession = async () => ({ data: { session: { user: { id: 'fixture-only', email: 'fixture@example.invalid' }, access_token: 'fixture-only', refresh_token: 'fixture-only', expires_at: 4102444800 } }, error: null });
  (supabase.auth as any).getUser = async () => ({ data: { user: { id: 'fixture-only', email: 'fixture@example.invalid' } }, error: null });
  (supabase as any).channel = () => { const c: any = { on: () => c, subscribe: (cb?: any) => { cb?.('SUBSCRIBED'); return c; }, send: async () => ({}), unsubscribe: async () => ({}), track: async () => ({}) }; return c; };
  (supabase as any).removeChannel = async () => ({});
  (supabase as any).rpc = async (name: string, args: any) => {
    calls.push({ name, args: JSON.parse(JSON.stringify(args ?? null)) });
    if (name === 'save_module_editor_state') {
      if (delaiMs) await attendre(delaiMs);
      if ((window as any).__echec) return { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
      const id = Number(args.p_module_id);
      const cur = base[id];
      if (cur && args.p_expected_updated_at && new Date(cur.updated_at).getTime() > new Date(args.p_expected_updated_at).getTime() + 1) {
        return { data: null, error: { code: 'P0409', message: 'stale_module_editor_state_write' } };
      }
      const stamp = new Date().toISOString();
      base[id] = { module_id: id, module_data: JSON.parse(JSON.stringify(args.p_module_data)), deleted_cours: args.p_deleted_cours ?? [], deleted_exercices: args.p_deleted_exercices ?? [], source_fingerprint: args.p_source_fingerprint ?? null, updated_at: stamp };
      persister();
      return { data: [{ updated_at: stamp }], error: null };
    }
    if (name === 'apply_admin_canonical_quiz_actions') {
      if ((window as any).__echec) return { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
      for (const action of args.p_actions ?? []) {
        const ligne = etat.banque.find((r) => r.quiz_id === action.quiz_id && Number(r.section_id) === Number(action.section_id) && Number(r.legacy_question_id) === Number(action.legacy_question_id));
        if (!ligne) return { data: null, error: { code: '22023', message: 'unknown_canonical_question_binding' } };
        if (ligne.updated_at !== action.expected_updated_at) return { data: null, error: { code: 'P0409', message: 'stale_canonical_question_write' } };
        Object.assign(ligne, { enonce: action.enonce, choix: action.choix, image: action.image ?? null, image_size: action.image_size ?? null, explication: action.explication ?? null, position: action.position, updated_at: new Date().toISOString() });
      }
      persister();
      return { data: [], error: null };
    }
    return { data: [], error: null };
  };
  (supabase as any).from = (table: string) => {
    const filtres: Array<(r: any) => boolean> = [];
    const source = () => table === 'module_editor_state' ? Object.values(base)
      : table === 'quiz_question_bindings' ? etat.liaisons
      : table === 'quiz_questions' ? etat.banque : [];
    const rows = () => source().filter((r: any) => filtres.every((f) => f(r))).map((r) => JSON.parse(JSON.stringify(r)));
    const q: any = new Proxy({}, {
      get: (_, key) => {
        if (key === 'then') return (resolve: any) => resolve({ data: rows(), error: null });
        if (key === 'single' || key === 'maybeSingle') return async () => ({ data: rows()[0] ?? null, error: null });
        return (...args: any[]) => {
          if (key === 'eq') filtres.push((r) => !(args[0] in r) || String(r[args[0]]) === String(args[1]));
          if (key === 'in') filtres.push((r) => !(args[0] in r) || (args[1] as any[]).map(String).includes(String(r[args[0]])));
          if (['insert', 'upsert', 'update', 'delete'].includes(String(key))) calls.push({ name: `write:${table}`, args });
          return q;
        };
      },
    });
    return q;
  };
  const root = document.getElementById('root');
  if (root) createRoot(root).render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ModuleDetailView module={{ id: moduleId, nom: `Module ${moduleId} (fixture)` } as any} onBack={() => undefined} />
      <Toaster />
    </QueryClientProvider>,
  );
})();
