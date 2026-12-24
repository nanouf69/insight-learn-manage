import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Toaster } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { AjouterFormationDialog } from '@/components/crm/AjouterFormationDialog';
import { DossiersPersonne } from '@/components/crm/DossiersPersonne';
import { MesFormations } from '@/components/cours-en-ligne/MesFormations';
import '@/index.css';

// Banc isolé : écrans réels, « serveur » fictif en mémoire qui applique les mêmes règles que
// les fonctions de base (rejeu, doublon, propriété du dossier). Aucun appel réseau réel.
const params = new URLSearchParams(location.search);
const CLE = 'banc-multi-inscriptions';
if (params.get('reset') === '1') localStorage.removeItem(CLE);
const P = 'aaaaaaaa-0000-4000-8000-000000000001';
const UID = params.get('uid') ?? 'u-dupont';
type D = Record<string, any>;
const initial = {
  dossiers: [
    { id: P, nom: 'DUPONT', prenom: 'Fictif', formation_choisie: 'vtc-elearning', type_apprenant: 'vtc-e', statut: 'inscrit', date_debut_formation: '2026-09-01', date_fin_formation: '2026-12-01', date_debut_cours_en_ligne: '2026-09-01', date_fin_cours_en_ligne: '2026-12-01', auth_user_id: 'u-dupont', dossier_principal_id: null, abandonnee: false, deleted_at: null, created_at: '2026-09-01T08:00:00Z' },
    { id: 'aaaaaaaa-0000-4000-8000-000000000002', nom: 'MONO', prenom: 'Seul', formation_choisie: 'taxi', type_apprenant: 'taxi', statut: 'inscrit', date_debut_formation: '2026-10-01', date_fin_formation: '2027-06-01', auth_user_id: 'u-mono', dossier_principal_id: null, abandonnee: false, deleted_at: null, created_at: '2026-10-01T08:00:00Z' },
  ] as D[],
  operations: {} as Record<string, string>,
  sessionApprenants: [] as D[],
  examenEnCours: false,
};
const etat: typeof initial = JSON.parse(localStorage.getItem(CLE) ?? 'null') ?? initial;
const persister = () => localStorage.setItem(CLE, JSON.stringify(etat));
persister();
const SESSIONS = [
  { id: 'dddddddd-0000-4000-8000-000000000001', nom: 'Formation Continue VTC - 12 et 13 janvier 2027', date_debut: '2027-01-12', date_fin: '2027-01-13' },
  { id: 'dddddddd-0000-4000-8000-000000000002', nom: 'Formation Continue VTC - 9 et 10 mars 2027', date_debut: '2027-03-09', date_fin: '2027-03-10' },
];
const calls: Array<{ name: string; args: any }> = [];
Object.assign(window, { testCalls: calls, getEtat: () => JSON.parse(JSON.stringify(etat)), setExamen: (v: boolean) => { etat.examenEnCours = v; persister(); }, setPanne: (v: boolean) => { (window as any).__panne = v; } });
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
const racine = (d: D) => d.dossier_principal_id ?? d.id;
const err = (code: string, message: string) => ({ data: null, error: { code, message } });

