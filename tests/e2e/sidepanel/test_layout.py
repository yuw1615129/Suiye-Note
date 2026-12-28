from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add');t.evaluate(r"change('# 第一章\n正文\n## 子标题\n内容');body.setSelectionRange(6,8)")
  assert t.evaluate('save()')
  t.click('#outlineTab');t.locator('.outlineRow').last.locator('button').last.click()
  assert t.evaluate('body.selectionStart===6&&body.selectionEnd===8')
  t.click('#notesTab')
  t.locator('#libGrip').press('ArrowRight')
  assert t.evaluate("layoutPreference('libraryWidth')==='260'")
  q=c.new_page();q.set_default_timeout(4000);q.goto(url.replace('index.html','panel.html'))
  q.click('#sideOutline');q.locator('#sideTree').get_by_role('button',name='子标题',exact=True).click()
  q.click('#panelEdit .cm-content');q.keyboard.insert_text('我的侧栏草稿')
  t.evaluate("change('工作台更新');save()")
  q.click('#saveSide')
  expect(q.locator('[role=alert]')).to_be_visible()
  assert t.evaluate("body.value==='工作台更新'")
  assert not errors,errors
 finally:c.close()
