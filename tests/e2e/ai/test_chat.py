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
  t.fill('#chatInput','草稿');t.click('#add')
  expect(t.locator('#chatInput')).to_have_value('')
  t.locator('nav button').filter(has_text='私人笔记').first.click()
  expect(t.locator('#chatInput')).to_have_value('草稿')
  t.click('#newChat')
  t.once('dialog',lambda d:d.accept());t.click('#deleteChat')
  expect(t.locator('.chatA')).to_have_count(2)
  q=c.new_page();q.set_default_timeout(5000);q.goto(url.replace('index.html','panel.html'))
  q.click('#askSide');q.locator('.quickChat summary').first.click();q.fill('.quickChat input[type=password]','mock')
  q.click('#publishAI');q.click('#panelOK')
  wait_state(t,"token==='mock'&&!!windowAI.active")
  q.click('#publishAI');wait_state(t,"!token&&!windowAI.active")
  t.evaluate("token='mock'")
  q.fill('.quickChat input[type=password]','mock')
  q.fill('#chatInput','侧栏问题');q.click('#directSend')
  expect(q.locator('.chatA')).to_have_text('回答内容')
  assert len(sent[-1]['messages'])==2 and not errors,errors
  q.get_by_text('使用同窗口工作台配置…').click();q.click('#panelOK')
  expect(q.locator('.quickChat summary').first).to_contain_text('已共享')
  q.evaluate("localStorage.setItem('suiye.memory.v1.test',JSON.stringify({enabled:true,text:'中文输出',rev:'v1',project:''}))")
  q.click('#chatMemory summary');q.click('#chatMemory button')
  q.fill('#chatInput','使用记忆')
  preview=q.locator('#chatPacket p').all_text_contents()
  q.click('#directSend');expect(q.locator('.chatA')).to_have_count(2)
  assert preview==[m['content'] for m in sent[-1]['messages']] and '中文输出' in preview[-1]
  assert 'mock' not in q.evaluate('JSON.stringify(localStorage)')
  assert not errors,errors
 finally:c.close()
