from playwright.sync_api import sync_playwright,expect
from harness.common import wait_state
from pathlib import Path
from tempfile import TemporaryDirectory
def start(p,profile):
 c=p.chromium.launch_persistent_context(profile,channel='chrome',headless=True,args=['--enable-unsafe-extension-debugging'],ignore_default_args=['--disable-extensions'])
 s=c.browser.new_browser_cdp_session()
 eid=s.send('Extensions.loadUnpacked',{'path':str(Path.cwd()/'ext')})['id']
 t=c.new_page()
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 url='chrome-extension://'+eid+'/index.html'
 t.goto(url);t.wait_for_selector('nav button')
 return c,t,url,errors

with TemporaryDirectory() as profile,sync_playwright() as p:
 c,t,url,errors=start(p,profile)
 try:
  t.set_default_timeout(5000)
  t.click('#add');t.fill('#title','镜像笔记')
  wait_state(t,'!dirty')
  t.evaluate("""async()=>{
   localStorage.setItem('suiye.project.v1.'+current.id,'项目甲')
   localStorage.setItem('suiye.prompt.v1.demo',JSON.stringify({name:'测试',prompt:'摘要'}))
   window.handle=await (await navigator.storage.getDirectory()).getFileHandle('demo.json',{create:true})
   window.showSaveFilePicker=async()=>handle
  }""")
  assert t.evaluate('''async()=>{
   const first=await handle.createWritable({mode:'exclusive'})
   try{const second=await handle.createWritable({mode:'exclusive'});await second.abort();return false}
   catch(e){return e.name==='NoModificationAllowedError'}
   finally{await first.abort()}
  }''')
  t.click('#safety');t.click('#diskSettings summary')
  t.check('#diskRemember');t.select_option('#diskScope','full')
  t.click('#diskToggle')
  expect(t.locator('#diskState')).to_contain_text('已写入')
  t.reload()
  t.click('#safety');t.click('#diskSettings summary')
  expect(t.locator('#diskState')).to_contain_text('已写入')
  t.click('#closeVault')
  t.fill('#title','刷新后')
  t.evaluate("async()=>{window.handle=await (await navigator.storage.getDirectory()).getFileHandle('demo.json')}")
  wait_state(t,"handle.getFile().then(x=>x.text()).then(x=>x.includes('刷新后'))",6000)
  data=t.evaluate("handle.getFile().then(x=>x.text()).then(JSON.parse)")
  assert data['format']=='suiye-lab-2' and data['notes'][0]['project']=='项目甲' and data['prompts'][0]['name']=='测试'
  t.evaluate("""async()=>{const s=await handle.createWritable();await s.write('external');await s.close()}""")
  t.click('#safety');t.click('#diskNow')
  expect(t.locator('#diskState')).to_contain_text('已阻止覆盖')
  assert t.evaluate("handle.getFile().then(x=>x.text())")=='external'
  t.click('#diskToggle')
  expect(t.locator('#diskState')).to_contain_text('已停止')
  t.reload()
  expect(t.locator('#diskToggle')).to_be_enabled()
  assert not t.is_checked('#diskRemember')
  assert not errors,errors
 finally:c.close()
