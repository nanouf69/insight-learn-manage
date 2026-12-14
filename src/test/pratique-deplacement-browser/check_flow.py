"""Parcours responsive fictif : toutes les requêtes backend sont interceptées."""
import asyncio
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[3]
OUT = Path('/tmp/browser/pratique-release')
OUT.mkdir(parents=True, exist_ok=True)
BASE = 'http://localhost:8080/src/test/planning-responsive-browser/harness.html'
EXAM = '17 novembre 2026'
PERIOD = 'Du 16 au 23 decembre 2026'

APPRENANTS = [
    {
        'id': f'00000000-0000-4000-8000-{index:012d}',
        'nom': nom,
        'prenom': prenom,
        'type_apprenant': kind,
        'formation_choisie': None,
        'telephone': '0600000000',
        'email': f'fiction{index}@example.test',
        'date_examen_theorique': EXAM,
        'date_examen_pratique': PERIOD,
        'heure_examen_pratique': None,
        'resultat_examen': 'oui',
        'resultat_examen_pratique': None,
        'numero_dossier_cma': f'FICTIF-{index}',
        'deleted_at': None,
        'abandonnee': False,
    }
    for index, (nom, prenom, kind) in enumerate([
        ('MARTIN', 'Camille', 'vtc'),
        ('DURAND', 'Alexandre', 'vtc-e'),
        ('PETIT', 'Nicolas', 'vtc'),
        ('BERNARD', 'Sofia', 'taxi'),
        ('ROBERT', 'Karim', 'taxi-e'),
    ], start=1)
]

CONFIG = {
    'id': '10000000-0000-4000-8000-000000000001',
    'exam_date': EXAM,
    'date_pratique': PERIOD,
    'planning_start_date': '2026-11-18',
    'planning_end_date': '2026-11-27',
    'excluded_days': [],
    'extra_days': [],
    'extra_candidats': [],
    'max_per_day': 4,
    'max_per_day_map': {},
    'day_time_slots': {
        '2026-11-18': {'type': 'vtc', 'matin': '9h-12h', 'apresmidi': '13h-16h'},
        '2026-11-19': {'type': 'taxi', 'matin': '9h-12h', 'apresmidi': '13h-16h'},
    },
    'note_lettre_cma': '',
    'lettre_exclus_ids': [],
}
RESERVATIONS = [
    {'id': '20000000-0000-4000-8000-000000000001', 'apprenant_id': APPRENANTS[0]['id'], 'date_choisie': '2026-11-18', 'type_formation': 'vtc'},
    {'id': '20000000-0000-4000-8000-000000000002', 'apprenant_id': APPRENANTS[1]['id'], 'date_choisie': '2026-11-18', 'type_formation': 'vtc'},
    {'id': '20000000-0000-4000-8000-000000000003', 'apprenant_id': APPRENANTS[3]['id'], 'date_choisie': '2026-11-19', 'type_formation': 'taxi'},
    {'id': '20000000-0000-4000-8000-000000000004', 'apprenant_id': APPRENANTS[2]['id'], 'date_choisie': '2026-11-20', 'type_formation': 'vtc'},
]



for r in RESERVATIONS:
    r['creneau']='journee'
    r['created_at']='2026-11-01T10:00:00Z'

