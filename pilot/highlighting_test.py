from playwright.sync_api import sync_playwright,expect
from harness.common import start,wait_state
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  q=c.new_page()
  q.goto(url.replace('index.html','panel.html'))
  wait_state(q,'!!panelService.windowId')
  page=c.new_page()
  page.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body='<title>回访</title><p style="margin:120px 50px;font-size:24px">阅读测试文字与更多</p>'))
  page.goto('https://api.deepseek.com/article')
  def inject():
   q.evaluate("""async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.scripting.executeScript({target:{tabId:tab.id},files:['float.js']})}""")
  inject()
  def clip():
   page.mouse.move(59,133);page.mouse.down();page.mouse.move(190,133,steps=10);page.mouse.up()
   x,y=page.evaluate("()=>{const r=getSelection().getRangeAt(0).getBoundingClientRect();return [r.left+32,r.top-25]}")
   page.mouse.click(x,y)
   expect(q.locator('#count')).to_contain_text('1 条摘录')
  clip()
  assert q.evaluate("pageMatches('https://api.deepseek.com/article').length===1")
  marked="CSS.highlights.get('suiye-live')?.size===1"
  page.wait_for_function(marked,timeout=2500)
  q.locator('#markPrefs summary').click()
  q.locator('#autoMark').check()
  wait_state(q,"!document.querySelector('#autoMark').disabled && document.querySelector('#autoMark').checked")
  page.bring_to_front()
  page.reload()
  inject()
  page.wait_for_function("CSS.highlights.get('suiye-page')?.size===1",timeout=3000)
  q.evaluate("panelService.pageAction('toggle')")
  page.wait_for_function("!CSS.highlights.has('suiye-page')",timeout=2500)
  page.reload()
  page.evaluate("document.body.insertAdjacentHTML('beforeend','<input type=password>')")
  inject()
  page.wait_for_timeout(300)
  assert not page.evaluate("CSS.highlights.has('suiye-page')")
  page.goto('https://api.deepseek.com/other')
  inject()
  page.wait_for_timeout(300)
  assert not page.evaluate("CSS.highlights.has('suiye-page')")
  assert not errors,errors
 finally:c.close()
