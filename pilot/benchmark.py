from pathlib import Path
from release_inputs import version
import statistics,sys,tempfile,zipfile
from playwright.sync_api import sync_playwright
def bench(p,ext,label):
 with p.chromium.launch_persistent_context('',channel='chrome',headless=True,args=['--enable-unsafe-extension-debugging'],ignore_default_args=['--disable-extensions'],viewport={'width':320,'height':650}) as c:
  eid=c.browser.new_browser_cdp_session().send('Extensions.loadUnpacked',{'path':str(ext.resolve())})['id']
  t=c.new_page()
  errors=[]
  t.on('pageerror',lambda e:errors.append(str(e)))
  url='chrome-extension://'+eid+'/panel.html'
  t.goto(url)
  t.evaluate(r"""()=>{for(let i=0;i<30;i++)localStorage.setItem('suiye-lab:'+i,JSON.stringify({id:String(i),time:i+1,title:'阅读笔记 '+i,body:'> 原文摘录自 [参考](https://example.org/doc)\n> 内容 '+i}))}""")
  cd=c.new_cdp_session(t)
  samples=[]
  for i in range(7):
   t.add_init_script("""new MutationObserver((_,obs)=>{if(document.querySelector('#target option')){window.readyAt=performance.now();obs.disconnect()}}).observe(document,{childList:true,subtree:true})""") if not i else None
   t.reload()
   t.wait_for_selector('#target option',state='attached')
   t.evaluate("chrome.tabs.query=async()=>[{windowId,id:22,url:'https://example.org/doc'}]")
   t.click('#pageView')
   t.wait_for_selector('#matches article:nth-child(30)')
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
   cd.send('HeapProfiler.collectGarbage')
   samples.append((t.evaluate('readyAt'),round(cd.send('Runtime.getHeapUsage')['usedSize']/1024)))
  assert not errors,errors
  print(label, samples,'medians',list(map(statistics.median,zip(*samples))))
  t.screenshot(path=label+'.png')
with sync_playwright() as p:
 bench(p,Path('../ext'),'stable')
 if len(sys.argv)>1:bench(p,Path(sys.argv[1]),'vue')
 else:
  with tempfile.TemporaryDirectory() as d:
   with zipfile.ZipFile(f'build/Suiye-Vue-Pilot-{version}.zip') as z:z.extractall(d)
   bench(p,Path(d),'vue')
