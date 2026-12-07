"""Parcours navigateur de l'import de dossiers sur transports fictifs ; toute sortie externe est bloquée."""
import asyncio, json
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect

OUT = Path('/tmp/browser/import-dossiers'); OUT.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15_000)
E = 'NUMERO_DOSSIER;CIVILITE;NOM;PRENOM;ADRESSE_POSTALE;ADRESSE_CODE_POSTAL;ADRESSE_VILLE;ADRESSE_PAYS;COURRIEL;NUMERO_TELEPHONE_PORTABLE;INTITULE_FORMATION;DATE_DEBUT_SESSION;DATE_FIN_SESSION;STATUT_DOSSIER;MONTANT_FORMATION;MONTANT_FRAIS_ANNEXES;MONTANT_FACTURABLE;MONTANT_FACTURE'
def l(n, nom, prenom, mail, intitule='Formation VTC e-learning', statut='Service fait validé', facturable='1 099,50', facture=''):
    return f'{n};M.;{nom};{prenom};1 rue Fictive;00000;Ville;FR;{mail};0600000000;{intitule};05/01/2026;30/01/2026;{statut};1 499,00;0;{facturable};{facture}'
CSV = '\r\n'.join([E,
  l('9000000001', 'Fictif', 'Éloïse', 'eloise@exemple.test'),
  l('9000000002', 'Homonyme', 'Jean', ''),
  l('9000000003', 'Zero', 'Paul', 'paul@exemple.test', facturable='0,00'),
  l('9000000004', 'Deja', 'Lina', 'lina@exemple.test', statut='Facturé', facture='1 099,50'),
  l('9000000005', 'Existe', 'Marc', 'marc@exemple.test'),
  l('9000000006', 'Attente', 'Nora', 'nora@exemple.test', statut='Service fait déclaré', intitule='Formation TAXI'),
])
SOURCE = OUT / 'dossiers-fictifs.csv'; SOURCE.write_bytes(CSV.encode('cp1252'))  # encodage Windows français
FICHES = [dict(id=f'a{i}', nom=n, prenom=p, email=m, telephone=None, notes=None, deleted_at=None) for i, (n, p, m) in enumerate([
  ('FICTIF', 'Eloise', 'eloise@exemple.test'), ('Homonyme', 'Jean', 'j1@exemple.test'), ('Homonyme', 'Jean', 'j2@exemple.test'),
  ('Zero', 'Paul', 'paul@exemple.test'), ('Deja', 'Lina', 'lina@exemple.test'), ('Existe', 'Marc', 'marc@exemple.test'), ('Attente', 'Nora', 'nora@exemple.test')])]
FACTURES = [dict(id='f1', numero='20260001', statut='en_attente', type_financement='professionnel', client_nom=' Caisse des Dépôts et Consignations', montant_ttc=1099.5, apprenant_id='a5', numero_dossier_cpf='9000000005', numero_convention=None, numero_engagement=None)]

