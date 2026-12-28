from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as p:
 c=p.chromium.launch_persistent_context('',channel='chrome',headless=True,args=['--enable-unsafe-extension-debugging'],ignore_default_args=['--disable-extensions'],viewport={'width':1320,'height':820})
 s=c.browser.new_browser_cdp_session()
 ext=s.send('Extensions.loadUnpacked',{'path':str(Path.cwd()/'ext')})['id']
 t=c.new_page()
 errors=[]
 t.on('pageerror',lambda e:print(e))
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.set_default_timeout(2500)
 url='chrome-extension://'+ext+'/index.html'
 t.goto(url)
 t.wait_for_selector('nav button')
 t.click('#add')
 e=t.locator('.cm-content')
 e.click()
 value=lambda:t.evaluate('body.value')
 t.fill('#title','本周阅读与行动')
 md='## 阅读计划\n\n- [x] 整理网页摘录\n- [ ] 核对关键结论\n- [ ] 写下自己的理解\n\n## 阅读笔记\n\n- 用 **一句话** 概括观点，标记 *待验证* 的内容。\n- 把 ~~旧方案~~ 换成新的思路，用 '+chr(96)+'Ctrl+B'+chr(96)+' 加粗。\n\n1. 阅读 [原始资料](https://example.org/)\n2. 记录判断依据\n\n> 下次阅读时，先从上次留下的问题开始。\n\n'
 e.click()
 t.keyboard.insert_text(md)
 t.locator('.taskBox').first.wait_for()
 print(e.inner_text())
 assert t.locator('.taskBox').count()==3
 for cls in ['italicText','strikeText','codeText','linkText','boldText','doneText','listSymbol']:
  assert t.locator('.'+cls).count(),cls
 assert t.locator('.linkText').get_attribute('data-note-url')=='https://example.org/'
 t.evaluate('body.scrollTop=0')
 t.click('#title')
 t.wait_for_timeout(300)
 t.screenshot(path='screenshots/workbench.png')
 t.locator('.taskBox').nth(1).click()
 expected=md.replace('[ ]','[x]',1)
 print(value()[:60])
 assert value()==expected
 t.click('#undo')
 assert value()==md
 t.evaluate('body.focus()')
 t.keyboard.press('Control+y')
 assert value()==expected
 t.reload()
 t.wait_for_selector('.cm-content')
 assert value()==expected
 t.locator('#sourceMode').click()
 assert not t.locator('.taskBox').count() and '~~旧方案~~' in e.inner_text()
 t.get_by_text('完整预览',exact=True).click()
 assert t.inner_text('#read del')=='旧方案'
 (t.locator('#modes button.active') if t.locator('#outlineTab').count() else t.get_by_text('正文',exact=True)).click()
 t.evaluate(r"change('~~~\n- [ ] literal\n~~~\n\n- [ ] real\n\nend')")
 assert t.locator('.taskBox').count()==1
 t.locator('.taskBox').click()
 assert '- [ ] literal' in value() and '- [x] real' in value()
 t.evaluate("change('- [ ] ');body.focus();body.setSelectionRange(6,6)")
 t.keyboard.insert_text('测试')
 t.keyboard.press('Enter')
 print(repr(value()))
 assert value()=='- [ ] 测试\n- [ ] '
 t.evaluate("change('Title');body.setSelectionRange(0,5)")
 t.select_option('#format select',index=2)
 assert value()=='## Title'
 t.evaluate("body.setSelectionRange(3,8)")
 t.click('[aria-label="删除线"]')
 assert value()=='## ~~Title~~'
 assert not errors,errors
 c.close()
