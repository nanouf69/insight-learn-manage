import asyncio,re,subprocess
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright
Path('/tmp/browser/course-mp4').mkdir(parents=True,exist_ok=True)
subprocess.run(['ffmpeg','-y','-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=640x360:rate=24','-t','2','-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','/tmp/browser/course-mp4/fixture.mp4'],check=True)
mp4=Path('/tmp/browser/course-mp4/fixture.mp4').read_bytes()
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for w in [390,1280]:
   context=await browser.new_context(viewport={'width':w,'height':844 if w==390 else 1800})
   uploads=[]
   async def transport(route):
    u=urlparse(route.request.url)
    if u.hostname in ['localhost','127.0.0.1']:
     await route.continue_();return
    if '/storage/v1/object/sign/' in u.path and route.request.method=='POST':
     await route.fulfill(json={'signedURL':'/object/sign/cours-fichiers/vtc/videos/fixture.mp4?token=fixture'});return
    if '/storage/v1/object/sign/' in u.path and route.request.method=='GET':
     r=route.request.headers.get('range',''); m=re.match(r'bytes=(\d+)-(\d*)',r)
     if m:
      start=int(m[1]);end=int(m[2]) if m[2] else len(mp4)-1
      await route.fulfill(status=206,body=mp4[start:end+1],headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Range':f'bytes {start}-{end}/{len(mp4)}'})
     else:await route.fulfill(body=mp4,headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes'})
     return
    if '/storage/v1/object/cours-fichiers/' in u.path and route.request.method=='POST':
     uploads.append(u.path)
     await route.fulfill(json={'Key':'cours-fichiers/fixture.mp4','Id':'fixture-object'});return
    await route.abort()
   await context.route('**/*',transport)
   page=await context.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   await page.goto('http://localhost:8080/src/test/course-video-browser/harness.html',wait_until='domcontentloaded')
   await page.get_by_role('button',name='Ajouter une vidéo MP4',exact=True).first.wait_for(timeout=20000)
   await page.wait_for_timeout(4000)
   baseline=await page.evaluate('window.getTestSaved()')
   await page.get_by_label('Choisir une vidéo MP4').first.set_input_files('/tmp/browser/course-mp4/fixture.mp4')
   await page.wait_for_function('window.getTestSaved().cours.some(c=>c.fichiers?.some(f=>f.nom==="fixture.mp4"))',timeout=15000)
   assert len(uploads)==1,uploads
   saved=await page.evaluate('window.getTestSaved()')
   assert saved['exercices']==baseline['exercices'], 'exercices modifiés'
   for c in baseline['cours']:
    after=next(x for x in saved['cours'] if x['id']==c['id'])
    assert {k:v for k,v in c.items() if k!='fichiers'}=={k:v for k,v in after.items() if k!='fichiers'}, 'cours modifié hors fichiers'
   await page.get_by_role('link',name='fixture.mp4',exact=True).locator('..').get_by_role('button',name='Aperçu',exact=True).click()
   video=page.get_by_role('dialog').locator('video')
   await page.wait_for_function('document.querySelector("[role=dialog] video")?.readyState>=2',timeout=15000)
   await video.evaluate('(v)=>v.play()')
   await page.wait_for_timeout(800)
   assert await video.evaluate('(v)=>v.currentTime')>0
   await video.evaluate('(v)=>v.pause()')
   await page.get_by_role('dialog').screenshot(path=f'/tmp/browser/course-mp4/admin-{w}.png')
   assert await page.get_by_role('dialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth')
   await page.goto('http://localhost:8080/src/test/course-video-browser/harness.html?student=1',wait_until='domcontentloaded')
   await page.wait_for_timeout(1500)
   await page.screenshot(path=f'/tmp/browser/course-mp4/learner-start-{w}.png')
   video=page.locator('video')
   await video.wait_for(timeout=15000)
   await page.wait_for_function('document.querySelector("video")?.readyState>=2',timeout=15000)
   await page.wait_for_timeout(1000)
   before=await page.evaluate('JSON.stringify(window.testCalls.filter(c=>/completion|submit|answer|pages/.test(c.name)))')
   await video.evaluate('(v)=>v.play()')
   await page.wait_for_timeout(2500)
   assert await video.evaluate('(v)=>v.ended')
   after=await page.evaluate('JSON.stringify(window.testCalls.filter(c=>/completion|submit|answer|pages/.test(c.name)))')
   assert before==after,(before,after)
   await video.screenshot(path=f'/tmp/browser/course-mp4/learner-{w}.png')
   assert await video.evaluate('(v)=>v.getAttribute("playsinline")') is not None
   assert not errors,errors
   print(f'PASS {w}px : dépôt fictif, sauvegarde par écran réel et lecture admin/apprenant ; fin vidéo sans nouvelle progression.')
   await context.close()
  await browser.close()
asyncio.run(main())
