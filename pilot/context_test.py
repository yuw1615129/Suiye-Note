from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  sent=[]
  def answer(r):
   sent.append(r.request.post_data_json)
   r.fulfill(json={'choices':[{'message':{'content':'完成建议'}}]})
  t.route('https://api.deepseek.com/**',answer)
  t.click('#assist');t.click('#add')
  t.evaluate(r"change('# 第一章\n目标文字\n## 子节\n附加内容\n# 第二章\n不得外发');body.setSelectionRange(8,8);save()")
  t.click('#chatMode')
  t.evaluate("body.setSelectionRange(6,9);window.dispatchEvent(new Event('chat-selection'))")
  expect(t.locator('#pinSelection')).to_be_visible()
  assert t.locator('.chatChip').count()==0
  t.click('#autoSelection')
  expect(t.locator('.chatChip')).to_contain_text('临时')
  t.click('#chatInput')
  expect(t.locator('.quotesTray p')).to_have_text(t.evaluate('body.value.slice(6,9)'))
  assert not sent
  t.click('#pinSelection')
  t.evaluate("body.setSelectionRange(8,8);window.dispatchEvent(new Event('chat-selection'))")
  expect(t.locator('.chatChip')).to_have_count(1)
  t.click('.chatChip');t.click('#autoSelection');t.click('#analysisMode')
  t.click('#model');t.fill('#key','mock');t.click('#confirm')
  t.click('#modifyMode')
  assert t.locator('#editDirect').count()==1
  t.select_option('#editScope','section')
  t.locator('#editTasks button').first.click()
  t.wait_for_selector('#aiDialog')
  assert not sent and '润色' in t.input_value('#editQuestion') and '随页笔记 AI 助手' in t.inner_text('#packet')
  t.click('#cancel')
  t.fill('#editQuestion','我自己的要求');t.click('#editDirect')
  t.wait_for_selector('#acceptEdit')
  assert len(sent)==1 and '我自己的要求' in str(sent) and '附加内容' in str(sent) and '不得外发' not in str(sent)
  assert t.evaluate("body.value.includes('目标文字')")
  t.click('#rejectEdit');t.click('#analysisMode')
  t.select_option('#analysisTemplate','brief')
  t.fill('#question','整理要求');t.click('#send')
  assert t.input_value('#instruction')=='整理要求' and len(sent)==1
  t.click('#cancel')
  t.click('#chatMode')
  t.get_by_text('＋段落',exact=True).click()
  t.fill('#chatInput','提问');t.click('#directSend')
  wait_state(t,"document.querySelector('#chatInput').value===''")
  assert len(sent)==2 and '目标文字' in str(sent[-1]) and '附加内容' not in str(sent[-1])
  t.evaluate("localStorage.setItem('suiye.memory.v1.test',JSON.stringify({enabled:true,text:'中文输出',rev:'1',project:''}))")
  t.fill('#chatInput','中文问题');t.click('#chatMemory summary')
  expect(t.locator('#chatMemory .recommended')).to_be_visible()
  t.click('#directSend');wait_state(t,"document.querySelector('#chatInput').value===''")
  assert len(sent)==3 and '中文输出' not in str(sent[-1])
  for mode,send in [('analysisMode','analysisDirect'),('modifyMode','editDirect')]:
   t.click('#'+mode)
   if mode=='modifyMode':t.select_option('#editScope','auto')
   t.evaluate('body.setSelectionRange(1,5);scope(true);body.setSelectionRange(6,6);scope(true)')
   t.click('#'+send);expect(t.locator('#cancel')).to_be_visible()
   t.click('#cancel');assert len(sent)==3
  assert not errors,errors
 finally:c.close()