async def main():
    async with async_playwright() as p:
        browser=await p.chromium.launch(headless=True)
        for width in [1280,390]:
            context=await browser.new_context(viewport={'width':width,'height':1800})
            page=await context.new_page()
            errors=[];moves=[];writes=[];reports=[];active=[dict(r) for r in RESERVATIONS];cfg=dict(CONFIG)
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('console',lambda m:print('CONSOLE:',m.text) if m.type=='error' else None)
            async def intercept(route):
                req=route.request
                if req.url.startswith('http://localhost:8080'):
                    await route.continue_();return
                path=urlparse(req.url).path;single='vnd.pgrst.object' in req.headers.get('accept','')
                try:body=req.post_data_json
                except:body=None
                result=[]
                if path.endswith('/rpc/deplacer_candidats_pratique_v2'):
                    moves.append(body)
                    ids=body['p_apprenant_ids']
                    expected=[r for r in active if r['apprenant_id'] in ids]
                    assert len(expected)==len(body['p_reservations'])
                    for r in expected:
                        reports.append({'id':r['id'],'apprenant_id':r['apprenant_id'],'source_examen':EXAM,'cible_examen':'26 janvier 2027','reservations_originales':[r],'created_at':'2026-12-14T17:11:00Z'})
                    active[:]=[r for r in active if r['apprenant_id'] not in ids]
                    cfg['extra_candidats']=[v for id in ids for v in ['removed:'+id,'cma-removed:'+id]]
                    result={'deplaces':len(ids),'ids':ids,'rejeu':False}
                elif '/rest/v1/rpc/' in path:
                    result=True if path.endswith('/has_role') else []
                elif '/rest/v1/' in path:
                    table=path.rsplit('/',1)[-1]
                    if req.method!='GET':
                        writes.append((table,body,len(moves)));result={**cfg,**(body or {})} if table=='planning_pratique_config' else body or {}
                    elif table=='apprenants':
                        q=parse_qs(urlparse(req.url).query)
                        if 'resultat_examen_pratique' in q:result=[a for a in APPRENANTS if a['resultat_examen_pratique']=='deplace']
                        elif 'date_examen_theorique' in q and EXAM not in q['date_examen_theorique'][0]:result=[]
                        else:result=APPRENANTS[0] if single else APPRENANTS
                    elif table=='reservations_pratique_actives':result=active
                    elif table=='reservations_pratique':result=RESERVATIONS
                    elif table=='pratique_deplacements':result=reports
                    elif table=='planning_pratique_config':
                        q=parse_qs(urlparse(req.url).query)
                        if 'exam_date' in q and q['exam_date'][0]!='eq.'+EXAM:result=None if single else []
                        else:result=cfg if single else [cfg]
                    else:result=None if single else []
                await route.fulfill(status=200,content_type='application/json',body=json.dumps(result),headers={'access-control-allow-origin':'*'})
            await context.route('**/*',intercept)
            try:
                await page.goto(BASE,wait_until='domcontentloaded')
                day=page.get_by_test_id('planning-day-2026-11-18')
                await expect(day).to_be_visible()
                button=day.get_by_role('button',name='Déplacer Camille MARTIN à la session suivante',exact=True)
                await expect(button).to_be_visible()
                await button.click()
                await expect(page.get_by_role('alertdialog')).to_be_visible()
                await expect(page.get_by_text('Places à libérer :',exact=False)).to_contain_text('18/11/2026')
                await expect(page.get_by_text('Nouvelle session :',exact=True).locator('..')).to_contain_text('26 janvier 2027')
                assert not moves
                await page.get_by_role('button',name='Annuler',exact=True).click()
                await expect(page.get_by_role('alertdialog')).to_have_count(0)
                assert not moves
                await day.get_by_role('checkbox',name='Sélectionner Camille MARTIN pour déplacement',exact=True).check()
                await day.get_by_role('checkbox',name='Sélectionner Alexandre DURAND pour déplacement',exact=True).check()
                await day.get_by_role('button',name='Déplacer 2 candidats à la session suivante',exact=True).click()
                await expect(page.get_by_role('alertdialog')).to_contain_text('La place actuelle est libérée')
                await page.get_by_role('alertdialog').screenshot(path=str(OUT/f'confirmation-{width}.png'))
                await page.get_by_role('button',name='Confirmer le déplacement',exact=True).click()
                await expect(button).to_have_count(0)
                await expect(day.get_by_role('button',name='Déplacer Alexandre DURAND à la session suivante',exact=True)).to_have_count(0)
                await expect(page.get_by_role('heading',name='Historique des déplacements pratiques',exact=True)).to_be_visible()
                await expect(page.get_by_text('Place libérée :',exact=False)).to_have_count(2)
                assert len(moves)==1 and len(moves[0]['p_apprenant_ids'])==2
                assert not errors,errors
                assert not [w for w in writes if w[2]>0 and not w[1].get('extra_candidats')],writes
                await page.get_by_role('heading',name='Historique des déplacements pratiques',exact=True).locator('..').screenshot(path=str(OUT/f'historique-{width}.png'))
                await page.get_by_role('combobox',name='Session d’examen',exact=True).click()
                await page.get_by_role('option').filter(has_text='26 janvier 2027').click()
                await expect(page.get_by_test_id('pratique-deplaces-session')).to_contain_text('MARTIN Camille')
                await expect(page.get_by_test_id('pratique-deplaces-session')).to_contain_text('DURAND Alexandre')
                await expect(page.get_by_test_id('pratique-deplaces-session').get_by_role('button',name='Annuler',exact=True)).to_have_count(2)
                for control in await page.get_by_test_id('pratique-deplaces-session').get_by_role('button',name='Annuler',exact=True).all(): await expect(control).to_be_disabled()
                print(f'PASS {width}: individuel, annulation, groupe, places libérées, historique, destination exacte; aucune écriture réelle')
            except:
                print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(OUT/f'failure-{width}.png'));raise
            await context.close()
        await browser.close()
asyncio.run(main())
