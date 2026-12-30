import json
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
  for a,b in [(3,5),(4,4)]:
   t.evaluate(r"([a,b])=>{change('**测试来源**\n目标');body.setSelectionRange(a,b)}",[a,b])
   t.click('#brush')
   t.evaluate("body.setSelectionRange(9,11);el('body').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))")
   assert t.evaluate('body.value')=='**测试来源**\n**目标**'
  assert t.evaluate(r'''()=>{
   const box=document.createElement('div')
   box.innerHTML=renderMd('> |A|B|\n> |---|---|\n> |1|2|\n|3|4|')
   return box.querySelectorAll('blockquote table td').length===2 && box.lastChild.textContent==='|3|4|'
  }''')
  q.click('#allView')
  q.evaluate(r"""()=>{const n=read(selected);n.body=Array.from({length:65},(_,i)=>'想法'+i+'\n\n> 原文摘录自 [A](https://example.com)\n> 引用'+i).join('\n\n');localStorage.setItem(prefix+n.id,JSON.stringify(n));panelService.refresh(n.id)}""")
  q.locator('.editPersonal').last.click()
  assert q.input_value('.inlineNote textarea')=='想法64',q.input_value('.inlineNote textarea')
  q.fill('.inlineNote textarea','改末条');q.click('.inlineNote button')
  wait_state(q,"read(selected).body.includes('改末条')")
  assert q.evaluate("read(selected).body.includes('想法29')&&!read(selected).body.includes('想法64')")
  def paste_table(page,plain,html=''):
   page.locator('.cm-content:visible').evaluate('''(el,[plain,html])=>{
    const data=new DataTransfer()
    data.setData('text/plain',plain)
    if(html)data.setData('text/html',html)
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
   }''',[plain,html])
  t.click('#add');t.click('#body .cm-content')
  html='<table><tr><th>事项</th><th>状态</th></tr><tr><td>甲|乙</td><td>完成</td></tr><tr><td>丙</td><td></td></tr></table>'
  expected='| 事项 | 状态 |\n| --- | --- |\n| 甲\\|乙 | 完成 |\n| 丙 |  |\n'
  paste_table(t,'事项 状态 甲|乙 完成 丙',html)
  expect(t.locator('#body .gridRow')).to_have_count(3)
  assert t.evaluate('body.value')==expected
  t.keyboard.press('Control+z');assert t.evaluate('body.value')==''
  t.keyboard.press('Control+y');assert t.evaluate('body.value')==expected
  t.keyboard.press('Control+s');wait_state(t,'!dirty')
  t.reload();t.wait_for_selector('#body .cm-content')
  assert t.evaluate('body.value')==expected
  t.get_by_text('完整预览',exact=True).click()
  assert t.locator('#read td').all_text_contents()==['甲|乙','完成','丙','']
  t.get_by_text('返回编辑',exact=True).click()
  t.locator('#body .gridRow').nth(1).locator('span').nth(1).click()
  t.keyboard.insert_text('已')
  assert t.evaluate('body.value')==expected.replace('完成','已完成')
  t.locator('#body .gridRow').last.locator('span').nth(1).click()
  t.keyboard.insert_text('待定')
  assert '| 丙 | 待定 |' in t.evaluate('body.value')
  t.click('#add');t.click('#body .cm-content')
  tsv='事项\t状态\n甲|乙\t完成\n丙\t'
  for prefix,text,markup in [('正文',tsv,''),('~~~\n',tsv,''),('','a\tb\nc',''),('',tsv,'<table><tr><td>不齐</td></tr><tr><td>1</td><td>2</td></tr></table>')]:
   t.evaluate('s=>{change(s);body.setSelectionRange(s.length,s.length);body.focus()}',prefix)
   paste_table(t,text,markup)
   assert t.evaluate('body.value')==prefix+text
  def fresh(text,markup=''):
   t.evaluate("change('');body.setSelectionRange(0,0);body.focus()")
   paste_table(t,text,markup)
   return t.evaluate('body.value')
  mixed='<h2>标题</h2><p>开头<strong>重点</strong></p><ol><li>甲<ul><li>乙</li></ul></li><li>丙</li></ol>'+html+'<blockquote>引文</blockquote><pre><code class="language-js">a &lt; b</code></pre>'
  rich=fresh('标题 开头 重点 甲 乙 丙',mixed)
  assert rich.startswith('## 标题\n\n开头**重点**') and expected in rich
  assert '1. 甲\n   - 乙\n2. 丙' in rich and '> 引文' in rich
  assert t.evaluate("""()=>{const div=document.createElement('div')
   div.innerHTML=noteFile('导出',body.value,'html').text
   return div.querySelectorAll('td').length===4&&div.querySelector('pre').textContent==='a < b'
  }""")
  assert fresh('办公','<b><span style="font-weight:bold">办公</span></b>')=='**办公**\n'
  assert '| 甲 | 乙 |' in fresh('表格','<table><tr><td>甲</td><td>乙</td></tr><tr style="display:none"></tr></table>')
  assert fresh('合并','<table><tr><th colspan="2">总计</th></tr><tr><td>甲</td><td>乙</td></tr></table>').startswith('| 总计 |  |')
  assert t.evaluate("renderMd(body.value).includes('colspan=\"2\"')")
  assert '|  | 乙 |' in fresh('行','<table><tr><td rowspan="2">组</td><td>甲</td></tr><tr><td>乙</td></tr></table>')
  assert t.evaluate("renderMd(body.value).includes('rowspan=\"2\"')")
  nested=fresh('内层','<table><tr><td>外层'+html+'</td></tr></table>')
  assert '外层 子表 1' in nested and expected in nested
  assert t.evaluate("()=>{let d=document.createElement('div');d.innerHTML=renderMd(body.value);return !!d.querySelector('table table')}")
  assert expected in fresh('前言\n'+tsv+'\n结束')
  assert fresh('\\# 标题\\\n1\\. 条目\\\n\\> 引文').startswith('# 标题\n1. 条目\n> 引文')
  assert fresh(r'C:\work\test')==r'C:\work\test'
  assert fresh('## 原文\n\n**原文**','<b>原文</b>')=='## 原文\n\n**原文**'
  assert fresh('强调','<span style="font-weight:700">强调</span>')=='**强调**\n'
  assert fresh('**原文**','<span style="font-weight:700">原文</span>')=='**原文**'
  assert fresh('图片','<img alt="图片" src="https://example.org/demo.png">')=='![图片](https://example.org/demo.png)\n'
  assert fresh('安全','<strong onclick="bad()">安全</strong><a href="javascript:bad()">链接</a><script>bad()</script>')=='**安全**链接\n'
  assert fresh('图','<pre><code class="language-mermaid">graph TD\nA--&gt;B</code></pre>').startswith(chr(96)*3+'mermaid\ngraph TD\nA-->B')
  assert t.evaluate(r"""()=>{const s='~~~js\n# literal\n~~~\n# title'
   return renderMd(s).includes('<code># literal</code>')&&toPlainText(s)==='# literal\ntitle'
  }""")

  t.evaluate("change('')")
  t.click('#sourceMode');t.click('#body .cm-content')
  paste_table(t,tsv)
  assert t.evaluate('body.value')==tsv
  q.bring_to_front();q.click('#new');q.fill('#panelDialog textarea','表格测试');q.click('#panelOK');q.click('#sideEdit')
  q.click('#panelEdit .cm-content');paste_table(q,tsv)
  expect(q.locator('#panelEdit .gridRow')).to_have_count(3)
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth')
  q.keyboard.press('Control+s')
  wait_state(q,"read(selected).body==="+json.dumps(expected))
  assert not errors,errors
 finally:c.close()

