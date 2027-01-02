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
  t.click('#add')
  t.fill('#title','阅读研究')
  t.evaluate(r"change('> 本地摘录 · study.txt\n> 研究材料一\n\n我的想法：仅在明确选择后发送\n\n其余私密段落')")
  assert t.evaluate('save()')
  target=t.evaluate('current.id')
  t.click('#add')
  if not t.locator('#research').evaluate('d=>d.open'):t.click('#research summary')
  else:
   t.click('#research summary');t.click('#research summary')
  t.select_option('#research select',target)
  expect(t.locator('.readingHit')).to_have_count(2)
  t.locator('.readingHit').first.click()
  t.click('#analyzeReading')
  assert len(sent)==1
  t.select_option('#research select',ids[0])
  t.locator('.sectionHit').first.click()
  t.click('#directSend')
  expect(t.locator('.chatA')).to_be_visible()
  assert len(sent)==2 and '研究材料一' in str(sent[-1]) and '章1' in str(sent[-1])
  assert '明确选择' not in str(sent[-1]) and '其余私密' not in str(sent[-1])
  t.get_by_role('button',name='[1] 本地摘录 · 阅读研究').click()
  expect(t.locator('#title')).to_have_value('阅读研究')
  assert not errors
  t.click('#add')
  if t.locator('#research').evaluate('d=>d.open'):t.click('#research summary')
  t.click('#research summary')
  t.get_by_text('批量添加全文',exact=False).first.click()
  for k in ids:t.locator('#research input[type=checkbox][value="'+k+'"]').check()
  t.get_by_role('button',name='添加选中全文').click()
  expect(t.locator('.chatChip')).to_have_count(2)
  assert len(sent)==2
  t.fill('#chatInput','多篇对比')
  t.click('#directSend')
  expect(t.locator('.chatA')).to_be_visible()
  assert len(sent)==3 and all(x in str(sent[-1]) for x in ['章1','章2'])
  t.click('#add')
  t.fill('#title','未保存材料')
  t.evaluate("change('已保存的旧内容')")
  assert t.evaluate('save()')
  t.get_by_role('button',name='＋正文',exact=True).click()
  t.fill('#chatInput','检查旧内容')
  t.evaluate('''()=>{lastWrite=Date.now();title.value='未落盘标题';edit({target:title});clearTimeout(saveTimer);clearTimeout(deadline)}''')
  t.click('#directSend')
  expect(t.get_by_text('当前笔记尚未保存，请保存后核对材料',exact=True)).to_be_visible()
  assert len(sent)==3
  assert not errors
 finally:c.close()
