from harness.common import start
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
 c,t,url,errors=start(p)
 t.click('#add')
 t.fill('#title','测试/资料')
 t.evaluate("save()")
 t.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}});void 0")
 assert t.locator('#sources button').count()==0 and '本地笔记' in t.inner_text('#sources')
 assert t.locator('#export [data-quotes]:disabled').count()==2
 assert t.evaluate("Array.from(el('export').querySelectorAll('optgroup'),g=>g.label)")==['下载文件','复制到剪贴板','AI 材料']
 def add(u,v=''):
  t.click('#addSource');t.fill('#sourceUrl',u);t.fill('#quoteText',v)
  assert t.inner_text('#saveSource')==('追加摘录' if v.strip() else '关联网页')
  t.click('#saveSource');t.wait_for_selector('#sourceDialog',state='hidden')
 a='https://example.org/first'
 b='https://other.org/draft'
 assert t.evaluate("""()=>{
  const f=document.createElement('form')
  const b=button(f,'test',()=>{})
  return b.type==='button'&&el('saveSource').type==='submit'
 }""")
 t.click('#addSource')
 t.fill('#sourceUrl',a);t.press('#sourceUrl','Enter')
 t.wait_for_selector('#sourceDialog',state='hidden')
 assert t.evaluate("current.sourceLinks.length===1&&!body.value")
 t.click('#addSource')
 t.evaluate("window.invalidCount=0;el('sourceUrl').addEventListener('invalid',()=>window.invalidCount++)")
 t.once('dialog',lambda d:d.accept())
 t.locator('#savedLinks').get_by_text('移除').click()
 assert t.evaluate("!invalidCount&&el('sourceDialog').open&&current.sourceLinks.length===0")
 t.click('#closeSource')
 add(a,'  ')
 assert t.locator('#export [data-quotes]:disabled').count()==2
 t.click('#addSource');t.fill('#sourceUrl',b);t.fill('#quoteText','未提交草稿')
 t.once('dialog',lambda d:d.dismiss())
 t.locator('#savedLinks').get_by_text('移除').click()
 assert t.is_visible('#sourceDialog') and t.evaluate("current.sourceLinks.length===1&&!body.value")
 t.locator('#savedLinks').get_by_text('编辑').click()
 assert t.is_hidden('#quoteText')
 t.click('#cancelLinkEdit')
 assert t.input_value('#sourceUrl')==b and t.input_value('#quoteText')=='未提交草稿'
 t.once('dialog',lambda d:d.accept())
 t.locator('#savedLinks').get_by_text('移除').click()
 assert t.evaluate("current.sourceLinks.length===0&&!body.value") and t.input_value('#sourceUrl')==b
 t.click('#closeSource')
 add(a);add(a,'第一条');add(b,'第二条');add(a,'第三条')
 assert t.locator('#export [data-quotes]:disabled').count()==0
 assert t.locator('#sources .sourceRef').count()==2
 row=t.locator('#sources .sourceRef').first
 row.get_by_text('定位').click();assert t.evaluate('lastClip')==0
 row.get_by_text('定位').click();assert t.evaluate('lastClip')==2
 original=t.evaluate('body.value')
 row.get_by_text('编辑').click()
 assert t.is_visible('#quoteOriginHint') and t.is_visible('#savedLinks')
 t.fill('#sourceUrl',b);t.click('#saveSource')
 assert '已关联' in t.inner_text('#sourceError')
 t.fill('#sourceUrl',a);t.fill('#sourceLabel','测试来源');t.click('#saveSource')
 t.wait_for_selector('#sourceDialog',state='hidden')
 assert t.evaluate("current.sourceLinks[0].name==='测试来源'")
 row.get_by_text('编辑').click()
 t.fill('#sourceUrl','https://example.org/new');t.click('#saveSource')
 t.wait_for_selector('#sourceDialog',state='hidden')
 assert t.evaluate("current.sourceLinks[0].url==='https://example.org/new'") and t.evaluate('body.value')==original
 assert '测试来源' in t.inner_text('#sources')
 t.once('dialog',lambda d:d.accept());t.locator('#sources .unlink').click()
 t.click('#addSource');t.fill('#sourceUrl','https://example.org/shared');t.press('#sourceUrl','Enter')
 t.wait_for_selector('#sourceDialog',state='hidden')
 add('https://example.org/shared','同址引用')
 t.once('dialog',lambda d:d.accept());t.locator('#sources .unlink').click()
 assert t.evaluate("current.sourceLinks.length===0&&quotes(body.value).length===4&&body.value.includes('同址引用')")
 t.click('#undo')
 t.evaluate('save()')
 assert t.evaluate('body.value')==original and t.evaluate('current.sourceLinks.length')==0
 assert t.locator('#sources .sourceRef').count()==2
 t.select_option('#export',index=5)
 assert '第三条' in t.evaluate('window.copied') and '已复制引用流' in t.inner_text('#status')
 with t.expect_download() as dl:t.select_option('#export',index=1)
 assert dl.value.suggested_filename in t.inner_text('#status')
 t.select_option('#export','reuse-quotes');assert t.evaluate("pending.type==='quotes'")
 t.click('#cancel')
 t.reload();t.wait_for_selector('#sources a')
 assert t.evaluate('body.value')==original and not t.evaluate('current.sourceLinks.length')
 assert not errors,errors
 print('source manager, cancel, duplicate, shared URL, navigation, exports passed')
 c.close()
