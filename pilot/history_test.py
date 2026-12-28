from harness.common import wait_state
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with TemporaryDirectory() as profile,sync_playwright() as p:
 c=p.chromium.launch_persistent_context(profile,channel='chrome',headless=True,args=['--enable-unsafe-extension-debugging'],ignore_default_args=['--disable-extensions'])
 eid=c.browser.new_browser_cdp_session().send('Extensions.loadUnpacked',{'path':str(Path.cwd()/'ext')})['id']
 url='chrome-extension://'+eid+'/index.html'
 errors=[]
 t=c.new_page();t.on('pageerror',lambda e:errors.append(str(e)))
 t.set_default_timeout(5000);t.goto(url);t.wait_for_selector('nav button')
 try:
  c.route('https://api.deepseek.com/**',lambda r:r.fulfill(json={'choices':[{'message':{'content':'研究回答'}}]}))
  t.click('#add');t.fill('#title','研究主题');wait_state(t,'!dirty')
  t.click('#assist');t.click('#chatMode');t.evaluate("token='temporary-mock'")
  t.fill('#chatInput','研究问题');t.click('#directSend');expect(t.locator('.chatA')).to_have_text('研究回答')
  t.click('#chatLibrary summary');expect(t.locator('.resumeChat')).to_have_count(0)
  t.once('dialog',lambda d:d.accept());t.click('#saveChat')
  expect(t.locator('.resumeChat')).to_have_count(1)
  q=c.new_page();q.goto(url.replace('index.html','panel.html'));q.set_default_timeout(5000)
  q.click('#askSide');q.click('#chatLibrary summary');q.click('.resumeChat')
  expect(q.locator('.chatA')).to_have_text('研究回答')
  t.fill('#chatInput','第二轮');t.click('#directSend')
  expect(q.locator('.chatA')).to_have_count(2)
  q.fill('#chatInput','保留跨页草稿')
  t.fill('#chatLibrary input:first-of-type','已更新');t.click('#saveChat')
  expect(t.locator('.resumeChat')).to_contain_text('已更新')
  expect(q.locator('#chatInput')).to_have_value('保留跨页草稿')
  q.click('#deleteChat');q.click('#panelOK')
  expect(q.locator('.quickChat')).to_contain_text('未覆盖')
  t.reload();t.click('#chatMode');t.click('#chatLibrary summary');t.click('.resumeChat')
  expect(t.locator('.chatA')).to_have_count(2)
  t.once('dialog',lambda d:d.accept());t.click('#deleteChat');t.click('#chatLibrary summary')
  expect(t.locator('.resumeChat')).to_have_count(0)
  assert not errors,errors
 finally:c.close()
