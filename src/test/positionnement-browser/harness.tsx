// Contrôle isolé, données fictives : test de positionnement (élève) puis affichage Contrôle qualité.
import React from 'react';
import { createRoot } from 'react-dom/client';
import CompetencesChecklist from '@/components/cours-en-ligne/CompetencesChecklist';
import { DonneesRenderer } from '@/components/crm/apprenant-sections/ControleQualiteTab';
import { analyserPositionnement } from '@/lib/positionnementAnalyse';
import { Toaster } from '@/components/ui/sonner';
import '@/index.css';

const data = { formationLabel: 'VTC fictif', formationCode: 'TEST', sections: [
  { titre: 'SÉCURITÉ ROUTIÈRE', items: ['Compétence fictive 1', 'Compétence fictive 2'] },
  { titre: 'ANGLAIS', items: ['Compétence fictive 3'] },
] };
const sections = data.sections.map(s => s.titre);
const sectionItems = data.sections.map(s => s.items);
const answers = { '0-0': 'oui', '0-1': 'non', '1-0': 'non' };
const analyse = analyserPositionnement({ sections, sectionItems, answers, permisPlus3Ans: true, date: new Date('2026-12-09T11:30:00Z') });
const vue = new URLSearchParams(location.search).get('vue');
const root = document.getElementById('root');
if (root) createRoot(root).render(<div className="max-w-3xl mx-auto p-4">
  {vue === 'crm-nouveau' && <DonneesRenderer donnees={{ answers, sections, sectionItems, formationLabel: 'VTC fictif', ...analyse }} />}
  {vue === 'crm-ancien' && <DonneesRenderer donnees={{ answers, sections, sectionItems, formationLabel: 'VTC fictif' }} />}
  {!vue && <CompetencesChecklist data={data} apprenantId="00000000-0000-4000-8000-000000000001" onComplete={() => { document.body.dataset.validated = 'true'; }} suppressAdminNotification />}
  <Toaster /></div>);
