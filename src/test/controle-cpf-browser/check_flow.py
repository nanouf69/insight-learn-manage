"""Parcours navigateur sur transports fictifs ; toutes les sorties externes sont bloquées."""
import asyncio
import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright, expect

OUT = Path('/tmp/browser/controle-cpf')
OUT.mkdir(parents=True, exist_ok=True)
HEADER = 'NUMERO_DOSSIER;NUMERO_FACTURE;TYPE FACTURE;DATE_EMISSION_FACTURE;MONTANT_REGLEMENT;STATUT_REGLEMENT;DATE_REGLEMENT;DOSSIER EN CONTROLE O/N'
CSV = '\ufeff'+HEADER+'\r\n'+'\r\n'.join(f'00{i:04d};00{i:04d};{"FACTURE" if i<336 else "AVANCE"};15/05/2026;100,00;Versé;16/05/2026;N' for i in range(386))
SOURCE = OUT/'reglements-format-communique.csv'
SOURCE.write_text(CSV, encoding='utf-8')
FACTURES = [
 {'id':'f-match','numero':'000000','client_nom':'CAISSE DES DÉPÔTS ET CONSIGNATIONS','date_emission':'2026-05-15','montant_ttc':100,'type_financement':None,'statut':'payee','apprenant_id':'fake-student'},
 {'id':'f-absent','numero':'CRM-ABSENT','client_nom':' Caisse des Dépôts et Consignations','date_emission':'2026-02-01','montant_ttc':900,'type_financement':'professionnel','statut':'payee','apprenant_id':None},
 {'id':'f-hors','numero':'HORS-CPF','client_nom':'Autre client','date_emission':'2026-02-01','montant_ttc':100,'type_financement':'cpf','statut':'payee','apprenant_id':None},
 {'id':'f-dec','numero':'DECEMBRE','client_nom':'Caisse des Dépôts et Consignations','date_emission':'2026-12-01','montant_ttc':100,'type_financement':'cpf','statut':'payee','apprenant_id':None},
 {'id':'f-ambiguous','numero':'AMBIGU','client_nom':'CDC','date_emission':'2026-02-01','montant_ttc':100,'type_financement':'cpf','statut':'payee','apprenant_id':None},
]

