from harness.common import start
from playwright.sync_api import sync_playwright,expect

with sync_playwright() as p:
 c,t,url,errors=start(p)
 answer='先给结论，再说明理由。'
 t.route('https://api.deepseek.com/**',lambda r:r.fulfill(json={'choices':[{'message':{'content':answer}}]}))
 t.click('#assist');t.click('#add')
 t.evaluate("change('测试段落');body.setSelectionRange(1,1);save()")
 def send(button):
  t.click(button);t.fill('#key','mock');t.click('#confirm')
  t.wait_for_selector('#stop',state='hidden')
 send('#send')
 t.click('#saveMemoryFromAI')
 assert t.input_value('#memoryText')==answer and t.input_value('#memoryScope')==''
 t.click('#closeMemory')
 assert t.evaluate('memoryStore.all().length')==0
 t.click('#memoryHub')
 if t.is_visible('#projectSettings summary'):t.click('#projectSettings summary')
 t.fill('#projectName','本地研发');t.click('#projectForm button')
 expect(t.locator('#memoryNotice')).to_contain_text('已关联项目');t.click('#closeMemory')
 t.click('#saveMemoryFromAI')
 assert t.input_value('#memoryScope')=='本地研发'
 t.click('#saveMemory');t.wait_for_selector('#memoryList button');t.click('#closeMemory')
 t.click('#saveMemoryFromAI');t.click('#saveMemory')
 expect(t.locator('#memoryNotice')).to_contain_text('已有相同记忆')
 assert t.evaluate('memoryStore.all().length')==1
 t.click('#closeMemory');t.click('#send')
 assert t.locator('#memoryChoices input').count()==1 and not t.is_checked('#memoryChoices input')
 t.click('#cancel')
 for long_text,n in [('长'*510,500),('长'*499+'👩‍💻',499)]:
  answer=long_text;send('#send');t.click('#saveMemoryFromAI')
  assert t.input_value('#memoryText')=='长'*n and '截取' in t.inner_text('#memoryNotice')
  t.click('#closeMemory')
 answer='编辑建议'
 t.evaluate("change('正文\\n\\n> 原文摘录自 [测试](https://example.org/)\\n\\n> 文字');body.setSelectionRange(0,2);save()")
 send('#send')
 t.select_option('#range',index=2);send('#send')
 t.evaluate("change('测试段落');body.setSelectionRange(1,1);save()")
 t.click('#modifyMode');send('#editStart');t.click('#saveEditMemory')
 assert t.input_value('#memoryText')==answer
 t.click('#closeMemory');assert t.is_enabled('#acceptEdit')
 t.click('#rejectEdit')
 send('#editStart');t.click('#acceptEdit')
 expect(t.locator('#result')).to_contain_text('已应用')
 rows=t.evaluate('(async()=> (await diagnostics.read()).rows)()')
 sends={r['op']:r for r in rows if r['code']=='ai.send'}
 assert any(r['scope']=='body' and r['count']==4 for r in sends.values())
 assert {r['scope'] for r in sends.values()}=={'body','selection','quotes','edit'}
 for code in ['edit.reject','edit.accept']:
  event=next(r for r in rows if r['code']==code)
  assert sends[event['op']]['target']=='paragraph' and sends[event['op']]['scope']=='edit'
  assert any(r['code']=='ai.ok' and r['op']==event['op'] for r in rows)
 assert not any('noteId' in r or 'text' in r for r in rows)
 assert t.evaluate("Object.keys(diagnostics.clean({code:'ai.send',t:Date.now(),scope:'secret',target:'private',count:1000001})).length") == 2
 t.evaluate("diagnostics.enable(false)")
 answer='停用日志仍可编辑';send('#editStart');t.click('#acceptEdit')
 assert t.evaluate('body.value')==answer
 assert not errors,errors
 print('AI drafts, project, cancellation, explicit save, dedup, grapheme boundaries passed')
 c.close()
