import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LocationMailSignature } from './LocationMailSignature';
import type { LocationApi, ContratLocationLigne } from '@/lib/locationEnvoiApi';
import { resumeFictif } from '@/test/locationFixture';
vi.mock('./LocationPdfPreview',()=>({LocationPdfPreview:()=>null}));
afterEach(cleanup);
const fixture=()=>{
 const lignes:ContratLocationLigne[]=[];
 const api:LocationApi={lister:vi.fn(async()=>lignes),televerser:vi.fn(async()=>{}),appeler:vi.fn(async(b)=>b.action==='preparer'?{etat:'prepare',docId:'doc'}:{state:'accepted'}),lien:vi.fn(async()=>'/fictif.pdf')};
 return {api,lignes};
};
const props={apprenantId:'fictif',resume:resumeFictif,blockers:[],alerteAssurance:'Accord écrit AXA non renseigné',genererPdf:()=>({pdf:new Blob(['fictif']),zoneSignature:null}),active:true};
describe('confirmation avant CHAQUE envoi',()=>{
 it('ouvrir puis annuler n’upload ni n’envoie rien',async()=>{const f=fixture();render(<LocationMailSignature {...props} api={f.api}/>);await screen.findByText('Aucun contrat envoyé pour cette fiche.');fireEvent.click(screen.getByRole('button',{name:'Envoyer par mail pour signature'}));expect(screen.getByTestId('destinataire-confirme').textContent).toBe('client@example.test');expect(f.api.appeler).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Annuler'}));expect(f.api.televerser).not.toHaveBeenCalled()});
 it('confirmation explicite = un seul envoi après préparation du PDF',async()=>{const f=fixture();render(<LocationMailSignature {...props} api={f.api}/>);fireEvent.click(screen.getByRole('button',{name:'Envoyer par mail pour signature'}));const b=screen.getByRole('button',{name:'Confirmer l’envoi à client@example.test'});fireEvent.click(b);fireEvent.click(b);await waitFor(()=>expect(f.api.appeler).toHaveBeenCalledTimes(2));expect(f.api.televerser).toHaveBeenCalledTimes(1);expect(f.api.appeler).toHaveBeenLastCalledWith({action:'envoyer',docId:'doc',confirmation:true,destinataire:'client@example.test'})});
 it('renvoi utilise l’adresse figée et demande une nouvelle confirmation',async()=>{const f=fixture();f.lignes.push({id:'doc',reference:'LOC',destinataire_email:'fige@example.test',statut:'envoye',envoi_etat:'envoye',envoye_le:'2026-12-18T12:00:00Z',signed_at:null,file_path:'x.pdf',signed_pdf_path:null,created_at:'2026-12-18'});render(<LocationMailSignature {...props} api={f.api}/>);fireEvent.click(await screen.findByRole('button',{name:'Renvoyer le lien'}));expect(screen.getByTestId('destinataire-confirme').textContent).toBe('fige@example.test');expect(f.api.appeler).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Confirmer l’envoi à fige@example.test'}));await waitFor(()=>expect(f.api.appeler).toHaveBeenCalledWith({action:'renvoyer',docId:'doc',confirmation:true,destinataire:'fige@example.test'}))});
 it('issue inconnue = aucun bouton de renvoi',async()=>{const f=fixture();f.lignes.push({id:'doc',reference:'LOC',destinataire_email:'client@example.test',statut:'prepare',envoi_etat:'indetermine',envoye_le:null,signed_at:null,file_path:'x.pdf',signed_pdf_path:null,created_at:'2026-12-18'});render(<LocationMailSignature {...props} api={f.api}/>);await screen.findByText(/résultat inconnu/);expect(screen.queryByRole('button',{name:'Renvoyer le lien'})).toBeNull();expect(screen.queryByRole('button',{name:'Envoyer ce contrat'})).toBeNull()});
});
