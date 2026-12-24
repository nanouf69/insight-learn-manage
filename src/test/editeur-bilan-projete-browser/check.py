"""Banc isolé : éditeur Admin réel, base fictive en mémoire, aucun appel réseau réel.
Vérifie qu'une réponse modifiée dans un Bilan projeté (FC VTC 81, Bilan VTC 4), dans
le cours (2) et dans un questionnaire non projeté (87) est écrite, relue et réaffichée."""
import asyncio, json
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect

URL = 'http://localhost:8080/src/test/editeur-bilan-projete-browser/harness.html'
B52 = "window.getBase()[{m}].module_data.exercices.find(e=>e.id=={e}).questions.find(q=>q.id=={q})"

async def ouvrir(ctx, module, reset=False, extra=''):
    page = await ctx.new_page()
    page.erreurs = []
    page.on('pageerror', lambda e: page.erreurs.append(str(e)[:300]))
    await page.goto(f"{URL}?module={module}{'&reset=1' if reset else ''}{extra}", wait_until='domcontentloaded')
    await expect(page.get_by_role('tab', name='Édition')).to_be_visible(timeout=30000)
    return page

async def deplier(page, titre):
    carte = page.get_by_role('heading', level=4).filter(has_text=titre).locator('xpath=ancestor::div[.//button[normalize-space()="Modifier les questions"]][1]')
    await carte.get_by_role('button', name='Modifier les questions').click()

async def editer(page, ancre):
    ligne = page.locator(f'#{ancre}')
    await expect(ligne).to_be_visible(timeout=15000)
    await ligne.get_by_role('button').nth(2).click()
    await expect(ligne.get_by_role('button', name='Enregistrer')).to_be_visible()
    return ligne

async def saves(page, module=None):
    return await page.evaluate("(m)=>window.testCalls.filter(c=>c.name==='save_module_editor_state'&&(m==null||c.args.p_module_id==m)).length", module)

