from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.close()
  q=c.new_page();q.goto(url.replace('index.html','panel.html'))
  q.set_default_timeout(4500)
  wait_state(q,'!!panelService.windowId')
  assert q.is_enabled('#captureNow')
  win=q.evaluate('windowId')
  w=c.service_workers[0]
  for text in ['第一条','第二条']:
   assert w.evaluate("([win,s])=>queueClip(s,'https://example.org/post','网页笔记',false,win)",[win,text])
  assert q.locator('#target option').count()==1
  expect(q.locator('#count')).to_contain_text('2 条摘录')
  assert not any(x.url.startswith(url) for x in c.pages)
  q.click('#captureNow')
  expect(q.locator('#status')).to_contain_text('无法访问')
  assert not errors,errors
 finally:c.close()
