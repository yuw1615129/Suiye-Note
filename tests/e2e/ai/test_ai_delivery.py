from harness.common import start
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  q=c.new_page();q.goto(url.replace('index.html','panel.html'));q.wait_for_selector('#captureNow:enabled')
  def ask(text,uid):
   return q.evaluate("([text,uid])=>new Promise(resolve=>message({type:'panelAsk',text,uid,windowId},{id:chrome.runtime.id},resolve))",[text,uid])
  assert ask('第一份','1')
  expect(q.locator('.chatChip')).to_have_count(1)
  assert q.is_enabled('#directSend')
  q.fill('#chatInput','我的草稿')
  assert ask('第二份','2')
  assert q.locator('.chatChip').evaluate_all('xs=>xs.map(x=>x.title)')==['第一份','第二份']
  expect(q.locator('.chatChip')).to_have_count(2,timeout=900)
  assert ask('第二份','2')
  assert q.locator('.chatChip').count()==2 and q.input_value('#chatInput')=='我的草稿'
  q.click('#directSend');expect(q.locator('.quickChat input[type=password]')).to_be_visible()
  q.fill('.quickChat input[type=password]','mock')
  pending=[]
  q.route('https://api.deepseek.com/**',lambda r:pending.append(r))
  q.click('#directSend')
  for _ in range(40):
   if pending:break
   q.wait_for_timeout(50)
  assert len(pending)==1
  assert ask('第三份','3')
  assert '第三份' not in str(pending[0].request.post_data_json)
  pending[0].fulfill(json={'choices':[{'message':{'content':'完成'}}]})
  expect(q.locator('.chatA')).to_have_text('完成')
  expect(q.locator('.chatChip')).to_have_count(1)
  assert q.is_enabled('#directSend')
  q.click('#chatPacket summary')
  expect(q.locator('#chatPacket')).to_contain_text('tokens')
  expect(q.locator('#chatPacket')).to_contain_text('计费')
  expect(q.locator('#chatPacket')).to_contain_text('第三份')
  assert not errors,errors
 finally:c.close()