async def main():
    async with async_playwright() as p:
        nav = await p.chromium.launch(headless=True)
        ctx = await nav.new_context(viewport={'width': 1280, 'height': 1800})
        async def transport(route):
            if urlparse(route.request.url).hostname in ['localhost', '127.0.0.1']: await route.continue_()
            else: await route.abort()
        await ctx.route('**/*', transport)

        # 1. FC VTC (81) : saisie puis Enregistrer immédiatement, sans quitter le champ.
        page = await ouvrir(ctx, 81, reset=True)
        await deplier(page, 'Bilan Réglementation Spécifique VTC')
        ligne = await editer(page, 'question-anchor-106-72052')
        await ligne.get_by_role('textbox', name='Choix B').fill('60 € TTC')
        await ligne.get_by_role('button', name='Enregistrer').click()
        await expect(page.get_by_text('Changement enregistré').first).to_be_visible(timeout=15000)
        await expect(ligne).to_contain_text('B. 60 € TTC')
        cours = await page.evaluate(B52.format(m=2, e=72, q=52))
        assert [c['texte'] for c in cours['choix']] == ['10 €', '60 € TTC', '30 €'], cours
        assert [bool(c.get('correct')) for c in cours['choix']] == [False, True, False], cours
        assert cours['id'] == 52 and 'source_question_id' not in cours, cours
        banque = await page.evaluate("window.getBanque().find(r=>r.legacy_question_id==52)")
        assert banque['choix'][1]['texte'] == '60 € TTC' and banque['enonce'] == cours['enonce'], banque
        autres = await page.evaluate("window.getBase()[2].module_data.exercices.find(e=>e.id==72).questions.filter(q=>q.id!=52).map(q=>q.choix.map(c=>c.texte).join('|'))")
        assert autres == ['Bleu|Vert|Rouge', '1 an|2 ans|3 ans|4 ans'], autres
        assert not page.erreurs, page.erreurs
        print('PASS 1  FC VTC 81 : « 60 € TTC » saisi puis Enregistrer sans quitter le champ → cours, banque et écran à 60 € TTC ; autres réponses et bonne réponse inchangées')

        # 2. Actualisation de la page, réouverture de l'éditeur, autres écrans (Bilan 4, cours 2).
        await page.reload(wait_until='domcontentloaded')
        await expect(page.get_by_role('tab', name='Édition')).to_be_visible(timeout=30000)
        await deplier(page, 'Bilan Réglementation Spécifique VTC')
        ligne = page.locator('#question-anchor-106-72052')
        await expect(ligne).to_contain_text('B. 60 € TTC', timeout=15000)
        ligne = await editer(page, 'question-anchor-106-72052')
        await expect(ligne.get_by_role('textbox', name='Choix B')).to_have_value('60 € TTC')
        await page.close()
        for module, titre, ancre in [(4, 'Bilan Réglementation Spécifique VTC', 'question-anchor-106-72052'), (2, 'Réglementation fictive', 'question-anchor-72-52')]:
            page = await ouvrir(ctx, module)
            await deplier(page, titre)
            await expect(page.locator(f'#{ancre}')).to_contain_text('B. 60 € TTC', timeout=15000)
            await page.close()
        print('PASS 2  Après actualisation et réouverture : 60 € TTC dans FC 81, Bilan 4 et cours 2')

        # 3. Bilan VTC (4) : A, C, D, explication, modifications rapides successives.
        page = await ouvrir(ctx, 4)
        await deplier(page, 'Bilan Réglementation Spécifique VTC')
        ligne = await editer(page, 'question-anchor-106-72053')
        for valeur in ['7 mois', '8 mois', '9 mois']:
            await ligne.get_by_role('textbox', name='Choix A').fill(valeur)
        await ligne.get_by_role('textbox', name='Choix C').fill('5 ans')
        await ligne.get_by_role('textbox', name='Choix D').fill('6 ans')
        await ligne.get_by_placeholder('Saisir une information complémentaire').fill('Explication fictive corrigée')
        await ligne.get_by_role('button', name='Enregistrer').click()
        await expect(ligne).to_contain_text('A. 9 mois', timeout=15000)
        await page.wait_for_function("(()=>{const q=" + B52.format(m=2, e=72, q=53) + ";return q.choix[0].texte==='9 mois'&&q.explication==='Explication fictive corrigée'})()", timeout=15000)
        q53 = await page.evaluate(B52.format(m=2, e=72, q=53))
        assert [c['texte'] for c in q53['choix']] == ['9 mois', '2 ans', '5 ans', '6 ans'], q53
        assert [bool(c.get('correct')) for c in q53['choix']] == [False, False, True, False], q53
        # Seconde modification immédiate de la même question (rapide, après un premier envoi).
        ligne = await editer(page, 'question-anchor-106-72053')
        await ligne.get_by_role('textbox', name='Choix A').fill('11 mois')
        await ligne.get_by_role('button', name='Enregistrer').click()
        await page.wait_for_function("(()=>" + B52.format(m=2, e=72, q=53) + ".choix[0].texte==='11 mois')()", timeout=15000)
        await expect(ligne).to_contain_text('A. 11 mois')
        assert (await page.evaluate(B52.format(m=2, e=72, q=52)))['choix'][1]['texte'] == '60 € TTC'
        assert not page.erreurs, page.erreurs
        await page.close()
        print('PASS 3  Bilan VTC 4 : A, C, D et explication modifiés, saisies rapides puis seconde modification → dernière valeur en base et à l\'écran')

        # 4. Échec serveur : aucune réussite affichée, saisie conservée, rien écrit ; reprise ensuite.
        page = await ouvrir(ctx, 81)
        await deplier(page, 'Bilan Réglementation Spécifique VTC')
        await page.evaluate('window.setEchec(true)')
        ligne = await editer(page, 'question-anchor-106-72051')
        await ligne.get_by_role('textbox', name='Choix B').fill('Jaune')
        await ligne.get_by_role('button', name='Enregistrer').click()
        await expect(page.get_by_text('NON enregistrée').first).to_be_visible(timeout=15000)
        assert await page.get_by_text('Changement enregistré').count() == 0
        await expect(ligne).to_contain_text('B. Jaune')
        assert (await page.evaluate(B52.format(m=2, e=72, q=51)))['choix'][1]['texte'] == 'Vert'
        await page.evaluate('window.setEchec(false)')
        await page.get_by_role('button', name="Réessayer l'enregistrement").click()
        await page.wait_for_function("(()=>" + B52.format(m=2, e=72, q=51) + ".choix[1].texte==='Jaune')()", timeout=15000)
        await expect(ligne).to_contain_text('B. Jaune')
        assert not page.erreurs, page.erreurs
        await page.close()
        print('PASS 4  Échec serveur simulé : erreur explicite, aucun succès, saisie conservée, base inchangée ; « Réessayer » enregistre')

        # 5. Autre type de questionnaire (87, non projeté) et cours (2, banque de questions).
        page = await ouvrir(ctx, 87)
        await deplier(page, 'Bilan fin de formation')
        ligne = await editer(page, 'question-anchor-200-1')
        await ligne.get_by_role('textbox', name='Choix D').fill('Oméga')
        await ligne.get_by_role('button', name='Enregistrer').click()
        await page.wait_for_function("(()=>" + B52.format(m=87, e=200, q=1) + ".choix[3].texte==='Oméga')()", timeout=15000)
        await page.reload(wait_until='domcontentloaded')
        await expect(page.get_by_role('tab', name='Édition')).to_be_visible(timeout=30000)
        await deplier(page, 'Bilan fin de formation')
        await expect(page.locator('#question-anchor-200-1')).to_contain_text('D. Oméga', timeout=15000)
        assert not page.erreurs, page.erreurs
        await page.close()
        page = await ouvrir(ctx, 2)
        await deplier(page, 'Réglementation fictive')
        ligne = await editer(page, 'question-anchor-72-51')
        await ligne.get_by_role('textbox', name='Choix C').fill('Orange')
        await ligne.get_by_role('button', name='Enregistrer').click()
        await page.wait_for_function("(()=>" + B52.format(m=2, e=72, q=51) + ".choix[2].texte==='Orange' && window.getBanque().find(r=>r.legacy_question_id==51).choix[2].texte==='Orange')()", timeout=20000)
        await expect(ligne).to_contain_text('C. Orange')
        assert not page.erreurs, page.erreurs
        await page.close()
        page = await ouvrir(ctx, 81)
        await deplier(page, 'Bilan Réglementation Spécifique VTC')
        await expect(page.locator('#question-anchor-106-72051')).to_contain_text('C. Orange', timeout=15000)
        await page.close()
        print('PASS 5  Questionnaire non projeté (87) et cours (2) : valeur enregistrée, relue après actualisation, et reprise dans le Bilan FC')
        await nav.close()
asyncio.run(main())
