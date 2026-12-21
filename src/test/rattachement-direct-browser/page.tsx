// Banc de contrôle navigateur : la vraie fenêtre de détail avec des données fictives ; le serveur est simulé par le script Playwright.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import PanneauEcritures from '@/components/comptabilite/etats/PanneauEcritures';
import { construireJournal, type SourcesEtats, type TransactionEtat } from '@/lib/comptabilite/etats/journal';
import '@/index.css';

const t = (id: string, date: string, montant: number, libelle: string, categorie: string | null = null): TransactionEtat => ({ id, date_operation: date, libelle, montant, banque: 'BNP Paribas', reference: null, categorie, created_at: '2026-02-01T10:00:00Z', source: 'import_csv' });
const serie = (cle: string, libelle: string, montant: number, categorie: string, n: number) => [
  ...[1, 2, 3].map(i => t(`${cle}-v${i}`, `2026-0${i}-05`, -montant, libelle, categorie)),
  ...Array.from({ length: n }, (_, i) => t(`00000000-0000-4000-8000-${cle}${String(i).padStart(11 - cle.length + 1, '0')}`, `2026-${String(4 + (i % 8)).padStart(2, '0')}-0${1 + (i % 9)}`, -montant, libelle)),
];
const sources: SourcesEtats = {
  factures: [], traces: [], paiementsClients: [], apprenants: [], analysesCredits: [], paiementsFournisseurs: [], notesFrais: [], releves: [], classements: [], regles: [], ecrituresManuelles: [],
  facturesFournisseurs: [{ id: 'ff', fournisseur: 'Dupontel Conseil', montant: 800, statut: 'en_attente', date_facture: '2026-03-28', mois_annee: null, date_paiement: null, numero_facture: 'D-12' }],
  transactions: [...serie('a', 'CB LOGICIEL FICTIF ABONNEMENT MENSUEL', 25, 'abonnement_logiciel', 6), ...serie('b', 'CB TRAITEUR FICTIF LYON 02', 18.5, 'repas', 5),
    ...serie('c', 'PRLV COTISATION FICTIVE', 300, 'urssaf', 1), ...serie('d', 'VIR PRESTATAIRE DUPONTEL', 800, 'prestations_service', 1)],
};
const journal = construireJournal(sources);
const ids = journal.constats.find(c => c.cle === 'classements_deduits')!.ecritureIds!;
const mouvements = journal.ecritures.filter(e => ids.includes(e.id)).map(e => { const l = e.lignes.find(x => !x.compte.startsWith('512'))!; return { ecriture: e, compte: l.compte, debit: l.debit, credit: l.credit, retenu: l.debit }; });
const ouverture = { titre: 'Charges classées par analogie avec vos décisions passées', chiffre: { montant: mouvements.reduce((x, m) => x + m.retenu, 0), mouvements, vide: '' } };
function Banc() {
  const [recalculs, setRecalculs] = React.useState(0);
  return <><p data-testid="recalculs">Recalculs : {recalculs}</p><PanneauEcritures ouverture={ouverture} onFermer={() => undefined} actions={{ sources, ecritures: journal.ecritures, onChange: () => setRecalculs(n => n + 1) }} /><Toaster /></>;
}
createRoot(document.getElementById('root')!).render(<Banc />);
