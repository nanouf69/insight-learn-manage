# Parcours sur données fictives uniquement : toute requête hors localhost est coupée.
import asyncio, sys
from pathlib import Path
from playwright.async_api import async_playwright, expect
OUT = Path('/tmp/browser/creneaux-manquants'); OUT.mkdir(parents=True, exist_ok=True)
BASE = 'http://localhost:8080/src/test/creneaux-manquants-browser/harness.html'
expect.set_options(timeout=20_000)

async def signer(page):
    feuille = page.get_by_role('dialog').filter(has_text="Rattrapage d'émargement")
    await expect(feuille).to_be_visible()
    await expect(feuille.get_by_test_id('mention-heure-reelle')).to_contain_text("heure réelle de votre dépôt")
    canvas = feuille.locator('canvas').first
    await canvas.scroll_into_view_if_needed()
    box = await canvas.bounding_box()
    x0, y0, w, h = box['x'], box['y'], box['width'], box['height']
    await page.mouse.move(x0 + w * .15, y0 + h * .5); await page.mouse.down()
    for i in range(1, 30):
        await page.mouse.move(x0 + w * (.15 + .024 * i), y0 + h * (.5 + (.3 if i % 2 else -.3)), steps=3)
    await page.mouse.up()
    return feuille

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for nom, vp in [('pc', {'width': 1280, 'height': 1800}), ('mobile', {'width': 390, 'height': 844})]:
            context = await browser.new_context(viewport=vp, has_touch=False)
            await context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(('http://localhost:8080', 'data:', 'blob:', 'about:')) else r.abort())
            page = await context.new_page()
            page.on('pageerror', lambda e: print('PAGEERROR:', e))
            try:
                await page.goto(BASE + '?lie', wait_until='domcontentloaded')
                bouton = page.get_by_test_id('bouton-creneaux-manquants')
                await expect(bouton).to_have_text('Signer les créneaux manquants (3)')
                await bouton.click()
                liste = page.get_by_test_id('liste-creneaux-manquants')
                await expect(liste.get_by_role('status')).to_have_text('3 créneaux à signer')
                await expect(liste.get_by_role('button', name='Signer ce créneau', exact=True)).to_have_count(3)
                await expect(liste.locator('[data-etat="pas_encore_ouvert"]')).to_have_count(1)
                await expect(liste.get_by_text('Dossier lié par le centre', exact=True)).to_be_visible()
                assert await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                await liste.screenshot(path=str(OUT / f'{nom}-1-liste.png'))
                print(nom, 'check 1 ok: liste exacte, 3 signables, créneau du jour fermé non signable, déjà signé non proposé')

                # fermer / ignorer puis rouvrir : l'accès persiste
                await page.keyboard.press('Escape')
                await expect(liste).to_be_hidden()
                await bouton.click()
                await expect(liste).to_be_visible()
                print(nom, 'check 2 ok: bouton toujours disponible après fermeture')

                # ouvrir une feuille puis l'abandonner : retour à la liste, rien d'écrit
                await liste.get_by_test_id('creneau-2026-11-02-apres_midi').get_by_role('button', name='Signer ce créneau', exact=True).click()
                feuille = page.get_by_role('dialog').filter(has_text="Rattrapage d'émargement")
                await expect(feuille).to_be_visible()
                await page.keyboard.press('Escape')
                await expect(liste).to_be_visible()
                assert await page.evaluate('window.fixture.ecritures.length') == 0
                print(nom, 'check 3 ok: abandon = retour à la liste, aucune écriture')

                # sans case de présence : refus côté écran
                await liste.get_by_test_id('creneau-2026-11-02-apres_midi').get_by_role('button', name='Signer ce créneau', exact=True).click()
                feuille = await signer(page)
                await feuille.screenshot(path=str(OUT / f'{nom}-2-feuille.png'))
                valider = feuille.get_by_role('button', name='Valider ma signature', exact=True)
                await expect(valider).to_be_disabled()
                assert await page.evaluate('window.fixture.ecritures.length') == 0
                await feuille.get_by_role('checkbox').check()
                await expect(valider).to_be_enabled()
                await valider.click()
                await expect(liste).to_be_visible()
                await expect(liste.get_by_role('status')).to_have_text('2 créneaux à signer')
                await expect(liste.get_by_test_id('creneau-2026-11-02-apres_midi')).to_have_attribute('data-etat', 'signe')
                e = await page.evaluate('window.fixture.ecritures')
                assert len(e) == 1 and e[0]['apprenant_id'] == 'eleve-fictif' and e[0]['date_emargement'] == '2026-11-02' and e[0]['demi_journee'] == 'apres_midi', e
                assert e[0]['confirme_presence_lieu'] is True and e[0]['confirme_identite'] is True and 'signed_at' not in e[0] and e[0]['absent'] is False, e[0].keys()
                print(nom, 'check 4 ok: présence obligatoire, une seule écriture, aucune heure envoyée, liste relue (2 restants)')

                # dossier lié : signé sous son propre identifiant
                await liste.get_by_test_id('creneau-2026-10-20-matin').get_by_role('button', name='Signer ce créneau', exact=True).click()
                feuille = await signer(page)
                await feuille.get_by_role('checkbox').check()
                await feuille.get_by_role('button', name='Valider ma signature', exact=True).click()
                await expect(liste.get_by_role('status')).to_have_text('1 créneau à signer')
                e = await page.evaluate('window.fixture.ecritures')
                assert len(e) == 2 and e[1]['apprenant_id'] == 'dossier-lie-fictif', e
                await page.keyboard.press('Escape')
                await expect(bouton).to_have_text('Signer les créneaux manquants (1)')
                await liste.screenshot(path=str(OUT / f'{nom}-3-apres.png')) if await liste.is_visible() else None
                print(nom, 'check 5 ok: dossier lié signé sous son identifiant, compteur du bouton relu')

                # lecture en échec : erreur réelle + réessai, jamais « tout signé »
                await page.goto(BASE + '?erreur', wait_until='domcontentloaded')
                await expect(page.get_by_test_id('bandeau-erreur')).to_contain_text('Accès aux feuilles refusé')
                await page.get_by_test_id('bouton-creneaux-manquants').click()
                liste = page.get_by_test_id('liste-creneaux-manquants')
                await expect(liste.get_by_test_id('creneaux-erreur')).to_contain_text('Accès aux feuilles refusé (lecture fictive en échec)')
                await expect(liste.get_by_text('Aucun créneau ouvert ne reste à signer.')).to_have_count(0)
                await liste.screenshot(path=str(OUT / f'{nom}-4-erreur.png'))
                await page.evaluate('window.fixture.retablir()')
                await liste.get_by_role('button', name='Réessayer', exact=True).click()
                await expect(liste.get_by_role('status')).to_have_text('2 créneaux à signer')
                print(nom, 'check 6 ok: erreur réelle affichée, réessai relit le serveur')
            except Exception:
                print('FAILED', nom, page.url)
                print(await page.locator('body').aria_snapshot())
                await page.screenshot(path=str(OUT / 'failure.png'))
                raise
            await context.close()
        await browser.close()
asyncio.run(main())