from pathlib import Path
out=Path('screenshots')
def select(page,i,a,b):
 x,y,z=page.locator('.cm-content:visible .cm-line').nth(i).evaluate('''(el,[a,b])=>{
 const n=el.firstChild
 const r=document.createRange();r.setStart(n,a);r.setEnd(n,b);const q=r.getBoundingClientRect();return [q.left+1,q.top+q.height/2,q.right-1]}''',[a,b])
 page.mouse.move(x,y);page.mouse.down();page.mouse.move(z,y,steps=12);page.mouse.up()
def shot(page,name):
 page.wait_for_timeout(180);page.screenshot(path=out/(name+'.png'))
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.set_default_timeout(5000)
  t.click('#add');t.fill('#title','阅读笔记 · 选区工具')
  text='研究计划\n\n先记录问题，再查找依据。\n整理关键结论\n最后核对原文。'
  t.click('#body .cm-content');t.keyboard.insert_text(text)
  select(t,3,0,6)
  bar=t.locator('.selectionBar')
  expect(bar.locator('button')).to_have_count(13)
  shot(t,'toolbar')
  def tap(page,*labels):
   for label in labels:
    page.locator('.selectionBar button[title="'+label+'"]').click(timeout=2300)
  def pick(word):
   t.evaluate('s=>{let i=body.value.indexOf(s);if(i<0)throw Error(s);body.focus();body.setSelectionRange(i,i+s.length)}',word)
  def modal(page,value):
   d=page.locator('.selectionDialog')
   d.locator('input').fill(value)
   d.get_by_text('保存',exact=True).click()
   expect(d).to_have_count(0)
  tap(t,'下划线')
  tap(t,'颜色与高亮','蓝色')
  tap(t,'颜色与高亮','黄色高亮')
  tap(t,'文本样式','字号','22px')
  tap(t,'本地批注 Ctrl+Alt+M')
  modal(t,'周五前核实 <依据> & 来源')
  assert 'color:#235bc1;background-color:#ffed99;font-size:22px;text-decoration:underline;' in t.evaluate('body.value')
  pick('研究计划');tap(t,'文本样式','2 级标题')
  pick('研究计划');tap(t,'段落对齐','居中')
  pick('原文');tap(t,'链接');modal(t,'https://example.org/doc')
  pick('整理关键结论');shot(t,'toolbar-styled')
  t.keyboard.press('Control+s');wait_state(t,'!dirty')
  v=t.evaluate('body.value')
  t.reload();t.wait_for_selector('#body .cm-content');assert t.evaluate('body.value')==v
  t.get_by_text('完整预览',exact=True).click()
  expect(t.locator('#read h2')).to_have_css('text-align','center')
  expect(t.locator('#read span')).to_have_css('font-size','22px')
  expect(t.locator('#read .localComment')).to_contain_text('周五前核实 <依据> & 来源')
  assert not t.locator('#read 依据').count()
  assert t.evaluate("noteFile('验收',body.value,'html').text.includes('color:#235bc1')")
  shot(t,'toolbar-preview')
  t.get_by_text('返回编辑',exact=True).click()
  pick('查找依据');tap(t,'问 AI','解释选区')
  assert t.inner_text('dialog pre').strip().endswith('查找依据');t.click('#cancel')
  pick('记录问题');tap(t,'问 AI','选区提问')
  assert t.inner_text('dialog pre').strip().endswith('记录问题');t.click('#cancel')
  pick('原文');tap(t,'链接');modal(t,'https://example.org/new')
  assert 'https://example.org/new' in t.evaluate('body.value')
  pick('整理关键结论');t.keyboard.press('Control+Alt+m')
  expect(t.locator('.selectionDialog input')).to_have_value('周五前核实 <依据> & 来源')
  t.locator('.selectionDialog').get_by_text('移除').click()
  assert '周五前核实' not in t.evaluate('body.value')
  t.keyboard.press('Control+z');assert t.evaluate("body.value.includes('周五前核实')")
  for labels,needle in [(('行内代码',),chr(96)+'工具测试'+chr(96)),(('插入与引用','划词引用'),'> 工具测试'),(('插入与引用','插入表格'),'| 项目 |'),(('插入与引用','插入 Mermaid'),'mermaid'),(('段落对齐','右对齐'),'align:right'),(('段落对齐','两端对齐'),'align:justify')]:
   t.evaluate("change('工具测试');body.focus();body.setSelectionRange(0,4)")
   tap(t,*labels)
   assert needle in t.evaluate('body.value'),labels
  t.evaluate(r"change('~~~js\n工具测试\n~~~');body.focus();body.setSelectionRange(6,10)")
  tap(t,'下划线');assert '<span' not in t.evaluate('body.value')
  print('workspace checks OK')
  q=c.new_page();q.set_viewport_size(dict(width=320,height=700));q.goto(url.replace('index.html','panel.html'));q.set_default_timeout(4500)
  q.on('pageerror',lambda e:errors.append(str(e)))
  q.click('#new');q.fill('#panelDialog textarea','选区验收');q.click('#panelOK');q.click('#sideEdit')
  q.click('#panelEdit .cm-content');q.keyboard.insert_text(text);select(q,3,0,6)
  shot(q,'toolbar-panel')
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth')
  tap(q,'颜色与高亮','绿色');tap(q,'预览选区润色');q.wait_for_timeout(250)
  assert '润色' in q.input_value('#chatInput')
  assert '笔记选区' in q.inner_text('body')
  assert not errors,errors
  print('panel checks OK')
  shot(q,'toolbar-panel-ai')
 finally:c.close()

