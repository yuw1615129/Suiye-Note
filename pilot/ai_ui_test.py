from playwright.sync_api import sync_playwright,expect
from harness.common import start
with sync_playwright() as p:
 c,t,url,errors=start(p)
 sent=[]
 try:
  def respond(route):
   sent.append(route.request.post_data_json)
   route.fulfill(json={'choices':[{'message':{'content':'阅读后，写下自己的想法。'}}]})
  t.route('https://api.deepseek.com/**',respond)
  t.click('#assist')
  t.click('#add')
  t.evaluate("async()=>{change('读完以后写想法。');body.setSelectionRange(2,2);await save()}")
  expect(t.locator('#scopeMemory')).to_contain_text('最多 3 条')
  t.select_option('#range',index=2)
  expect(t.locator('#scopeMemory')).to_contain_text('不携带记忆')
  t.select_option('#range',index=0)
  t.fill('#question','提取主要观点')
  t.locator('#assistant').screenshot(path='screenshots/assistant064.png')
  t.click('#modifyMode')
  t.fill('#editQuestion','润色这句话')
  t.click('#analysisMode')
  expect(t.locator('#question')).to_have_value('提取主要观点')
  t.click('#modifyMode')
  expect(t.locator('#editQuestion')).to_have_value('润色这句话')
  t.click('#editStart')
  t.set_viewport_size({'width':320,'height':650})
  assert t.locator('#aiDialog').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  assert t.evaluate("el('key').getBoundingClientRect().bottom<=el('confirm').getBoundingClientRect().top")
  t.click('#cancel')
  assert not sent
  t.set_viewport_size({'width':1320,'height':820})
  t.click('#editStart')
  t.locator('#aiDialog').screenshot(path='screenshots/preview064.png')
  preview=t.inner_text('#packet')
  t.fill('#key','mock-local-only')
  t.click('#confirm')
  t.wait_for_selector('#acceptEdit')
  assert len(sent)==1 and '\n\n'.join(m['content'] for m in sent[0]['messages'])==preview
  t.locator('#assistant').screenshot(path='screenshots/suggestion064.png')
  t.click('#acceptEdit')
  expect(t.locator('#result')).to_contain_text('已应用')
  assert t.evaluate("body.value==='阅读后，写下自己的想法。'")
  t.click('#undo')
  assert t.evaluate("body.value==='读完以后写想法。'") and not errors,errors
  print('AI mode drafts, preview, cancel, apply and undo passed')
 finally:c.close()
