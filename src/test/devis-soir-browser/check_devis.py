import asyncio, base64, io, json, re
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect
from pypdf import PdfReader

SHOTS = Path(__file__).parent / "screenshots"; SHOTS.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=15_000)
BASE = "http://localhost:8080"
def S(id, nom, d, f, hd, hf, types): return dict(id=id, nom=nom, type_session="theorique", date_debut=d, date_fin=f, heure_debut=hd, heure_fin=hf, heures_total=None, lieu=None, types_apprenant=types, jours=[])
SESSIONS = [
  S("fict-jour", "Session VTC et TAXI - fictive", "2027-02-01", "2027-02-14", None, None, ["VTC", "TAXI"]),
  S("fict-soir", "Formation VTC cours du soir - fictive", "2027-02-01", "2027-02-14", "17:00", "21:00", ["VTC"]),
  S("fict-soir-1720", "Formation VTC cours du soir - fictive 17h20", "2027-03-01", "2027-03-14", "17:20", "21:00", ["VTC"]),
]
envois, ecritures, inattendus = [], [], []

async def route(r):
    req = r.request; u = urlparse(req.url)
    if u.hostname in ("localhost", "127.0.0.1"): return await r.continue_()
    if u.path.endswith("/rpc/sessions_publiques_devis"): return await r.fulfill(json=SESSIONS)
    if u.path.endswith("/functions/v1/submit-devis-personnel"):
        if req.method == "OPTIONS": return await r.fulfill(status=200, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
        envois.append(json.loads(req.post_data)); 
        return await r.fulfill(json=dict(success=True, apprenantId="fictif", devisId="fictif", fichierUrl="https://example.invalid/fictif.pdf"), headers={"access-control-allow-origin": "*"})
    if "/functions/v1/" in u.path:
        ecritures.append(u.path); return await r.fulfill(json={}, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
    if "supabase" in (u.hostname or ""):
        inattendus.append(f"{req.method} {u.path}"); return await r.abort()
    return await r.abort()

def texte_pdf(b64):
    r = PdfReader(io.BytesIO(base64.b64decode(b64)))
    return "\n".join(p.extract_text() for p in r.pages)

async def choisir(page, combo, option):
    await combo.click()
    opt = page.get_by_role("option", name=option, exact=True)
    await expect(opt).to_be_visible(); await opt.focus(); await page.keyboard.press("Enter")
    await expect(combo).to_have_attribute("aria-expanded", "false")

async def generer(page):
    n = len(envois)
    await page.get_by_role("button", name="Télécharger mon devis PDF").click()
    await expect(page.get_by_text("Devis téléchargé avec succès !")).to_be_visible()
    assert len(envois) == n + 1, "un seul enregistrement fictif attendu"
    e = envois[-1]; return e, texte_pdf(e["pdfBase64"])

async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        ctx = await browser.new_context(viewport={"width": 1280, "height": 1800}, accept_downloads=True)
        page = await ctx.new_page(); await page.route("**/*", route)
        page.on("pageerror", lambda e: print("PAGEERROR:", e))
        try:
            await page.goto(f"{BASE}/devis-personnel?type=vtc_complet", wait_until="domcontentloaded")
            formation = page.get_by_role("combobox").first
            creneau = page.get_by_role("combobox", name="Créneau souhaité")
            session = page.get_by_role("combobox", name="Session de formation")
            formule = page.get_by_test_id("formule-vtc")
            await expect(formation).to_contain_text("présentiel journée")
            await expect(creneau).to_contain_text("Journée (9h-12h / 13h-16h)")
            await expect(formule).to_contain_text("Formule Journée : 66 h")
            await expect(page.get_by_text("Durée : 66 heures")).to_be_visible()
            for ph, v in [("Prénom", "Test"), ("Nom", "FICTIF"), ("06 00 00 00 00", "0600000000"), ("email@exemple.fr", "fictif@example.invalid"), ("69000", "69000"), ("Lyon", "Lyon")]:
                await page.get_by_placeholder(ph, exact=True).fill(v)
            await choisir(page, session, "Du lundi 11 au vendredi 22 janvier 2027")
            e, t = await generer(page)
            assert e["formation"]["id"] == "vtc_complet" and e["creneauSouhaite"].startswith("Journée"), e["formation"]
            assert "Duree : 66 heures" in t and "Creneau : Journ" in t and re.search(r"Total\s*66 h", t), "PDF jour"
            assert "46 h" not in t and "17:00-21:00" not in t and t.count("09:00-12:00 / 13:00-16:00") == 11
            print("1 ok: Jour seul -> devis 66 heures, programme 10 jours x 6 h + 6 h = 66 h")

            await choisir(page, creneau, "Soirée (17h-21h)")
            await expect(formation).to_contain_text("présentiel soirée")
            await expect(formule).to_contain_text("Formule Soir : 46 h (40 h de cours le soir + 6 h de pratique)")
            await expect(page.get_by_text("Durée : 46 heures").first).to_be_visible()
            await expect(page.get_by_text("la session en journée a été retirée").first).to_be_visible()
            await expect(session).to_contain_text("Choisir une session...")
            await expect(page.get_by_text("66 heures")).to_have_count(0)
            await formule.screenshot(path=str(SHOTS / "soir.png"))
            e, t = await generer(page)
            assert e["formation"]["id"] == "vtc_soir" and e["creneauSouhaite"] == "Soirée (17h-21h)" and not e["dateDebutSouhaitee"], (e["formation"], e["dateDebutSouhaitee"])
            assert "Duree : 46 heures" in t and "Creneau : Soir" in t and "cours du soir" in t
            assert "66 h" not in t and "60 h" not in t and re.search(r"Dur.e totale\s*46 h", t) and "Aucune session r" in t
            print("2 ok: Jour puis option Soir -> parcours Soir, session jour retirée, devis 46 heures, programme 40 h + 6 h = 46 h, aucun 66")

            await session.click()
            await expect(page.get_by_role("option")).to_have_count(1)
            o = page.get_by_role("option", name="Du 1 au 14 février 2027", exact=True)
            await o.focus(); await page.keyboard.press("Enter"); await expect(session).to_contain_text("Du 1 au 14 février 2027")
            e, t = await generer(page)
            assert e["dateDebutSouhaitee"] == "Du 1 au 14 février 2027"
            assert t.count("17:00-21:00") == 10 and re.search(r"Total\s*46 h", t) and "66 h" not in t and "Session : Du 1 au 14" in t
            assert "fictive 17h20" not in t
            print("3 ok: session du soir réelle (fictive) -> 10 soirées 17:00-21:00 = 40 h + 6 h = 46 h ; session 17h20 non proposée")

            await choisir(page, formation, "Formation initiale VTC avec frais d'examen — 1499 €")
            await expect(creneau).to_contain_text("Journée (9h-12h / 13h-16h)")
            await expect(formule).to_contain_text("Formule Journée : 66 h")
            await expect(page.get_by_text("la session du soir a été retirée").first).to_be_visible()
            await expect(session).to_contain_text("Choisir une session...")
            e, t = await generer(page)
            assert e["formation"]["id"] == "vtc_complet_examen" and e["creneauSouhaite"].startswith("Journée") and not e["dateDebutSouhaitee"]
            assert "Duree : 66 heures" in t and "Soir" not in t.split("CONDITIONS GENERALES")[0] and "46 h" not in t
            print("4 ok: retour Jour -> 66 heures, aucune option Soir ni session du soir résiduelle")

            await choisir(page, formation, "Formation TAXI présentiel — 1299 €")
            await expect(formule).to_have_count(0)
            await expect(page.get_by_text("Durée : 96 heures").first).to_be_visible()
            await creneau.click(); await expect(page.get_by_role("option")).to_have_count(1); await page.keyboard.press("Escape")
            await choisir(page, formation, "Formation VTC E-learning — 1099 €")
            await expect(page.get_by_text("Durée : 66 heures (plateforme 3 mois)").first).to_be_visible()
            print("5 ok: TAXI présentiel 96 h sans option Soir, VTC e-learning 66 h inchangés")

            await page.goto(f"{BASE}/devis-personnel?type=vtc_soir_examen", wait_until="domcontentloaded")
            await expect(page.get_by_test_id("formule-vtc")).to_contain_text("Formule Soir : 46 h")
            await expect(page.get_by_role("combobox", name="Créneau souhaité")).to_contain_text("Soirée (17h-21h)")
            await expect(page.get_by_text("Durée : 46 heures").first).to_be_visible()
            print("6 ok: Soir seul -> 46 h, créneau du soir")

            m = await browser.new_context(viewport={"width": 390, "height": 844}); mp = await m.new_page(); await mp.route("**/*", route)
            await mp.goto(f"{BASE}/devis-personnel?type=vtc_soir", wait_until="domcontentloaded")
            await expect(mp.get_by_test_id("formule-vtc")).to_contain_text("Formule Soir : 46 h")
            assert await mp.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "débordement 390"
            await mp.get_by_test_id("formule-vtc").screenshot(path=str(SHOTS / "mobile.png"))
            print("7 ok: téléphone 390 px sans débordement")
            assert not inattendus, inattendus
            print("réseau: enregistrements fictifs =", len(envois), "; autres appels fictifs =", sorted(set(ecritures)), "; aucun appel réel")
        except Exception:
            print("FAILED at", page.url); print((await page.locator("body").aria_snapshot())[:6000])
            await page.screenshot(path=str(SHOTS / "failure.png")); raise
        finally:
            await browser.close()
asyncio.run(main())
