from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  sent=[]
  def answer(r):
   sent.append(r.request.post_data_json)
   r.fulfill(json={'choices':[{'message':{'content':'处理结果 [1]'}}]})
  c.route('https://api.deepseek.com/**',answer)
  for i in range(2):
   t.click('#add');t.fill('#title','调研'+str(i));t.evaluate(r"i=>{change('命中资料'+i+'\n\n私密段落');save()}",i)
  t.click('#assist');t.click('#chatMode');t.evaluate("token='mock'")
  t.click('#research summary')
  assert t.locator('#passageQuery').count()
  t.fill('#passageQuery','命中资料');t.click('#findPassage')
  expect(t.locator('.passageHit')).to_have_count(2)
  t.locator('.passageHit').first.click()
  t.fill('#chatInput','归纳');t.click('#directSend');t.wait_for_selector('.chatA')
  assert len(sent)==1 and '命中资料' in str(sent) and '私密段落' not in str(sent)
  assert t.locator('#chatDiagnostics').count();t.click('#chatDiagnostics');t.fill('#diagNote','禁止外发描述')
  t.click('#diagGenerate');t.click('#diagAnalyze')
  assert len(sent)==1
  preview=t.input_value('#diagPayload')
  t.click('#diagExit');assert len(sent)==1
  t.click('#diagAnalyze');t.click('#diagSend');expect(t.locator('#diagResult')).to_contain_text('处理结果')
  assert len(sent)==2 and 'offsetMs' in str(sent[-1])
  assert sent[-1]['messages']==[dict(role='user',content=preview)]
  for x in ('禁止外发描述','命中资料','私密段落','mock','调研','https://'):assert x not in str(sent[-1])
  t.fill('#diagQuestion','接下来如何核对？')
  t.click('#diagContinue')
  second=t.input_value('#diagPayload')
  assert len(sent)==2 and '接下来如何核对' in second and '处理结果' in second
  t.click('#diagSend')
  wait_state(t,'document.querySelector("#diagContinue").disabled===false')
  assert len(sent)==3 and sent[-1]['messages'][-1]['content']==second
  assert '私密段落' not in str(sent[-1]) and '禁止外发描述' not in second
  t.click('#diagExit');t.click('#closeVault')
  assert t.locator('.chatA').count()==1 and not errors
 finally:c.close()
