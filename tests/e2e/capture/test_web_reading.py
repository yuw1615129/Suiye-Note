"""Browser interaction against a fully intercepted article on an already permitted origin."""
from playwright.sync_api import sync_playwright,expect
from harness.common import start,wait_state
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.close()
  q=c.new_page()
  q.set_default_timeout(5000)
  q.goto(url.replace('index.html','panel.html'))
  wait_state(q,'!!panelService.windowId')
  page=c.new_page()
  page.set_default_timeout(4000)
  page.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body='<title>阅读实验</title><p style="margin:120px 50px;font-size:24px">阅读测试文字</p>'))
  page.goto('https://api.deepseek.com/article')
  page.bring_to_front()
  page.evaluate("getSelection().selectAllChildren(document.querySelector('p'))")
  q.evaluate("panelService.pageAction('clip')")
  expect(q.locator('#count')).to_contain_text('1 条摘录')
  for _ in range(2):
   q.evaluate("async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.scripting.executeScript({target:{tabId:tab.id},files:['float.js']})}")
  q.evaluate("panelService.pageAction('probe')")
  expect(q.locator('#floatToggle')).to_have_attribute('aria-pressed','true')
  page.evaluate("getSelection().removeAllRanges()")
  page.mouse.move(59,133);page.mouse.down();page.mouse.move(190,133,steps=10);page.mouse.up()
  rect=page.evaluate("()=>{const r=getSelection().getRangeAt(0).getBoundingClientRect();return [r.left+32,r.top-25]}")
  assert page.evaluate("getSelection().toString().length>0")
  page.mouse.click(*rect)
  expect(q.locator('#count')).to_contain_text('2 条摘录')
  assert q.evaluate("lastReceipt && read(selected).body.includes('阅读')")
  assert q.evaluate('''async()=>new Promise(resolve=>handleReceipt({type:'undoReceipt',id:lastReceipt.id},{id:chrome.runtime.id},resolve,()=>refresh()))''')
  expect(q.locator('#count')).to_contain_text('1 条摘录')
  assert page.evaluate("document.visibilityState==='visible'")
  page.evaluate("document.body.insertAdjacentHTML('beforeend','<input type=password>')")
  q.evaluate("panelService.pageAction('clip')")
  expect(q.locator('#status')).to_contain_text('敏感页面')
  assert not errors,errors
 finally:c.close()
