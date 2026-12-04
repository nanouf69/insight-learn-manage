"""Read-only accounting journey with fictional transport; all external requests blocked."""
import asyncio
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect

OUT = Path('/tmp/browser/paiements-personnels')
OUT.mkdir(parents=True, exist_ok=True)
FACTURES = [
 {'id':'f','numero':'0001','client_nom':'Alice TEST','type_financement':'particulier','apprenant_id':'a','date_emission':'2026-01-10','montant_ttc':500,'statut':'payee','type_prestation':None},
 {'id':'cash','numero':'0002','client_nom':'Bob TEST','type_financement':'professionnel','apprenant_id':'b','date_emission':'2026-01-10','montant_ttc':100,'statut':'en_attente','type_prestation':None},
 {'id':'mixed','numero':'0003','client_nom':'Alice TEST','type_financement':'CPF + personnel','apprenant_id':'a','date_emission':'2026-01-10','montant_ttc':900,'statut':'payee','type_prestation':None},
 {'id':'cpf','numero':'CPF-EXCLU','client_nom':'Caisse des Dépôts et Consignations','type_financement':'professionnel','apprenant_id':'a','date_emission':'2026-01-10','montant_ttc':1200,'statut':'payee','type_prestation':None},
]
PERSONNES=[{'id':'a','nom':'TEST','prenom':'Alice','formation_choisie':'VTC'}, {'id':'b','nom':'TEST','prenom':'Bob','formation_choisie':'FC TAXI'}]
RECUS=[{'id':'r','facture_id':'f','date_operation':'2026-02-01','montant_ttc':100,'categorie':'recette_formation','statut':'justifie','url':'https://example.test/receipt','nom_fichier':'receipt.pdf'}, {'id':'rc','facture_id':'cash','date_operation':'2026-02-02','montant_ttc':100,'categorie':'recu_paiement','statut':'justifie','url':'https://example.test/cash','nom_fichier':'cash.pdf'}]
TX=[{'id':'t','date_operation':'2026-02-01','montant':100,'apprenant_id':'a','justificatif_id':'r','categorie':'recette_formation','statut':'justifie','reference':'bank1','banque':'TEST','libelle':'Virement'}, {'id':'t2','date_operation':'2027-01-01','montant':400,'apprenant_id':'a','justificatif_id':'r','categorie':'recette_formation','statut':'justifie','reference':'bank2','banque':'TEST','libelle':'Virement'}]
DATA={'factures':FACTURES,'apprenants':PERSONNES,'transactions_bancaires':TX,'justificatifs':RECUS,'facture_paiements':[{'id':'p','facture_id':'cash','montant':100,'date_paiement':'2026-02-02','moyen_paiement':'Espèces','notes':None}], 'apprenant_paiements':[{'id':'mirror','apprenant_id':'a','montant':100,'date_paiement':'2026-02-01','moyen_paiement':'Virement','formation':'VTC','transaction_bancaire_id':'t'}], 'factures_supprimees':[], 'formations':[{'id':'vtc','nom':'VTC'},{'id':'taxi','nom':'TAXI'},{'id':'fc','nom':'FC TAXI'},{'id':'ta','nom':'TA'},{'id':'va','nom':'VA'}]}

