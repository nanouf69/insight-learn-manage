import asyncio, json, re
from playwright.async_api import async_playwright, expect
BASE = "http://localhost:8080/src/test/positionnement-browser/harness.html"

async def run(width):
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": width, "height": 1800})
        errors, bodies = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        async def backend(route):
            req = route.request
            if req.method in ("POST", "PATCH", "PUT") and req.post_data:
                bodies.append((req.url, req.post_data))
            if "/rest/v1/" in req.url and req.method == "GET":
                await route.fulfill(status=200, content_type="application/json", body="[]")
            else:
                await route.fulfill(status=200, content_type="application/json", body=json.dumps({"success": True, "ok": True}))
        await page.route(re.compile(r"^https?://(?!localhost).*"), backend)
        try:
            await page.goto(BASE)
            await expect(page.get_by_text("TEST DE COMPÉTENCES AVANT FORMATION")).to_be_visible()
            await expect(page.get_by_role("button", name=re.compile("Tout cocher"))).to_have_count(0)
            print(f"{width}px ok: boutons « Tout cocher » absents")
            boxes = page.get_by_role("checkbox")
            await expect(boxes).to_have_count(6)
            for i in (0, 3, 5):  # oui, non, non
                await boxes.nth(i).click()
            canvas = page.locator("canvas")
            await canvas.scroll_into_view_if_needed()
            b = await canvas.bounding_box()
            await page.mouse.move(b["x"] + 20, b["y"] + 20); await page.mouse.down()
            await page.mouse.move(b["x"] + 120, b["y"] + 60, steps=8); await page.mouse.up()
            await page.get_by_role("button", name=re.compile("Valider le test")).click()
            try:
                await page.wait_for_function("document.body.dataset.validated === 'true'", timeout=25000)
            except Exception:
                print("REQ", [(u[-60:], b[:150]) for u, b in bodies]); raise
            envoi = None
            for url, body in bodies:
                if "commentaire_positionnement" in body: envoi = json.loads(body)
            assert envoi, [u for u, _ in bodies]
            d = envoi.get("donnees") or envoi
            assert d["answers"] == {"0-0": "oui", "0-1": "non", "1-0": "non"}, d["answers"]
            c = d["commentaire_positionnement"]
            assert [n["pourcentage"] for n in d["niveaux_rubriques"]] == [50, 0]
            assert c["alertes"] == ["Renfort anglais A2"], c["alertes"]
            assert c["mention"].startswith("Analyse automatique du positionnement – ") and c["validation"] == "automatique"
            print(f"{width}px ok: envoi avec réponses intactes + commentaire ({c['mention']})")
            await page.goto(BASE + "?vue=crm-nouveau")
            bloc = page.get_by_test_id("commentaire-positionnement")
            await expect(bloc).to_contain_text("Analyse automatique du positionnement – 09/12/2026")
            await expect(bloc).to_contain_text("Incohérence à vérifier")
            await expect(bloc).to_contain_text("Renfort anglais A2")
            await expect(bloc).to_contain_text("Parcours adapté : priorités ANGLAIS ; SÉCURITÉ ROUTIÈRE")
            await bloc.screenshot(path=f"/tmp/browser/positionnement/crm-{width}.png")
            w = await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            assert w <= 0, w
            await page.goto(BASE + "?vue=crm-ancien")
            await expect(page.get_by_text("Compétence fictive 1")).to_be_visible()
            await expect(page.get_by_test_id("commentaire-positionnement")).to_have_count(0)
            print(f"{width}px ok: Contrôle qualité affiche le commentaire ; ancien test sans commentaire")
            assert not errors, errors
        except Exception:
            print(page.url); print(await page.locator("body").aria_snapshot())
            await page.screenshot(path="/tmp/browser/positionnement/failure.png"); raise
        finally:
            await browser.close()

async def main():
    for w in (1280, 390): await run(w)
asyncio.run(main())
