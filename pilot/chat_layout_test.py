from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  sent=[]
  def mock(r):
   sent.append(r.request.post_data_json)
   r.fulfill(json={'choices':[{'message':{'content':'回答内容'}}]})
  c.route('https://api.deepseek.com/**',mock)
  t.click('#add');t.evaluate("change('私人笔记');save()")
  t.click('#assist');t.click('#chatMode')
  t.evaluate("token='mock'")
  t.fill('#chatInput','第一问')
  t.dispatch_event('#chatInput','keydown',{'key':'Enter','isComposing':True})
  assert not sent
  t.press('#chatInput','Enter')
  expect(t.locator('.chatA')).to_have_text('回答内容')
  assert '私人笔记' not in str(sent)
  t.fill('#chatInput','第二问');t.click('#directSend')
  expect(t.locator('.chatA')).to_have_count(2)
  assert len(sent[1]['messages'])==4
  assert t.locator('#chatDepth').count()
  t.select_option('#chatDepth','0')
  t.fill('#chatInput','独立问题');t.click('#directSend')
  expect(t.locator('.chatA')).to_have_count(3)
  assert len(sent[-1]['messages'])==2 and '第一问' not in str(sent[-1])
  expect(t.locator('.answerName').first).to_have_text('随页笔记 AI 助手')
  t.locator('#materialGrip').press('ArrowDown')
  assert t.evaluate("!!localStorage.getItem('suiye.chat.layout.work')")
  assert not errors
 finally:c.close()