async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width in [320,390,768,1280]:
   context=await browser.new_context(viewport={'width':width,'height':844 if width<768 else 1800},accept_downloads=True)
   errors=[]; writes=[]; state={'fail':False}
   async def transport(route):
    req=route.request; url=urlparse(req.url)
    if url.hostname in ['localhost','127.0.0.1']: await route.continue_();return
    if req.method!='GET': writes.append(req.method); await route.abort();return
    name=url.path.rsplit('/',1)[-1]
    if name in DATA:
     if state['fail'] and name=='transactions_bancaires': await route.fulfill(status=500,json={'message':'read refused'});return
     await route.fulfill(json=DATA[name]);return
    await route.abort()
   await context.route('**/*',transport)
   page=await context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://localhost:8080/src/test/paiements-personnels-browser/harness.html',wait_until='domcontentloaded')
   await page.get_by_role('cell',name='0001',exact=False).wait_for()
   assert await page.get_by_role('row').count()==4
   assert not await page.get_by_text('CPF-EXCLU').count()
   row=page.get_by_role('row').filter(has=page.get_by_role('cell',name='0001',exact=False))
   await expect(row).to_contain_text('Payé');await expect(row).to_contain_text('500,00')
   await row.get_by_text('2 paiements / observations',exact=True).click()
   await expect(row).to_contain_text('2027-01-01')
   link=row.get_by_role('link',name='Ouvrir la transaction bancaire').first
   assert 'transaction=t' in await link.get_attribute('href')
   async with page.expect_download() as d: await page.get_by_role('button',name='Exporter CSV').click()
   download=await d.value;dest=OUT/f'payments-{width}.csv';await download.save_as(str(dest))
   content=dest.read_text(encoding='utf-8-sig');assert '"0001"' in content and '"OUI"' in content and 'CPF-EXCLU' not in content
   await page.get_by_label('Année d’encaissement',exact=True).click();await page.get_by_role('option',name='2027',exact=True).click()
   assert await page.get_by_role('row').count()==2
   await expect(page.get_by_role('row').nth(1)).to_contain_text('Payé')
   await page.get_by_label('Année d’encaissement',exact=True).click();await page.get_by_role('option',name='Toutes les années',exact=True).click()
   await page.get_by_label('Formation',exact=True).click();await page.get_by_role('option',name='FC TAXI',exact=True).click()
   assert await page.get_by_role('row').count()==2
   await expect(page.get_by_role('row').nth(1)).to_contain_text('Bob TEST')
   await expect(page.get_by_role('row').nth(1)).to_contain_text('Payé')
   await page.get_by_role('row').nth(1).get_by_text('1 paiements / observations').click()
   await expect(page.get_by_role('row').nth(1)).to_contain_text('Espèces')
   await page.get_by_label('Formation',exact=True).click();await page.get_by_role('option',name='Toutes les formations',exact=True).click()
   await page.get_by_label('Statut',exact=True).click();await page.get_by_role('option',name='À vérifier',exact=True).click()
   assert await page.get_by_role('row').count()==2
   await expect(page.get_by_role('row').nth(1)).to_contain_text('Non quantifié')
   await page.get_by_role('heading',name='Paiements personnels et autres financements').scroll_into_view_if_needed()
   await page.screenshot(path=str(OUT/f'view-{width}.png'))
   assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   await page.get_by_label('Du',exact=True).fill('2026-12-01');await page.get_by_label('Au',exact=True).fill('2026-01-01')
   await page.get_by_role('alert').filter(has_text='précède').wait_for();await expect(page.get_by_role('button',name='Exporter CSV')).to_be_disabled()
   await page.get_by_label('Du',exact=True).fill('');await page.get_by_label('Au',exact=True).fill('')
   state['fail']=True;await page.get_by_role('button',name='Actualiser').click();await page.get_by_role('alert').filter(has_text='Lecture incomplète').wait_for()
   assert await page.get_by_role('row').count()==0
   state['fail']=False;await page.get_by_role('button',name='Actualiser').click();await page.get_by_role('row').nth(1).wait_for()
   # Actual accounting page entry, not only isolated new tab.
   await page.goto('http://localhost:8080/src/test/controle-cpf-browser/page.html',wait_until='domcontentloaded')
   await page.get_by_role('tab',name='Paiements personnels et autres financements',exact=True).click()
   await page.get_by_role('heading',name='Paiements personnels et autres financements').wait_for()
   await page.get_by_role('cell',name='0001',exact=False).wait_for()
   await page.get_by_role('tab',name='Toutes les factures',exact=True).click()
   await page.get_by_role('button',name="Rapprocher l'export CPF (CSV)").wait_for()
   assert not writes and not errors,(writes,errors)
   print(f'PASS {width}px: factures personnelles/CPF séparées, soldes/preuves, fractionnement multi-années, cash, filtres/CSV, dates invalides, refus lecture, liens et zéro écriture réelle.')
   await context.close()
  await browser.close()
asyncio.run(main())