async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width in [320,390,768,1280]:
   context=await browser.new_context(viewport={'width':width,'height':844 if width<768 else 1800}, accept_downloads=True)
   archives=[]; writes=[]; errors=[]; state={'fail':False}
   async def transport(route):
    req=route.request; url=urlparse(req.url); query=parse_qs(url.query)
    if url.hostname in ['localhost','127.0.0.1']:
     await route.continue_(); return
    path=url.path
    if path.endswith('/rest/v1/cpf_exports'):
     if state['fail']:
      await route.fulfill(status=500,json={'message':'Lecture fictive refusée'});return
     if req.method=='POST':
      payload=req.post_data_json
      assert isinstance(payload,dict),payload
      writes.append(('cpf_exports',payload))
      fingerprint=(payload['siret'],payload['periode_debut'],payload['periode_fin'],hashlib.md5(payload['csv_original'].encode()).hexdigest())
      if any(a['_fingerprint']==fingerprint for a in archives):
       await route.fulfill(status=409,json={'code':'23505','message':'duplicate key'});return
      a={**payload,'id':f'archive-{len(archives)+1}','created_at':'2026-12-04T18:00:00Z','_fingerprint':fingerprint}
      archives.append(a); await route.fulfill(json={'id':a['id']});return
     result=archives
     if 'id' in query:
      result=next(a for a in archives if 'eq.'+a['id']==query['id'][0])
     await route.fulfill(json=result);return
    if path.endswith('/rest/v1/factures') and req.method=='GET': await route.fulfill(json=FACTURES);return
    if path.endswith('/rest/v1/factures_supprimees') and req.method=='GET': await route.fulfill(json=[]);return
    if path.endswith('/rest/v1/apprenants') and req.method=='GET': await route.fulfill(json=[{'id':'fake-student','nom':'TEST','prenom':'Alice'}]);return
    if path.endswith('/rest/v1/facture_paiements') and req.method=='GET': await route.fulfill(json=[{'id':'p','facture_id':'f-match','montant':80,'date_paiement':'2026-05-16'}]);return
    # Aucun auth, courrier ou autre appel réel n’est permis par ce test.
    await route.abort()
   await context.route('**/*',transport)
   page=await context.new_page()
   page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://localhost:8080/src/test/controle-cpf-browser/harness.html',wait_until='domcontentloaded')
   await page.get_by_text('Aucun export conservé pour cette année et ce SIRET.').wait_for()
   await page.get_by_label('Période export — début inclus').fill('2026-06-01')
   await page.get_by_label('Export CPF UTF-8, séparateur « ; » (4 Mo maximum)').set_input_files(str(SOURCE))
   await page.get_by_role('button',name='Importer et conserver').click()
   await page.get_by_text('Des dates d’émission sont hors de la période déclarée',exact=False).wait_for()
   assert not writes
   await page.get_by_label('Période export — début inclus').fill('2026-01-01')
   await page.get_by_role('button',name='Importer et conserver').click()
   await page.get_by_text('386 lignes conservées (336 FACTURE / 50 AVANCE)',exact=False).wait_for()
   assert archives[0]['csv_original'].encode('utf-8')==SOURCE.read_bytes()
   await page.get_by_label('Je confirme que les factures CRM',exact=False).check()
   await page.get_by_role('tab',name='Factures CRM absentes du CPF (1)').wait_for()
   await page.get_by_role('tab',name='Factures CPF absentes du CRM (335)').wait_for()
   dialog=page.get_by_role('dialog')
   normal=await dialog.bounding_box()
   assert normal and abs(normal['width']-width*.98)<2
   await page.get_by_role('button',name='Plein écran',exact=True).click()
   await page.wait_for_function("Math.abs(document.querySelector('[role=dialog]').getBoundingClientRect().width-innerWidth)<2")
   full=await dialog.bounding_box()
   assert full and abs(full['width']-width)<2
   await page.get_by_role('button',name='Restaurer la fenêtre',exact=True).click()
   await page.wait_for_function("Math.abs(document.querySelector('[role=dialog]').getBoundingClientRect().width-innerWidth*.98)<2")
   for tabname in ['Factures CRM absentes du CPF (1)','Factures CPF absentes du CRM (335)','Écarts et erreurs de facturation CRM / CPF (387)']:
    await page.get_by_role('tab',name=tabname,exact=True).click()
    panel=page.get_by_role('tabpanel')
    viewport=panel.get_by_role('region',name='Tableau de contrôle CPF',exact=True)
    top=panel.get_by_role('region',name='Défilement horizontal des colonnes',exact=True)
    await viewport.scroll_into_view_if_needed()
    await expect(top).to_be_visible()
    headers=panel.get_by_role('columnheader')
    for index in range(await headers.count()):
     header=headers.nth(index)
     await header.scroll_into_view_if_needed()
     rect=await header.bounding_box(); frame=await viewport.bounding_box()
     assert rect and frame and rect['x']>=frame['x']-1 and rect['x']+rect['width']<=frame['x']+frame['width']+1,(width,index,rect,frame)
    await top.evaluate('(e)=>e.scrollLeft=e.scrollWidth')
    await asyncio.sleep(.05)
    assert abs(await top.evaluate('(e)=>e.scrollLeft')-await viewport.evaluate('(e)=>e.scrollLeft'))<=1
    await viewport.evaluate('(e)=>e.scrollTop=e.scrollHeight')
    await asyncio.sleep(.05)
    headbox=await headers.last.bounding_box(); frame=await viewport.bounding_box()
    assert headbox and frame and abs(headbox['y']-frame['y'])<3,(headbox,frame)
    await expect(panel.get_by_role('button',name='Colonnes précédentes')).to_be_enabled()
    await panel.get_by_role('button',name='Colonnes précédentes').click()
    await asyncio.sleep(.05)
    assert abs(await top.evaluate('(e)=>e.scrollLeft')-await viewport.evaluate('(e)=>e.scrollLeft'))<=1
    await top.evaluate('(e)=>e.scrollLeft=e.scrollWidth')
    await asyncio.sleep(.05)
    await viewport.screenshot(path=str(OUT/f'last-column-{width}-{tabname[:3]}.png'))
    await viewport.evaluate('(e)=>{e.scrollLeft=0;e.scrollTop=0}')
   await page.get_by_role('tab',name='Factures CRM absentes du CPF (1)',exact=True).click()
   async with page.expect_download() as original_download:
    await page.get_by_role('button',name='Télécharger l’export original').click()
   original=await original_download.value; original_path=OUT/f'original-{width}.csv'
   await original.save_as(str(original_path))
   assert original_path.read_bytes()==SOURCE.read_bytes()
   await page.get_by_role('cell').filter(has_text='CRM-ABSENT').wait_for()
   assert await page.get_by_role('cell').filter(has_text='CRM-ABSENT').count()==1
   assert not await page.get_by_text('HORS-CPF',exact=True).count()
   assert not await page.get_by_text('DECEMBRE',exact=True).count()
   await page.get_by_role('tablist').screenshot(path=str(OUT/f'tabs-{width}.png'))
   await page.get_by_role('tab',name='Factures CPF absentes du CRM (335)').click()
   await page.get_by_role('cell').filter(has_text='000001').first.wait_for()
   await page.get_by_role('tabpanel').get_by_role('cell',name='Non identifié',exact=False).last.wait_for()
   assert await page.get_by_role('tabpanel').get_by_role('cell',name='Non identifié',exact=False).count()==335
   assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
   assert await page.get_by_role('dialog').evaluate('(e)=>e.scrollWidth <= e.clientWidth + 1')
   await page.get_by_role('dialog').screenshot(path=str(OUT/f'dialog-{width}.png'))
   async with page.expect_download() as d:
    await page.get_by_role('button',name='Exporter les écarts CSV').click()
   download=await d.value; dest=OUT/f'ecarts-{width}.csv'; await download.save_as(str(dest))
   content=dest.read_text(encoding='utf-8-sig')
   assert '"000001"' in content and '"MONTANT_REGLEMENT_CPF"' in content
   assert '"NUMERO_FACTURE_CRM"' in content and '"NUMERO_FACTURE_CPF"' in content and '"DESTINATAIRE"' in content
   await page.get_by_role('tab',name='Écarts et erreurs de facturation CRM / CPF',exact=False).click()
   await expect(page.get_by_role('tabpanel').get_by_role('cell',name='Alice TEST',exact=False)).to_be_visible()
   await page.get_by_text('Client facturé à vérifier — hors comparaison (1)',exact=True).click()
   await page.get_by_text('AMBIGU · 2026-02-01 · CDC',exact=False).wait_for()
   await page.get_by_role('tabpanel').get_by_text('Numéro dossier CPF CRM absent',exact=False).wait_for()
   assert await page.get_by_role('tabpanel').get_by_text('Non comparable',exact=True).count()==0
   assert await page.get_by_role('tabpanel').get_by_role('columnheader',name='Écart (facturé CRM − réglé CPF)',exact=True).count()==1
   assert await page.get_by_role('tabpanel').get_by_role('columnheader',name='Date facture CRM',exact=True).count()==1
   assert await page.get_by_role('tabpanel').get_by_role('columnheader',name='Facturé CPF',exact=True).count()==0
   assert await page.get_by_role('tabpanel').get_by_text('Facturé CRM − facturé CPF · 0 comparaisons',exact=True).count()==1
   assert await page.get_by_role('tabpanel').get_by_text('Réglé CRM − réglé CPF · 0 comparaisons',exact=True).count()==1
   await expect(page.get_by_role('tabpanel').get_by_role('columnheader',name='Destinataire',exact=True)).to_be_visible()
   await expect(page.get_by_role('tabpanel').get_by_role('columnheader',name='Numéro de facture CRM',exact=True)).to_be_visible()
   await expect(page.get_by_role('tabpanel').get_by_role('columnheader',name='Numéro de facture CPF',exact=True)).to_be_visible()
   await page.get_by_role('tabpanel').get_by_role('table').get_by_role('row').nth(1).screenshot(path=str(OUT/f'details-row-{width}.png'))
   await page.get_by_role('tablist').scroll_into_view_if_needed()
   await page.screenshot(path=str(OUT/f'details-viewport-{width}.png'))
   assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
   assert await page.get_by_role('dialog').evaluate('(e)=>e.scrollWidth <= e.clientWidth + 1')
   async with page.expect_download() as detailed_download:
    await page.get_by_role('button',name='Exporter le détail CSV').click()
   detailed=await detailed_download.value; detailed_path=OUT/f'detailed-{width}.csv'; await detailed.save_as(str(detailed_path))
   detailed_text=detailed_path.read_text(encoding='utf-8-sig')
   assert '"Alice"' in detailed_text and '"NON_COMPARABLE"' in detailed_text and '"80.00"' in detailed_text and 'HORS-CPF' not in detailed_text and 'AMBIGU' not in detailed_text
   await page.get_by_role('tab',name='Factures CPF absentes du CRM (335)').click()
   await page.get_by_text('Ambiguïtés et écarts séparés (1)',exact=True).click()
   await page.get_by_text('Dossier CPF CRM non renseigné : identité non vérifiable',exact=False).wait_for()
   await page.get_by_text('AVANCE — hors factures',exact=False).click()
   assert await page.get_by_text('AVANCE : hors comparaison des factures ; aucun paiement CRM créé',exact=True).count()==50
   # Réimport exact => archive unique et avertissement, aucune facture écrite.
   upload=page.get_by_label('Export CPF UTF-8, séparateur « ; » (4 Mo maximum)')
   await upload.set_input_files([]); await upload.set_input_files(str(SOURCE))
   await page.get_by_role('button',name='Importer et conserver').click()
   await page.get_by_text('Cet export est déjà conservé pour cette société et cette période.',exact=True).wait_for()
   assert len(archives)==1 and all(t=='cpf_exports' for t,_ in writes)
   await expect(page.get_by_role('button',name='Actualiser')).to_be_enabled()
   # Une seconde période chevauchante conserve l’original sans doubler les lignes.
   await page.get_by_label('Période export — début inclus').fill('2026-05-01')
   await upload.set_input_files([]); await upload.set_input_files(str(SOURCE))
   await page.get_by_role('button',name='Importer et conserver').click()
   await page.get_by_text('386 répétitions d’import écartées du calcul',exact=False).wait_for()
   assert len(archives)==2
   state['fail']=True
   await page.get_by_role('button',name='Actualiser').click()
   await page.get_by_role('alert').filter(has_text='Lecture incomplète').wait_for()
   assert await page.get_by_role('tab').count()==0
   state['fail']=False
   await page.get_by_role('button',name='Actualiser').click()
   await page.get_by_role('tab',name='Factures CRM absentes du CPF (1)').wait_for()
   await page.get_by_label('Année civile').fill('2025')
   await page.get_by_text('Aucun export conservé pour cette année et ce SIRET.').wait_for()
   assert await page.get_by_role('tab').count()==0
   await page.get_by_label('SIRET émetteur',exact=True).fill('11111111111111')
   await page.get_by_text('Exports conservables séparément',exact=False).wait_for()
   assert await page.get_by_role('tab').count()==0
   assert not errors,errors
   print(f'PASS {width}px : trois onglets, CDC sans financement et professionnel inclus, autre client CPF exclu, client CDC abrégé signalé, identité sans dossier CPF non inventée, import/archive et CSV, doublons/périodes/année/SIRET, aucune écriture financière ni débordement global/modal.')
   await context.close()
  await browser.close()

asyncio.run(main())