import asyncio
from playwright.async_api import async_playwright
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width in [390,1280]:
   context=await browser.new_context(viewport={'width':width,'height':844 if width==390 else 1800})
   writes=[]; errors=[]
   async def transport(route):
    r=route.request
    if r.url.startswith('http://localhost:8080'):
     await route.continue_()
    elif '/rest/v1/' in r.url:
     if r.method not in ['GET','HEAD']:writes.append(r.method+' '+r.url)
     await route.fulfill(json=[])
    else:await route.abort()
   await context.route('**/*',transport)
   page=await context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://localhost:8080/src/test/controle-cpf-browser/page.html?facture=fake',wait_until='domcontentloaded')
   button=page.get_by_role('button',name="Rapprocher l'export CPF (CSV)")
   await button.wait_for()
   await button.click()
   await page.get_by_role('heading',name='Rapprocher l’export CPF (CSV)').wait_for()
   await page.get_by_text('Aucun export conservé pour cette année et ce SIRET.').wait_for()
   await page.get_by_role('button',name='Close').click()
   await button.wait_for()
   assert not errors,errors
   assert not writes,writes
   print(f'PASS {width}px : entrée depuis Toutes les factures, ouverture/fermeture du nouveau contrôle, aucune écriture, aucune erreur navigateur.')
   await context.close()
  await browser.close()
asyncio.run(main())
