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
 t.click('#assist')
 t.click('#add')
 e=t.locator('.cm-content')
 e.click()
 value=lambda:t.evaluate('body.value')
 t.evaluate(r"""()=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}})
  change('## 读书笔记')
  for(const id of ['a','b'])capture({id,time:Date.now(),body:id+' first\nsecond',source:{name:'test',url:'https://example.org/article'}})
 }""")
 orig=value()
 t.click('#title')
 t.locator('.clipControls button:has-text("收起")').first.click()
 print(e.inner_text())
 assert 'a first' not in e.inner_text() and 'b first' in e.inner_text()
 assert value()==orig
 t.locator('.clipControls button:has-text("复制")').first.click()
 assert t.evaluate('window.copied')=='a first\nsecond'
 with t.expect_download() as d:t.select_option('#export',index=1)
 assert orig in d.value.path().read_text(encoding='utf-8-sig')
 t.get_by_text('展开',exact=True).click()
 assert 'a first' in e.inner_text()
 t.locator('.clipControls button:has-text("收起")').first.click()
 t.locator('#sourceMode').click()
 assert 'a first' in e.inner_text()
 (t.locator('#sourceMode') if t.locator('#outlineTab').count() else t.get_by_text('正文',exact=True)).click()
 t.click('#zen')
 assert not t.is_visible('aside') and not t.is_visible('#assistant')
 t.keyboard.press('Escape')
 assert t.is_visible('aside') and t.is_visible('#assistant')
 t.click('#more')
 t.get_by_text('插入表格',exact=True).click()
 assert '| 项目 |' in value()
 t.click('#undo')
 assert value()==orig
 t.reload()
 t.wait_for_selector('.cm-content')
 assert value()==orig
 t.evaluate("change('');body.focus()")
 t.keyboard.type('/')
 t.locator('.slashBar').get_by_text('待办',exact=True).click()
 assert value()=='- [ ] '
 t.evaluate(r"change('## 第一章\n一段文字\n### 子标题\n子内容\n## 第二章\n结尾')")
 t.get_by_role('button',name='文档目录',exact=True).click()
 t.locator('[title="折叠章节"]').first.click()
 assert '子内容' not in e.inner_text() and '结尾' in e.inner_text()
 t.locator('[title="展开章节"]').first.click()
 assert '子内容' in e.inner_text()
 assert not errors,errors
 print('fold tests passed')
 c.close()
