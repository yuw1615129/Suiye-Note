from playwright.sync_api import sync_playwright,expect
from harness.common import start,wait_state
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  q=c.new_page()
  q.goto(url.replace('index.html','panel.html'))
  wait_state(q,'!!panelService.windowId')
  page=c.new_page()
  page.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body='<title>回访</title><p style="margin:120px 50px;font-size:24px">阅读测试文字与更多</p>'))
  page.goto('https://api.deepseek.com/article')
  def inject():
   q.evaluate("""async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.scripting.executeScript({target:{tabId:tab.id},files:['float.js']})}""")
  inject()
  page.mouse.move(59,133);page.mouse.down();page.mouse.move(190,133,steps=10);page.mouse.up()
  text=page.evaluate("getSelection().toString().trim()")
  x,y=page.evaluate("()=>{const r=getSelection().getRangeAt(0).getBoundingClientRect();return [r.left+235,r.top-25]}")
  page.mouse.click(x,y)
  box=q.locator('#collectPrompt')
  expect(box).to_be_visible(timeout=6000)
  assert box.locator('textarea').input_value()==text
  box.locator('input[name=label]').fill('网页模板')
  box.locator('select[name=category]').select_option('学习与研究')
  box.locator('[type=submit]').click()
  expect(box).not_to_be_visible()
  data=t.evaluate("makeBackup(true).data.prompts")
  assert len(data)==1 and data[0]['prompt']==text and data[0]['category']=='学习与研究' and data[0]['source']['url'].endswith('/article'),data
  assert not q.evaluate("PromptStore.collect({text:'a'.repeat(5001)})")
  assert q.evaluate("PromptStore.collect({text:'a'.repeat(5000)})")
  box.locator('footer button').first.click()
  assert q.evaluate("text=>PromptStore.collect({text})",text)
  expect(box.locator('output')).to_contain_text('已存在')
  box.locator('footer button').first.click()
  assert t.evaluate("PromptStore.list().length")==1
  t.evaluate("window.previous=PromptStore.list()[0]")
  q.evaluate("PromptStore.change(PromptStore.list()[0],{prompt:'改后内容'})")
  assert t.evaluate("PromptStore.change(previous,{name:'旧值'}).then(()=>false,()=>true)")
  assert t.evaluate("makeBackup(true).data.prompts[0].original")==text
  t.bring_to_front();t.click('#promptHub')
  hub=t.locator('#promptCenter')
  expect(hub.locator('textarea')).to_have_value('改后内容')
  q.evaluate("""()=>{navigator.locks.request('suiye:prompts',()=>new Promise(resolve=>window.releasePrompt=resolve))}""")
  wait_state(q,"!!window.releasePrompt")
  hub.locator('input[name=label]').fill('第一次保存')
  hub.locator('[type=submit]').click()
  assert hub.locator('form').evaluate('f=>f.inert'), '写锁等待期间仍可覆盖新草稿'
  t.keyboard.press('Escape')
  expect(hub).to_be_visible()
  q.evaluate("releasePrompt()")
  expect(hub.locator('output')).to_have_text('已保存')
  assert t.evaluate("PromptStore.list()[0].name==='第一次保存'")
  hub.get_by_text('恢复原文').click()
  expect(hub.locator('textarea')).to_have_value(text)
  hub.locator('[name=pending]').check()
  hub.locator('[type=submit]').click()
  expect(hub.locator('output')).to_have_text('已保存')
  wait_state(t,"PromptStore.list()[0].pending===true")
  hub.locator('header button').click()
  q.bring_to_front();q.click('#promptQueue',timeout=4000)
  expect(hub).to_be_visible()
  expect(hub.locator('select[aria-label=筛选状态]')).to_have_value('pending')
  hub.locator('header button').click()
  t.click('#assist');t.click('#chatMode')
  q.click('#askSide');q.click('#sideCredentials summary')
  q.fill('#sideCredentials input[type=password]','mock')
  sent=[]
  def mock(r):
   sent.append(r.request.post_data_json)
   r.fulfill(json={'choices':[{'message':{'content':'{"name":"辅助名称","category":"学习与研究"}'}}]})
  c.route('https://api.deepseek.com/chat/completions',mock)
  for surface in [q,t]:
   surface.bring_to_front()
   surface.fill('#chatInput','保留我的草稿')
   surface.click('#chatPrompts')
   surface.click('#promptCenter [type=submit]')
   expect(surface.locator('#chatInput')).to_have_value('保留我的草稿\n'+text)
  q.bring_to_front()
  assert q.evaluate("PromptStore.collect({text:'新提示词',sourceUrl:'https://example.org/path'})")
  expect(box.locator('.promptNaming button')).to_be_visible()
  assert not sent
  box.locator('.promptNaming button').click()
  expect(box.locator('input[name=label]')).to_have_value('辅助名称')
  assert len(sent)==1 and sent[0]['messages'][1]['content']=='新提示词' and 'example.org' not in str(sent)
  box.locator('footer button').first.click()
  assert q.evaluate("PromptStore.list().length")==1
  import json
  assert q.evaluate("PromptStore.collect({text:'授权确认',sourceUrl:'https://example.org/path'})")
  box.locator('.promptNaming input').check()
  expect(box.locator('input[name=label]')).to_have_value('辅助名称')
  box.locator('footer button').first.click()
  assert q.evaluate("PromptStore.collect({text:'同站授权',sourceUrl:'https://example.org/path2'})")
  expect(box.locator('input[name=label]')).to_have_value('辅助名称')
  assert len(sent)==3
  box.locator('footer button').first.click()
  q.fill('#sideCredentials input[type=password]','different-account')
  assert q.evaluate("PromptStore.collect({text:'另一个账号',sourceUrl:'https://example.org/path2'})")
  expect(box.locator('.promptNaming input')).not_to_be_checked()
  assert len(sent)==3
  box.locator('footer button').first.click()
  portable=t.evaluate("makeBackup(true).data.prompts")
  t.evaluate("PromptStore.change(PromptStore.list()[0],null)")
  t.once('dialog',lambda d:d.accept())
  t.set_input_files('#file',dict(name='templates.json',mimeType='application/json',buffer=json.dumps(dict(format='suiye-lab-2',notes=[],memories=[],prompts=portable)).encode()))
  wait_state(t,"PromptStore.list().length===1")
  assert t.evaluate("makeBackup(true).data.prompts")==portable
  assert q.evaluate("PromptStore.collect({text:'空间不足模拟'})")
  q.evaluate("()=>{window.oldSet=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}}")
  box.locator('[type=submit]').click()
  expect(box.locator('output')).to_contain_text('空间不足')
  expect(box.locator('textarea')).to_have_value('空间不足模拟')
  q.evaluate('()=>{Storage.prototype.setItem=window.oldSet}')
  box.locator('footer button').first.click()
  c.unroute('https://api.deepseek.com/chat/completions')
  pending=[]
  c.route('https://api.deepseek.com/chat/completions',lambda r:pending.append(r))
  assert q.evaluate("PromptStore.collect({text:'命名超时测试'})")
  box.locator('.promptNaming button').click()
  expect(box.locator('.promptNaming button')).to_contain_text('重试',timeout=7000)
  expect(box.locator('input[name=label]')).to_have_value('命名超时测试')
  box.locator('footer button').first.click()
  assert len(pending)==1
  pending[0].abort()
  for size in [1000,5000]:
   result=t.evaluate('''size=>{
    for(let i=0;i<size;i++)localStorage.setItem(storedPrefix+'batch'+i,JSON.stringify({name:'样本'+i,prompt:'示例内容'+i}))
    const start=performance.now(),n=PromptStore.list().length
    return [n,performance.now()-start]
   }''',size)
   assert result[0]==size+1
   print('list count, ms',result)
  assert not errors,errors
 finally:c.close()
