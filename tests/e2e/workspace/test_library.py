from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as p:
 c=p.chromium.launch_persistent_context('',channel='chrome',headless=True,args=['--enable-unsafe-extension-debugging'],ignore_default_args=['--disable-extensions'],viewport={'width':1320,'height':820})
 s=c.browser.new_browser_cdp_session()
 ext=s.send('Extensions.loadUnpacked',{'path':str(Path.cwd()/'ext')})['id']
 t=c.new_page()
 errors=[]
 t.on('pageerror',lambda e:print(e))
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.set_default_timeout(2500)
 url='chrome-extension://'+ext+'/index.html'
 t.goto(url)
 t.wait_for_selector('nav button')
 assert '- [ ]' not in t.inner_text('nav')
 t.select_option('#filter',index=2)
 assert t.locator('nav button').count()==4
 t.select_option('#filter',index=0)
 t.wait_for_timeout(250)
 t.screenshot(path='screenshots/library.png')
 t.click('#closeLibrary')
 assert not t.is_visible('aside')
 assert not t.is_visible('#assistant')
 t.reload()
 t.wait_for_selector('#toggleLibrary')
 assert not t.is_visible('aside') and not t.is_visible('#assistant')
 t.screenshot(path='screenshots/reading.png')
 t.click('#zen');t.keyboard.press('Escape')
 assert not t.is_visible('aside')
 t.click('#toggleLibrary')
 t.click('#add')
 t.evaluate(r"change('## test\n\n'+'writing\n'.repeat(65));capture({id:'one',time:100,body:'first',source:{name:'test',url:'https://example.org'}})")
 t.click('#locate')
 t.wait_for_timeout(400)
 assert t.locator('.sourceHead').first.bounding_box()['y']<800
 t.once('dialog',lambda d:d.dismiss())
 t.set_input_files('#file',dict(name='note.md',mimeType='text/plain',buffer=b'not imported'))
 t.locator('#status').filter(has_text='取消').wait_for()
 assert not t.evaluate("notes.some(n=>n.body==='not imported')")
 for width in [1440,1024,760,390]:
  t.set_viewport_size({'width':width,'height':820})
  t.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
  for i in range(2):
   t.click('#closeLibrary' if t.is_visible('aside') else '#toggleLibrary')
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 assert not errors,errors
 print('library pass')
 c.close()
