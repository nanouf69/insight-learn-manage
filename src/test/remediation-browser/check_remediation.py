import asyncio, json, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
BASE = "http://localhost:8080/src/test/remediation-browser/harness.html"
SHOTS = Path("/tmp/browser/remediation/screenshots"); SHOTS.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=20_000)
EXO = lambda m, e, b, t, d: {"exercice_id": f"module_{m}_exo_{e}", "status": "submitted", "submitted_at": d, "tentative": 1, "bonnes_reponses": b, "total_questions": t, "updated_at": d, "reponses": {}, "reponses_meta": {}}
REPONSES = [EXO(2, 1, 6, 20, "2026-12-01T10:00:00Z"), EXO(2, 2, 3, 10, "2026-12-02T10:00:00Z"), EXO(3, 1, 10, 10, "2026-12-02T10:00:00Z"),
  {"exercice_id": "module_2_revision_exo_1", "status": "in_progress", "submitted_at": None, "tentative": 1, "bonnes_reponses": None, "total_questions": None, "updated_at": "2026-12-03T09:00:00Z", "reponses": {"1-1": ["A"], "1-2": ["B"]}, "reponses_meta": {}}]
EVT = lambda id_, type_, **k: {"id": id_, "exercice_id": "module_2_exo_1", "module_id": 2, "type": type_, "echec_ref": None, "tentative": 1, "bonnes": 11, "total": 20, "corrigees": None, "fausses": None, "source": None, "echec_le": None, "nb_echecs": None, "auteur_nom": None, "created_at": "2026-12-03T09:00:00Z", **k}
EVENEMENTS = [EVT("r1", "reprise", corrigees=5, fausses=14, source="ecran_eleve"), EVT("m1", "message_auto", echec_ref="reprise:r1", created_at="2026-12-03T09:00:01Z", nb_echecs=2)]
A1, A2 = "00000000-0000-4000-8000-0000000000a1", "00000000-0000-4000-8000-0000000000a2"
SEM = lambda a, nom, **k: {"apprenant_id": a, "nom": nom, "prenom": "Test", "exercice_id": "module_2_exo_1", "module_id": 2, "ref": "reprise:r1", "tentative": 1, "bonnes": 11, "total": 20, "corrigees": 5, "fausses": 14, "echec_le": "2026-12-10T09:00:00Z", "nb_echecs": 2, "message_auto_le": "2026-12-10T09:00:01Z", "nb_questions": 0, "derniere_question": None, "traite_le": None, "traite_par": None, **k}
MESSAGE = {"id": "m1", "exercice_id": "module_2_exo_1", "module_id": 2, "bonnes": 11, "total": 20, "corrigees": 5, "fausses": 14, "echec_le": "2026-12-10T09:00:00Z", "envoye_le": "2026-12-10T09:00:01Z", "nb_echecs": 2}

