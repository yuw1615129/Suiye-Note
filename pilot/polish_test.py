from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add')
  t.evaluate(r"change('原文');change('> 原文摘录自 [文章](https://example.org/abc)\n\n> 文章内容')")
  t.click('#undo');t.click('#redo')
  assert t.evaluate("body.value.includes('文章内容')&&save()")
  q=c.new_page();q.set_default_timeout(5000);q.goto(url.replace('index.html','panel.html'))
  q.set_viewport_size({'width':320,'height':650})
  q.locator('.clipActions').get_by_text('添加想法',exact=True).click()
  q.fill('#panelDialog textarea','阅读批注')
  q.click('#panelOK')
  expect(q.locator('main')).to_contain_text('我的想法：阅读批注')
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth')
  q.locator('.clipActions').get_by_text('问 AI',exact=True).click()
  expect(q.locator('.chatChip')).to_contain_text('摘录内容')
  assert not errors,errors
 finally:c.close()
