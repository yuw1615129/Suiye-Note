from pathlib import Path

def start(p):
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
 # The workspace DOM can be ready before Chrome attaches the extension worker.
 worker_url='chrome-extension://'+ext+'/worker.js'
 if not any(w.url==worker_url for w in c.service_workers):
  with c.expect_event('serviceworker',predicate=lambda w:w.url==worker_url,timeout=10000):
   t.evaluate("()=>{void chrome.runtime.sendMessage({type:'testWorkerReady'}).catch(()=>{})}")
 return c,t,url,errors

def wait_state(page, expression, timeout_ms=2500):
 # Poll from Playwright instead of running an eval-based predicate inside MV3.
 from time import monotonic
 deadline=monotonic()+timeout_ms/1000
 while not page.evaluate(expression):
  if monotonic()>=deadline:
   raise TimeoutError('State not observed: '+expression)
  page.wait_for_timeout(30)
