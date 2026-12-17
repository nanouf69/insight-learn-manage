import asyncio, json, re
from playwright.async_api import async_playwright, expect

CAP = '11111111-1111-1111-1111-111111111111'
TX = '22222222-2222-2222-2222-222222222222'

async def scenario(browser, width):
    ctx = await browser.new_context(viewport={'width': width, 'height': 844 if width == 390 else 1800}, is_mobile=width == 390, has_touch=width == 390)
    etat = {'captures': [], 'associee': False, 'appels': [], 'creer': 0, 'ocr': 0}
    erreurs = []

    def ligne():
        return {'id': CAP, 'created_at': '2026-12-17T10:00:00Z', 'nom_fichier': 'ticket.jpg', 'mime': 'image/jpeg', 'storage_path': 'captures/abc.jpg',
                'analyse_statut': 'reussie', 'analyse_erreur': None, 'analyse_debut': None, 'analyse_tentatives': 1, 'lisibilite': 'bonne',
                'fournisseur': 'STATION FICTIVE DUPONT', 'date_piece': '2026-12-03', 'montant_ttc': 63.6, 'montant_ht': 53, 'devise': 'EUR', 'sens': 'depense',
                'tva_lignes': [{'taux': 20, 'base_ht': 53, 'montant_tva': 10.6}], 'tva_a_verifier': False, 'categorie_suggeree': 'carburant', 'categorie': None, 'banque': None,
                'derniere_association': {'transaction_id': TX, 'mode': 'manuelle', 'categorie_appliquee': 'carburant'} if etat['associee'] else None,
                'transaction': {'id': TX, 'date_operation': '2026-12-04', 'libelle': 'CB STATION FICTIVE 0312', 'montant': -63.6, 'banque': 'BNP Paribas', 'statut': 'justifie', 'categorie': 'carburant'} if etat['associee'] else None,
                'nb_candidats': 0 if (etat['associee'] or etat.get('attente')) else 2}

    async def transport(route):
        r = route.request; u = r.url
        if u.startswith('http://localhost:8080'):
            return await route.continue_()
        m = re.search(r'/rest/v1/rpc/(\w+)', u)
        if m:
            nom = m.group(1); etat['appels'].append(nom)
            if nom == 'capture_justificatifs_relancer': return await route.fulfill(json={'examines': 0, 'associes': 0})
            if nom == 'capture_justificatifs_liste': return await route.fulfill(json=[ligne()] if etat['captures'] else [])
            if nom == 'capture_justificatif_creer':
                etat['creer'] += 1; doublon = etat['creer'] > 1; etat['captures'] = [CAP]
                return await route.fulfill(json={'capture_id': CAP, 'doublon': doublon, 'rejoue': False})
            if nom == 'capture_justificatif_candidats':
                return await route.fulfill(json=[
                    {'transaction_id': TX, 'date_operation': '2026-12-04', 'libelle': 'CB STATION FICTIVE 0312', 'montant': -63.6, 'banque': 'BNP Paribas', 'fournisseur_client': None, 'statut': 'non_justifie', 'ecart_jours': 1, 'fournisseur_concorde': True, 'forte': True},
                    {'transaction_id': '33333333-3333-3333-3333-333333333333', 'date_operation': '2026-12-05', 'libelle': 'PRLV AUTRE 63,60', 'montant': -63.6, 'banque': 'Revolut Pro', 'fournisseur_client': None, 'statut': 'non_justifie', 'ecart_jours': 2, 'fournisseur_concorde': False, 'forte': False}])
            if nom == 'capture_justificatif_associer': etat['associee'] = True; return await route.fulfill(json={'associe': True})
            if nom == 'capture_justificatif_annuler_association': etat['associee'] = False; return await route.fulfill(json={'annulee': True})
            return await route.fulfill(status=500, json={'message': 'appel inattendu ' + nom})
        if '/storage/v1/object/sign/' in u and r.method == 'POST':
            return await route.fulfill(json={'signedURL': '/object/sign/justificatifs/captures/abc.jpg?token=fictif'})
        if '/storage/v1/object/sign/' in u:
            return await route.fulfill(path='/tmp/ocr/ticket.jpg', content_type='image/jpeg')
        if '/storage/v1/object/justificatifs/' in u and r.method == 'POST':
            etat['appels'].append('depot'); return await route.fulfill(json={'Key': 'justificatifs/captures/abc.jpg'})
        if '/functions/v1/ocr-justificatif' in u:
            etat['ocr'] += 1; return await route.fulfill(json={'lecture': 'reussie', 'rapprochement': {'resultat': 'manuel', 'raison': 'plusieurs_transactions'}})
        etat['appels'].append('AUTRE ' + r.method + ' ' + u)
        await route.fulfill(status=204, body='')
    await ctx.route('**/*', transport)
    page = await ctx.new_page(); page.on('pageerror', lambda e: erreurs.append(str(e)))
    await page.goto('http://localhost:8080/src/test/capture-justificatifs-browser/page.html', wait_until='domcontentloaded')
    try:
        await expect(page.get_by_role('button', name='Prendre une photo')).to_be_visible()
        await expect(page.get_by_text("Aucun justificatif pour l'instant.")).to_be_visible()
        # Accès direct à l'appareil photo et installation.
        assert await page.get_by_label('Prendre une photo', exact=True).get_attribute('capture') == 'environment'
        assert await page.get_by_label('Prendre une photo', exact=True).get_attribute('accept') == 'image/*'
        assert 'application/pdf' in await page.get_by_label('Importer une photo ou un PDF', exact=True).get_attribute('accept')
        assert await page.locator('link[rel=manifest]').get_attribute('href') == '/justificatifs.webmanifest'
        assert await page.locator('link[rel=apple-touch-icon]').count() == 1
        # 1er ticket : enregistré, lu, à valider.
        await page.get_by_label('Prendre une photo', exact=True).set_input_files('/tmp/ocr/ticket.jpg')
        await expect(page.get_by_test_id('envoi').first).to_contain_text('Enregistré et lu. Transaction à valider.')
        carte = page.get_by_test_id('carte-capture')
        await expect(carte).to_contain_text('STATION FICTIVE DUPONT')
        await expect(carte).to_contain_text('À valider')
        await expect(carte).to_contain_text('TVA 20 % : 10,60')
        await expect(carte).to_contain_text('(suggestion)')
        # Capture successive : même fichier renvoyé = aucun doublon, aucune seconde lecture.
        await page.get_by_label('Prendre une photo', exact=True).set_input_files('/tmp/ocr/ticket.jpg')
        await expect(page.get_by_test_id('envoi').first).to_contain_text('déjà enregistré : aucun doublon créé')
        assert etat['ocr'] == 1, etat
        await expect(carte).to_have_count(1)
        # Aperçu de l'original.
        await carte.get_by_role('button', name="Voir l'original").click()
        await expect(page.get_by_role('img', name='Justificatif STATION FICTIVE DUPONT')).to_be_visible()
        await page.keyboard.press('Escape')
        # Validation manuelle.
        await carte.get_by_role('button', name='Choisir la transaction (2)').click()
        fen = page.get_by_role('dialog')
        await expect(fen.get_by_text('Fournisseur retrouvé', exact=True)).to_be_visible()
        await expect(fen.get_by_text('Fournisseur non retrouvé', exact=True)).to_be_visible()
        await fen.get_by_role('button', name='Associer').first.click()
        await expect(carte).to_contain_text('Associé à la main à la transaction bancaire.')
        await expect(carte).to_contain_text('CB STATION FICTIVE 0312')
        await expect(carte).to_contain_text('Catégorie appliquée à la transaction')
        await expect(carte.get_by_role('button', name='Modifier')).to_have_count(0)
        # Annulation.
        await carte.get_by_role('button', name="Annuler l'association").click()
        await page.get_by_role('alertdialog').get_by_role('button', name="Annuler l'association").click()
        await expect(carte).to_contain_text('À valider')
        await expect(carte).not_to_contain_text('sera automatiquement rapproché')
        # En attente de la banque : message rouge bien visible.
        etat['attente'] = True
        await page.get_by_role('button', name='Rechercher les transactions').click()
        note = carte.get_by_role('note')
        await expect(note).to_have_text('Ce justificatif sera automatiquement rapproché et catégorisé lors du prochain rapprochement bancaire, si une transaction correspondante est trouvée.')
        couleur = await note.evaluate('e => getComputedStyle(e).color')
        r, g, b_ = [int(float(x)) for x in re.findall(r'[\d.]+', couleur)[:3]]
        assert r > 150 and g < 110 and b_ < 110, couleur
        assert int(await note.evaluate('e => getComputedStyle(e).fontWeight')) >= 700
        await expect(carte).to_contain_text('En attente de la banque')
        # Pas de débordement horizontal.
        assert await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'débordement horizontal'
        inattendus = [a for a in etat['appels'] if a.startswith('AUTRE') and 'auth/v1' not in a and 'fonts.g' not in a]
        assert not inattendus, inattendus
        assert not erreurs, erreurs
        print(f'PASS {width}px : photo, enregistrement, lecture, doublon refusé, original, association manuelle, annulation, installation.')
    except Exception:
        print(await page.locator('body').aria_snapshot()); print(etat); raise
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        for w in [390, 1280]:
            await scenario(b, w)
        await b.close()
asyncio.run(main())
