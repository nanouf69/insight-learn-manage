import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import jsPDF from 'jspdf';
import { LocationMailSignature } from '@/components/crm/apprenant-sections/LocationMailSignature';
import { LocationSignatureForm, type LocationPublicDoc } from '@/components/documents/LocationSignatureForm';
import { ContratLocationSection } from '@/components/crm/apprenant-sections/ContratLocationSection';
import { resumeFictif } from '../locationFixture';
import type { ContratLocationLigne, LocationApi } from '@/lib/locationEnvoiApi';
import { supabase } from '@/integrations/supabase/client';
import '@/index.css';
const pdf = new jsPDF(); pdf.text('CONTRAT FICTIF - ESSAI ISOLE', 20, 20); pdf.text('Aucune donnee ni signature reelle.', 20, 40);
const url = URL.createObjectURL(pdf.output('blob'));
const doc: LocationPublicDoc = { modele_code:'contrat_location',reference:'LOC-FICTIF',destinataire_nom:'Client Fictif',texte_empreinte:'sha-fictif',statut:'envoye',fileUrl:url };
const lignes:ContratLocationLigne[]=[];
const api:LocationApi={lister:async()=>lignes,televerser:async()=>{},appeler:async(b)=>{
 if(b.action==='preparer') { lignes.push({id:'doc',reference:'LOC-FICTIF',destinataire_email:resumeFictif.client.email,statut:'prepare',envoi_etat:'prepare',envoye_le:null,signed_at:null,file_path:'fictif.pdf',signed_pdf_path:null,created_at:'2026-12-18'});return{etat:'prepare',docId:'doc'}; }
 const l=lignes.find(l=>l.id===b.docId);if(l){l.statut='envoye';l.envoi_etat='envoye';l.envoye_le='2026-12-18T12:00:00Z';}return{state:'accepted'};
},lien:async()=>url};
if(location.search.includes('form')) {
 // Toute lecture/écriture reste locale ; aucun compte ni mail ni ligne réels.
 supabase.auth.getSession=async()=>({data:{session:{user:{id:'admin-fictif'}}},error:null} as any);
 supabase.from=((table:string)=>{const chain:any={select:()=>chain,eq:()=>chain,not:()=>chain,order:()=>chain,limit:()=>Promise.resolve({error:null,data:table==='renouvellements'?[{id:'kia-fictif',libelle:'KIA Sportage — HK-870-BF',reference:'VIN U5YPX81GBSL278919',date_debut:'2026-03-31',date_echeance:'2030-03-31'},{id:'sharan-fictif',libelle:'Volkswagen Sharan — FL-511-KH',reference:'',date_debut:'2016-03-02',date_echeance:'2021-05-28'}]:[]})};return chain}) as any;
}
const root=document.getElementById('root');
if(root)createRoot(root).render(<><Toaster/>{location.search.includes('client')?<LocationSignatureForm doc={doc} submit={async()=>({success:true})} read={async()=>({...doc,statut:'signe',signed_at:'2026-12-18T12:00:00Z',signedFileUrl:url})}/>:location.search.includes('form')?<div className="max-w-3xl mx-auto p-4"><ContratLocationSection apprenant={{id:'11111111-1111-4111-8111-111111111111',nom:'Fictif',prenom:'Client',email:'client@example.test',telephone:'0102030405',adresse:'1 rue Test',ville:'Lyon'}}/></div>:<main className="max-w-xl mx-auto p-4"><LocationMailSignature apprenantId="fictif" resume={resumeFictif} blockers={[]} alerteAssurance="Accord écrit AXA non renseigné" genererPdf={()=>({pdf:pdf.output('blob'),zoneSignature:null})} api={api} active/></main>}</>);
