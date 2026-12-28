from playwright.sync_api import sync_playwright,expect
from harness.common import start,wait_state
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  sent=[]
  def mock(r):
   sent.append(r.request.post_data_json)
   r.fulfill(json={'choices':[{'message':{'content':'依据 [1] 与 [2]。错误 [9]'}}]})
  c.route('https://api.deepseek.com/**',mock)
  ids=[]
  for i in (1,2):
   t.click('#add');t.fill('#title','资料'+str(i))
   t.evaluate(r"i=>change('> 原文摘录自 [文章'+i+'](https://example.org/'+i+')\n\n> 观点'+i+'\n\n私人批注')",i)
   assert t.evaluate('save()')
   ids.append(t.evaluate("current.id"))
  t.click('#assist');t.click('#chatMode');t.evaluate("token='local-test-key'")
  t.click('#research summary')
  for k in ids:
   t.select_option('#research select',k)
   t.locator('#research button').nth(1).click()
  t.fill('#chatInput','对比');t.click('#directSend')
  expect(t.locator('.references')).to_contain_text('编号无效')
  assert len(sent)==1
  payload=sent[0]['messages'][-1]['content']
  assert '私人批注' not in payload and '[1]' in payload and '[2]' in payload
  with t.expect_download() as dl:t.get_by_text('导出带引用报告').click()
  report=dl.value.path().read_text(encoding='utf8')
  assert 'https://example.org/1' in report and '编号无效' in report
  t.locator('.references button').first.click()
  wait_state(t,"current.title==='资料1'")
  assert not errors,errors
 finally:c.close()