with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add')
  for s in ['## **来源**','- **来源**','<span style="color:#235bc1;text-decoration:underline;">来源</span>']:
   t.evaluate("s=>{change(s+'\\n目标');let i=s.indexOf('来源');body.setSelectionRange(i,i+2)}",s)
   t.click('#brush')
   t.evaluate("()=>{let i=body.value.indexOf('目标');body.setSelectionRange(i,i+2);el('body').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))}")
   result=t.evaluate('body.value').splitlines()[-1]
   assert result==s.replace('来源','目标'),result
   t.keyboard.press('Escape')
  t.evaluate("change('');body.focus()")
  t.locator('#body .cm-content').evaluate("""el=>{const d=new DataTransfer();d.setData('text/plain','样本');d.setData('text/html','<p><span style="color:#235bc1;background-color:#ffed99;font-size:22px;text-decoration:underline">样本</span></p>');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))}""")
  assert 'color:#235bc1;background-color:#ffed99;font-size:22px;text-decoration:underline;' in t.evaluate('body.value')
  assert 5==t.evaluate(r"renderMd('- A\n  - B\n    - C\n      - D\n        - E')").count('<ul>')
  t.set_default_timeout(4500)
  t.fill('#title','分类验收')
  t.select_option('#filter',index=6);t.click('#assignProject')
  t.fill('#projectName','研发');t.click('#projectForm button')
  wait_state(t,"document.querySelector('#boundProject').textContent==='研发'&&!document.querySelector('#memoryDialog').inert")
  t.fill('#noteFolder','需求');t.fill('#noteTags','重点,资料,重点');t.click('#categoryForm button')
  wait_state(t,"!dirty && current.folder==='需求'")
  t.keyboard.press('Escape');t.reload();t.wait_for_selector('#body .cm-content')
  assert t.evaluate("current.folder==='需求'&&current.tags.length===2")
  assert t.evaluate("makeBackup(true).data.notes.some(n=>n.folder==='需求'&&n.tags.length===2)")
  t.select_option('#filter',index=0)
  for q in ['#重点','/需求','@研发']:
   t.fill('#search',q);t.wait_for_timeout(240);assert '分类验收' in t.inner_text('nav'),q
  t.fill('#search','')
  t.evaluate("""change('<span style="color:#235bc1;">测试</span><!--align:center-->\\n![图](data:image/png;base64,YWJj)');window.showDirectoryPicker=async()=>navigator.storage.getDirectory()""")
  with t.expect_download(timeout=4000) as dl:t.select_option('#export',index=8)
  assert '<span' not in dl.value.path().read_text('utf8')
  t.select_option('#export',index=9);t.wait_for_timeout(500)
  assert t.evaluate("""async()=>{for await(const [key,d] of (await navigator.storage.getDirectory()).entries())if(key.startsWith('note-')){const a=await d.getDirectoryHandle('assets');return (await (await (await a.getFileHandle('image-1.png')).getFile()).text())==='abc'}}""")
  assert t.evaluate("""()=>{const a=portableRows(makeBackup(true).data.notes).find(x=>x.note.folder==='需求');return a.project==='研发'&&a.note.tags.includes('重点')}""")
  t.click('#classifyNote')
  t.screenshot(path='screenshots/classify.png')
  t.fill('#noteFolder','父/子');t.click('#categoryForm button')
  wait_state(t,"document.body.innerText.includes('路径分隔符')")
  assert t.evaluate("current.folder==='需求'")
  t.fill('#noteFolder','');t.click('#categoryForm button')
  wait_state(t,"!dirty&&!current.folder")
  t.keyboard.press('Escape')
  assert t.evaluate("current.tags.includes('资料')")
  t.evaluate("""change('<span style="color:#235bc1;">来源</span>\\n<span style="color:#bf3038;" title="保留">目标</span>')""")
  for _ in range(2):
   t.evaluate("()=>{const i=body.value.indexOf('来源');body.setSelectionRange(i,i+2)}")
   t.click('#brush')
   t.evaluate("()=>{let i=body.value.indexOf('目标');body.setSelectionRange(i,i+2);el('body').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))}")
   assert t.evaluate('body.value').endswith('<span style="color:#235bc1;" title="保留">目标</span>')
  assert not errors,errors
 finally:c.close()

