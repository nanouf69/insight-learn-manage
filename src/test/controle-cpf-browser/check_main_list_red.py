import asyncio
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect

OUT = Path('/tmp/browser/cpf-rouge')
OUT.mkdir(parents=True, exist_ok=True)
HEADER = 'NUMERO_DOSSIER;NUMERO_FACTURE;TYPE FACTURE;DATE_EMISSION_FACTURE;MONTANT_REGLEMENT;STATUT_REGLEMENT;DATE_REGLEMENT;DOSSIER EN CONTROLE O/N'
CSV = HEADER + '\n421444026643;20261120014;FACTURE;20/11/2026;100,00;Versé;21/11/2026;N'
ARCHIVE = {'id': 'a1', 'societe': 'TEST', 'siret': '82346156100016', 'periode_debut': '2026-01-01', 'periode_fin': '2026-11-30', 'nom_fichier': 'fictif.csv', 'csv_original': CSV, 'created_at': '2026-12-07T19:00:00Z'}

def facture(i, numero, client='Caisse des Dépôts et Consignations', date='2026-11-20'):
    return {'id': i, 'numero': numero, 'client_nom': client, 'type_financement': 'professionnel', 'montant_ht': 100, 'montant_tva': 0, 'montant_ttc': 100, 'statut': 'en_attente', 'date_emission': date, 'date_echeance': None, 'date_paiement': None, 'client_opco': None, 'apprenant_id': None}

FACTURES = [
    facture('f-presente', '20261120014'),
    facture('f-absente', '20261120015'),
    facture('f-autre', 'AUTRE', 'Client personnel'),
    facture('f-hors-periode', 'DEC', date='2026-12-01'),
]

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for width in [390, 1280]:
            context = await browser.new_context(viewport={'width': width, 'height': 844 if width == 390 else 1800})
            writes, errors = [], []
            async def transport(route):
                request = route.request
                url = urlparse(request.url)
                if url.hostname in ['localhost', '127.0.0.1']:
                    await route.continue_()
                    return
                if request.method not in ['GET', 'HEAD']:
                    writes.append(request.method + ' ' + url.path)
                    await route.abort()
                    return
                if url.path.endswith('/rest/v1/factures'):
                    await route.fulfill(json=FACTURES)
                elif url.path.endswith('/rest/v1/cpf_exports'):
                    await route.fulfill(json=[ARCHIVE])
                elif '/rest/v1/' in url.path:
                    await route.fulfill(json=[])
                else:
                    await route.abort()
            await context.route('**/*', transport)
            page = await context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            await page.goto('http://localhost:8080/src/test/controle-cpf-browser/page.html?facture=f-absente', wait_until='domcontentloaded')
            absent = page.locator('tr[data-facture-id="f-absente"]')
            await expect(absent.get_by_text('Absente de l’export CPF', exact=True)).to_be_visible()
            await expect(absent).to_have_class(__import__('re').compile('bg-destructive/10'))
            await expect(page.locator('tr[data-facture-id="f-presente"]').get_by_text('Absente de l’export CPF', exact=True)).to_have_count(0)
            await expect(page.locator('tr[data-facture-id="f-autre"]').get_by_text('Absente de l’export CPF', exact=True)).to_have_count(0)
            await expect(page.locator('tr[data-facture-id="f-hors-periode"]').get_by_text('Absente de l’export CPF', exact=True)).to_have_count(0)
            await expect(page.get_by_text('Absente de l’export CPF', exact=True)).to_have_count(1)
            await absent.screenshot(path=str(OUT / f'ligne-rouge-{width}.png'))
            assert not errors, errors
            assert not writes, writes
            print(f'PASS {width}px : une seule facture Caisse des Dépôts absente est rouge ; présente, autre client et hors période non colorés ; aucune écriture.')
            await context.close()
        await browser.close()

asyncio.run(main())
