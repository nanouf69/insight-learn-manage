import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ModuleDetailView from '@/components/cours-en-ligne/ModuleDetailView';
import { supabase } from '@/integrations/supabase/client';
import { Toaster } from '@/components/ui/sonner';
import { VTC_COURS_DATA } from '@/components/cours-en-ligne/vtc-cours-data';
import '@/index.css';

// Transport fake before mounting. Only the browser's intercepted Storage API handles media.
const student = new URLSearchParams(location.search).get('student') === '1';
const url = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/cours-fichiers/vtc/videos/fixture.mp4`;
let saved = structuredClone(VTC_COURS_DATA);
if (student && saved.cours[0]) saved.cours[0].fichiers = [...(saved.cours[0].fichiers ?? []), {nom:'cours.mp4',url}];
let stamp='2026-12-04T18:54:00Z';
const calls: Array<{name:string,args:unknown}>=[];
Object.assign(window,{testCalls:calls,getTestSaved:()=>saved});
(supabase.auth as any).getSession=async()=>({data:{session:{user:{id:'fixture-only'},access_token:'fixture-only',refresh_token:'fixture-only',expires_at:4102444800}},error:null});
(supabase.auth as any).getUser=async()=>({data:{user:{id:'fixture-only'}},error:null});
(supabase as any).channel=()=>{const c:any={on:()=>c,subscribe:(cb?:any)=>{cb?.('SUBSCRIBED');return c;},send:async()=>({}),unsubscribe:async()=>({})};return c;};
(supabase as any).removeChannel=async()=>({});
(supabase as any).rpc=async(name:string,args:any)=>{
 calls.push({name,args});
 if(name==='save_module_editor_state'){saved=args.p_module_data;stamp=new Date().toISOString();return{data:{updated_at:stamp},error:null};}
 return{data:[],error:null};
};
(supabase as any).from=(table:string)=>{
 const row=()=>table==='module_editor_state'?[{module_id:2,module_data:saved,deleted_cours:[],deleted_exercices:[],source_fingerprint:null,updated_at:stamp}]:[];
 const q:any=new Proxy({},{get:(_,key)=>key==='then'?(resolve:any)=>resolve({data:row(),error:null}):key==='single'||key==='maybeSingle'?async()=>({data:row()[0]??null,error:null}):(...args:any[])=>{if(['insert','upsert','update','delete'].includes(String(key)))calls.push({name:`write:${table}`,args});return q;}});
 return q;
};
const root=document.getElementById('root');
if(root)createRoot(root).render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
 <ModuleDetailView module={{id:2,nom:'Cours vidéo fictif'}} studentOnly={student} apercuAdmin={student} apprenantId={student?'fixture-only':undefined} onBack={()=>undefined}/><Toaster/>
</QueryClientProvider>);