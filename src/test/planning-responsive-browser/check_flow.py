"""Parcours responsive fictif : toutes les requêtes backend sont interceptées."""
import asyncio
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[3]
OUT = Path('/tmp/browser/planning-responsive')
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


def response_payload(url: str, method: str, accept: str, body):
    parsed = urlparse(url)
    path = parsed.path
    query = parse_qs(parsed.query)
    single = 'vnd.pgrst.object' in accept
    if '/rest/v1/rpc/' in path:
        return []
    if '/rest/v1/' in path:
        table = path.rsplit('/', 1)[-1]
        if method != 'GET':
            if table == 'planning_pratique_config':
                return {**CONFIG, **(body if isinstance(body, dict) else {})}
            return body if body is not None else {}
        if table == 'apprenants':
            return APPRENANTS[0] if single else APPRENANTS
        if table == 'reservations_pratique':
            return RESERVATIONS
        if table == 'planning_pratique_config':
            if single and 'date_pratique' in query:
                return CONFIG
            return [CONFIG]
        return None if single else []
    if '/storage/v1/' in path:
        return []
    if '/rest/v1/rpc/' in path:
        return []
    return []


async def main():
    report = {'viewports': {}, 'interactions': {}, 'writes_intercepted': 0, 'external_requests': 0}
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        for width in [320, 375, 390, 430, 768, 1280]:
            context = await browser.new_context(viewport={'width': width, 'height': 1100}, accept_downloads=True)
            page = await context.new_page()
            errors = []
            console_errors = []
            page.on('pageerror', lambda error, bucket=errors: bucket.append(str(error)))
            # Le plugin de développement attache des refs aux composants du harnais ;
            # cet avertissement connu n'existe pas dans le build de production.
            page.on('console', lambda message, bucket=console_errors: bucket.append(message.text) if message.type == 'error' and 'Function components cannot be given refs' not in message.text else None)

            async def route_request(route):
                request = route.request
                url = request.url
                if url.startswith('http://localhost:8080'):
                    await route.continue_()
                    return
                report['external_requests'] += 1
                method = request.method
                if method in {'POST', 'PATCH', 'PUT', 'DELETE'}:
                    report['writes_intercepted'] += 1
                try:
                    body = request.post_data_json
                except Exception:
                    body = None
                payload = response_payload(url, method, request.headers.get('accept', ''), body)
                await route.fulfill(
                    status=200,
                    content_type='application/json',
                    body=json.dumps(payload),
                    headers={
                        'access-control-allow-origin': '*',
                        'content-range': f'0-{max(0, len(payload) - 1)}/{len(payload)}' if isinstance(payload, list) else '*/*',
                    },
                )

            await context.route('**/*', route_request)
            await page.goto(BASE, wait_until='domcontentloaded')
            nav = page.get_by_role('navigation', name='Navigation entre les journées du planning')
            if width < 1024:
                try:
                    await nav.wait_for(state='visible', timeout=30000)
                except Exception:
                    await page.screenshot(path=str(OUT / 'echec-chargement.png'))
                    print('BODY:', (await page.locator('body').inner_text())[:8000])
                    print('PAGE ERRORS:', errors)
                    raise
            else:
                await page.locator('[data-planning-day="2026-11-18"]').wait_for(state='visible', timeout=30000)
            await page.locator('[data-planning-day="2026-11-18"]').scroll_into_view_if_needed()
            await page.wait_for_timeout(1200)

            visible_days = await page.locator('[data-planning-day]:visible').count()
            dimensions = await page.evaluate("""() => ({
              innerWidth: window.innerWidth,
              documentWidth: document.documentElement.scrollWidth,
              bodyWidth: document.body.scrollWidth,
            })""")
            if dimensions['documentWidth'] > width or dimensions['bodyWidth'] > width:
                offenders = await page.evaluate("""() => [...document.querySelectorAll('body *')].map(element => {
                  const rect = element.getBoundingClientRect();
                  return {tag: element.tagName, text: (element.textContent || '').trim().slice(0, 90), className: String(element.className).slice(0, 180), left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width)};
                }).filter(item => item.right > window.innerWidth + 1 || item.left < -1).sort((a, b) => b.right - a.right).slice(0, 35)""")
                await page.screenshot(path=str(OUT / f'overflow-{width}.png'))
                print('OVERFLOW', width, json.dumps(offenders, ensure_ascii=False, indent=2))
            assert dimensions['documentWidth'] <= width, (width, dimensions)
            assert dimensions['bodyWidth'] <= width, (width, dimensions)
            assert not errors, (width, errors)
            assert not console_errors, (width, console_errors)

            if width < 1024:
                assert visible_days == 1, (width, visible_days)
                assert await nav.is_visible()
                selector = page.get_by_label('Choisir une journée du planning')
                assert await selector.input_value() == '2026-11-18'
                assert await page.get_by_role('button', name='← Précédente').is_disabled()
                name = page.locator('[data-planning-day="2026-11-18"]').get_by_role('button', name='Ouvrir la fiche CRM de MARTIN Camille')
                assert await name.is_visible()
                name_metrics = await name.evaluate("""element => {
                  const style = getComputedStyle(element);
                  const range = document.createRange();
                  range.selectNodeContents(element);
                  return {height: element.getBoundingClientRect().height, lineHeight: parseFloat(style.lineHeight), whiteSpace: style.whiteSpace, textLines: range.getClientRects().length};
                }""")
                assert name_metrics['whiteSpace'] == 'normal'
                assert name_metrics['textLines'] <= 2, (width, name_metrics)
                for label in ['Formation du Mer 18 nov', 'Horaires du Mer 18 nov', "Formateur du Mer 18 nov"]:
                    control = page.get_by_label(label, exact=True)
                    assert await control.is_visible(), (width, label)
                    box = await control.bounding_box()
                    assert box and box['height'] >= 39, (width, label, box)
                await page.screenshot(path=str(OUT / f'{width}.png'))

            if width == 390:
                selector = page.get_by_label('Choisir une journée du planning')
                await page.get_by_role('button', name='Suivante →').click()
                assert await selector.input_value() == '2026-11-19'
                assert await page.locator('[data-planning-day="2026-11-19"]').is_visible()
                assert not await page.locator('[data-planning-day="2026-11-18"]').is_visible()
                assert await page.locator('[data-planning-day="2026-11-19"]').get_by_role('button', name='Ouvrir la fiche CRM de BERNARD Sofia').is_visible()
                await selector.select_option('2026-11-27')
                assert await page.get_by_role('button', name='Suivante →').is_disabled()
                assert not await page.get_by_role('button', name='← Précédente').is_disabled()
                await page.get_by_role('button', name='← Précédente').click()
                assert await selector.input_value() == '2026-11-26'
                await selector.select_option('2026-11-18')
                assert await page.locator('[data-planning-day="2026-11-18"]').is_visible()
                report['interactions']['navigation'] = 'PASS'

                formation = page.get_by_label('Formation du Mer 18 nov', exact=True)
                await formation.select_option('taxi')
                assert await formation.input_value() == 'taxi'
                horaires = page.get_by_label('Horaires du Mer 18 nov', exact=True)
                await horaires.select_option('custom')
                matin = page.get_by_label('Horaire du matin 2026-11-18')
                await matin.fill('8h30-12h')
                assert await matin.input_value() == '8h30-12h'
                formateur = page.get_by_label('Formateur du Mer 18 nov', exact=True)
                await formateur.select_option('Mohamed DIALLO')
                assert await formateur.input_value() == 'Mohamed DIALLO'
                await page.wait_for_timeout(900)
                report['interactions']['champs'] = 'PASS'

                async with page.expect_download(timeout=15000) as download_info:
                    await page.locator('[data-planning-day="2026-11-18"]').get_by_role('button', name='Émargement VTC').click()
                download = await download_info.value
                assert download.suggested_filename.endswith('.pdf')
                report['interactions']['emargement'] = 'PASS'

                await page.locator('[data-planning-day="2026-11-18"]').get_by_role('button', name='Ajouter', exact=True).click()
                assert await page.get_by_placeholder('Rechercher un candidat…').is_visible()
                await page.keyboard.press('Escape')
                await page.wait_for_timeout(350)
                report['interactions']['ajout'] = 'PASS'
                await page.screenshot(path=str(OUT / '390-interactions.png'))

            if width == 1280:
                assert visible_days == 10, visible_days
                assert not await nav.is_visible()
                assert await page.locator('[data-planning-day="2026-11-18"]').get_by_role('button', name='Ouvrir la fiche CRM de MARTIN Camille').is_visible()
                desktop_grid = page.locator('[data-planning-day="2026-11-18"]').locator('..')
                columns = await desktop_grid.evaluate("element => getComputedStyle(element).gridTemplateColumns.split(' ').length")
                assert columns == 7, columns
                report['interactions']['desktop_grille_7_colonnes'] = 'PASS'
                await page.screenshot(path=str(OUT / 'desktop.png'))

            report['viewports'][str(width)] = {
                'status': 'PASS',
                'visible_days': visible_days,
                **dimensions,
                'page_errors': errors,
                'console_errors': console_errors,
            }
            await context.close()
        await browser.close()

    assert report['writes_intercepted'] > 0
    report['backend_reel_modifie'] = False
    (OUT / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False, indent=2))


asyncio.run(main())
