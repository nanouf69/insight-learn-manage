import asyncio, json, re
from playwright.async_api import async_playwright, expect

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for largeur in (1280, 900):
            ctx = await browser.new_context(viewport={'width': largeur, 'height': 1800})
            page = await ctx.new_page()
            erreurs, appels = [], []
            page.on('pageerror', lambda e: erreurs.append(str(e)))
            async def transport(route):
                u = route.request.url
                if u.startswith('http://localhost:8080'): return await route.continue_()
                m = re.search(r'/rest/v1/rpc/(\w+)', u)
                if m and m.group(1) == 'compta_classer_categorie':
                    appels.append(json.loads(route.request.post_data)); return await route.fulfill(json='99999999-9999-4999-8999-999999999999')
                if m and m.group(1) == 'compta_classement_annuler':
                    appels.append({'annule': json.loads(route.request.post_data)}); return await route.fulfill(json=True)
                return await route.fulfill(status=500, json={'message': 'appel inattendu'})
            await page.route('**/*', transport)
            try:
                await page.goto('http://localhost:8080/src/test/rattachement-direct-browser/page.html')
                panneau = page.get_by_test_id('panneau-ecritures')
                await expect(panneau).to_be_visible()
                await expect(panneau.get_by_role('columnheader', name='Actions')).to_be_visible()
                await expect(panneau.get_by_test_id('panneau-ligne')).to_have_count(13)
                # La colonne Actions reste dans la zone visible même si le tableau défile horizontalement.
                zone = await panneau.locator('div.overflow-auto').first.bounding_box()
                cellule = panneau.get_by_test_id('panneau-actions').first
                boite = await cellule.bounding_box()
                assert boite['x'] + boite['width'] <= zone['x'] + zone['width'] + 20 and boite['x'] >= zone['x'], (boite, zone)
                defile = await panneau.locator('table').evaluate("t => t.parentElement.scrollWidth - t.parentElement.clientWidth")
                premiere = await panneau.get_by_test_id('panneau-ligne').first.locator('td').first.bounding_box()
                print(f'  defilement horizontal du tableau: {defile} px ; premiere colonne x={int(premiere["x"])}')
                print(f'check {largeur} ok: colonne Actions visible et fixe a droite ({int(boite["width"])} px)')
                await panneau.screenshot(path=f'/tmp/browser/rattachement/ouverture-{largeur}.png')
                ligne = panneau.get_by_test_id('panneau-ligne').filter(has_text='LOGICIEL').first
                await expect(ligne.get_by_test_id('rattachement-compte')).to_have_text('651 — Redevances pour licences et logiciels')
                await expect(ligne.get_by_test_id('rattachement-date')).to_contain_text('(date du paiement)')
                assert appels == []
                await ligne.get_by_test_id('valider-rattachement').click()
                await expect(ligne.get_by_test_id('rattachement-fait')).to_contain_text('Classé en 651')
                assert len(appels) == 1 and appels[0]['p_lignes'] == [{'compte': '651', 'montant': '25.00'}] and appels[0]['p_date_rattachement'] is None and appels[0]['p_justificatif_id'] is None, appels
                await expect(page.get_by_test_id('recalculs')).to_have_text('Recalculs : 1')
                print(f'check {largeur} ok: validation en un clic, un seul appel, chiffres recalcules')
                # Ambiguïté : pas de validation sans choix.
                amb = panneau.get_by_test_id('panneau-ligne').filter(has_text='DUPONTEL')
                await expect(amb.get_by_test_id('valider-rattachement')).to_be_disabled()
                await amb.get_by_test_id('panneau-actions').screenshot(path=f'/tmp/browser/rattachement/ambigu-{largeur}.png')
                # Lot : sélection, récapitulatif, confirmation.
                await panneau.get_by_role('button', name=re.compile('Sélectionner les 10 proposition')).click()
                await panneau.get_by_test_id('valider-selection').click()
                recap = page.get_by_test_id('recap-rattachement')
                await expect(recap.get_by_test_id('recap-ligne')).to_have_count(10)
                await recap.screenshot(path=f'/tmp/browser/rattachement/recap-{largeur}.png')
                assert len(appels) == 1
                await recap.get_by_test_id('confirmer-selection').click()
                await expect(panneau.get_by_test_id('rattachement-fait')).to_have_count(11)
                assert len(appels) == 11 and len({a['p_operation_id'] for a in appels}) == 11 and len({a['p_transaction_id'] for a in appels}) == 11, len(appels)
                print(f'check {largeur} ok: lot de 10 apres recapitulatif, 10 appels distincts')
                await panneau.screenshot(path=f'/tmp/browser/rattachement/apres-{largeur}.png')
                assert erreurs == [], erreurs
            except Exception:
                print('URL', page.url); print(await page.locator('body').aria_snapshot()); await page.screenshot(path='/tmp/browser/rattachement/failure.png'); raise
            await ctx.close()
        await browser.close()
asyncio.run(main())
