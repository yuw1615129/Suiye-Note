from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as p:
 from harness.common import start
 c,t,url,errors=start(p)
 t.evaluate('''()=>{window.calls=[];window.fetch=async(url,opts)=>{
  calls.push([url,opts.headers.Authorization,JSON.parse(opts.body).model])
  return {ok:true,json:async()=>({choices:[{message:{content:'ok'}}]})}
 }}''')
 t.click('#assist')
 assert t.is_hidden('#assist')
 t.screenshot(path='screenshots/assistant-first-037.png')
 t.click('#hideAI')
 assert t.evaluate("document.activeElement.id==='assist'")
 t.click('#assist')
 t.click('#model')
 t.fill('#key','mock-ds')
 t.click('#confirm')
 t.click('#model');t.select_option('#vendor','qwen');t.fill('#qwenSpace','demo');t.click('#cancel')
 t.click('#send')
 assert t.evaluate("reusableKey()==='mock-ds'&&workspace.value===''")
 t.select_option('#vendor','openai')
 assert not t.input_value('#key') and t.evaluate("reusableKey()===''&&token.length>0")
 t.fill('#modelId','mock-model')
 t.fill('#key','mock-oa')
 t.screenshot(path='screenshots/provider-037.png')
 t.evaluate("""()=>{chrome.permissions.request=async opts=>{window.requested=opts.origins;return !!window.allow}}""")
 t.click('#confirm')
 t.wait_for_selector('#apiError')
 assert not t.evaluate('calls') and t.evaluate('requested')==['https://api.openai.com/*']
 t.evaluate('window.allow=true')
 t.click('#confirm')
 t.wait_for_selector('#actions')
 assert t.evaluate('calls')==[['https://api.openai.com/v1/chat/completions','Bearer mock-oa','mock-model']]
 t.click('#send')
 t.select_option('#vendor','deepseek')
 assert not t.input_value('#key') and t.evaluate("reusableKey()===''&&token.length>0")
 t.click('#confirm')
 assert len(t.evaluate('calls'))==1
 t.fill('#key','mock-ds2');t.click('#confirm');t.wait_for_selector('#actions')
 assert t.evaluate('calls')[-1]==['https://api.deepseek.com/chat/completions','Bearer mock-ds2','deepseek-flash']
 for provider,host,path in [('glm','open.bigmodel.cn','/api/paas/v4/chat/completions'),('kimi','api.moonshot.cn','/v1/chat/completions'),('qwen','demo.cn-beijing.maas.aliyuncs.com','/compatible-mode/v1/chat/completions')]:
  t.click('#send');t.select_option('#vendor',provider)
  assert not t.input_value('#key') and t.evaluate("reusableKey()===''&&token.length>0")
  if provider=='qwen':t.fill('#qwenSpace','demo')
  model=t.input_value('#modelId')
  t.fill('#key','mock-'+provider);t.click('#confirm');t.wait_for_selector('#actions')
  assert t.evaluate('calls')[-1]==['https://'+host+path,'Bearer mock-'+provider,model]
  assert t.evaluate('requested')==['https://'+host+'/*']
 t.click('#model');t.fill('#qwenSpace','other');t.click('#confirm')
 assert t.is_visible('#aiDialog') and t.evaluate("!reusableKey()")
 t.click('#cancel');t.click('#model')
 assert t.evaluate("workspace.value==='demo'&&reusableKey()==='mock-qwen'")
 t.click('#cancel')
 assert not errors,errors
 print('providers OK')
 c.close()
