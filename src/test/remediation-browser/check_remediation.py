import asyncio, json, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
BASE = "http://localhost:8080/src/test/remediation-browser/harness.html"
SHOTS = Path("/tmp/browser/remediation/screenshots"); SHOTS.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=20_000)
EXO = lambda m, e, b, t, d: {"exercice_id": f"module_{m}_exo_{e}", "status": "submitted", "submitted_at": d, "tentative": 1, "bonnes_reponses": b, "total_questions": t, "updated_at": d, "reponses": {}, "reponses_meta": {}}
REPONSES = [EXO(2, 1, 2, 10, "2026-12-01T10:00:00Z"), EXO(2, 2, 3, 10, "2026-12-02T10:00:00Z"), EXO(3, 1, 10, 10, "2026-12-02T10:00:00Z"),
  {"exercice_id": "module_2_revision_exo_1", "status": "in_progress", "submitted_at": None, "tentative": 1, "bonnes_reponses": None, "total_questions": None, "updated_at": "2026-12-03T09:00:00Z", "reponses": {"1-1": ["A"], "1-2": ["B"]}, "reponses_meta": {}}]

async def run(width):
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": width, "height": 1800})
        errors, ecritures, contacts = [], [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        async def backend(route):
            req = route.request
            u = req.url
            if req.method != "GET": ecritures.append((req.method, u, req.post_data))
            if "/rest/v1/remediation_contacts" in u and req.method == "POST":
                body = json.loads(req.post_data)
                row = {"id": "11111111-1111-4111-8111-111111111111", "module_id": body["module_id"], "type_contact": body["type_contact"], "contact_le": "2026-12-09T12:00:00Z", "nb_echecs": body["nb_echecs"]}
                contacts.append(row)
                await route.fulfill(status=201, content_type="application/vnd.pgrst.object+json", body=json.dumps(row))
            elif "/rest/v1/remediation_contacts" in u: await route.fulfill(status=200, content_type="application/json", body=json.dumps(contacts))
            elif "/rest/v1/reponses_apprenants_historique" in u: await route.fulfill(status=200, content_type="application/json", body="[]")
            elif "/rest/v1/reponses_apprenants" in u: await route.fulfill(status=200, content_type="application/json", body=json.dumps(REPONSES))
            elif "/rest/v1/" in u and req.method == "GET": await route.fulfill(status=200, content_type="application/json", body="[]")
            else: await route.fulfill(status=200, content_type="application/json", body=json.dumps({"success": True}))
        await page.route(re.compile(r"^https?://(?!localhost).*"), backend)
        try:
            # 1. Remédiation
            await page.goto(BASE + "?vue=remediation")
            carte = page.get_by_test_id("remediation-modules")
            await expect(carte.get_by_text("2 échecs", exact=True)).to_be_visible()
            await expect(carte.get_by_role("alert")).to_have_count(1)
            await expect(carte.get_by_text("2/10 (20 %) le 01/12/2026", exact=False)).to_be_visible()
            await expect(carte.get_by_text("2 réponses enregistrées", exact=False)).to_be_visible()
            await expect(carte.get_by_text("aucune reprise enregistrée")).to_be_visible()
            await carte.screenshot(path=str(SHOTS / f"remediation_{width}_alerte.png"))
            await carte.get_by_role("button", name="Contact fait").click()
            await expect(page.get_by_text("Choisissez le type de contact")).to_be_visible()
            assert not [e for e in ecritures if "remediation_contacts" in e[1]], "écriture sans type"
            await carte.get_by_role("combobox").click()
            await page.get_by_role("option", name="Rendez-vous").click()
            await carte.get_by_role("button", name="Contact fait").click()
            await expect(carte.get_by_text("✓ Rendez-vous — 09/12/2026", exact=False)).to_be_visible()
            await expect(carte.get_by_role("alert")).to_have_count(0)
            posts = [e for e in ecritures if "remediation_contacts" in e[1]]
            assert len(posts) == 1 and json.loads(posts[0][2])["type_contact"] == "rendez_vous" and json.loads(posts[0][2])["module_id"] == 2, posts
            assert all("remediation_contacts" in e[1] for e in ecritures), ecritures
            await carte.screenshot(path=str(SHOTS / f"remediation_{width}_contact.png"))
            print(f"{width}px ok: alerte après 2 échecs, « Contact fait » enregistre type + date, une seule écriture")
            # 2. Tout Non par rubrique
            await page.goto(BASE + "?vue=positionnement")
            boutons = page.get_by_role("button", name="Tout Non", exact=True)
            await expect(boutons).to_have_count(2)
            await expect(page.get_by_role("button", name=re.compile("Tout cocher"))).to_have_count(0)
            boxes = page.get_by_role("checkbox")
            await boxes.nth(4).click()  # rubrique B : Oui
            await boutons.nth(0).click()
            for i, etat in enumerate([False, True, False, True, True, False]):
                await expect(boxes.nth(i)).to_be_checked(checked=etat)
            await page.screenshot(path=str(SHOTS / f"positionnement_{width}.png"), clip={"x": 0, "y": 0, "width": width, "height": 1100})
            print(f"{width}px ok: « Tout Non » ne coche que sa rubrique, pas de bouton global")
            # 3. Projet professionnel
            for typ, code in (("vtc", "RS5637"), ("taxi", "RS5635")):
                await page.goto(BASE + f"?vue=projet&type={typ}")
                await expect(page.get_by_text(f"Formation {typ.upper()} — {code}")).to_be_visible()
                champ = page.get_by_placeholder("Nom du conseiller")
                await expect(champ).to_have_value("Naoufal Guenichi")
                await champ.fill("Autre conseiller"); await expect(champ).to_have_value("Autre conseiller")
            print(f"{width}px ok: codes VTC RS5637 / TAXI RS5635, conseiller prérempli et modifiable")
            large = await page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
            assert not large, "débordement horizontal"
            assert not errors, errors
        except Exception:
            print("FAILED at", page.url); print(await page.locator("body").aria_snapshot()); await page.screenshot(path=str(SHOTS / "failure.png")); raise
        finally:
            await browser.close()

async def main():
    for w in (1280, 390): await run(w)
asyncio.run(main())
