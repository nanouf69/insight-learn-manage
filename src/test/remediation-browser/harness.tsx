// Contrôle isolé, réseau entièrement fictif : remédiation (CRM), « Tout Non » par rubrique, conseiller prérempli.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RemediationModulesCard } from '@/components/crm/apprenant-sections/RemediationModulesCard';
import CompetencesChecklist from '@/components/cours-en-ligne/CompetencesChecklist';
import ProjetProfessionnelForm from '@/components/cours-en-ligne/ProjetProfessionnelForm';
import { SuiviPedagogiqueSemaine } from '@/components/dashboard/SuiviPedagogiqueSemaine';
import MessagesSuiviPedagogique from '@/components/cours-en-ligne/MessagesSuiviPedagogique';
import { ApprenantChatWidget } from '@/components/chat/ApprenantChatWidget';
import { Toaster } from '@/components/ui/sonner';
import '@/index.css';

const ID = '00000000-0000-4000-8000-000000000001';
const data = { formationLabel: 'VTC fictif', formationCode: 'TEST', sections: [
  { titre: 'RUBRIQUE A', items: ['Compétence fictive 1', 'Compétence fictive 2'] },
  { titre: 'RUBRIQUE B', items: ['Compétence fictive 3'] },
] };
const q = new URLSearchParams(location.search);
const vue = q.get('vue');
const root = document.getElementById('root');
if (root) createRoot(root).render(<QueryClientProvider client={new QueryClient()}><div className="max-w-3xl mx-auto p-4">
  {vue === 'remediation' && <RemediationModulesCard apprenantId={ID} />}
  {vue === 'semaine' && <SuiviPedagogiqueSemaine />}
  {vue === 'messages' && <><MessagesSuiviPedagogique apprenantId={ID} /><ApprenantChatWidget apprenantId={ID} apprenantNom="FICTIF Test" /></>}
  {vue === 'positionnement' && <CompetencesChecklist data={data} apprenantId={ID} onComplete={() => undefined} suppressAdminNotification />}
  {vue === 'projet' && <ProjetProfessionnelForm apprenantNom="FICTIF" apprenantPrenom="Test" apprenantEmail="fictif@example.invalid" apprenantTelephone="" apprenantType={q.get('type') || 'vtc'} apprenantId="" onComplete={() => undefined} suppressAdminNotification />}
  <Toaster /></div></QueryClientProvider>);
