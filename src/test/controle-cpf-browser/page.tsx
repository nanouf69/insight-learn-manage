import React from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {ComptabilitePage} from '@/components/comptabilite/ComptabilitePage';
import {Toaster} from 'sonner';
import '@/index.css';
const root=document.getElementById('root');
if(root)createRoot(root).render(<BrowserRouter><ComptabilitePage/><Toaster/></BrowserRouter>);
