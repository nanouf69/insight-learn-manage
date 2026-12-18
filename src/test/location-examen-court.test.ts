import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { EXAMENS_LOCATION, OPTIONS_REMISE, blocagesEnvoiLocation, type ResumeEnvoiLocation } from '../../supabase/functions/_shared/contratLocationEnvoi';
import { prepareLocation, locationLinkActive, rowToFrozen } from '../../supabase/functions/_shared/locationSignatureCore';
import { clauseAssuranceArticle10, articleLitiges, assuranceVide } from '@/lib/contratLocationClauses';
import { resumeFictif } from "./locationFixture";
const id='11111111-1111-4111-8111-111111111111', path=`location/${id}/22222222-2222-4222-8222-222222222222.pdf`;
describe('contrat examen court — règles demandées',()=>{
 it('TAXI = 149 TTC et VTC = 100 TTC',()=>{expect(EXAMENS_LOCATION.taxi.prixTtc).toBe(149);expect(EXAMENS_LOCATION.vtc.prixTtc).toBe(100)});
 it('options A/B : lieux et responsable exacts',()=>{expect(OPTIONS_REMISE.A.clause).toContain('FTRANSPORT au 66 rue Smith, 69002 Lyon');expect(OPTIONS_REMISE.B.clause).toContain('lui-même au 86 route de Genas, 69003 Lyon')});
 it('aucun accord écrit ni détails ne bloquent l’envoi',()=>expect(blocagesEnvoiLocation(resumeFictif)).toEqual([]));
 it('aucune police propre au véhicule bloque',()=>expect(blocagesEnvoiLocation({...resumeFictif,police:null})).toContain("Aucune police d'assurance enregistrée pour ce véhicule"));
 it('une police expirée bloque',()=>expect(blocagesEnvoiLocation({...resumeFictif,police:{...resumeFictif.police!,validiteFin:'2026-12-31'}})).toContain("La police enregistrée ne couvre pas la date de l'examen"));
 it('client incomplet, examen/date/heure/option/parc bloquent',()=>{
 const b=blocagesEnvoiLocation({...resumeFictif,client:{nom:'',adresse:'',telephone:'',email:'x'},examen:'',dateExamen:'',heureExamen:'26:00',option:'',vehicule:{...resumeFictif.vehicule,duParc:false}});
 expect(b).toEqual(['Nom du client','Adresse du client','Téléphone du client','E-mail du client','Examen : TAXI ou VTC',"Date de l'examen","Heure de l'examen",'Option A ou B (remise du véhicule)','Véhicule du parc']);
 });
 it('article 10 sans écrit ne certifie pas la couverture',()=>{expect(clauseAssuranceArticle10(false)).not.toContain('Le véhicule est couvert');expect(clauseAssuranceArticle10(false)).toContain("n'affirme pas que la location est prise en charge");expect(clauseAssuranceArticle10(true)).toContain('Le véhicule est couvert')});
 it('médiateur CM2C exact en article 11.2',()=>{const t=articleLitiges({regime:'consommateur',avecCaution:true,tarifJournalier:'',assurance:assuranceVide()}).paragraphes[1];expect(t).toContain('CM2C, 49 rue de Ponthieu, 75008 Paris, www.cm2c.net');expect(t).not.toContain('À renseigner')});
});
describe('préparation sans réseau ni mail',()=>{
 const fixture=async()=>{
  const pdf=await PDFDocument.create();const page=pdf.addPage();page.drawText('Contrat de location fictif pour examen - sans client reel');const bytes=await pdf.save({useObjectStreams:false});
  const rows:Record<string,unknown>[]=[];const events:string[]=[];
  const deps: import('../../supabase/functions/_shared/locationSignatureCore').LocationPrepareDeps={now:()=>new Date('2026-12-18T12:00:00Z'),newToken:()=> 'token-personnel-fictif',publicLink:(t:string)=>`https://exemple.test/document-a-signer/${t}`,download:async()=>bytes,sha256:async(b:Uint8Array)=>createHash('sha256').update(b).digest('hex'),insert:async(r:Record<string,unknown>)=>{rows.push(r);return{id:'doc'}},findByFingerprint:async()=>null,journal:async(op:string)=>{events.push(op)}};
  return{deps,rows,events,bytes};
 };
 it('prépare un nouveau document figé et personnel sans mail ni modification de fiche',async()=>{const f=await fixture();const r=await prepareLocation(f.deps,{learnerId:id,adminId:'admin',pdfPath:path,resume:resumeFictif,active:true});expect(r.etat).toBe('prepare');expect(f.rows).toHaveLength(1);expect(f.rows[0]).toMatchObject({apprenant_id:id,statut:'prepare',file_path:path,destinataire_email:'client@example.test'});expect(JSON.parse(f.rows[0].texte_fige as string).pdf.sha256).toBe(createHash('sha256').update(f.bytes).digest('hex'));expect(f.rows[0].mail_html_fige).toContain('token-personnel-fictif');expect(f.events).toEqual(['contrat_location.prepare'])});
 it('fichier d’un autre dossier refusé',async()=>{const f=await fixture();expect((await prepareLocation(f.deps,{learnerId:id,adminId:'admin',pdfPath:'location/autre/x.pdf',resume:resumeFictif,active:true})).etat).toBe('bloque');expect(f.rows).toHaveLength(0)});
 it('désactivé = aucune préparation',async()=>{const f=await fixture();expect((await prepareLocation(f.deps,{learnerId:id,adminId:'admin',pdfPath:path,resume:resumeFictif,active:false})).etat).toBe('bloque');expect(f.rows).toHaveLength(0)});
 it('même empreinte = document existant, jamais remplacé',async()=>{const f=await fixture();f.deps.findByFingerprint=async()=>({id:'existant'});expect(await prepareLocation(f.deps,{learnerId:id,adminId:'admin',pdfPath:path,resume:resumeFictif,active:true})).toEqual({etat:'existant',docId:'existant'});expect(f.rows).toHaveLength(0)});
});