async def main():
  async with async_playwright() as p:
    browser = await p.chromium.launch(headless=True)
    for w in [390, 1280]:
      context = await browser.new_context(viewport={'width': w, 'height': 844 if w < 768 else 1800})
      errors = []; ecritures = []; state = {'echec': True}
      async def transport(route):
        req = route.request; u = urlparse(req.url)
        if u.hostname in ['localhost', '127.0.0.1']: await route.continue_(); return
        if req.method == 'GET':
          for nom, data in [('apprenants', FICHES), ('factures', FACTURES), ('facture_apprenants_rattachements', []), ('organismes', [dict(id='o1', nom=' Caisse des Dépôts et Consignations')])]:
            if u.path.endswith('/rest/v1/' + nom): await route.fulfill(json=data); return
        if req.method == 'POST' and u.path.endswith('/rest/v1/rpc/importer_dossiers_brouillons'):
          corps = json.loads(req.post_data); ecritures.append(corps)
          if state['echec']:
            state['echec'] = False; await route.fulfill(status=400, json={'message': 'Refus fictif du serveur'}); return
          await route.fulfill(json={'crees': [{'id': 'b' + x['numero_dossier'], 'numero': 'BR-1-00%d' % i, 'numero_dossier': x['numero_dossier']} for i, x in enumerate(corps['_lignes'])], 'doublons': []}); return
        if req.method != 'GET': ecritures.append(req.method + ' ' + u.path)
        await route.abort()
      await context.route('**/*', transport)
      page = await context.new_page(); page.on('pageerror', lambda e: errors.append(str(e)))
      try:
        await page.goto('http://localhost:8080/src/test/import-dossiers-browser/harness.html', wait_until='domcontentloaded')
        await expect(page.get_by_text('Aucun brouillon importé en attente.')).to_be_visible()
        await page.get_by_label('Fichiers de dossiers à facturer').set_input_files(str(SOURCE))
        lignes = page.get_by_test_id('ligne-dossier')
        await expect(lignes).to_have_count(6)
        await expect(page.get_by_text('Éloïse FICTIF')).to_be_visible()  # accents conservés (Windows-1252)
        for cat, n in [('pret', 2), ('a_corriger', 1), ('non_facturable', 1), ('deja_facture', 1), ('doublon', 1)]:
          await expect(page.locator(f'[data-testid="ligne-dossier"][data-categorie="{cat}"]')).to_have_count(n)
        # Par défaut : seul le dossier prêt « Service fait validé » est coché ; les lignes non facturables ne sont pas cochables.
        await expect(page.get_by_role('button', name='Créer 1 brouillon(s)')).to_be_visible()
        for n in ['9000000003', '9000000004', '9000000005']:
          await expect(page.get_by_role('checkbox', name=f'Facturer le dossier {n}')).to_be_disabled()
        assert ecritures == [], ecritures  # aperçu : aucune écriture
        # Correction manuelle de l'apprenant ambigu, puis sélection du dossier au statut différent.
        ambigu = lignes.filter(has_text='9000000002')
        await ambigu.get_by_role('button', name='Jean HOMONYME — j2@exemple.test').click()
        await expect(page.locator('[data-categorie="pret"]')).to_have_count(3)
        await page.get_by_role('checkbox', name='Facturer le dossier 9000000002').check()
        await page.get_by_role('checkbox', name='Facturer le dossier 9000000006').check()
        await page.get_by_role('button', name='Créer 3 brouillon(s)').click()
        dialogue = page.get_by_role('alertdialog')
        await expect(dialogue).to_contain_text('Créer 3 brouillon(s) de facture ?')
        # 1er envoi : refus fictif du serveur → rien de créé, l'aperçu reste intact.
        await dialogue.get_by_role('button', name='Créer les brouillons').click()
        await expect(page.get_by_text('Aucun brouillon créé : Refus fictif du serveur')).to_be_visible()
        await expect(lignes).to_have_count(6)
        await page.evaluate("window.__brouillons = [{id:'b1',numero:'BR-1-000',statut:'brouillon',montant_ttc:1099.5,client_nom:'Caisse des Dépôts et Consignations',type_prestation:'Formation VTC e-learning',numero_dossier_cpf:'9000000001',import_dossier:{stagiaire:'Éloïse FICTIF'}}]")
        await dialogue.get_by_role('button', name='Créer les brouillons').click()
        recap = page.get_by_test_id('recapitulatif-import')
        await expect(recap).to_contain_text('3Brouillons créés')
        await expect(recap).to_contain_text('1Doublons ignorés')
        await expect(recap).to_contain_text('0Lignes à corriger')
        await expect(recap).to_contain_text('2Lignes non facturables')
        assert len(ecritures) == 2 and ecritures[0]['_operation'] == ecritures[1]['_operation'], 'la reprise doit garder le même identifiant'
        envoi = ecritures[1]['_lignes']
        assert [(x['numero_dossier'], x['montant'], x['apprenant_id'], x['type_prestation']) for x in envoi] == [('9000000001', 1099.5, 'a0', 'Formation VTC e-learning'), ('9000000002', 1099.5, 'a2', 'Formation VTC e-learning'), ('9000000006', 1099.5, 'a6', 'Formation TAXI')], envoi
        assert ecritures[1]['_organisme'] == 'o1'
        # Brouillon listé, vérifiable et modifiable ; aucune validation sans clic.
        brouillon = page.get_by_test_id('brouillon-importe')
        await expect(brouillon).to_have_count(1)
        await brouillon.get_by_role('button', name='Vérifier').click()
        await brouillon.get_by_role('button', name='Modifier').click()
        await expect(page.get_by_test_id('journal')).to_have_text('apercu:b1,modifier:b1')
        await expect(page.get_by_role('button', name='Valider la sélection (0)')).to_be_disabled()
        debordement = await page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        assert debordement <= 1, f'débordement horizontal {debordement}px'
        await page.screenshot(path=str(OUT / f'fin-{w}.png'))
        assert not errors, errors
        print(f'PASS {w}px : aperçu, catégories, correction manuelle, refus sans création, reprise, récapitulatif, brouillon listé.')
      except Exception:
        print(await page.locator('body').aria_snapshot()); await page.screenshot(path=str(OUT / 'failure.png')); raise
      await context.close()
    await browser.close()
asyncio.run(main())
