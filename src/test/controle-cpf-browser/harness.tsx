import React from 'react';
import {createRoot} from 'react-dom/client';
import {ControleExportCpf} from '@/components/comptabilite/ControleExportCpf';
import {Toaster} from 'sonner';
import '@/index.css';
const root=document.getElementById('root');
if(root)createRoot(root).render(<><ControleExportCpf open onOpenChange={()=>undefined}/><Toaster/></>);
