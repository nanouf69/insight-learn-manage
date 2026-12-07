import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {ImportDossiersFacturationTab, type BrouillonImporte} from '@/components/comptabilite/ImportDossiersFacturationTab';
import {Toaster} from 'sonner';
import '@/index.css';
// Banc d'essai fictif : la liste des brouillons est simulée localement après la création.
function Banc() {
  const [brouillons, setBrouillons] = React.useState<BrouillonImporte[]>([]);
  const [journal, setJournal] = React.useState<string[]>([]);
  return <QueryClientProvider client={React.useMemo(() => new QueryClient(), [])}>
    <div className="p-2 sm:p-6">
      <ImportDossiersFacturationTab brouillons={brouillons}
        onApercu={(id) => setJournal(j => [...j, `apercu:${id}`])} onModifier={(id) => setJournal(j => [...j, `modifier:${id}`])}
        onChange={() => setBrouillons((window as unknown as {__brouillons?: BrouillonImporte[]}).__brouillons ?? [])} />
      <pre data-testid="journal">{journal.join(',')}</pre>
    </div><Toaster/>
  </QueryClientProvider>;
}
const root=document.getElementById('root');
if(root)createRoot(root).render(<Banc/>);
