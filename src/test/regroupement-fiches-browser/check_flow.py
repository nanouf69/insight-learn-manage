"""Parcours navigateur du regroupement de fiches sur banc fictif : aucun appel réseau externe."""
import asyncio, re
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect

URL = 'http://localhost:8080/src/test/regroupement-fiches-browser/harness.html'
OUT = '/tmp/browser/regroupement'
res = []
def ok(nom): res.append(nom); print('PASS', nom)

async def ouvrir(page, q):
    await page.goto(f'{URL}?{q}', wait_until='domcontentloaded')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        ctx = await b.new_context(viewport={'width': 1280, 'height': 1800})
        externes = []
        async def garde(route):
            h = urlparse(route.request.url).hostname
            if h in ('localhost', '127.0.0.1'): await route.continue_()
            else:
                if 'fonts.g' not in (h or ''): externes.append(route.request.url)
                await route.abort()
        await ctx.route('**/*', garde)
        page = await ctx.new_page(); erreurs = []
        page.on('pageerror', lambda e: erreurs.append(str(e)))
        page.on('dialog', lambda d: asyncio.ensure_future(d.accept('erreur de personne') if d.type == 'prompt' else d.accept()))
        dlg = page.get_by_role('dialog')
        bouton = page.get_by_role('button', name='Fusionner ces fiches')

        # 1. fiche avec compte + fiche sans compte (elle-même à deux formations) : suggestion, comparaison, récapitulatif
        await ouvrir(page, 'reset=1&dossier=a1')
        await expect(page.get_by_role('button', name="Configurer l'accès")).to_be_visible()
        await page.get_by_role('button', name='Regrouper les fiches').click()
        cand = dlg.get_by_test_id('candidats').get_by_role('listitem')
        await expect(cand).to_have_count(2)
        await expect(cand.first).to_contain_text('mounir MOUNIR')   # identité historique différente de la fiche principale
        await expect(cand.first).to_contain_text('Même e-mail'); await expect(cand.first).to_contain_text('Même téléphone')
        await expect(dlg.get_by_text('MARTIN')).to_have_count(0)
        await cand.first.get_by_role('button', name='Comparer').click()
        await expect(dlg.get_by_test_id('fiche-principal')).to_contain_text('compte actif')
        await expect(dlg.get_by_test_id('fiche-rattache')).to_contain_text('aucun compte de connexion')
        await expect(dlg.get_by_test_id('fiche-rattache').get_by_role('listitem')).to_have_count(2)
        await expect(dlg.get_by_test_id('fiche-rattache')).to_contain_text('4 signature(s)')
        await expect(dlg.get_by_test_id('recapitulatif')).to_contain_text('3 dossier(s)')
        await expect(dlg.get_by_test_id('recapitulatif')).to_contain_text('celui de la fiche principale')
        await expect(bouton).to_be_disabled()
        await page.screenshot(path=f'{OUT}/comparaison.png')
        ok('suggestions normalisées, comparaison côte à côte, récapitulatif, validation bloquée sans confirmation')

        # 2. confirmation + double clic : une seule opération effective
        await dlg.get_by_label("J'ai vérifié qu'il s'agit bien de la même personne.").check()
        await expect(bouton).to_be_disabled()
        await dlg.get_by_label(re.compile('Les noms ne sont pas écrits de la même façon')).check()
        await expect(bouton).to_be_disabled()   # orthographe non choisie
        await dlg.get_by_role('group', name='Orthographe à garder').get_by_role('radio').first.check()
        await expect(bouton).to_be_enabled()
        await bouton.dblclick()
        await expect(dlg.get_by_role('status')).to_contain_text('Les fiches sont regroupées')
        appels = await page.evaluate("window.testCalls.filter(c => c.name === 'rattacher_fiches_existantes')")
        assert len(appels) == 1 and appels[0]['etat'] == 'regroupe' and appels[0]['args']['p_compte_attendu'] == 'u-a', appels
        e = await page.evaluate('window.getEtat()')
        assert len(e['dossiers']) == 13 and sum(1 for d in e['dossiers'] if d['dossier_principal_id'] == 'a1') == 2
        assert [d['auth_user_id'] for d in e['dossiers'] if d['id'] in ('a1', 'a2', 'a3')] == ['u-a', None, None]
        await dlg.get_by_role('button', name='Fermer').first.click()
        fiche = page.get_by_test_id('dossiers-personne')
        await expect(fiche).to_contain_text('Formations de cette personne (3)')
        await expect(fiche.get_by_test_id('regroupement-actif')).to_contain_text('2 dossiers rattachés')
        await expect(fiche.get_by_test_id('regroupement-actif')).to_contain_text('Ancien nom de la fiche rattachée, conservé à l\'historique : mounir MOUNIR')
        await expect(fiche.get_by_test_id('identite-principale')).to_contain_text('Fiche principale : Monsieur Mounir ADDAD')
        assert {d['prenom'] + ' ' + d['nom'] for d in e['dossiers'] if d['id'] in ('a1', 'a2', 'a3')} == {'Mounir ADDAD'}
        ok('regroupement confirmé : double clic = une seule opération, 3 dossiers, un compte, aucune fiche supprimée')

        # 3. dossier rattaché : plus de « Créer un compte », activation du compte unique
        await ouvrir(page, 'dossier=a2')
        await expect(page.get_by_test_id('fiche-titre')).to_contain_text('Mounir ADDAD')
        await expect(page.get_by_test_id('identite-principale')).to_contain_text('Dossier rattaché à la fiche principale : Monsieur Mounir ADDAD')
        await expect(page.get_by_text(re.compile('MOUNIR')).filter(has_not_text='Ancien nom')).to_have_count(0)
        await expect(page.get_by_role('button', name='Activer le compte ici').first).to_be_visible()
        await expect(page.get_by_role('button', name='Créer un compte')).to_have_count(0)
        await page.get_by_role('button', name='Activer le compte ici').first.click()
        await expect(page.get_by_role('button', name="Configurer l'accès")).to_be_visible()
        e = await page.evaluate('window.getEtat()')
        assert [d['id'] for d in e['dossiers'] if d['auth_user_id'] == 'u-a'] == ['a2']
        assert not await page.evaluate('window.creationCompteDemandee === true')
        ok('dossier rattaché : « Créer un compte » masqué, compte unique activé ici sans création')

        # 4. élève après regroupement : trois formations, bascule, rechargement = même formation
        await ouvrir(page, 'vue=eleve&uid=u-a')
        await expect(page.get_by_test_id('formation-ouverte')).to_have_text('continue-vtc')
        await expect(page.get_by_test_id('nom-eleve')).to_have_text('Mounir ADDAD')   # dossier actif = ancien dossier, identité = fiche principale
        await expect(page.get_by_test_id('mes-formations').get_by_role('listitem')).to_have_count(3)
        await page.get_by_test_id('mes-formations').get_by_role('listitem').filter(has_text='Formation VTC (E-learning)').get_by_role('button', name='Ouvrir cette formation').click()
        await page.get_by_role('alertdialog').get_by_role('button', name=re.compile('Ouvrir')).click()
        await expect(page.get_by_test_id('formation-ouverte')).to_have_text('vtc-elearning')
        await expect(page.get_by_test_id('nom-eleve')).to_have_text('Mounir ADDAD')
        await ouvrir(page, 'vue=eleve&uid=u-a')
        await expect(page.get_by_test_id('formation-ouverte')).to_have_text('vtc-elearning')
        await ouvrir(page, 'vue=eleve&uid=u-c1')
        await expect(page.get_by_test_id('formation-ouverte')).to_have_text('taxi')
        await expect(page.get_by_test_id('mes-formations')).to_have_count(0)
        ok('élève : 3 formations après regroupement, bascule conservée après rechargement, autre élève inchangé')

        # 5. séparation avec motif : état d'avant rétabli
        await ouvrir(page, 'dossier=a1')
        await page.get_by_role('button', name='Séparer ces fiches').click()
        await expect(page.get_by_test_id('dossiers-personne')).to_have_count(0)
        e = await page.evaluate('window.getEtat()')
        assert {d['id']: d['dossier_principal_id'] for d in e['dossiers'] if d['id'] in ('a1', 'a2', 'a3')} == {'a1': None, 'a2': None, 'a3': 'a2'}
        assert e['rattachements'][0]['actif'] is False and e['rattachements'][0]['motif'] == 'erreur de personne'
        assert {d['id']: d['prenom'] + ' ' + d['nom'] for d in e['dossiers'] if d['id'] in ('a1', 'a2', 'a3')} == {'a1': 'Mounir ADDAD', 'a2': 'mounir MOUNIR', 'a3': 'mounir MOUNIR'}
        ok('séparation tracée avec motif : fiches revenues à leur état d\'avant')

        # 6. homonyme : suggéré mais bloqué
        await ouvrir(page, 'dossier=h1')
        await page.get_by_role('button', name='Regrouper les fiches').click()
        await dlg.get_by_test_id('candidats').get_by_role('listitem').first.get_by_role('button', name='Comparer').click()
        await expect(dlg.get_by_role('alert')).to_contain_text('Un simple homonyme ne peut pas être regroupé')
        await expect(dlg.get_by_test_id('recapitulatif')).to_have_count(0)
        await expect(bouton).to_be_disabled()
        ok('homonyme (e-mail et téléphone différents) : regroupement bloqué')

        # 7. depuis l'alerte : comparaison directe, deux comptes et deux adresses, compte à garder choisi
        await ouvrir(page, 'dossier=g1&autre=g2')
        await page.get_by_role('button', name='Regrouper les fiches').click()
        await expect(dlg.get_by_test_id('fiche-rattache')).to_contain_text('haythem@example.test')
        for l in ("J'ai vérifié qu'il s'agit bien", 'Les deux fiches ont des adresses', 'Les deux fiches ont chacune un compte'):
            await dlg.get_by_label(re.compile(l)).check()
        await expect(bouton).to_be_disabled()   # aucun compte choisi
        await dlg.get_by_label(re.compile('Compte de la fiche rattachée')).check()
        await expect(bouton).to_be_disabled()   # orthographe non choisie
        await dlg.get_by_role('group', name='Orthographe à garder').get_by_role('radio').last.check()
        await expect(bouton).to_be_enabled()
        await page.screenshot(path=f'{OUT}/deux-comptes.png')
        await bouton.click()
        await expect(dlg.get_by_role('status')).to_contain_text('Les fiches sont regroupées')
        e = await page.evaluate('window.getEtat()')
        assert {d['id']: (d['auth_user_id'], d['email'], d['dossier_principal_id']) for d in e['dossiers'] if d['id'] in ('g1', 'g2')} == {'g1': (None, 'haythem@example.test', None), 'g2': ('u-g2', 'haythem@example.test', 'g1')}
        assert len({(d['prenom'], d['nom']) for d in e['dossiers'] if d['id'] in ('g1', 'g2')}) == 1 and next(d for d in e['dossiers'] if d['id'] == 'g1')['prenom'] == 'Hayhem', e['dossiers']
        ok('deux comptes : choix du compte obligatoire, fusion confirmée, deux dossiers conservés')

        # 8. deux fiches sans compte + choix de la fiche principale + recherche libre
        await ouvrir(page, 'dossier=b1')
        await page.get_by_role('button', name='Regrouper les fiches').click()
        await dlg.get_by_label("Rechercher l'autre fiche").fill('06 22 33 elodie')
        await expect(dlg.get_by_test_id('candidats').get_by_role('listitem')).to_have_count(1)
        await dlg.get_by_role('button', name='Comparer').click()
        await dlg.get_by_label(re.compile("L'autre fiche")).check()
        await expect(dlg.get_by_test_id('fiche-principal')).to_contain_text('elodie Sanscompte')
        await expect(dlg.get_by_test_id('recapitulatif')).to_contain_text("Aucun compte de connexion n'existe")
        await dlg.get_by_label("J'ai vérifié qu'il s'agit bien de la même personne.").check()
        await dlg.get_by_role('group', name='Orthographe à garder').get_by_role('radio').first.check()
        await bouton.click()
        await expect(dlg.get_by_role('status')).to_contain_text('Les fiches sont regroupées')
        e = await page.evaluate('window.getEtat()')
        assert {d['id']: d['dossier_principal_id'] for d in e['dossiers'] if d['id'] in ('b1', 'b2')} == {'b1': 'b2', 'b2': None}
        assert all(d['auth_user_id'] is None for d in e['dossiers'] if d['id'] in ('b1', 'b2'))
        ok('deux fiches sans compte : fiche principale choisie, aucun compte créé')

        # 9. doublon exact d'inscription : choix explicite demandé
        await ouvrir(page, 'dossier=d1')
        await page.get_by_role('button', name='Regrouper les fiches').click()
        await dlg.get_by_role('button', name='Comparer').click()
        await dlg.get_by_label("J'ai vérifié qu'il s'agit bien de la même personne.").check()
        await expect(bouton).to_be_disabled()
        await dlg.get_by_label(re.compile('Les deux fiches contiennent la même formation')).check()
        await dlg.get_by_role('group', name='Orthographe à garder').get_by_role('radio').first.check()
        await bouton.click()
        await expect(dlg.get_by_role('status')).to_contain_text('Les fiches sont regroupées')
        e = await page.evaluate('window.getEtat()')
        assert len([d for d in e['dossiers'] if d['id'] in ('d1', 'd2')]) == 2
        ok('doublon exact : signalé, confirmation obligatoire, deux dossiers conservés')

        # 10. non-administrateur refusé
        await ouvrir(page, 'reset=1&dossier=a1&role=eleve')
        await page.get_by_role('button', name='Regrouper les fiches').click()
        await expect(dlg.get_by_role('alert')).to_contain_text('réservée aux administrateurs')
        ok('non-administrateur : refus affiché')

        assert not erreurs, erreurs
        assert not externes, externes
        print(f'{len(res)} parcours PASS ; 0 erreur de page ; 0 appel externe')
        await b.close()
asyncio.run(main())
