from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  q=c.new_page();q.goto(url.replace('index.html','panel.html'))
  wait_state(q,'!!panelService.windowId')
  q.click('#askSide')
  q.locator('.quickChat summary').first.click()
  q.fill('.quickChat input[type=password]','mock')
  sent=[]
  def mock(r):
   sent.append(r.request.post_data_json)
   r.fulfill(json={'choices':[{'message':{'content':'收到'}}]})
  q.route('https://api.deepseek.com/**',mock)
  page=c.new_page()
  page.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body='<p>只摘第一段</p><p>替换为第二段</p><p>保留第三段</p>'))
  page.goto('https://api.deepseek.com/article')
  page.bring_to_front()
  def select(i):
   page.locator('p').nth(i).click(click_count=3)
  select(0)
  assert not q.locator('.quotesTray').count()
  q.click('#linkPage');q.click('#panelOK')
  expect(q.locator('.quotesTray p')).to_have_text('只摘第一段')
  select(1)
  expect(q.locator('.quotesTray p')).to_have_text('替换为第二段')
  q.click('#chatInput')
  q.fill('#chatInput','分析')
  assert not sent
  q.click('#directSend')
  expect(q.locator('.chatA')).to_have_text('收到')
  assert len(sent)==1 and '替换为第二段' in str(sent) and '只摘第一段' not in str(sent)
  select(2)
  q.locator('.quotesTray').get_by_text('固定',exact=True).click()
  select(0)
  expect(q.locator('.chatChip')).to_have_count(2)
  page.evaluate('''()=>{const el=document.createElement("div");el.contentEditable="true";el.textContent="隐私";document.body.insertBefore(el,document.querySelectorAll("p")[1]);getSelection().selectAllChildren(document.body)}''')
  expect(q.locator('.chatChip')).to_have_count(1)
  # Triple-click may include the adjacent editable block boundary. Select only the safe text node.
  page.evaluate("()=>{const n=document.querySelector('p').firstChild;getSelection().setBaseAndExtent(n,0,n,n.length)}")
  assert page.evaluate("getSelection().toString()")=='只摘第一段'
  assert page.evaluate("!getSelection().getRangeAt(0).intersectsNode(document.querySelector('[contenteditable]'))")
  expect(q.locator('.chatChip')).to_have_count(2)
  expect(q.locator('.quotesTray p').last).to_have_text('只摘第一段')
  t.bring_to_front()
  expect(q.locator('.chatChip')).to_have_count(1)
  expect(q.locator('.quotesTray p')).to_have_text('保留第三段')
  assert not errors and len(sent)==1
 finally:c.close()
