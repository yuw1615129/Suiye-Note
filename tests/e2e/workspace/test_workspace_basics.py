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
 md='## 标题\n\n**重点**\n\n> 引用\n\n结束'
 t.keyboard.insert_text(md)
 assert value()==md
 t.fill('#title','随页摘录 · 即时编辑')
 t.evaluate(r"""change('## 从阅读到笔记\n\n选中网页原文，写下自己的 **关键判断**。\n\n> 好的笔记，让下一次阅读有一个起点。\n\n## 下一步\n\n点击标题或加粗文字，可以直接修改 Markdown。\n\n')""")
 t.screenshot(path='screenshots/preview.png')
 t.click('#undo')
 assert value()==md
 t.reload()
 t.wait_for_selector('.cm-content')
 assert value()==md
 t.evaluate('body.focus()')
 assert '##' not in e.inner_text() and '**' not in e.inner_text() and '>' not in e.inner_text()
 t.evaluate('body.setSelectionRange(4,4)')
 assert '##' in e.inner_text()
 t.locator('#sourceMode').click()
 assert '**' in e.inner_text()
 (t.locator('#sourceMode') if t.locator('#outlineTab').count() else t.get_by_text('正文',exact=True)).click()
 t.evaluate("change(body.value+' test',[{id:'one',time:1}])")
 t.click('#undo')
 assert value()==md and t.evaluate('!current.clips?.length')
 e.click()
 t.keyboard.press('Control+y')
 assert t.evaluate("current.clips[0].id==='one'")
 t.evaluate("change('sample text');body.setSelectionRange(0,6)")
 t.route('https://api.deepseek.com/**',lambda r:r.fulfill(json={'choices':[{'message':{'content':'answer'}}]}))
 t.click('#tasks button');assert 'sample text' not in t.inner_text('dialog pre')
 t.fill('#key','fake');t.click('#confirm');t.click('#replace')
 assert value()=='answer text'
 t.click('#undo');assert value()=='sample text'
 t.evaluate("body.focus();body.setSelectionRange(11,11)")
 cdp=c.new_cdp_session(t)
 cdp.send('Input.imeSetComposition',dict(text='zhong',selectionStart=5,selectionEnd=5))
 cdp.send('Input.insertText',dict(text='中文'))
 assert value()=='sample text中文',value()
 t.evaluate("body.setSelectionRange(0,6)")
 t.keyboard.press('Control+b')
 assert value().startswith('**sample**')
 t.keyboard.press('Control+z')
 assert value()=='sample text中文'
 t.evaluate(r"change('~~~\n## literal **bold**\n~~~\n\nend')")
 assert '## literal **bold**' in e.inner_text()
 t.evaluate(r"change('## Title\n\n**bold** text\n\n> quote\n\n'.repeat(3000));body.setSelectionRange(0,0)")
 t.wait_for_timeout(500)
 import time,statistics
 times=[]
 for i in range(30):
  start=time.perf_counter()
  t.keyboard.insert_text('a')
  times.append(1000*(time.perf_counter()-start))
 print(len(value()),statistics.median(times),sorted(times)[28],errors)
 assert not errors
 c.close()
