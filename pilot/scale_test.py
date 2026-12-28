from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 with p.chromium.launch_persistent_context('',channel='chrome',headless=True,args=['--enable-unsafe-extension-debugging'],ignore_default_args=['--disable-extensions']) as c:
  eid=c.browser.new_browser_cdp_session().send('Extensions.loadUnpacked',{'path':str(Path.cwd()/'ext')})['id']
  url='chrome-extension://'+eid+'/'
  q=c.new_page();q.set_default_timeout(6000)
  q.goto(url+'index.html')
  q.click('#safety');q.click('#storageTools summary');q.click('#measureSpace')
  expect(q.locator('#spaceReport')).to_contain_text('MiB')
  q.goto(url+'panel.html');q.wait_for_selector('#captureNow:enabled')
  for size in (100,1000,10000):
   r=q.evaluate("""size=>{
    for(let i=0;i<size;i++)localStorage.setItem('suiye-lab:'+i,JSON.stringify({id:String(i),title:'test '+i,body:'body',time:i+1}))
    resetSources()
    let start=performance.now()
    refresh('0')
    const cold=performance.now()-start
    const original=Storage.prototype.getItem
    let reads=0
    try{
     Storage.prototype.getItem=function(k){reads++;return original.call(this,k)}
     start=performance.now()
     for(let j=0;j<50;j++)refresh(String(j))
     return {size,cold,warm50:performance.now()-start,reads,totalUnits}
    }finally{Storage.prototype.getItem=original}
   }""",size)
   print(r)
   assert r['reads']<=55 and r['totalUnits']>size*30
