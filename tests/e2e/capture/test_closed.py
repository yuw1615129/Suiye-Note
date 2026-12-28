from harness.common import start
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  src='https://api.deepseek.com/article?id=123'
  t.click('#add')
  assert t.evaluate("s=>{change(s);return save()}",'> 原文摘录自 [示例]('+src+')\n> 高亮测试\n\n我的想法：不传入网页')
  t.evaluate('chrome.storage.local.set({autoMark:true})')
  t.click('#safety');t.click('#storageTools summary')
  t.once('dialog',lambda d:d.accept())
  with t.expect_navigation():t.click('#switchStore')
  t.wait_for_selector('nav button')
  assert t.evaluate('NoteDB.active')
  page=c.new_page()
  page.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body='<p>高亮测试</p>'))
  page.goto(src)
  t.close()
  w=c.service_workers[0]
  def inject():
   w.evaluate("""async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.scripting.executeScript({target:{tabId:tab.id},files:['float.js']})}""")
  inject()
  page.wait_for_function("CSS.highlights.get('suiye-page')?.size===1",timeout=4200)
  assert '不传入网页' not in page.content()
  page.wait_for_timeout(500)
  assert w.evaluate("chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']}).then(a=>!a.length)")
  w.evaluate("chrome.storage.local.set({autoMark:false})")
  page.reload();inject();page.wait_for_timeout(500)
  assert not page.evaluate("CSS.highlights.has('suiye-page')")
  assert not errors
 finally:c.close()
