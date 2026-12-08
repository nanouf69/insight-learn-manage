import asyncio,csv,json
from pathlib import Path
from urllib.parse import urlparse
from pypdf import PdfReader
from playwright.async_api import async_playwright,expect
OUT=Path('/tmp/browser/toutes-cpf')
HEADER='NUMERO_DOSSIER;NUMERO_FACTURE;TYPE FACTURE;DATE_EMISSION_FACTURE;MONTANT_REGLEMENT;STATUT_REGLEMENT;DATE_REGLEMENT;DOSSIER EN CONTROLE O/N'
CSV=HEADER+'\n'+'\n'.join(f'00{i:04d};00{i:04d};{"FACTURE" if i<336 else "AVANCE"};15/05/2026;100,00;Versé;16/05/2026;N' for i in range(386))
ARCHIVE={'id':'a1','societe':'TEST','siret':'82346156100016','periode_debut':'2026-01-01','periode_fin':'2026-11-30','nom_fichier':'fictif.csv','csv_original':CSV,'created_at':'2026-12-04T19:24:00Z'}
FACTURES=[{'id':'f-match','numero':'000000','client_nom':'Caisse des Dépôts et Consignations','date_emission':'2026-05-15','montant_ttc':500,'type_financement':None,'statut':'payee','apprenant_id':'a'}, {'id':'f-absent','numero':'CRM-ABSENT','client_nom':'Caisse des Dépôts et Consignations','date_emission':'2026-05-15','montant_ttc':900,'type_financement':None,'statut':'payee','apprenant_id':None}]
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for w in [320,390,768,1280]:
   context=await browser.new_context(viewport={'width':w,'height':844 if w<768 else 1800},accept_downloads=True)
   state={'fail':False};errors=[];blocked=[]
   async def transport(route):
    req=route.request;u=urlparse(req.url)
    if u.hostname in ['localhost','127.0.0.1']: await route.continue_();return
    if req.method!='GET': blocked.append(req.method+' '+u.path);await route.abort();return
    if u.path.endswith('/rest/v1/cpf_exports'):
     if state['fail']:await route.fulfill(status=500,json={'message':'Lecture fictive refusée'})
     else:await route.fulfill(json=[ARCHIVE])
     return
    if u.path.endswith('/rest/v1/factures'):await route.fulfill(json=FACTURES);return
    if u.path.endswith('/rest/v1/factures_supprimees'):await route.fulfill(json=[]);return
    if u.path.endswith('/rest/v1/apprenants'):await route.fulfill(json=[{'id':'a','nom':'TEST','prenom':'Alice'}]);return
    if u.path.endswith('/rest/v1/facture_paiements'):await route.fulfill(json=[{'id':'p','facture_id':'f-match','montant':100,'date_paiement':'2026-05-16'}]);return
    if u.path.endswith('/rest/v1/transactions_bancaires'):await route.fulfill(json=[{'id':'t1','libelle':'CPF 000000 000000','montant':100,'date_operation':'2026-05-20'},{'id':'t2','libelle':'CPF 000000 000000','montant':100,'date_operation':'2026-05-20'},{'id':'t3','libelle':'CPF 000001 acompte-000001','montant':25,'date_operation':'2026-05-02'}]);return
    await route.abort()
   await context.route('**/*',transport)
   page=await context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://localhost:8080/src/test/controle-cpf-browser/harness.html',wait_until='domcontentloaded')
   await page.get_by_label('Je confirme que les factures CRM',exact=False).check()
   await expect(page.get_by_role('tab')).to_have_count(4)
   for name in ['Factures CRM absentes du CPF (1)','Factures CPF absentes du CRM (335)','Écarts et erreurs de facturation CRM / CPF (387)']:
    await page.get_by_role('tab',name=name,exact=True).click()
    await expect(page.get_by_role('tabpanel').get_by_role('table')).to_be_visible()
   await page.get_by_role('tab',name='Contrôle de toutes les factures CPF (336)',exact=True).click()
   panel=page.get_by_role('tabpanel');viewport=panel.get_by_role('region',name='Tableau de contrôle CPF',exact=True)
   await expect(panel.get_by_role('row')).to_have_count(337)
   await expect(panel.get_by_text('336 / 336 factures CPF distinctes',exact=True)).to_be_visible()
   assert await panel.get_by_role('cell',name='Facture CRM manquante',exact=False).count()==335
   assert await panel.get_by_role('cell',name='Facture CRM retrouvée',exact=False).count()==1
   assert await panel.get_by_role('cell',name='Non identifié',exact=True).count()==335
   await expect(panel.get_by_role('cell',name='Alice TEST',exact=False)).to_contain_text('Fiche liée à la facture CRM')
   assert await panel.get_by_role('columnheader',name='Date d’émission CPF',exact=True).count()==0
   pas=panel.get_by_role('cell',name='Pas de facture',exact=True)
   assert await pas.count()==670
   assert await pas.first.evaluate('(e)=>getComputedStyle(e).color')=='rgb(220, 38, 38)'
   await pas.first.screenshot(path=str(OUT/f'pas-de-facture-{w}.png'))
   assert await panel.get_by_text('Versé sur le compte le 20/05/2026',exact=True).count()==1
   assert await panel.get_by_text('Versement non retrouvé dans le rapprochement',exact=True).count()==335
   # Chaque colonne atteignable, en-tête fixe, dernière facture accessible.
   headers=panel.get_by_role('columnheader')
   for i in range(await headers.count()):
    h=headers.nth(i);await h.scroll_into_view_if_needed();r=await h.bounding_box();v=await viewport.bounding_box()
    assert r and v and r['x']>=v['x']-1 and r['x']+r['width']<=v['x']+v['width']+1,(w,i,r,v)
   link=panel.get_by_role('link',name='Ouvrir la facture CRM',exact=True)
   await link.scroll_into_view_if_needed();assert 'facture=f-match' in await link.get_attribute('href')
   await viewport.screenshot(path=str(OUT/f'last-column-{w}.png'))
   await viewport.evaluate('(e)=>{e.scrollLeft=0;e.scrollTop=e.scrollHeight}')
   await expect(panel.get_by_role('cell',name='000335',exact=True)).to_be_visible()
   await viewport.evaluate('(e)=>{e.scrollLeft=e.scrollWidth;e.scrollTop=e.scrollHeight}')
   await page.wait_for_timeout(100)
   r=await headers.last.bounding_box();v=await viewport.bounding_box();assert abs(r['y']-v['y'])<3
   top=panel.get_by_role('region',name='Défilement horizontal des colonnes',exact=True)
   assert abs(await top.evaluate('(e)=>e.scrollLeft')-await viewport.evaluate('(e)=>e.scrollLeft'))<=1
   # Export intégral de 336 factures distinctes, aucune avance ; une ligne par facture.
   async with page.expect_download() as d:await panel.get_by_role('button',name='Exporter toutes les factures affichées CSV',exact=True).click()
   path=OUT/f'all-{w}.csv';await (await d.value).save_as(str(path))
   with path.open(encoding='utf-8-sig',newline='') as f:rows=list(csv.DictReader(f,delimiter=';'))
   assert len(rows)==336 and len(set(r['NUMERO_FACTURE_CPF'] for r in rows))==336
   assert {r['TYPE'] for r in rows}=={'FACTURE'}
   assert rows[0]['NUMERO_FACTURE_CPF']=='000000' and rows[0]['NUMERO_FACTURE_CRM']=='000000'
   assert rows[0]['MONTANT_REGLEMENT_CPF']=='100.00' and rows[0]['MONTANT_FACTURE_CRM']=='500.00'
   assert rows[0]['ECART_REGLEMENTS_CRM_MOINS_CPF']=='Non comparable' and rows[0]['MONTANT_FACTURE_CPF']=='Non disponible'
   assert rows[1]['DESTINATAIRE']=='Non renseigné' and rows[1]['NUMERO_FACTURE_CRM']=='Non renseigné'
   if w==1280:
    async with page.expect_download() as d:await panel.get_by_role('button',name='Télécharger les factures affichées en PDF',exact=True).click()
    path=OUT/'all-invoices.pdf';await (await d.value).save_as(str(path))
    assert path.stat().st_size>1000
    reader=PdfReader(str(path));text='\n'.join((p.extract_text() or '') for p in reader.pages)
    assert '000000' in text and '000335' in text and 'Facture CRM manquante' in text
    assert '20/05/2026' in text.replace('\n','')
    print(f'PDF intégral : {len(reader.pages)} pages, {path.stat().st_size} octets, première et dernière facture présentes.')
   # Constat et périodes : le CSV et le PDF suivent exactement les filtres.
   await page.get_by_label('Constat',exact=True).click();await page.get_by_role('option',name='Facture CRM retrouvée',exact=True).click()
   await expect(panel.get_by_text('1 / 336 factures CPF distinctes',exact=True)).to_be_visible()
   async with page.expect_download() as d:await panel.get_by_role('button',name='Exporter toutes les factures affichées CSV',exact=True).click()
   path=OUT/f'filtered-{w}.csv';await (await d.value).save_as(str(path))
   with path.open(encoding='utf-8-sig',newline='') as f:assert len(list(csv.DictReader(f,delimiter=';')))==1
   async with page.expect_download() as d:await panel.get_by_role('button',name='Télécharger les factures affichées en PDF',exact=True).click()
   path=OUT/f'filtered-{w}.pdf';await (await d.value).save_as(str(path))
   reader=PdfReader(str(path));text='\n'.join((p.extract_text() or '') for p in reader.pages)
   assert '000000' in text and '000001' not in text and '1 facture CPF distincte affichée' in text
   await page.get_by_label('Émission CPF — du',exact=True).fill('2026-06-01')
   await expect(panel.get_by_text('0 / 336 factures CPF distinctes',exact=True)).to_be_visible()
   await expect(panel.get_by_role('button',name='Télécharger les factures affichées en PDF',exact=True)).to_be_disabled()
   await page.get_by_label('Émission CPF — au',exact=True).fill('2026-05-01')
   await expect(panel.get_by_role('alert')).to_have_text('La fin de période doit être postérieure ou égale au début.')
   await expect(panel.get_by_role('button',name='Exporter toutes les factures affichées CSV',exact=True)).to_be_disabled()
   await expect(panel.get_by_role('button',name='Télécharger les factures affichées en PDF',exact=True)).to_be_disabled()
   await page.get_by_label('Émission CPF — du',exact=True).fill('');await page.get_by_label('Émission CPF — au',exact=True).fill('')
   await page.get_by_label('Constat',exact=True).click();await page.get_by_role('option',name='Tous les constats',exact=True).click()
   await page.get_by_label('Statut règlement CPF',exact=True).click();await page.get_by_role('option',name='Versé',exact=True).click()
   await expect(panel.get_by_text('336 / 336 factures CPF distinctes',exact=True)).to_be_visible()
   await page.get_by_role('tablist').scroll_into_view_if_needed()
   assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert await page.get_by_role('dialog').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
   await page.screenshot(path=str(OUT/f'all-viewport-{w}.png'))
   await page.get_by_role('button',name='Plein écran',exact=True).click();await page.get_by_role('button',name='Restaurer la fenêtre',exact=True).click()
   state['fail']=True;await page.get_by_role('button',name='Actualiser',exact=True).click();await page.get_by_role('alert').filter(has_text='Lecture incomplète').wait_for();assert await page.get_by_role('tab').count()==0
   state['fail']=False;await page.get_by_role('button',name='Actualiser',exact=True).click();await page.get_by_role('tab',name='Contrôle de toutes les factures CPF (336)',exact=True).wait_for()
   await page.get_by_label('Année civile',exact=True).fill('2025');await page.get_by_text('Aucun export conservé pour cette année et ce SIRET.',exact=True).wait_for();assert await page.get_by_role('tab').count()==0
   assert not errors,errors;assert not blocked,blocked
   print(f'PASS {w}px : 336/336 factures, 335 absentes + 1 retrouvée, colonnes/dernier lien et ligne, quatre onglets, CSV intégral/filtré, filtres/année/erreurs, plein écran, aucun appel écriture ni erreur JS.')
   await context.close()
  await browser.close()
asyncio.run(main())
