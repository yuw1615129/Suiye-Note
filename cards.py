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
 t.fill('#title','让阅读留下更多思考')
 t.evaluate("change('## 阅读随笔');capture({id:'clip',time:Date.now(),body:'好的笔记，应该让下一次思考更容易开始。',source:{name:'阅读方法与实践',url:'https://example.org/article'}})")
 t.evaluate(r"change(body.value+'\n\n## 我的思考\n\n记录一个具体的问题，让下次阅读有一个清晰的起点。\n\n- [x] 摘录关键段落\n- [ ] 用自己的话复述')")
 orig=value()
 t.evaluate("body.focus();body.setSelectionRange(body.value.indexOf('具体'),body.value.indexOf('具体')+5)")
 bar=t.locator('.selectionBar')
 bar.wait_for()
 t.wait_for_timeout(350)
 t.screenshot(path='screenshots/cards.png')
 assert t.locator('.sourceJump').get_attribute('href')=='https://example.org/article'
 bar.get_by_text('B',exact=True).click()
 assert '**具体的问题**' in value()
 t.click('#undo')
 assert value()==orig
 t.evaluate("body.focus();body.setSelectionRange(body.value.indexOf('具体'),body.value.indexOf('具体')+5)")
 bar.get_by_text('✦ 润色').click()
 assert t.inner_text('dialog pre').strip().endswith('具体的问题') and '好的笔记' not in t.inner_text('dialog pre')
 t.click('#cancel')
 t.set_viewport_size({'width':760,'height':700})
 t.evaluate('body.focus()')
 bar.wait_for()
 t.wait_for_timeout(300)
 box=bar.bounding_box()
 assert box['x']>=0 and box['x']+box['width']<=760,box
 assert t.evaluate("document.querySelector('.selectionBar').getBoundingClientRect().bottom<=getSelection().getRangeAt(0).getBoundingClientRect().top+2 || document.querySelector('.selectionBar').getBoundingClientRect().top>=getSelection().getRangeAt(0).getBoundingClientRect().bottom-2")
 t.set_viewport_size({'width':1320,'height':820})
 t.evaluate("body.focus();body.setSelectionRange(body.value.indexOf('好的'),body.value.indexOf('好的')+2)")
 t.keyboard.insert_text('优秀的')
 assert '优秀的笔记' in value()
 t.click('#undo')
 assert value()==orig
 t.locator('#sourceMode').click()
 assert not t.locator('.sourceJump').count()
 (t.locator('#sourceMode') if t.locator('#outlineTab').count() else t.get_by_text('正文',exact=True)).click()
 t.evaluate(r"change('~~~\n'+body.value+'\n~~~')")
 assert not t.locator('.sourceJump').count() and t.evaluate('quotes(body.value).length')==0
 assert not errors,errors
 print('cards pass')
 c.close()
