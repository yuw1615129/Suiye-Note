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
   t.evaluate(r"i=>change('# 章'+i+'\n> 原文摘录自 [文章'+i+'](https://example.org/'+i+')\n\n> 观点'+i+'\n\n私人批注')",i)
   assert t.evaluate('save()')
   ids.append(t.evaluate("current.id"))
  t.click('#assist');t.click('#chatMode');t.evaluate("token='local-test-key'")
  t.evaluate("ids=>ids.forEach((k,i)=>localStorage.setItem('suiye.project.v1.'+k,'组'+i))",ids)
  t.click('#add')
  t.click('#research summary')
  expect(t.locator('.groupFilter')).to_have_count(2)
  t.locator('.groupFilter').first.check()
  expect(t.locator('#research select option')).to_have_count(2)
  t.locator('.groupFilter').last.check()
  t.select_option('#research select',ids[0])
  t.locator('.sectionHit').first.click()
  t.select_option('#research select',ids[1])
  t.locator('.sectionHit').first.click()
  t.fill('#chatInput','比较');t.click('#directSend')
  expect(t.locator('.chatA')).to_be_visible()
  assert len(sent)==1 and all(x in str(sent[0]) for x in ['章1','章2'])
  assert not errors
 finally:c.close()
