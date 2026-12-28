from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as p:
 from harness.common import start
 c,t,url,errors=start(p)
 t.locator('nav button').filter(has_text='本周阅读清单').click()
 t.screenshot(path='screenshots/checklist-035.png')
 t.keyboard.press('Alt+b')
 assert t.is_hidden('#library')
 t.keyboard.press('Alt+b')
 t.click('#add')
 for md,expected in [('3. A\nB','3. A\n4. B'),('3. A\n\nB','3. A\n\n1. B'),('  6. A\n  B','  6. A\n  7. B'),('3. A\n  B','3. A\n  1. B')]:
  t.evaluate("s=>{change(s);body.setSelectionRange(s.length,s.length)}",md)
  if t.locator('#listKind').count():t.select_option('#listKind',label='有序列表')
  else:t.locator('#format button[aria-label="有序列表"]').click()
  assert t.evaluate('body.value')==expected
  t.click('#undo')
  assert t.evaluate('body.value')==md
 t.evaluate(r"""()=>{change('> 原文摘录自 [test](https://example.org/)\n\n> snippet\n\n- [x] task');list();window.row=$('nav button');window.cached=quotes(current.body)}""")
 assert t.evaluate("cached.length===1&&quotes(body.value)===cached")
 t.fill('#title','已改名')
 assert t.evaluate("quotes(body.value)===cached")
 t.evaluate("list()")
 assert t.evaluate("row===$('nav button')&&row.title==='已改名'")
 t.evaluate("change('no sources');list()")
 assert t.evaluate("!quotes(body.value).length&&el('progress').hidden&&!row.textContent.includes('example.org')")
 t.click('#undo')
 assert t.evaluate("quotes(body.value).length===1&&!el('progress').hidden")
 t.select_option('#filter',index=3)
 assert t.evaluate("row.isConnected")
 t.fill('#search','nothing.matches.this')
 assert not t.locator('nav button').count()
 t.fill('#search','')
 assert t.evaluate("row.isConnected")
 t.evaluate(r"""()=>{change('## title\n\ncontent\n\n'.repeat(80));body.setSelectionRange(3,6);switchView(3);read.scrollTop=400;switchView(2);switchView(3)}""")
 assert t.evaluate('read.scrollTop===400&&body.selectionStart===3&&body.selectionEnd===6')
 assert not errors,errors
 print('list numbering, undo, cache, filter, selection, scroll passed')
 c.close()
