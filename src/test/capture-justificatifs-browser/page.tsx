// Banc de contrôle navigateur : l'écran réel de capture, avec un serveur simulé par le script Playwright.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import CaptureJustificatifs from '@/pages/CaptureJustificatifs';
import '@/index.css';
const root = document.getElementById('root');
if (root) createRoot(root).render(<QueryClientProvider client={new QueryClient()}><BrowserRouter><CaptureJustificatifs /><Toaster /></BrowserRouter></QueryClientProvider>);
