from playwright.sync_api import sync_playwright,expect
from harness.common import start,wait_state

with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.set_default_timeout(4000)
  t.click('#add')
  t.fill('#title','临时笔记')
  t.fill('#title','删除目标')
  wait_state(t,'!dirty')
  a=t.locator('.noteMore[aria-label="管理笔记 删除目标"]')
  for ok in (False,True):
   a.click()
   with t.expect_event('dialog') as confirmation:
    t.once('dialog',lambda d,decision=ok:d.accept() if decision else d.dismiss())
    t.click('#moveTrash')
   assert '删除目标' in confirmation.value.message
   expect(t.locator('#vault')).to_be_hidden()
   expect(a).to_have_count(0 if ok else 1)
  q=c.new_page()
  q.goto(url.replace('index.html','panel.html'))
  q.set_default_timeout(4500)
  wait_state(q,'panelService.windowId!=null')
  reader=c.new_page()
  reader.goto('data:text/html,reader')
  reader.bring_to_front()
  def active(page):
   wait_state(page,'document.visibilityState==="visible"')
  def open_work():
   q.evaluate("document.getElementById('open').click()")
   active(t)
   assert len([x for x in c.pages if x.url.startswith(url)])==1
  open_work()
  t.click('#backPage')
  active(reader)
  open_work()
  q.evaluate("document.getElementById('open').click()")
  active(reader)
  t.bring_to_front()
  t.click('#trashHub')
  expect(t.locator('#trashNote')).to_be_visible()
  t.click('#closeVault')
  row=t.locator('.noteMore').first
  row.click()
  box=t.locator('#noteActions').bounding_box()
  assert box['x']>=row.bounding_box()['x']
  t.mouse.click(10,10)
  expect(t.locator('#noteActions')).to_be_hidden()
  t.locator('nav button').first.click(button='right')
  t.click('[value="rename"]')
  wait_state(t,"document.activeElement.id==='title'")
  t.fill('#title','误摘测试')
  t.evaluate(r"change('> 原文摘录自 [a](https://example.org/)\n\n> 摘录原文\n\n个人想法')")
  wait_state(t,'!dirty')
  q.bring_to_front()
  q.reload()
  q.click('.clipActions summary')
  q.click('.removeClip')
  q.click('#panelOK')
  expect(q.locator('main')).not_to_contain_text('摘录原文')
  expect(q.locator('main')).to_contain_text('个人想法')
  q.click('#undoClip')
  expect(q.locator('main')).to_contain_text('摘录原文')
  assert not errors,errors
 finally:c.close()
