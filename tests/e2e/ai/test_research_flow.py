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
  t.click('#pinChat')
  t.fill('#chatInput','保留草稿')
  t.evaluate("body.setSelectionRange(0,4)")
  t.get_by_text('＋选区',exact=True).click()
  expect(t.locator('.chatChip')).to_have_count(1)
  t.locator('nav button').filter(has_text='调研0').first.click()
  expect(t.locator('#chatInput')).to_have_value('保留草稿')
  t.evaluate("body.setSelectionRange(0,4)")
  t.get_by_text('＋选区',exact=True).click()
  expect(t.locator('.chatChip')).to_have_count(2)
  link=t.evaluate("quickChat.link(quickChat.local('selection','选区').ref)")
  other=c.new_page();other.goto(link)
  wait_state(other,"body.selectionStart===0&&body.selectionEnd===4&&title.value==='调研0'")
  other.close()
  t.click('#pinChat')
  expect(t.locator('#chatInput')).to_have_value('')
  t.click('#research summary')
  assert t.locator('#passageQuery').count()
  t.fill('#passageQuery','命中资料');t.click('#findPassage')
  expect(t.locator('.passageHit')).to_have_count(2)
  t.locator('.passageHit').first.click()
  t.fill('#chatInput','归纳');t.click('#directSend');t.wait_for_selector('.chatA')
  assert len(sent)==1 and '命中资料' in str(sent) and '私密段落' not in str(sent)
  t.click('#safety');t.click('#diagTab');t.fill('#diagNote','禁止外发描述')
  t.click('#diagGenerate');t.click('#diagAnalyze')
  assert len(sent)==1
  preview=t.input_value('#diagPayload')
  t.click('#diagExit');assert len(sent)==1
  t.click('#diagAnalyze');t.click('#diagSend');expect(t.locator('#diagResult')).to_contain_text('处理结果')
  assert len(sent)==2 and 'offsetMs' in str(sent[-1])
  assert sent[-1]['messages']==[dict(role='user',content=preview)]
  for x in ('禁止外发描述','命中资料','私密段落','mock','调研','https://'):assert x not in str(sent[-1])
  t.click('#diagExit');t.click('#closeVault')
  ids=t.evaluate("()=>notes.filter(n=>n.title.startsWith('调研')).map(n=>n.id)")
  t.evaluate("ids=>ids.forEach(id=>localStorage.setItem('suiye.project.v1.'+id,'A'))",ids)
  t.reload();t.wait_for_selector('nav button')
  if not t.is_visible('#chatMode'):t.click('#assist')
  t.click('#chatMode');t.evaluate("token='mock'")
  t.click('#research summary');t.check('#research input[type=checkbox]')
  other=next(i for i in ids if i!=t.evaluate('current.id'))
  t.select_option('#research select',other);t.locator('#research button').first.click()
  t.evaluate("id=>localStorage.setItem('suiye.project.v1.'+id,'B')",other)
  t.fill('#chatInput','不可发送');t.click('#directSend')
  expect(t.get_by_text('材料已变化，请移除后重新选择',exact=True)).to_be_visible()
  assert len(sent)==2
  assert not errors,errors
 finally:c.close()
