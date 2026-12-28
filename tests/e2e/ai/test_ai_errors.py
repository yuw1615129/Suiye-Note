from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as p:
 c=p.chromium.launch_persistent_context('',channel='chrome',headless=True,args=['--enable-unsafe-extension-debugging'],ignore_default_args=['--disable-extensions'],viewport={'width':1320,'height':820})
 s=c.browser.new_browser_cdp_session()
 ext=s.send('Extensions.loadUnpacked',{'path':str(Path.cwd()/'ext')})['id']
 t=c.new_page()
 errors=[]
 t.on('pageerror',lambda e:print(e))
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.set_default_timeout(2500)
 url='chrome-extension://'+ext+'/index.html'
 t.goto(url)
 t.wait_for_selector('nav button')
 t.clock.install()
 t.click('#add')
 t.fill('#title','private-title')
 t.evaluate("change('SAMPLE')")
 t.click('#assist')
 golden=json.loads(Path('fixtures/ai-prompts.golden.json').read_text(encoding='utf8'))
 secret='TEST_ONLY_59d6'
 held=[]
 sent=[]
 def respond(r):
  sent.append(r.request)
  if isinstance(case,int):r.fulfill(status=case,body='error')
  elif case=='invalid':r.fulfill(body='not-json')
  elif case=='empty':r.fulfill(json={'choices':[]})
  elif case=='missing':r.fulfill(json={})
  elif case=='bad':r.fulfill(json={'choices':[{'message':{'content':{}}}]})
  elif case=='network':r.abort()
  elif case=='ok':r.fulfill(json={'choices':[{'message':{'content':'answer'}}]})
  else:held.append(r)
 t.route('https://api.deepseek.com/**',respond)
 def send():
  t.click('#tasks button')
  preview=t.text_content('#packet')
  t.fill('#key',secret)
  n=len(sent)
  with t.expect_request('https://api.deepseek.com/**'):
   t.evaluate("()=>{const b=el('confirm');b.click();b.click()}")
  t.wait_for_selector('#aiDialog',state='hidden')
  assert len(sent)==n+1
  r=sent[-1]
  payload=r.post_data_json
  assert r.method=='POST' and r.url=='https://api.deepseek.com/chat/completions'
  assert r.headers.get('authorization')=='Bearer '+secret
  assert set(payload)=={'model','messages'} and payload['model']=='deepseek-flash'
  sys,user=payload['messages']
  assert sys==dict(role='system',content='你是随页摘录内置的随页笔记 AI 助手。仅使用实际提供的材料与上下文，不声称已读取未提供的文件或已执行未完成的操作。'+golden['guide'])
  assert set(user)=={'role','content'} and user['role']=='user' and user['content'].startswith('处理要求\n')
  assert sys['content']+'\n\n'+user['content']==preview
  assert all(x not in r.post_data for x in [secret,'Authorization','private-title'])
 for case in ['ok',401,429,500,'empty','missing','invalid','bad','network','timeout','stop','ok']:
  send()
  if case in ('timeout','stop'):
   t.wait_for_selector('#stop')
   if case=='timeout':t.clock.fast_forward(90001)
   else:t.click('#stop')
   held.pop().abort()
  t.wait_for_selector('#stop',state='hidden')
  msg=t.inner_text('#result')
  expected={'ok':'answer','empty':'未收到有效内容','missing':'未收到有效内容','timeout':'请求超时','stop':'已停止生成'}
  if isinstance(case,int):
   assert msg.startswith(f'DeepSeek 请求失败（{case}）') and {401:'API Key',429:'额度',500:'稍后重试'}[case] in msg
  elif case in expected:assert msg==expected[case]
  else:assert msg.strip() and msg not in ('answer','正在整理…')
  assert t.evaluate('[busy,!!running,!!review]')==[False,False,case=='ok']
  assert t.is_hidden('#actions')==(case!='ok')
  print(case,'OK')
 case='stop'
 send()
 t.click('#stop')
 case='ok'
 send()
 t.wait_for_selector('#actions')
 held.pop().abort()
 assert t.inner_text('#result')=='answer'
 case='switch'
 send()
 t.click('#add')
 held.pop().abort()
 assert not t.inner_text('#result') and t.is_hidden('#actions')
 assert t.evaluate("!JSON.stringify(localStorage).includes(token)&&token.length>0")
 assert t.evaluate("async()=>!JSON.stringify(await chrome.storage.local.get(null)).includes(token)")
 t.reload()
 t.wait_for_selector('nav button')
 assert t.evaluate("token===''")
 t.evaluate("change('a'.repeat(12001))")
 t.click('#tasks button')
 assert '内容较长' in t.inner_text('#sizeInfo') and t.is_enabled('#confirm')
 assert '已配置' not in t.get_attribute('#key','placeholder')
 t.click('#cancel')
 t.evaluate(r"change('> 原文摘录自 [a](https://a.test/)\n\n> TEXT1\n\n> 原文摘录自 [b](https://b.test/)\n\n> TEXT2')")
 t.select_option('#export','reuse-quotes')
 for skill in golden['workflows']:
  t.select_option('#recipe',skill['id'])
  with t.expect_download() as d:t.click('#downloadSkill')
  doc=d.value.path().read_text(encoding='utf8')
  assert 'name: suiye-'+skill['id'] in doc and golden['guide'] in doc
  assert t.input_value('#instruction') in doc and all(step in doc for step in skill['steps'])
  assert 'TEXT1' not in doc and 'TEXT2' not in doc
  if 'minSources' in skill:assert '至少两个' in doc
  if 'minClips' in skill:assert '需要带来源' in doc
 n=len(sent)
 t.evaluate("change('modified')")
 t.fill('#key',secret);t.click('#confirm')
 assert len(sent)==n and '变化' in t.inner_text('#recipeError')
 assert not errors,errors
 print('AI error, payload, lifecycle, secret and export contracts passed')
 c.close()
