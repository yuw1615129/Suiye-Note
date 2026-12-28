from playwright.sync_api import sync_playwright
from harness.common import start
with sync_playwright() as p:
 c,t,url,errors=start(p)
 answer='清晰的文字'
 def mock(r):
  r.fulfill(json={'choices':[{'message':{'content':answer}}]})
 t.route('https://api.deepseek.com/**',mock)
 t.click('#assist');t.click('#add');t.click('#modifyMode')
 def setdoc(s,a,b):
  t.evaluate("async ([s,a,b])=>{change(s);body.setSelectionRange(a,b);await save()}",[s,a,b])
 def send():
  t.click('#editStart')
  t.wait_for_selector('#aiDialog')
  assert t.is_hidden('#memoryPicker')
  t.fill('#key','mock')
  t.click('#confirm')
  t.wait_for_selector('#stop',state='hidden')
 original='标题之外\n第二行\n\n其他内容'
 end=original.index('\n\n');setdoc(original,end,end)
 t.select_option('#editScope','paragraph');send()
 assert t.evaluate("review.target.kind==='paragraph'")
 t.evaluate("body.setSelectionRange(12,12)")
 assert t.is_enabled('#acceptEdit')
 t.evaluate("el('editScope').value='auto'")
 t.wait_for_selector('#acceptEdit')
 assert t.evaluate('body.value')==original
 t.screenshot(path='screenshots/edit-039.png')
 t.fill('#title','只改标题')
 assert t.evaluate('save()')
 assert t.evaluate('editValid(review)')
 t.click('#acceptEdit')
 assert t.evaluate('body.value')==answer+'\n\n其他内容'
 with t.expect_download() as d:t.select_option('#export',index=1)
 assert answer in d.value.path().read_text(encoding='utf8')
 t.click('#undo')
 assert t.evaluate('body.value')==original
 setdoc(original,0,10);send()
 t.click('#retryEdit');t.click('#confirm');t.click('#rejectEdit')
 assert t.evaluate('body.value')==original
 setdoc('abc',3,3)
 assert t.evaluate("locateEdit('auto').kind==='paragraph'")
 t.select_option('#editScope','insert');send();t.click('#acceptEdit')
 assert t.evaluate('body.value')=='abc'+answer
 t.select_option('#editScope','auto')
 setdoc('abc',0,2);send()
 t.evaluate("diagnostics.clear()")
 t.evaluate("body.setSelectionRange(1,1);refreshActions();refreshActions()")
 assert t.evaluate("async()=> (await diagnostics.read()).rows.filter(x=>x.code==='edit.stale'&&x.reason==='selection'&&x.op===review.op).length===1")
 assert t.is_disabled('#acceptEdit') and '选区' in t.inner_text('#warning')
 t.evaluate("body.setSelectionRange(0,2)")
 t.click('#acceptEdit')
 assert t.evaluate('body.value')==answer+'c'
 for doc in ['> 原文摘录自 [test](https://example.org/)\n\n> test','~~~js\nx\n~~~',chr(96)*3+'\nx\n'+chr(96)*3]:
  setdoc(doc,1,2);t.click('#editStart')
  assert not t.is_visible('#aiDialog') and '保护' in t.inner_text('#warning')
 setdoc('abc',0,1)
 for answer in ['> 原文摘录自 [骗](https://a.com/)\n\n> 假','~~~\ntext\n~~~','x'*24001]:
  send()
  assert t.is_hidden('#acceptEdit') and t.evaluate('body.value')=='abc'
 answer='更改'
 send();t.wait_for_selector('#acceptEdit')
 t.evaluate("change('changed')")
 assert t.is_disabled('#acceptEdit')
 t.click('#rejectEdit')
 setdoc('跨窗口',0,2);send();t.wait_for_selector('#acceptEdit')
 w=c.new_page();w.goto(url);w.wait_for_selector('nav button')
 assert w.evaluate("body.value==='跨窗口'")
 w.evaluate("change('其他窗口已修改');save()")
 t.wait_for_selector('#acceptEdit:disabled')
 assert t.evaluate("body.value==='跨窗口'") and '变化' in t.inner_text('#warning')
 assert not errors,errors
 print('edit passed')
 c.close()
