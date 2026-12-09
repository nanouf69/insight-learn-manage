import asyncio,json
from urllib.parse import urlparse,parse_qs
from pathlib import Path
from playwright.async_api import async_playwright
OUT=Path('/tmp/browser/grille-candidats')
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width in [1280,390]:
   context=await browser.new_context(viewport={'width':width,'height':1800 if width==1280 else 844})
   page=await context.new_page()
   drafts={'b':{'id':'draft-b','apprenant_id':'b','statut':'brouillon','criteres':{'clignotants':True},'observations':'Brouillon de Benoît','passage':'2','date_passage':'2026-12-09'}}
   writes=[]; errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   async def route(r):
    u=urlparse(r.request.url); q=parse_qs(u.query); table=u.path.split('/')[-1]
    if u.hostname in ['localhost','127.0.0.1']:
     await r.continue_(); return
    if '/rest/v1/' not in u.path:
     await r.fulfill(status=200,content_type='application/json',body='{}'); return
    data=[]; headers={}
    if table=='session_apprenants':
     data=[{'session_id':'session-9-dec','apprenants':{'id':i,'prenom':pr,'nom':nm,'type_apprenant':track}} for i,pr,nm,track in [('a','Alice','ALPHA','vtc'),('b','Benoît','BETA','vtc'),('t','Taxi','EXCLU','taxi')]]
    elif table=='formateurs': data=[]
    elif table=='grilles_notation_conduite':
     aid=q.get('apprenant_id',[''])[0].removeprefix('eq.')
     if r.request.method in ['POST','PATCH']:
      payload=r.request.post_data_json; aid=payload['apprenant_id']; writes.append(payload)
      drafts[aid]={**payload,'id':f'draft-{aid}'}; data={'id':f'draft-{aid}'} if r.request.method=='POST' else [{'id':f'draft-{aid}'}]
     elif q.get('id'):
      data=next((d for d in drafts.values() if d['id']==q['id'][0].removeprefix('eq.')),None)
     elif q.get('statut')==['eq.brouillon']: data=[drafts[aid]] if aid in drafts else []
     headers={'content-range':'0-0/0'}
    await r.fulfill(status=200,content_type='application/json',headers=headers,body=json.dumps(data))
   await page.route('**/*',route)
   await page.goto('http://localhost:8080/src/test/grille-notation-browser/harness.html')
   await page.get_by_role('button',name='Grille conduite').click()
   candidate=page.locator('#grille-candidat')
   await candidate.click()
   assert await page.get_by_role('option').all_text_contents()==['Alice ALPHA','Benoît BETA']
   await page.get_by_role('option',name='Benoît BETA').click()
   await page.wait_for_function("document.querySelector('#grille-obs')?.value === 'Brouillon de Benoît'")
   assert await page.locator('#crit-clignotants').is_checked()
   await page.screenshot(path=str(OUT/f'{width}-brouillon-b.png'))
   await candidate.click(); await page.get_by_role('option',name='Alice ALPHA').click()
   await page.wait_for_function("document.querySelector('#grille-obs')?.value === ''")
   assert not await page.locator('#crit-clignotants').is_checked()
   await page.locator('#grille-obs').fill('Saisie propre à Alice')
   await candidate.click(); await page.get_by_role('option',name='Benoît BETA').click()
   assert 'Alice ALPHA' in await candidate.inner_text()
   assert await page.locator('#grille-obs').input_value()=='Saisie propre à Alice'
   await page.get_by_role('button',name='Enregistrer la grille').click()
   await page.get_by_text('Grille enregistrée (non envoyée',exact=False).wait_for()
   assert writes[-1]['apprenant_id']=='a' and writes[-1]['session_id']=='session-9-dec'
   await candidate.click(); await page.get_by_role('option',name='Benoît BETA').click()
   await page.wait_for_function("document.querySelector('#grille-obs')?.value === 'Brouillon de Benoît'")
   await candidate.click(); await page.get_by_role('option',name='Alice ALPHA').click()
   await page.wait_for_function("document.querySelector('#grille-obs')?.value === 'Saisie propre à Alice'")
   await page.screenshot(path=str(OUT/f'{width}-retour-alice.png'))
   assert not errors,errors
   print(f'{width}px : choix VTC seulement, brouillons distincts, changement bloqué sans sauvegarde, sauvegarde/relecture et retour Alice OK ; réseau fictif, aucun envoi.')
   await context.close()
  await browser.close()
asyncio.run(main())
