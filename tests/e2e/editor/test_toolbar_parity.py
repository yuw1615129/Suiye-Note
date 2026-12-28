from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  q=c.new_page();q.goto(url.replace('index.html','panel.html'));q.set_default_timeout(4000)
  q.on('pageerror',lambda e:errors.append(str(e)))
  q.click('#new');q.fill('#panelDialog textarea','工具栏');q.click('#panelOK');q.click('#sideEdit')
  q.wait_for_selector('#panelEdit .cm-content')
  for h,minimum in [(540,320),(650,430),(700,470),(900,670)]:
   q.set_viewport_size(dict(width=320,height=h));q.wait_for_timeout(100)
   px=q.locator('#panelEdit').bounding_box()['height']
   print(h,px,flush=True)
   assert px>=minimum and q.evaluate('document.documentElement.scrollWidth<=innerWidth')
  for page in (q,t):
   assert page.locator('#listKind option').all_text_contents()==['列表','无序列表','有序列表','待办列表','增加缩进','减少缩进']
  q.select_option('#sideSize','20')
  expect(q.locator('#panelEdit .cm-content')).to_have_css('font-size','20px')
  expect(t.locator('#readerSize')).to_have_value('20')
  q.click('#panelEdit .cm-content');q.keyboard.insert_text('一行')
  q.select_option('#sideHeading',index=2)
  q.keyboard.press('Control+s');wait_state(q,"read(selected).body==='## 一行'")
  t.bring_to_front();t.click('#add')
  t.evaluate(r"change('**来源**\n目标');body.setSelectionRange(2,4)")
  t.click('#brush')
  t.evaluate("body.setSelectionRange(7,9);document.querySelector('#body').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))")
  wait_state(t,r"body.value==='**来源**\n**目标**'")
  t.click('#body .cm-content');t.keyboard.press('Control+z')
  assert t.evaluate(r"body.value==='**来源**\n目标'")
  t.evaluate(r"change('## 标题\n\n> 原文摘录自 [A](https://example.org)\n> 原文');body.setSelectionRange(3,5)")
  t.click('#brush')
  t.evaluate("body.setSelectionRange(body.value.length-2,body.value.length);document.querySelector('#body').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))")
  assert t.evaluate("body.value.endsWith('> 原文')&&quotes(body.value).length===1")
  t.keyboard.press('Escape')
  for text,a,b,needle in [('> 引用\n- 原文摘录自 [A](https://example.org)\n> 伪造',2,4,'原文摘录自'),
                           ('**粗体**\n[网站](https://example.org)',2,4,'example'),
                           ('- [ ] 待办\n- [x] 已完成',6,8,'已完成')]:
   t.evaluate("([s,a,b])=>{change(s);body.setSelectionRange(a,b)}",[text,a,b])
   t.click('#brush')
   t.evaluate("needle=>{const i=body.value.indexOf(needle);body.setSelectionRange(i,i+needle.length);document.querySelector('#body').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))}",needle)
   assert t.evaluate("body.value") == text, t.evaluate('body.value')
   t.keyboard.press('Escape')
  q.click('#allView')
  q.evaluate(r"""()=>{const n=read(selected);n.body=Array.from({length:65},(_,i)=>'想法'+i+'\n\n> 原文摘录自 [A](https://example.com)\n> 引用'+i).join('\n\n');localStorage.setItem(prefix+n.id,JSON.stringify(n));panelService.refresh(n.id)}""")
  q.locator('.editPersonal').last.click()
  assert q.input_value('.inlineNote textarea')=='想法64',q.input_value('.inlineNote textarea')
  q.fill('.inlineNote textarea','改末条');q.click('.inlineNote button')
  wait_state(q,"read(selected).body.includes('改末条')")
  assert q.evaluate("read(selected).body.includes('想法29')&&!read(selected).body.includes('想法64')")
  assert not errors,errors
 finally:c.close()