(supabase as any).rpc = async (name: string, args: any) => {
  calls.push({ name, args: JSON.parse(JSON.stringify(args ?? null)) });
  await attendre(Number(params.get('delai') ?? 150));
  if ((window as any).__panne) return err('57014', 'canceling statement due to statement timeout');
  if (name === 'ajouter_inscription_formation') {
    const deja = etat.operations[args.p_operation_id];
    if (deja) return { data: { etat: 'deja_cree', apprenant_id: deja, session_inscrite: true, liste_attente: false }, error: null };
    const src = etat.dossiers.find((d) => d.id === args.p_source)!; const r = racine(src); const x = args.p_donnees;
    const doublon = etat.dossiers.some((d) => racine(d) === r && !d.deleted_at && !d.abandonnee && String(d.formation_choisie).toLowerCase() === String(x.formation_choisie).toLowerCase()
      && (x.session_id ? etat.sessionApprenants.some((sa) => sa.apprenant_id === d.id && sa.session_id === x.session_id)
        : (d.date_debut_formation ?? null) === (x.date_debut_formation ?? null) && (d.date_fin_formation ?? null) === (x.date_fin_formation ?? null)));
    if (doublon) return err('P0631', "Cette personne est déjà inscrite à cette formation pour cette session ou ces dates. Rien n'a été ajouté.");
    const id = crypto.randomUUID();
    etat.dossiers.push({ id, nom: src.nom, prenom: src.prenom, formation_choisie: x.formation_choisie, type_apprenant: x.type_apprenant, statut: x.statut, date_debut_formation: x.date_debut_formation, date_fin_formation: x.date_fin_formation, date_debut_cours_en_ligne: x.date_debut_cours_en_ligne, date_fin_cours_en_ligne: x.date_fin_cours_en_ligne, auth_user_id: null, dossier_principal_id: r, abandonnee: false, deleted_at: null, created_at: new Date().toISOString(), montant_ttc: x.montant_ttc, mode_financement: x.mode_financement });
    const inscrit = !!x.session_id && x.statut === 'inscrit';
    if (inscrit) etat.sessionApprenants.push({ apprenant_id: id, session_id: x.session_id });
    etat.operations[args.p_operation_id] = id; persister();
    return { data: { etat: 'cree', apprenant_id: id, session_inscrite: inscrit, liste_attente: false }, error: null };
  }
  const porteur = (uid: string) => etat.dossiers.find((d) => d.auth_user_id === uid);
  const deplacer = (uid: string, cible: string) => {
    const p = porteur(uid); const c = etat.dossiers.find((d) => d.id === cible);
    if (!p || !c || racine(c) !== racine(p) || c.statut === 'prospect' || c.abandonnee) return err('P0632', 'Formation non disponible pour ce compte.');
    if (p.id === c.id) return { data: { etat: 'deja_actif' }, error: null };
    if (etat.examenEnCours) return err('P0633', 'Un examen blanc est en cours : terminez-le avant de changer de formation.');
    p.auth_user_id = null; c.auth_user_id = uid; persister();
    return { data: { etat: 'bascule' }, error: null };
  };
  if (name === 'mes_formations') {
    const p = porteur(UID); if (!p) return { data: [], error: null };
    return { data: etat.dossiers.filter((d) => racine(d) === racine(p) && !d.deleted_at).map((d) => ({ apprenant_id: d.id, formation_choisie: d.formation_choisie, type_apprenant: d.type_apprenant, date_debut: d.date_debut_formation, date_fin: d.date_fin_formation, acces_debut: d.date_debut_cours_en_ligne ?? null, acces_fin: d.date_fin_cours_en_ligne ?? null, sessions: etat.sessionApprenants.filter((sa) => sa.apprenant_id === d.id).map((sa) => SESSIONS.find((s) => s.id === sa.session_id)?.nom).join(' · ') || null, actif: d.id === p.id, ouvrable: d.statut !== 'prospect' && !d.abandonnee })), error: null };
  }
  if (name === 'basculer_dossier_formation') return deplacer(UID, args.p_apprenant_id);
  if (name === 'admin_activer_dossier_compte') {
    const c = etat.dossiers.find((d) => d.id === args.p_apprenant_id)!; const p = etat.dossiers.find((d) => racine(d) === racine(c) && d.auth_user_id);
    return p ? deplacer(p.auth_user_id, c.id) : err('P0634', "Aucun compte de connexion n'existe encore pour cette personne.");
  }
  return err('PGRST202', `fonction inconnue ${name}`);
};
(supabase as any).from = (table: string) => {
  const filtres: Array<(d: D) => boolean> = [];
  const q: any = {
    select: () => q, order: () => q, limit: () => q,
    is: (col: string, v: any) => { filtres.push((d) => (d[col] ?? null) === v); return q; },
    or: (expr: string) => { const ids = [...expr.matchAll(/eq\.([0-9a-f-]+)/g)].map((m) => m[1]); filtres.push((d) => ids.includes(d.id) || ids.includes(d.dossier_principal_id)); return q; },
    then: (ok: any, ko: any) => Promise.resolve({ data: table === 'sessions' ? SESSIONS : table === 'apprenants' ? etat.dossiers.filter((d) => filtres.every((f) => f(d))) : [], error: null }).then(ok, ko),
  };
  return q;
};

function Admin() {
  const [id, setId] = useState(params.get('dossier') ?? P);
  const [ouvert, setOuvert] = useState(false);
  const d = etat.dossiers.find((x) => x.id === id)!;
  return (
    <main className="p-6 space-y-4 max-w-4xl">
      <h1 className="text-xl font-bold" data-testid="fiche-titre">{d.prenom} {d.nom} — {d.formation_choisie}</h1>
      <div className="flex gap-2"><Button variant="outline" size="sm">Modifier</Button>
        <Button variant="outline" size="sm" onClick={() => setOuvert(true)}>Ajouter une formation</Button></div>
      <DossiersPersonne apprenantId={id} principalId={d.dossier_principal_id} onOuvrirDossier={setId} />
      <AjouterFormationDialog open={ouvert} onOpenChange={setOuvert} apprenant={{ id, prenom: d.prenom, nom: d.nom }} />
    </main>
  );
}
function Eleve() {
  const actif = etat.dossiers.find((d) => d.auth_user_id === UID);
  return (
    <main className="p-6 space-y-4 max-w-3xl">
      <h1 className="text-xl font-bold" data-testid="formation-ouverte">{actif ? actif.formation_choisie : 'aucun dossier'}</h1>
      {actif && <MesFormations apprenantId={actif.id} avantBascule={async () => !(window as any).__reponsesEnAttente} />}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {params.get('vue') === 'eleve' ? <Eleve /> : <Admin />}
    <Toaster />
  </QueryClientProvider>,
);
