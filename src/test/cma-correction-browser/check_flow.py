import asyncio
from datetime import datetime, timezone
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright
A='00000000-0000-0000-0000-000000000011'
B='00000000-0000-0000-0000-000000000012'
L='00000000-0000-0000-0000-000000000031'
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width in [390,1280]:
   context=await browser.new_context(viewport={'width':width,'height':844 if width==390 else 1800})
   calls=[]; current=A; revision=0
   rows=[{'id':A,'prenom':'Leyla','nom':'TEST','email':'a@example.test','telephone':'','type_apprenant':'TAXI','created_at':'2026-01-01','formation_choisie':'TAXI','date_examen_pratique':None}, {'id':B,'prenom':'Leila','nom':'TEST','email':'b@example.test','telephone':'','type_apprenant':'TAXI','created_at':'2026-01-02','formation_choisie':'TAXI','date_examen_pratique':None}]
   async def transport(route):
    nonlocal current,revision
    url=route.request.url
    if urlparse(url).hostname in ['localhost','127.0.0.1']:
     await route.continue_(); return
    path=urlparse(url).path
    if path.endswith('/rpc/cma_corriger_rattachement'):
     data=route.request.post_data_json; calls.append(data)
     assert data['p_ligne']==L and data['p_ancien']==A and data['p_revision']==0 and data['p_apprenant']==B
     current=B; revision=1
     await route.fulfill(json='event-test'); return
    if route.request.method not in ['GET','OPTIONS']:
     await route.abort(); return
    data=[]
    if path.endswith('/apprenants'): data=rows
    elif path.endswith('/reservations_pratique'): data=[{'apprenant_id':B,'date_choisie':'2026-10-22','type_formation':'TAXI'}]
    elif path.endswith('/cma_planning_effectif'):
     row={'id':L,'apprenant_id':current,'revision':revision,'date_examen':'2026-12-21','heure':'10:15','filiere':'TAXI','prenom_pdf':'Leyla','nom_pdf':'TEST'}
     data=row if 'application/vnd.pgrst.object+json' in route.request.headers.get('accept','') else [row]
    await route.fulfill(json=data)
   await context.route('**/*',transport)
   page=await context.new_page()
   errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   await page.clock.set_fixed_time(datetime(2026,12,4,18,39,tzinfo=timezone.utc))
   await page.goto('http://localhost:8080/src/test/cma-correction-browser/harness.html',wait_until='domcontentloaded')
   trigger=page.get_by_role('button',name='Rapprocher / vérifier la fiche · 21/12/2026 10:15',exact=True)
   await trigger.wait_for(timeout=15000)
   await trigger.click()
   dialog=page.get_by_role('dialog')
   await page.get_by_role('radio').nth(1).wait_for()
   assert await page.get_by_role('radio').nth(0).is_disabled()
   await page.get_by_role('radio').nth(1).check()
   await page.get_by_role('button',name='Vérifier ce rapprochement',exact=True).click()
   assert len(calls)==0
   await dialog.screenshot(path=f'/tmp/browser/cma-correction/confirmation-{width}.png')
   assert await dialog.evaluate('(e)=>e.scrollWidth<=e.clientWidth'), 'dialog overflow'
   await page.get_by_role('button',name='Confirmer le changement de fiche',exact=True).click()
   await page.get_by_text('Rapprochement confirmé (dossiers, dates et horaires inchangés)',exact=True).wait_for()
   await page.get_by_text('Contrôle entraînement / examen pratique',exact=False).wait_for(state='hidden')
   assert len(calls)==1 and revision==1
   # Calendrier relu : bouton disponible même après correction, ancien original inchangé.
   await page.get_by_role('button',name='Rapprocher / vérifier la fiche',exact=True).click()
   await page.get_by_role('radio').nth(1).wait_for()
   assert await page.get_by_role('radio').nth(1).is_disabled()
   await page.get_by_role('dialog').screenshot(path=f'/tmp/browser/cma-correction/after-{width}.png')
   assert not errors,errors
   print(f'PASS {width}px : alerte → choix → confirmation → lecture → disparition alerte → calendrier corrigé ; aucune requête réelle.')
   await context.close()
  await browser.close()
asyncio.run(main())
