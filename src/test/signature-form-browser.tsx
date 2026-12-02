import React from 'react';
import { createRoot } from 'react-dom/client';
import CompetencesChecklist from '@/components/cours-en-ligne/CompetencesChecklist';
import { Toaster } from '@/components/ui/sonner';
import '@/index.css';
const root = document.getElementById('root');
if (root) createRoot(root).render(<><CompetencesChecklist data={{ formationLabel: 'VTC fictif', formationCode: 'TEST', sections: [{ titre: 'Compétences fictives', items: ['Compétence fictive'] }] }} onComplete={() => { document.body.dataset.validated = 'true'; }} suppressAdminNotification /><Toaster /></>);