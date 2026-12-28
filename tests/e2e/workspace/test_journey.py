from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 with p.chromium.launch_persistent_context('',channel='chrome',headless=True,args=['--enable-unsafe-extension-debugging'],ignore_default_args=['--disable-extensions'],viewport={'width':320,'height':660}) as c:
  eid=c.browser.new_browser_cdp_session().send('Extensions.loadUnpacked',{'path':str(Path.cwd()/'ext')})['id']
  url='chrome-extension://'+eid+'/'
  q=c.new_page();q.set_default_timeout(5000)
  sent=[]
  def mock(r):
   sent.append(r.request.post_data_json)
   r.fulfill(json={'choices':[{'message':{'content':'说明 [1]'}}]})
  c.route('https://api.deepseek.com/**',mock)
  q.goto(url+'panel.html')
  q.evaluate(r"""()=>localStorage.setItem('suiye-lab:sample',JSON.stringify({id:'sample',title:'测试',time:1,body:'> 原文摘录自 [旧](https://example.org/old)\n\n> 旧摘录\n\n---\n\n'+clipMarkdown('新','https://example.org/new','新摘录')+'\n\n私人批注'}))""")
  q.reload()
  expect(q.locator('#count')).to_contain_text('2 条摘录')
  q.click('#sideDownloads summary')
  with q.expect_download() as dl:q.click('#export')
  assert 'new)\n> 新摘录' in dl.value.path().read_text('utf8')
  q.get_by_text('问 AI',exact=True).last.click()
  expect(q.locator('.chatChip')).to_contain_text('摘录内容')
  q.locator('.chatStart button').first.click()
  assert not sent
  q.locator('.quickChat details summary').first.click()
  q.fill('.quickChat input[type=password]','mock-only')
  q.click('#directSend')
  expect(q.locator('.references a')).to_have_attribute('href','https://example.org/new')
  assert '私人批注' not in str(sent) and 'example.org' not in str(sent)
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth')
  print('markdown, narrow panel, explicit task, private annotation isolation, citation passed')