with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add');t.fill('#title','组合格式验收');t.click('#body .cm-content')
  t.keyboard.insert_text('## **原始标题**\n\n目标段落\n\n- 资料\n  - 来源\n    - 引文')
  def drag(i,s):
   x,y,z=t.locator('#body .cm-line').nth(i).evaluate("""(el,s)=>{
    const it=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
    while(it.nextNode()){const n=it.currentNode,p=n.data.indexOf(s)
     if(p<0)continue
     const r=document.createRange();r.setStart(n,p);r.setEnd(n,p+s.length)
     const b=r.getBoundingClientRect();return [b.left+1,b.top+b.height/2,b.right-1]}
    throw Error(el.innerHTML)
   }""",s)
   t.mouse.move(x,y);t.mouse.down();t.mouse.move(z,y,steps=12);t.mouse.up()
  drag(0,'原始标题');t.click('#brush');drag(2,'目标段落');t.wait_for_timeout(300)
  print(t.evaluate('body.value'),errors)
  t.screenshot(path='screenshots/brush-applied.png')
  assert t.evaluate('body.value').splitlines()[2]=='## **目标段落**'
  t.keyboard.press('Control+z')
  assert t.evaluate('body.value').splitlines()[2]=='目标段落'
  print('undo OK')
 finally:c.close()

