import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Toaster } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { BoutonCompteDossier, DossiersPersonne } from '@/components/crm/DossiersPersonne';
import { RegrouperFichesDialog } from '@/components/crm/RegrouperFichesDialog';
import { MesFormations } from '@/components/cours-en-ligne/MesFormations';
import '@/index.css';

// Banc isolé : écrans réels, « serveur » fictif en mémoire reprenant les règles des fonctions de base
// (preuves d'identité, deux comptes, doublon, rejeu, séparation). Aucun appel réseau réel.
const params = new URLSearchParams(location.search);
const CLE = 'banc-regroupement-fiches';
if (params.get('reset') === '1') localStorage.removeItem(CLE);
type D = Record<string, any>;
const f = (id: string, nom: string, prenom: string, email: string | null, telephone: string | null, uid: string | null, formation: string, extra: D = {}): D => ({
  id, nom, prenom, civilite: 'M.', email, telephone, date_naissance: null, formation_choisie: formation, type_apprenant: formation, statut: 'inscrit',
  abandonnee: false, deleted_at: null, auth_user_id: uid, dossier_principal_id: null, date_debut_formation: '2026-09-01', date_fin_formation: '2027-06-30',
  date_debut_cours_en_ligne: '2026-09-01', date_fin_cours_en_ligne: '2027-06-30', compte_cours_archive_at: null, created_at: `2026-0${(id.charCodeAt(0) % 8) + 1}-01T08:00:00Z`, ...extra });
