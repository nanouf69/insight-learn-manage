"""Rendu fictif de l'étape 12 : toutes les requêtes backend sont interceptées, aucune écriture réelle."""
import asyncio, json
from playwright.async_api import async_playwright, expect
DOSSIER = {'id': '00000000-0000-4000-8000-000000000001', 'type_apprenant': 'TAXI', 'formation_choisie': "Formation TAXI E-learning avec frais d'examen", 'date_debut_cours_en_ligne': '2026-11-03', 'date_fin_cours_en_ligne': '2027-03-31', 'nom': 'FICTIF', 'prenom': 'Test'}
async def route(r):
    u = r.request.url
    if 'supabase.co' in u:
        return await r.fulfill(status=200, content_type='application/json', body=json.dumps({'dossier': DOSSIER} if 'onboarding-invitation' in u else []))
    await r.continue_()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, h in [(390, 844), (768, 1024), (1280, 1800)]:
            pg = await b.new_page(viewport={'width': w, 'height': h})
            await pg.route('**/*', route)
            await pg.goto('http://localhost:8080/src/test/bienvenue-obligation-browser/harness.html')
            cadre = pg.get_by_test_id('cadre-obligation-elearning')
            await expect(cadre).to_be_visible()
            await expect(cadre).to_have_count(1)
            ok = await pg.evaluate("""() => { const c=document.querySelector('[data-testid=cadre-obligation-elearning]'); const hs=[...document.querySelectorAll('h3')]; const a=hs.find(x=>x.textContent.includes("Après les résultats")); const z=hs.find(x=>x.textContent.includes('Confirmation casier')); return !!(a.compareDocumentPosition(c)&4) && !!(c.compareDocumentPosition(z)&4) && document.documentElement.scrollWidth<=innerWidth; }""")
            print(w, 'ordre+sans débordement', ok)
            await pg.get_by_text('Confirmation casier judiciaire').scroll_into_view_if_needed()
            await cadre.scroll_into_view_if_needed()
            await pg.screenshot(path=f'/tmp/browser/bienvenue/{w}.png')
        await b.close()
asyncio.run(main())