with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.set_default_timeout(4500)
  for i,g in enumerate(['研发','研发','运营']):
   t.click('#add');t.fill('#title','资料'+str(i))
   t.click('#classifyNote');t.fill('#projectName',g);t.click('#projectForm button')
   wait_state(t,"document.querySelector('#boundProject').textContent==='"+g+"'&&!document.querySelector('#memoryDialog').inert")
   t.fill('#noteFolder','计划');t.fill('#noteTags','待办');t.click('#categoryForm button')
   wait_state(t,"!dirty&&current.folder==='计划'");t.keyboard.press('Escape')
  t.click('#catalog>summary')
  t.get_by_text('研发 · 2',exact=True).click()
  t.get_by_text('计划 · 2',exact=True).click()
  expect(t.locator('nav .noteRow')).to_have_count(2)
  t.screenshot(path='screenshots/tree.png')
  def manage(label,value,action):
   t.locator('#categoryTree button[title="管理'+label+'"]:visible').first.click()
   d=t.locator('.categoryDialog')
   if value is not None:d.locator('input').first.fill(value)
   else:t.once('dialog',lambda x:x.accept())
   d.get_by_text(action,exact=True).click()
   expect(d).to_have_count(0)
  t.once('dialog',lambda d:d.accept('空目录'))
  t.get_by_role('button',name='＋ 新建空文件夹').click()
  expect(t.get_by_text('空目录 · 0',exact=True)).to_be_visible()
  t.locator('nav .noteRow').first.drag_to(t.get_by_text('空目录 · 0',exact=True))
  t.locator('.categoryDialog').get_by_text('移动所选').click()
  expect(t.get_by_text('空目录 · 1',exact=True)).to_be_visible()
  manage('空目录','计划','移动所选')
  manage('空目录',None,'删除文件夹')
  manage('计划','需求','全部重命名')
  manage('需求','验收','移动所选')
  manage('验收',None,'删除文件夹')
  manage('#待办','跟进','全部重命名')
  t.reload();t.wait_for_selector('#body .cm-content')
  assert t.evaluate("notes.filter(n=>n.folder==='计划').length===1&&notes.filter(n=>n.tags?.includes('跟进')).length===3")
  print('tree OK')
  t.click('#add')
  def brush(source,target,needle,expected):
   text=source+'\n\n'+target
   t.evaluate("s=>{change(s);const i=s.indexOf('来源');body.setSelectionRange(i,i+2)}",text)
   t.click('#brush')
   t.evaluate("s=>{let i=body.value.indexOf(s);body.setSelectionRange(i,i+s.length);el('body').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))}",needle)
   assert t.evaluate('body.value')==source+'\n\n'+expected,t.evaluate('body.value')
   t.keyboard.press('Control+z');assert t.evaluate('body.value')==text
  brush('## ***来源***','第一\n第二','第一\n第二','## ***第一***\n## ***第二***')
  red='<span style="color:#bf3038;">'
  blue='<span style="color:#235bc1;">'
  end='</span>'
  brush(blue+'来源'+end,red+'前中后'+end,'中',red+'前'+end+blue+'中'+end+red+'后'+end)
  print('brush OK',errors)
  t.click('#add');t.fill('#title','表格与列表验收');t.click('#body .cm-content')
  t.locator('#body .cm-content').evaluate("""el=>{const data=new DataTransfer();data.setData('text/plain','项目进度');data.setData('text/html','<p style="text-align:center">项目进度</p><table><tr><th colspan="2">状态</th><th>验收</th></tr><tr><td rowspan="2">一期</td><td>资料</td><td>完成</td></tr><tr><td>开发</td><td><table><tr><th>名称</th><th>数量</th></tr><tr><td>用例</td><td>74</td></tr></table></td></tr></table><ul><li>阶段一<ol><li>任务<ul><li><input type="checkbox" checked>已完成</li></ul></li></ol></li></ul>');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))}""")
  t.keyboard.press('Control+s');wait_state(t,'!dirty')
  t.reload();t.wait_for_selector('#body .cm-content');t.get_by_text('完整预览',exact=True).click()
  for selector in ['th[colspan="2"]','td[rowspan="2"]','table table','ul ol ul input:checked','p[style*="center"]']:
   expect(t.locator('#read '+selector)).to_have_count(1)
  t.screenshot(path='screenshots/structures.png')
  print('tables OK',errors)
  assert not errors
 finally:c.close()