async def run(width):
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": width, "height": 1800})
        errors, ecritures, contacts, evenements, vus = [], [], [], list(EVENEMENTS), []
        semaine = [SEM(A1, "FICTIF", nb_questions=1, derniere_question="Question fictive"), SEM(A2, "AUTRE", ref="tentative:2", corrigees=None, fausses=None, message_auto_le=None, traite_le="2026-12-10T12:00:00Z", traite_par="Formateur Fictif"), SEM(A2, "RÉSOLU", ref="reprise:r0", resolu_automatiquement=True, resolu_le="2026-12-11T10:00:00Z", resolution_ref="reprise:r2", resolution_bonnes=16, resolution_total=20, resolution_corrigees=10, resolution_fausses=14)]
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
            elif "/rest/v1/rpc/suivi_pedagogique_marquer_vu" in u:
                items = json.loads(req.post_data)["p_items"]; vus.append(items)
                for it in items:
                    evenements.append(EVT("v%d" % len(evenements), "vu_traite", echec_ref=it["ref"], auteur_nom="Formateur Fictif", created_at="2026-12-09T12:00:00Z"))
                    for l in semaine:
                        if l["apprenant_id"] == it["apprenant_id"] and l["ref"] == it["ref"]: l["traite_le"] = "2026-12-11T12:00:00Z"; l["traite_par"] = "Formateur Fictif"
                await route.fulfill(status=200, content_type="application/json", body=str(len(items)))
            elif "/rest/v1/rpc/suivi_pedagogique_semaine" in u: await route.fulfill(status=200, content_type="application/json", body=json.dumps(semaine))
            elif "/rest/v1/rpc/suivi_pedagogique_mes_messages" in u: await route.fulfill(status=200, content_type="application/json", body=json.dumps([MESSAGE]))
            elif "/rest/v1/suivi_pedagogique_evenements" in u: await route.fulfill(status=200, content_type="application/json", body=json.dumps(evenements))
            elif "/rest/v1/reponses_apprenants_historique" in u: await route.fulfill(status=200, content_type="application/json", body="[]")
            elif "/rest/v1/reponses_apprenants" in u: await route.fulfill(status=200, content_type="application/json", body=json.dumps(REPONSES))
            elif "/rest/v1/" in u and req.method == "GET": await route.fulfill(status=200, content_type="application/json", body="[]")
            else: await route.fulfill(status=200, content_type="application/json", body=json.dumps({"success": True}))
        await page.route(re.compile(r"^https?://(?!localhost).*"), backend)
        try:
            # 1. Remédiation : alerte par exercice, reprise notée, « Vu, traité », contact facultatif
            await page.goto(BASE + "?vue=remediation")
            carte = page.get_by_test_id("remediation-modules")
            await expect(carte.get_by_text("2 échecs", exact=True)).to_be_visible()
            await expect(carte.get_by_role("alert")).to_have_count(1)
            await expect(carte.get_by_role("alert")).to_contain_text("Alerte : 2 échecs sur l'exercice")
            await expect(carte.get_by_text("6/20 (30 %) le 01/12/2026", exact=False)).to_be_visible()
            await expect(carte.get_by_text("5/14 questions corrigées — résultat après reprise 11/20 (55 %)", exact=False)).to_be_visible()
            await expect(carte.get_by_text("Message de suivi automatique (automatique)", exact=False)).to_be_visible()
            await expect(carte.get_by_text("aucune reprise enregistrée")).to_be_visible()
            await carte.screenshot(path=str(SHOTS / f"remediation_{width}_alerte.png"))
            await carte.get_by_role("button", name="Vu, traité").click()
            await expect(carte.get_by_text("Vu, traité par Formateur Fictif", exact=False)).to_be_visible()
            await expect(carte.get_by_role("alert")).to_have_count(0)
            assert vus == [[{"apprenant_id": "00000000-0000-4000-8000-000000000001", "exercice_id": "module_2_exo_1", "ref": "reprise:r1"}]], vus
            assert not [e for e in ecritures if "remediation_contacts" in e[1]], "contact écrit sans demande"
            # Contact : facultatif, toujours possible, anciens contacts conservés
            await carte.get_by_text("Enregistrer un contact (facultatif)").first.click()
            bloc = carte.locator("details[open]").first
            await bloc.get_by_role("combobox").click()
            await page.get_by_role("option", name="Rendez-vous").click()
            await bloc.get_by_role("button", name="Contact fait").click()
            await expect(carte.get_by_text("✓ Rendez-vous — 09/12/2026", exact=False)).to_be_visible()
            posts = [e for e in ecritures if "remediation_contacts" in e[1]]
            assert len(posts) == 1 and json.loads(posts[0][2])["type_contact"] == "rendez_vous" and json.loads(posts[0][2])["module_id"] == 2, posts
            await carte.screenshot(path=str(SHOTS / f"remediation_{width}_traite.png"))
            print(f"{width}px ok: alerte par exercice après 2 échecs, reprise 5/14, message automatique, « Vu, traité » avec nom, contact facultatif")
            # Résolution après une nouvelle reprise : l'historique et le contact sont conservés.
            evenements.append(EVT("r2", "reprise", corrigees=10, fausses=14, bonnes=16, total=20, created_at="2026-12-11T10:00:00Z"))
            await page.reload()
            carte = page.get_by_test_id("remediation-modules")
            await expect(carte.get_by_text("Résolu automatiquement", exact=False)).to_be_visible()
            await expect(carte.get_by_text("10/14 questions corrigées — résultat après reprise 16/20 (80 %)", exact=False).first).to_be_visible()
            await expect(carte.get_by_role("alert")).to_have_count(0)
            await expect(carte.get_by_role("button", name="Vu, traité")).to_have_count(0)
            await expect(carte.get_by_text("Message de suivi automatique (automatique)", exact=False)).to_be_visible()
            await expect(carte.get_by_text("✓ Rendez-vous — 09/12/2026", exact=False)).to_be_visible()
            await carte.screenshot(path=str(SHOTS / f"resolution_{width}.png"))
            print(f"{width}px ok: résolution à 80 %, historique et contacts conservés après relecture")
            # 1b. Tableau de bord : suivi de la semaine
            vus.clear()
            await page.goto(BASE + "?vue=semaine")
            bloc = page.get_by_test_id("suivi-pedagogique-semaine")
            await expect(bloc.get_by_text("Suivi pédagogique de la semaine")).to_be_visible()
            await expect(bloc.get_by_text("1 à traiter")).to_be_visible()
            await expect(bloc.get_by_role("row")).to_have_count(4)
            resolue = bloc.get_by_role("row").filter(has_text="RÉSOLU")
            await expect(resolue.get_by_text("Résolu automatiquement", exact=True)).to_be_visible()
            await expect(resolue.get_by_role("button", name=re.compile("Vu, traité"))).to_have_count(0)
            await expect(bloc.get_by_text("11/20 (55 %)").first).to_be_visible()
            await expect(bloc.get_by_text("Envoyé le 10/12/2026", exact=False)).to_have_count(2)
            await expect(bloc.get_by_text("Non envoyé")).to_be_visible()
            await expect(bloc.get_by_text("« Question fictive »")).to_be_visible()
            await expect(bloc.get_by_text("Vu, traité par Formateur Fictif", exact=False)).to_have_count(1)
            await bloc.screenshot(path=str(SHOTS / f"semaine_{width}_avant.png"))
            await bloc.get_by_role("button", name="Tout marquer vu").click()
            await expect(bloc.get_by_text("Vu, traité par Formateur Fictif", exact=False)).to_have_count(2)
            await expect(bloc.get_by_role("button", name="Tout marquer vu")).to_be_disabled()
            assert vus == [[{"apprenant_id": A1, "exercice_id": "module_2_exo_1", "ref": "reprise:r1"}]], vus
            await bloc.screenshot(path=str(SHOTS / f"semaine_{width}_apres.png"))
            print(f"{width}px ok: bloc de la semaine, « Tout marquer vu » n'envoie que la ligne non traitée")
            # 1c. Message automatique côté apprenant + bouton vers la messagerie
            await page.goto(BASE + "?vue=messages")
            msg = page.get_by_test_id("messages-suivi-pedagogique")
            await expect(msg.get_by_text("Message de suivi automatique", exact=False)).to_be_visible()
            await expect(msg).to_contain_text("11/20 (55 %)")
            await expect(msg).to_contain_text("vous avez corrigé 5 questions sur 14")
            await expect(msg).to_contain_text("refaites les questions fausses")
            await msg.screenshot(path=str(SHOTS / f"message_{width}.png"))
            await expect(page.get_by_text("Poser une question au centre")).to_have_count(0)
            await msg.get_by_role("button", name="Poser une question au formateur").click()
            await expect(page.get_by_text("Poser une question au centre")).to_be_visible()
            print(f"{width}px ok: message automatique affiché, le bouton ouvre la messagerie existante")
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