const initial = {
  dossiers: [
    f('a1', 'ADDAD', 'Mounir', 'm.addad@example.test', '06 11 22 33 44', 'u-a', 'vtc-elearning', { civilite: 'Monsieur' }),
    f('a2', 'MOUNIR', 'mounir', 'M.Addad@example.test', '+33611223344', null, 'continue-vtc', { civilite: null }),
    f('a3', 'MOUNIR', 'mounir', 'M.Addad@example.test', '+33611223344', null, 'continue-taxi', { dossier_principal_id: 'a2', civilite: null }),
    f('b1', 'SANSCOMPTE', 'Élodie', 'sc@example.test', '0622334455', null, 'taxi'),
    f('b2', 'Sanscompte', 'elodie', 'sc@example.test', '06.22.33.44.55', null, 'vtc'),
    f('c1', 'DEUXCOMPTES', 'Ali', 'dc@example.test', '0633445566', 'u-c1', 'taxi'),
    f('c2', 'Deuxcomptes', 'ALI', 'dc@example.test', '0633445566', 'u-c2', 'vtc'),
    f('g1', 'FICTIF', 'hayhem', 'haithem@example.test', '0699000011', 'u-g1', 'continue-vtc', { date_debut_formation: '2026-12-23' }),
    f('g2', 'FICTIF', 'Hayhem', 'haythem@example.test', '0699000011', 'u-g2', 'continue-vtc'),
    f('h1', 'MARTIN', 'Paul', 'paul.un@example.test', '0644556677', null, 'vtc'),
    f('h2', 'Martin', 'PAUL', 'paul.deux@example.test', '0655667788', null, 'taxi'),
    f('d1', 'DOUBLON', 'Sam', 'sam@example.test', '0666778899', null, 'vtc'),
    f('d2', 'Doublon', 'SAM', 'sam@example.test', '0666778899', null, 'vtc'),
  ] as D[],
  rattachements: [] as D[],
  operations: {} as Record<string, string>,
};
const etat: typeof initial = JSON.parse(localStorage.getItem(CLE) ?? 'null') ?? initial;
const persister = () => localStorage.setItem(CLE, JSON.stringify(etat));
persister();
const calls: Array<{ name: string; args: any; etat?: string; code?: string }> = [];
Object.assign(window, { testCalls: calls, getEtat: () => JSON.parse(JSON.stringify(etat)), mails: 0 });
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
const racine = (d: D) => d.dossier_principal_id ?? d.id;
const groupe = (r: string) => etat.dossiers.filter((d) => racine(d) === r && !d.deleted_at);
const nn = (t: any) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const tel = (t: any) => { const d = String(t ?? '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : null; };
const mail = (t: any) => String(t ?? '').trim().toLowerCase();
const err = (code: string, message: string) => ({ data: null, error: { code, message } });
const ADMIN = params.get('role') !== 'eleve';

function apercu(p: string, r: string) {
  const A = etat.dossiers.find((d) => d.id === p), B = etat.dossiers.find((d) => d.id === r);
  if (!A || !B) throw err('P0650', 'Fiche introuvable ou à la corbeille. Rien n\'a été modifié.');
  const ra = racine(A), rb = racine(B);
  if (ra === rb) return { deja_regroupes: true, racine_principale: ra, racine_rattachee: rb, blocages: [], avertissements: [], comptes: [], doublons: [], fiches: [] };
  const ga = groupe(ra), gb = groupe(rb); const paires = ga.flatMap((a) => gb.map((b) => [a, b] as const));
  const nom = paires.some(([a, b]) => nn(a.nom) + nn(a.prenom) !== '' && [nn(b.nom) + nn(b.prenom), nn(b.prenom) + nn(b.nom)].includes(nn(a.nom) + nn(a.prenom)));
  const email = paires.some(([a, b]) => mail(a.email) !== '' && mail(a.email) === mail(b.email));
  const telephone = paires.some(([a, b]) => tel(a.telephone) && tel(a.telephone) === tel(b.telephone));
  const conflit = paires.some(([a, b]) => mail(a.email) && mail(b.email) && mail(a.email) !== mail(b.email));
  const comptes = [...ga, ...gb].filter((d) => d.auth_user_id).map((d) => ({ uid: d.auth_user_id, apprenant_id: d.id, cote: racine(d) === ra ? 'principal' : 'rattache', email: d.email, ferme_le: null }));
  const doublons = paires.filter(([a, b]) => !a.abandonnee && !b.abandonnee && mail(a.formation_choisie) === mail(b.formation_choisie)
    && a.date_debut_formation === b.date_debut_formation && a.date_fin_formation === b.date_fin_formation).map(([a, b]) => ({ principal_id: a.id, rattache_id: b.id, formation: a.formation_choisie, meme_session: false }));
  const blocages: D[] = [], avertissements: D[] = [];
  if (!((nom && (email || telephone)) || (email && telephone))) blocages.push({ code: 'P0651', message: 'Identité non prouvée : pour regrouper deux fiches il faut le même nom avec la même adresse e-mail, le même téléphone ou la même date de naissance. Un simple homonyme ne peut pas être regroupé.' });
  if (conflit) avertissements.push({ code: 'email_different', a_confirmer: true, message: 'Les deux fiches ont des adresses e-mail différentes. Une seule sera gardée pour la personne.' });
  if (comptes.length > 1) avertissements.push({ code: 'deux_comptes', a_confirmer: true, message: 'Les deux fiches ont chacune un compte de connexion. Le compte que vous ne gardez pas n\'est pas supprimé.' });
  if (!nom) avertissements.push({ code: 'nom_different', a_confirmer: true, message: 'Les noms ne sont pas écrits de la même façon sur les deux fiches (même e-mail et même téléphone). Confirmez qu\'il s\'agit bien de la même personne.' });
  if (doublons.length) avertissements.push({ code: 'doublon_inscription', a_confirmer: true, message: 'Les deux fiches contiennent la même formation pour la même session ou les mêmes dates. Les deux dossiers seront conservés séparément, rien n\'est fusionné ni écrasé : confirmez ce choix.' });
  const fiche = (cote: string, g: D[]) => ({ cote, racine: racine(g[0]), dossiers: g.map((d) => ({ ...d, compte_ferme_le: null, sessions: d.id === 'a2' ? ['Formation Continue VTC - 23 et 24 décembre 2026'] : [], donnees: d.id === 'a1' ? { factures: 1, apprenant_quiz_results: 12, emargements_fc: 0 } : d.id === 'a2' ? { factures: 1, emargements_fc: 4 } : {} })) });
  return { deja_regroupes: false, racine_principale: ra, racine_rattachee: rb, preuves: { nom, email, telephone, naissance: null }, comptes, doublons, fiches: [fiche('principal', ga), fiche('rattache', gb)], blocages, avertissements };
}

(supabase as any).rpc = async (name: string, args: any) => {
  const trace: any = { name, args: JSON.parse(JSON.stringify(args ?? null)) }; calls.push(trace);
  await attendre(Number(params.get('delai') ?? 200));
  const fin = (r: any) => { trace.etat = r.data?.etat; trace.code = r.error?.code; return r; };
  if (!ADMIN && name !== 'mes_formations' && name !== 'basculer_dossier_formation') return fin(err('42501', 'Action réservée aux administrateurs.'));
  try {
    if (name === 'rechercher_fiches_a_regrouper') {
      const s = etat.dossiers.find((d) => d.id === args.p_apprenant)!; const mots = String(args.p_recherche ?? '').split(/\s+/).map(nn).filter(Boolean);
      const lignes = etat.dossiers.filter((d) => !d.deleted_at && racine(d) !== racine(s)).map((d): D => ({ ...d, racine: racine(d), a_compte: !!d.auth_user_id,
        meme_nom: [nn(s.nom) + nn(s.prenom), nn(s.prenom) + nn(s.nom)].includes(nn(d.nom) + nn(d.prenom)), meme_email: !!mail(s.email) && mail(s.email) === mail(d.email),
        meme_telephone: !!tel(s.telephone) && tel(s.telephone) === tel(d.telephone), meme_naissance: false }))
        .filter((d) => (mots.length ? mots.every((m) => (nn(d.nom) + nn(d.prenom) + nn(d.email) + String(d.telephone ?? '').replace(/\D/g, '')).includes(m)) : d.meme_nom || d.meme_email || d.meme_telephone));
      return fin({ data: lignes, error: null });
    }
    if (name === 'apercu_regroupement_fiches') return fin({ data: apercu(args.p_principal, args.p_rattache), error: null });
    if (name === 'rattacher_fiches_existantes') {
      const deja = etat.operations[args.p_operation_id];
      if (deja) return fin({ data: { etat: 'deja_regroupe', racine: deja }, error: null });
      const a = apercu(args.p_principal, args.p_rattache) as any;
      if (a.deja_regroupes) return fin({ data: { etat: 'deja_regroupe', racine: a.racine_principale }, error: null });
      if (a.blocages.length) return fin(err(a.blocages[0].code, a.blocages[0].message + ' Rien n\'a été modifié.'));
      if (a.avertissements.some((x: D) => x.a_confirmer && !(args.p_confirmations ?? []).includes(x.code))) return fin(err('P0654', 'Une confirmation manque : relisez la comparaison et cochez chaque point signalé. Rien n\'a été modifié.'));
      const garde = a.comptes.find((c: D) => c.uid === args.p_compte_attendu) ?? a.comptes[0];
      if ((garde?.uid ?? null) !== (args.p_compte_attendu ?? null)) return fin(err('P0655', 'Les comptes de ces fiches ont changé depuis la comparaison : relancez la comparaison. Rien n\'a été modifié.'));
      const deplaces = etat.dossiers.filter((d) => racine(d) === a.racine_rattachee).map((d) => ({ id: d.id, ancien_principal: d.dossier_principal_id, nom: d.nom, prenom: d.prenom, civilite: d.civilite }));
      const principale = etat.dossiers.find((d) => d.id === a.racine_principale)!;
      // comme le serveur : l'identité de la fiche principale s'applique aux dossiers rattachés, originaux gardés au journal
      if ((args.p_confirmations ?? []).includes('orthographe_rattachee')) { const x = etat.dossiers.find((d) => d.id === a.racine_rattachee)!; groupe(a.racine_principale).forEach((d) => Object.assign(d, { nom: x.nom, prenom: x.prenom })); }
      deplaces.forEach((x) => { Object.assign(etat.dossiers.find((d) => d.id === x.id)!, { dossier_principal_id: a.racine_principale, nom: principale.nom, prenom: principale.prenom, civilite: principale.civilite }); });
      const adresse = garde?.email ?? principale.email;
      groupe(a.racine_principale).forEach((d) => { if (d.auth_user_id && d.auth_user_id !== garde?.uid) d.auth_user_id = null; if (a.avertissements.some((x: D) => x.code === 'email_different')) d.email = adresse; });
      const id = crypto.randomUUID();
      etat.rattachements.push({ id, racine_principale: a.racine_principale, racine_rattachee: a.racine_rattachee, dossiers: deplaces, actif: true, created_at: '2026-12-24T16:30:00Z', compte_uid: garde?.uid ?? null, compte_cote: garde?.cote ?? null });
      etat.operations[args.p_operation_id] = a.racine_principale; persister();
      return fin({ data: { etat: 'regroupe', racine: a.racine_principale, rattachement_id: id, dossiers: deplaces.length }, error: null });
    }
    if (name === 'delier_fiches_regroupees') {
      const r = etat.rattachements.find((x) => x.id === args.p_rattachement_id);
      if (!r || String(args.p_motif ?? '').trim().length < 3) return fin(err('P0650', 'Indiquez le motif de la séparation. Rien n\'a été modifié.'));
      if (!r.actif) return fin({ data: { etat: 'deja_delie' }, error: null });
      const ids = r.dossiers.map((x: D) => x.id); const porteur = groupe(r.racine_principale).find((d) => d.auth_user_id);
      const cote = !porteur ? null : ids.includes(porteur.id) ? 'rattache' : 'principal';
      if ((porteur?.auth_user_id ?? null) !== r.compte_uid || cote !== r.compte_cote) return fin(err('P0656', 'Le compte de connexion n\'est plus sur la fiche où il se trouvait avant le regroupement : activez-le d\'abord sur une formation de sa fiche d\'origine, puis séparez. Rien n\'a été modifié.'));
      r.dossiers.forEach((x: D) => { Object.assign(etat.dossiers.find((d) => d.id === x.id)!, { dossier_principal_id: x.ancien_principal, nom: x.nom, prenom: x.prenom, civilite: x.civilite }); });
      r.actif = false; r.motif = args.p_motif; persister();
      return fin({ data: { etat: 'delie' }, error: null });
    }
    const deplacer = (uid: string, cible: string) => {
      const p = etat.dossiers.find((d) => d.auth_user_id === uid); const c = etat.dossiers.find((d) => d.id === cible);
      if (!p || !c || racine(c) !== racine(p) || c.statut === 'prospect' || c.abandonnee) return err('P0632', 'Formation non disponible pour ce compte.');
      if (p.id === c.id) return { data: { etat: 'deja_actif' }, error: null };
      p.auth_user_id = null; c.auth_user_id = uid; persister();
      return { data: { etat: 'bascule' }, error: null };
    };
    if (name === 'admin_activer_dossier_compte') {
      const c = etat.dossiers.find((d) => d.id === args.p_apprenant_id)!; const p = groupe(racine(c)).find((d) => d.auth_user_id);
      return fin(p ? deplacer(p.auth_user_id, c.id) : err('P0634', "Aucun compte de connexion n'existe encore pour cette personne."));
    }
    const UID = params.get('uid') ?? 'u-a';
    if (name === 'mes_formations') {
      const p = etat.dossiers.find((d) => d.auth_user_id === UID); if (!p) return fin({ data: [], error: null });
      return fin({ data: groupe(racine(p)).map((d) => ({ apprenant_id: d.id, formation_choisie: d.formation_choisie, type_apprenant: d.type_apprenant, date_debut: d.date_debut_formation, date_fin: d.date_fin_formation, acces_debut: d.date_debut_cours_en_ligne, acces_fin: d.date_fin_cours_en_ligne, sessions: null, actif: d.id === p.id, ouvrable: true })), error: null });
    }
    if (name === 'basculer_dossier_formation') return fin(deplacer(UID, args.p_apprenant_id));
    return fin(err('PGRST202', `fonction inconnue ${name}`));
  } catch (e: any) { return fin(e); }
};
Object.defineProperty(supabase, 'functions', { value: { invoke: async (_n: string, o: any) => ({ data: { found: true, email: etat.dossiers.find((d) => d.auth_user_id === o.body.auth_user_id)?.email, last_sign_in_at: '2026-12-20T10:00:00Z', banned: o.body.auth_user_id === 'u-c2' }, error: null }) } });
(supabase as any).from = (table: string) => {
  const filtres: Array<(d: D) => boolean> = [];
  const q: any = {
    select: () => q, order: () => q, limit: () => q, range: () => q,
    is: (col: string, v: any) => { filtres.push((d) => (d[col] ?? null) === v); return q; },
    eq: (col: string, v: any) => { filtres.push((d) => d[col] === v); return q; },
    not: (col: string) => { filtres.push((d) => d[col] != null); return q; },
    or: (expr: string) => { const ids = [...expr.matchAll(/eq\.([0-9a-z-]+)/g)].map((m) => m[1]); filtres.push((d) => ids.includes(d.id) || ids.includes(d.dossier_principal_id)); return q; },
    then: (ok: any, ko: any) => Promise.resolve({ data: (table === 'apprenants' ? etat.dossiers : table === 'rattachements_dossiers' ? etat.rattachements : []).filter((d) => filtres.every((x) => x(d))), error: null }).then(ok, ko),
  };
  return q;
};

function Admin() {
  const [id, setId] = useState(params.get('dossier') ?? 'a1');
  const [ouvert, setOuvert] = useState(false);
  const [, rafraichir] = useState(0);
  const d = etat.dossiers.find((x) => x.id === id)!;
  return (
    <main className="p-6 space-y-4 max-w-5xl">
      <h1 className="text-xl font-bold" data-testid="fiche-titre">{d.prenom} {d.nom} — {d.formation_choisie}</h1>
      <div className="flex flex-wrap gap-2">
        <BoutonCompteDossier apprenant={d as any} onConfigurer={() => { (window as any).creationCompteDemandee = true; }} onActive={() => rafraichir((n) => n + 1)} />
        <Button variant="outline" size="sm" onClick={() => setOuvert(true)}>Regrouper les fiches</Button>
      </div>
      <DossiersPersonne apprenantId={id} principalId={d.dossier_principal_id} onOuvrirDossier={setId} />
      <RegrouperFichesDialog open={ouvert} onOpenChange={setOuvert} apprenant={{ id, prenom: d.prenom, nom: d.nom }}
        autreFiche={params.get('autre') ? etat.dossiers.find((x) => x.id === params.get('autre')) as any : undefined} onRegroupe={() => rafraichir((n) => n + 1)} />
    </main>
  );
}
function Eleve() {
  const actif = etat.dossiers.find((d) => d.auth_user_id === (params.get('uid') ?? 'u-a'));
  return (
    <main className="p-6 space-y-4 max-w-3xl">
      <h1 className="text-xl font-bold" data-testid="formation-ouverte">{actif ? actif.formation_choisie : 'aucun dossier'}</h1>
      <p data-testid="nom-eleve">{actif ? `${actif.prenom} ${actif.nom}` : ''}</p>
      {actif && <MesFormations apprenantId={actif.id} avantBascule={async () => true} />}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {params.get('vue') === 'eleve' ? <Eleve /> : <Admin />}
    <Toaster />
  </QueryClientProvider>,
);
