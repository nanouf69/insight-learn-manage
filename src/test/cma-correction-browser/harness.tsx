import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { PlanningCalendar } from '@/components/planning/PlanningCalendar';
import '@/index.css';
const root = document.getElementById('root');
if (root) createRoot(root).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
  <TooltipProvider><main className="p-3"><PlanningCalendar onNavigateToApprenant={() => undefined} /></main><Toaster /></TooltipProvider>
</QueryClientProvider>);