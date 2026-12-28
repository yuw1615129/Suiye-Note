"""Opt-in Windows desktop smoke. Requires pywin32, Chrome, Playwright and built extension path."""
from pathlib import Path
import json, sys, subprocess, secrets
from playwright.sync_api import sync_playwright
if __name__=='__main__':
 if not __debug__:raise RuntimeError('Assertions required')
 here=Path(__file__).resolve().parents[2]
 (here/'build').mkdir(exist_ok=True)
 ext=Path(sys.argv[1]).resolve(strict=True)
 title='SuiyeSmoke'+secrets.token_hex(8)
 with sync_playwright() as p:
  c=p.chromium.launch_persistent_context('',channel='chrome',headless=False,args=['--enable-unsafe-extension-debugging','--no-first-run'],ignore_default_args=['--disable-extensions'],no_viewport=True)
  b=c.browser.new_browser_cdp_session()
  eid=b.send('Extensions.loadUnpacked',{'path':str(ext)})['id']
  url='chrome-extension://'+eid+'/'
  t=c.new_page();t.goto(url+'index.html');t.wait_for_selector('nav button')
  stage=sys.argv[2] if len(sys.argv)>2 else ''
  if stage:
   assert stage in ('A','B','C','D')
   t.set_viewport_size(dict(width=950,height=760));t.click('#assist')
  t.evaluate('async()=>{const w=await chrome.windows.getCurrent();await chrome.sidePanel.open({windowId:w.id})}')
  t.wait_for_timeout(1000)
  targets=b.send('Target.getTargets')['targetInfos']
  answers={}
  b.on('Target.receivedMessageFromTarget',lambda x:answers.update({json.loads(x['message']).get('id'):json.loads(x['message'])}))
  def attach(target):
   sid=b.send('Target.attachToTarget',{'targetId':target['targetId'],'flatten':False})['sessionId']
   def send(method,**kw):
    answers.clear()
    b.send('Target.sendMessageToTarget',{'sessionId':sid,'message':json.dumps({'id':1,'method':method,'params':kw})})
    for i in range(60):
     if 1 in answers:break
     t.wait_for_timeout(30)
    if 'error' in answers[1]:raise Exception(answers[1]['error'])
    return answers[1]['result']
   return send
  q=attach(next(x for x in targets if x['url']==url+'panel.html'))
  def js(s):return q('Runtime.evaluate',expression=s,returnByValue=True)['result'].get('value')
  def click(css):
   x,y=js("(()=>{const e=document.querySelector('"+css+"');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
   for k in ('mousePressed','mouseReleased'):q('Input.dispatchMouseEvent',type=k,x=x,y=y,button='left',clickCount=1)
   t.wait_for_timeout(250)
  if stage=='A':
   click('#new');q('Input.insertText',text='目录测试');click('#panelOK')
   click('#sideEdit');click('.cm-content');q('Input.insertText',text='# A标题\n内容\n## B标题')
   click('#allView');click('#sideOutline');t.wait_for_timeout(1900)
   assert 'B标题' in js('read(selected).body')
   click('.headingRow button:last-child')
   assert js('document.querySelector("#panelEdit").offsetHeight>0')
   click('#askSide')
   assert js('document.querySelector("#captureNow").offsetHeight>0')
   print('Native outline autosave + capture PASS')
   t.bring_to_front();t.set_viewport_size(dict(width=1300,height=820))
   t.set_default_timeout(5000);t.wait_for_timeout(600);t.keyboard.press('Escape')
   t.click('#add');t.fill('#title','导入复核');t.evaluate("change('原始正文');save()")
   import json
   data=t.evaluate('makeBackup(true).data')
   t.once('dialog',lambda d:d.accept())
   t.click('#safety');t.click('#recycleTab');t.click('#trashNote')
   t.wait_for_selector('#vault',state='hidden')
   t.set_input_files('#file',dict(name='old.json',mimeType='application/json',buffer=json.dumps(data).encode()))
   t.wait_for_selector('#importReview')
   assert not t.locator('#importReview input').first.is_checked()
   t.click('#applyReview')
   assert t.evaluate("!snapshot().some(n=>n.title==='导入复核')")
   print('native deleted import PASS')
   c.close();sys.exit(0)
  if stage=='B':
   click('#new');q('Input.insertText',text='目录测试');click('#panelOK')
   click('#sideEdit');click('.cm-content');q('Input.insertText',text='# A标题\n内容\n## B标题')
   click('#allView');click('#sideOutline');t.wait_for_timeout(1900)
   assert 'B标题' in js('read(selected).body')
   click('.headingRow button:last-child')
   assert js('document.querySelector("#panelEdit").offsetHeight>0')
   click('#askSide')
   assert js('document.querySelector("#captureNow").offsetHeight>0')
   print('Native outline autosave + capture PASS')
   click('#sideEdit');click('#directory');click('.headingRow button:last-child')
   click('#panelEdit .cm-content');click('.compactTools button');click('#saveSide')
   assert '**' in js('read(selected).body')
   print('native tools, directory PASS')
   c.close();sys.exit(0)
  if stage=='C':
   t.bring_to_front();t.set_viewport_size(dict(width=1320,height=820));t.set_default_timeout(4500);t.wait_for_timeout(550)
   sent=[]
   def answer(r):
    sent.append(r.request.post_data_json)
    r.fulfill(json={'choices':[{'message':{'content':'编辑建议'}}]})
   t.route('https://api.deepseek.com/**',answer)
   t.click('#add');t.evaluate(r"change('# 章节一\n实测文字\n# 章节二\n不能发送');body.setSelectionRange(6,6);save()")
   if not t.is_visible('#modifyMode'):t.click('#assist')
   t.click('#model');t.fill('#key','mock');t.click('#confirm')
   t.click('#modifyMode');t.select_option('#editScope','section');t.locator('#editTasks button').first.click()
   t.click('#cancel');t.fill('#editQuestion','保留原意');t.click('#editDirect');t.wait_for_selector('#acceptEdit')
   assert len(sent)==1 and '不能发送' not in str(sent) and '实测文字' in str(sent)
   t.click('#rejectEdit');assert t.evaluate("body.value.includes('实测文字')")
   t.click('#chatMode');t.evaluate("localStorage.setItem('suiye.memory.v1.test',JSON.stringify({enabled:true,text:'中文输出',rev:'1',project:''}))")
   t.fill('#chatInput','中文问题');t.click('#chatMemory summary');t.wait_for_selector('#chatMemory .recommended')
   t.click('#directSend');t.wait_for_selector('.chatA');assert '中文输出' not in str(sent[-1])
   print('Native AI scope/reject/recommendation privacy PASS')
   c.close();sys.exit(0)
  if stage=='D':
   t.bring_to_front();t.set_viewport_size(dict(width=1320,height=820));t.set_default_timeout(4500);t.wait_for_timeout(550)
   sent=[]
   def answer(r):
    sent.append(r.request.post_data_json)
    r.fulfill(json={'choices':[{'message':{'content':'编辑建议'}}]})
   t.route('https://api.deepseek.com/**',answer)
   for i in range(2):
    t.click('#add');t.fill('#title','调研'+str(i));t.evaluate(r"i=>{change('命中资料'+i+'\n\n私密段落');save()}",i)
   if not t.is_visible('#chatMode'):t.click('#assist')
   t.click('#chatMode');t.click('#model');t.fill('#key','mock');t.click('#confirm')
   t.click('#research summary');t.fill('#passageQuery','命中资料');t.click('#findPassage')
   t.locator('.passageHit').first.click();t.fill('#chatInput','摘要');t.click('#directSend');t.wait_for_selector('.chatA')
   assert len(sent)==1 and '私密段落' not in str(sent) and '命中资料' in str(sent)
   t.click('#safety');t.click('#diagTab');t.fill('#diagNote','机密描述');t.click('#diagGenerate');t.click('#diagAnalyze')
   assert len(sent)==1
   t.click('#diagSend');t.locator('#diagResult').filter(has_text='编辑建议').wait_for()
   assert len(sent)==2 and '机密描述' not in str(sent[-1]) and '命中资料' not in str(sent[-1])
   print('Native passage search and isolated diagnostics PASS')
   c.close();sys.exit(0)
  click('#new')
  q('Input.insertText',text='原生侧栏实测')
  click('#panelOK')

  assert '原生侧栏实测' in js('document.body.innerText')
  click('#closePanel')
  page=c.new_page()
  page.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body='<title>'+title+'</title><p style="margin:100px">阅读摘录测试</p>'))
  page.goto('https://example.org/story')
  page.bring_to_front();t.wait_for_timeout(500)
  def native(button):
   ps=r'''
   Add-Type -AssemblyName UIAutomationClient
   Add-Type -AssemblyName UIAutomationTypes
   $a=[Windows.Automation.AutomationElement]
   $w=Get-Process chrome | Where-Object MainWindowTitle -like 'SuiyeSmoke084*' | Select-Object -First 1
   if(!$w){throw 'No test window'}
   $root=$a::FromHandle($w.MainWindowHandle)
   $all=$root.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
   foreach($e in $all){
    $name=$e.Current.Name
    if($name -match '扩展程序|随页摘录|Extensions'){Write-Output $name}
    if($name -match 'BUTTONREGEX'){
      $r=$e.Current.BoundingRectangle;$box=$root.Current.BoundingRectangle
      Write-Output ("hit " + $w.MainWindowHandle + " " + $box.Width + " " + $box.Left + " " + $box.Top + " " + [int]($r.Left+$r.Width/2) + " " + [int]($r.Top+$r.Height/2));break
    }
   }'''.replace('BUTTONREGEX',button).replace('SuiyeSmoke084',title)
   import base64
   for attempt in range(3):
    out=subprocess.run(['powershell','-NoProfile','-EncodedCommand',base64.b64encode(ps.encode('utf-16le')).decode()],capture_output=True).stdout.decode('utf8','replace')
    if any(line.startswith('hit ') for line in out.splitlines()):break
    page.bring_to_front();t.wait_for_timeout(500)
   print(out[:320])
   import win32gui
   hit=next(l for l in out.splitlines() if l.startswith('hit '))
   hwnd,width,left,top,x,y=map(int,hit.split()[1:])
   import ctypes
   ctypes.windll.user32.SetThreadDpiAwarenessContext(-4)
   l,u,r,v=win32gui.GetWindowRect(hwnd)
   x,y=l+round((x-left)*(r-l)/width),u+round((y-top)*(r-l)/width)
   print(x,y)
   print('window',win32gui.GetWindowRect(hwnd),win32gui.WindowFromPoint((x,y))==hwnd)
   x,y=win32gui.ScreenToClient(hwnd,(x,y))
   for code,mask in [(512,0),(513,1),(514,0)]:win32gui.PostMessage(hwnd,code,mask,x+(y<<16))
   t.wait_for_timeout(600)
  native('^随页摘录 · 打开侧栏')
  print('panels',len([x for x in b.send('Target.getTargets')['targetInfos'] if x['url']==url+'panel.html']))
  print('grant',t.evaluate("async()=> (await chrome.tabs.query({active:true,currentWindow:true}))[0].url"))
  def attachPanel():
   return attach(next(x for x in b.send('Target.getTargets')['targetInfos'] if x['url']==url+'panel.html'))
  try:q=attachPanel()
  except StopIteration:
   t.evaluate('async()=>{const w=await chrome.windows.getCurrent();await chrome.sidePanel.open({windowId:w.id})}')
   t.wait_for_timeout(750)
   q=attachPanel()
  page.locator('p').click(click_count=3)
  t.wait_for_timeout(500)
  print(js('document.querySelector("#floatToggle").innerText'))
  assert '开' in js('document.querySelector("#floatToggle").innerText')
  page.mouse.click(264,74)
  for _ in range(40):
   if js('document.querySelector("#chatInput")?.value'):break
   t.wait_for_timeout(100)
  assert js('document.querySelector("#chatInput").value && !document.querySelector("#directSend").disabled')
  assert '网页选区' in js('document.querySelector(".chatChip").textContent')
  print('native web ask delivered')
  click('#allView')
  page.locator('p').click(click_count=3)
  t.wait_for_timeout(500)
  page.mouse.click(337,74)
  for _ in range(40):
   if js('!!document.querySelector("#collectPrompt[open]")'):break
   t.wait_for_timeout(100)
  assert js('!!document.querySelector("#collectPrompt[open]")')
  click('#collectPrompt [type=submit]')
  assert js('PromptStore.list().length===1')
  print('Native web prompt capture PASS')
  page.locator('p').click(click_count=3)
  t.wait_for_timeout(500)
  page.mouse.click(134,74)
  t.wait_for_timeout(700)
  assert '1 条摘录' in js('document.querySelector("#count").textContent')

  page.wait_for_function("CSS.highlights.get('suiye-live')?.size===1",timeout=4000)
  click('#markPrefs summary')
  click('#autoMark')
  assert js('document.querySelector("#autoMark").checked')
  click('#markPrefs summary')
  page.reload()
  native('^随页摘录 · 打开侧栏')
  page.wait_for_function("CSS.highlights.get('suiye-page')?.size===1",timeout=5000)
  q=attachPanel()
  print('Native saved selection + revisit PASS')
  print(js('document.body.innerText.slice(0,185)'))

  print(js('document.querySelector("#floatToggle").innerText'))
  click('.clipActions button')
  q('Input.insertText',text='批注测试')
  click('#panelOK')
  click('.clipActions summary')
  click('.removeClip')
  click('#panelOK')
  click('#undoClip')
  print(js('document.querySelector("main").innerText'))
  assert '我的想法：批注测试' in js('document.querySelector("main").innerText')
  x,y=page.evaluate("""()=>{const r=[...CSS.highlights.get('suiye-page')][0].getBoundingClientRect();return [r.x+8,r.y+r.height/2]}""")
  page.mouse.click(x,y)
  for _ in range(30):
   if js('document.querySelector(".markFocus")?.textContent.includes("批注测试")'):break
   t.wait_for_timeout(100)
  assert js('document.querySelector(".markFocus")?.textContent.includes("批注测试")')
  assert '批注测试' not in page.content()
  click('#allView')
  print('Native highlight → annotation PASS')
  for i,site in enumerate(['example.com' ,'example.net'],2):
   page.goto('https://'+site+'/news')
   t.wait_for_timeout(700)
   assert js('document.querySelector("#accessHint")?.textContent')
   native('^随页摘录 · 打开侧栏')
   page.locator('p').click(click_count=3)
   click('#captureNow')
   t.wait_for_timeout(500)
   print(site,js('document.querySelector("#count").textContent'))
   assert str(i)+' 条摘录' in js('document.querySelector("#count").textContent')
  import base64
  (here/'build'/'native-final.png').write_bytes(base64.b64decode(q('Page.captureScreenshot')['data']))
  click('#sideEdit')
  click('#panelEdit .cm-content')
  q('Input.insertText',text='不保存')
  click('#lightEditor [aria-label="关闭编辑"]')
  click('#panelOK')
  assert not js('!!document.querySelector("#lightEditor")')
  click('#askSide')
  if js('!!document.querySelector(".chatChip")'):click('.chatChip')
  assert not js('!!document.querySelector(".chatChip")')
  page.evaluate("document.querySelector('p').textContent='原生侧栏联动第一段'")
  click('#linkPage');click('#panelOK')
  page.locator('p').click(click_count=3)
  t.wait_for_timeout(500)
  assert js('document.querySelector(".quotesTray p")?.textContent')=='原生侧栏联动第一段'
  page.evaluate("document.querySelector('p').textContent='原生侧栏联动第二段'")
  page.locator('p').click(click_count=3)
  t.wait_for_timeout(500)
  click('#chatInput')
  assert js('document.querySelector(".quotesTray p")?.textContent')=='原生侧栏联动第二段'
  (here/'build'/'linked.png').write_bytes(base64.b64decode(q('Page.captureScreenshot')['data']))
  click('#linkPage')
  assert not js('document.querySelector(".quotesTray")')
  print('Native page selection PASS')
  (here/'build'/'chat-final.png').write_bytes(base64.b64decode(q('Page.captureScreenshot')['data']))
  click('#newChat')
  click('#deleteChat')
  click('#panelOK')
  assert js('document.querySelector("select[aria-label]").options.length')==1
  print('draft discard and chat delete passed')
  click('.quickChat button')
  print(js('document.documentElement.scrollWidth<=innerWidth'))
  click('#closePanel')
  assert c.service_workers[0].evaluate("async()=>queueClip('关闭侧栏测试','https://example.net/story','关闭后',true,(await chrome.windows.getCurrent()).id)")
  print('closed panel saved')

  t.bring_to_front();t.click('#add');t.click('.cm-content');t.keyboard.press('Control+k')
  print('CDP Ctrl+K',t.evaluate("body.value.includes('](https://)')"))
  c.close()
