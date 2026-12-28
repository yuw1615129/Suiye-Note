"""0.8.4 — simulate lost broadcasts, wrong targets, and the two independent consumers."""
from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  win=t.evaluate("chrome.windows.getCurrent().then(w=>w.id)")
  def enqueue(id,target,auto=False):
   t.evaluate("""([w,id,target,auto])=>store.set({[id]:{id,target,pinned:true,auto,windowId:w,
    source:{name:'阅读文章',url:'https://example.org/read'},body:id,time:Date.now()}})""",[win,id,target,auto])
  enqueue('missing','deleted')
  expect(t.locator('#notice')).to_contain_text('侧栏')
  q=c.new_page();q.set_default_timeout(4500);q.goto(url.replace('index.html','panel.html'))
  q.click('#pending button')
  expect(q.locator('#status')).to_contain_text('请先新建')
  q.click('#new');q.fill('#panelDialog textarea','收集目标');q.click('#panelOK')
  q.click('#pending button');q.click('#panelOK')
  expect(q.locator('#count')).to_contain_text('1 条')
  dest=q.input_value('#target')
  q.click('#new');q.fill('#panelDialog textarea','另一篇');q.click('#panelOK')
  expect(q.locator('#target option:checked')).to_have_text('另一篇')
  other=q.input_value('#target')
  wait_state(t,"current.title==='另一篇'")
  q.select_option('#target',dest)
  wait_state(t,"current.title==='收集目标'")
  q.click('#toggle');expect(q.locator('#target')).to_be_disabled()
  t.bring_to_front()
  t.locator('nav button').filter(has_text='另一篇').first.click()
  wait_state(t,"current.title==='另一篇'")
  t.fill('#title','另一篇已修改');wait_state(t,'!dirty')
  assert q.input_value('#target')==dest
  q.close()
  assert c.service_workers[0].evaluate("w=>queueClip('固定目标测试','https://example.org','网页',true,w)",win)
  enqueue('no-message',dest)
  wait_state(t,"JSON.parse(localStorage.getItem(prefix+'"+dest+"')).clips.length===3")
  enqueue('no-message',dest)
  wait_state(t,"store.get('no-message').then(x=>!x['no-message'])")
  assert t.evaluate("id=>JSON.parse(localStorage.getItem(prefix+id)).clips.length",dest)==3
  assert t.evaluate("current.id") == other
  assert not errors,errors
 finally:c.close()
