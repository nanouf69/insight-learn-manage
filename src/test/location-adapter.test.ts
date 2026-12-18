// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { deflateSync } from 'node:zlib';
import { depsLocation, sha256Octets } from '../../supabase/functions/_shared/locationSignatureDeps';
import { signLocation, sendLocation } from '../../supabase/functions/_shared/locationSignatureCore';
function crc32(buf:Buffer){let crc=0xffffffff;for(const b of buf){let c=(crc^b)&255;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;crc=(crc>>>8)^c;}return(crc^0xffffffff)>>>0;}
function chunk(t:string,b:Buffer){const l=Buffer.alloc(4);l.writeUInt32BE(b.length);const td=Buffer.concat([Buffer.from(t),b]),c=Buffer.alloc(4);c.writeUInt32BE(crc32(td));return Buffer.concat([l,td,c]);}
function png(trace:boolean){const w=120,h=60,ih=Buffer.alloc(13);ih.writeUInt32BE(w);ih.writeUInt32BE(h,4);ih[8]=8;ih[9]=6;const raw=Buffer.alloc((w*4+1)*h);if(trace)for(let y=5;y<55;y++)for(let x=5;x<115;x++)if(Math.abs(y-30-Math.round(20*Math.sin(x/10)))<3)raw[y*(w*4+1)+1+x*4+3]=255;return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]).toString('base64');}async function fake(){
 const pdf=await PDFDocument.create();pdf.addPage().drawText('CONTRAT FICTIF');const bytes=await pdf.save();
 const sha=await sha256Octets(bytes);
 const files=new Map<string,Uint8Array>([['location/fictif/original.pdf',bytes]]);const journal:any[]=[];let failUpload=false;
 let row:any={id:'doc',token:'token',modele_code:'contrat_location',statut:'envoye',envoi_etat:'envoye',envoi_tente_le:'2026-12-18',envoye_le:'2026-12-18',apprenant_id:'fictif',destinataire_email:'client@example.test',destinataire_nom:'Client Fictif',texte_empreinte:sha,texte_fige:JSON.stringify({zoneSignature:{page:1,x:100,y:200,w:80,h:25}}),file_path:'location/fictif/original.pdf',identite_figee:{reference:'LOC-FICTIF'},reponses:{}};
 const db:any={from:(table:string)=>{
  let patch:any=null,filters:any[]=[];
  const q:any={select:()=>q,eq:(k:string,v:any)=>{filters.push([k,v,false]);return q},neq:(k:string,v:any)=>{filters.push([k,v,true]);return q},update:(p:any)=>{patch=p;return q},insert:(p:any)=>{journal.push(p);return Promise.resolve({error:null})},maybeSingle:async()=>({data:row,error:null}),then:(resolve:any)=>{
   const matches=filters.every(([k,v,ne])=>ne?row[k]!==v:row[k]===v);if(matches&&patch)row={...row,...patch};return Promise.resolve({data:matches?[row]:[],error:null}).then(resolve);
  }};return q;
 },storage:{from:()=>({download:async(path:string)=>({data:files.has(path)?new Blob([new Uint8Array(files.get(path)!).buffer]):null,error:files.has(path)?null:new Error('missing')}),upload:async(path:string,b:Uint8Array)=>{if(failUpload)return{error:new Error('offline')};if(files.has(path))throw new Error('original overwritten');files.set(path,b);return{error:null}},createSignedUrl:async(path:string)=>({data:{signedUrl:`https://fictif.test/${path}`},error:null})})}};
 const deps=depsLocation(db,{userAgent:'fictif'});
 return{deps,get:()=>row,files,journal,sha,fail:()=>{failUpload=true},original:bytes};
}
describe('adaptateur serveur réel avec stockage/DB fictifs',()=>{
 it('signature → nouveau PDF enregistré → reçu CAS → vue signée ; original inchangé',async()=>{
  const f=await fake();const r=await signLocation(f.deps.signing,'doc',{fingerprint:f.sha,signature:png(true),consent:true,operation:'11111111-1111-4111-8111-111111111111'});
  expect(r.state).toBe('signed');expect(f.get().statut).toBe('signe');const path=f.get().reponses.signed_pdf_path;
  expect(path).not.toBe('location/fictif/original.pdf');expect(f.files.has(path)).toBe(true);expect(await sha256Octets(f.files.get('location/fictif/original.pdf')!)).toBe(f.sha);
  const view=await f.deps.publicView(f.get());expect(view.signedFileUrl).toContain(path);expect(view).not.toHaveProperty('signature');expect(f.journal).toHaveLength(1);
  expect((await signLocation(f.deps.signing,'doc',{fingerprint:f.sha,signature:png(true),consent:true,operation:'11111111-1111-4111-8111-111111111111'})).state).toBe('already_signed');expect(f.files.size).toBe(2);
 });
 it('échec stockage = aucune validation de signature',async()=>{const f=await fake();f.fail();expect((await signLocation(f.deps.signing,'doc',{fingerprint:f.sha,signature:png(true),consent:true,operation:'signature'})).state).toBe('unconfirmed');expect(f.get().statut).toBe('envoye');expect(f.journal).toHaveLength(0)});
 it('PDF altéré = pas de signature ni de vue publique',async()=>{const f=await fake();f.files.set('location/fictif/original.pdf',new Uint8Array([1,2]));expect((await signLocation(f.deps.signing,'doc',{fingerprint:f.sha,signature:png(true),consent:true,operation:'signature'})).state).toBe('blocked');await expect(f.deps.publicView(f.get())).rejects.toThrow('empreinte');expect(f.get().statut).toBe('envoye')});
 it('PDF signé altéré = lecture refusée',async()=>{const f=await fake();await signLocation(f.deps.signing,'doc',{fingerprint:f.sha,signature:png(true),consent:true,operation:'signature'});f.files.set(f.get().reponses.signed_pdf_path,new Uint8Array([1]));await expect(f.deps.publicView(f.get())).rejects.toThrow('preuve')});
 it('renvoi inconnu quarantiné, jamais re-envoyé automatiquement',async()=>{const f=await fake();expect(await f.deps.signing.claim('doc','envoye')).toBe(true);expect(await f.deps.signing.finishMail('doc','unknown','envoye')).toBe(true);expect(f.get().envoi_etat).toBe('indetermine');const r=await sendLocation(f.deps.signing,'doc','renvoi',true);expect(r.state).toBe('blocked')});
});
