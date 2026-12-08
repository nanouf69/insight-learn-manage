// Transport entièrement fictif : aucun compte, aucune requête ni écriture hébergée.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Toaster } from '@/components/ui/toaster';
import { Button } from '@/components/ui/button';
import { SignaturesManquantesDialog, useCreneauxEmargement } from '@/components/cours-en-ligne/SignaturesManquantes';
import '@/index.css';

const params = new URLSearchParams(location.search);
const AUJ = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const slot = (date: string, creneau: string, ouverte = true, pratique = false) => ({ date_cours: date, creneau, debut: creneau === 'matin' ? '09:00:00' : '13:00:00', fin: creneau === 'matin' ? '12:00:00' : '16:00:00', pratique, ouvre_le: `${date}T07:30:00Z`, serveur_le: new Date().toISOString(), ouverte });
const fenetres: Record<string, any[]> = {
  'eleve-fictif': [slot('2026-11-02', 'matin'), slot('2026-11-02', 'apres_midi'), slot('2026-11-03', 'matin'), slot(AUJ, 'apres_midi', false, true)],
  'dossier-lie-fictif': [slot('2026-10-20', 'matin', true, true)],
};
// Image d'un pixel générée : jamais une vraie signature.
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9WQAAAAASUVORK5CYII=';
const rows: any[] = [{ id: 'f1', apprenant_id: 'eleve-fictif', date_emargement: '2026-11-02', demi_journee: 'matin', signature_data_url: image, signed_at: '2026-11-02T08:05:00Z', absent: false }];
let erreurLecture = params.has('erreur');
const ecritures: any[] = [];
Object.assign(window, { fixture: { ecritures, rows, retablir: () => { erreurLecture = false; } } });

supabase.auth.getSession = async () => ({ data: { session: { user: { id: 'compte-fictif' }, access_token: 'fixture', refresh_token: 'fixture', expires_at: Math.floor(Date.now() / 1000) + 86400 } }, error: null } as any);
(supabase as any).from = (table: string) => {
  const q: any = { filtres: {} as Record<string, string> };
  const result = () => table === 'emargements_fc' ? { data: rows.filter(r => r.apprenant_id === q.filtres.apprenant_id), error: null } : { data: [], error: null };
  for (const name of ['select', 'order', 'range', 'in', 'filter', 'not', 'limit']) q[name] = () => q;
  q.eq = (k: string, v: string) => { q.filtres[k] = v; return q; };
  q.then = (resolve: any) => Promise.resolve(result()).then(resolve);
  return q;
};
const realFetch = window.fetch.bind(window);
window.fetch = async (input: any, init?: any) => {
  const url = String(typeof input === 'string' ? input : input?.url ?? input);
  if (url.includes('/functions/v1/save-emargement-apprenant')) {
    const b = JSON.parse(init.body);
    const deja = rows.find(r => r.apprenant_id === b.apprenant_id && r.date_emargement === b.date_emargement && r.demi_journee === b.demi_journee && r.signature_data_url);
    if (deja) return new Response(JSON.stringify({ success: true, duplicate: true }), { status: 200 });
    // Le serveur fictif ignore toute heure envoyée et fixe signed_at à maintenant.
    ecritures.push(b);
    rows.push({ id: `n${rows.length}`, apprenant_id: b.apprenant_id, date_emargement: b.date_emargement, demi_journee: b.demi_journee, signature_data_url: b.signature_data_url, signed_at: new Date().toISOString(), absent: false });
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  }
  if (url.includes('/functions/v1/')) return new Response('{}', { status: 200 });
  return realFetch(input, init);
};

// Lecture fictive calquée sur lireCreneauxCompte (même projection réelle).
import { etatCreneauxDossier } from '@/lib/emargementManquants';
const lire = async () => {
  await new Promise(r => setTimeout(r, 50));
  if (erreurLecture) throw new Error('Accès aux feuilles refusé (lecture fictive en échec)');
  return ['eleve-fictif', ...(params.has('lie') ? ['dossier-lie-fictif'] : [])].map((id, i) => ({ apprenantId: id, lie: i > 0, creneaux: etatCreneauxDossier(id, i > 0, fenetres[id], rows.filter(r => r.apprenant_id === id)) }));
};

function Fixture() {
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const c = useCreneauxEmargement({ userId: 'compte-fictif', apprenantId: 'eleve-fictif', actif: true, cleAuth: 'fictif', rafraichir: tick, lire });
  return <main className="mx-auto max-w-3xl p-4 space-y-4">
    <h1 className="text-xl font-bold">Module fictif — espace cours</h1>
    {c.erreur && <p data-testid="bandeau-erreur">Impossible de vérifier vos feuilles : {c.erreur}</p>}
    <Button data-testid="bouton-creneaux-manquants" onClick={() => setOpen(true)}>Signer les créneaux manquants{c.aSigner.length ? ` (${c.aSigner.length})` : ''}</Button>
    {open && <SignaturesManquantesDialog open onClose={() => setOpen(false)} dossiers={c.dossiers} erreur={c.erreur} chargement={c.chargement} lu={c.lu}
      onRecharger={c.recharger} onSigne={() => setTick(t => t + 1)} userId="compte-fictif" apprenant={{ nom: 'EXEMPLE', prenom: 'Camille', type_apprenant: 'vtc' }} />}
    <Toaster />
  </main>;
}
const root = document.getElementById('root');
if (root) createRoot(root).render(<QueryClientProvider client={new QueryClient()}><Fixture /></QueryClientProvider>);
