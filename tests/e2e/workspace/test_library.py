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
 assert '- [ ]' not in t.inner_text('nav')
 t.select_option('#filter',index=2)
 assert t.locator('nav button').count()==4
 t.select_option('#filter',index=0)
 t.wait_for_timeout(250)
 t.screenshot(path='screenshots/library.png')
 t.click('#closeLibrary')
 assert not t.is_visible('aside')
 assert not t.is_visible('#assistant')
 t.reload()
 t.wait_for_selector('#toggleLibrary')
 assert not t.is_visible('aside') and not t.is_visible('#assistant')
 t.screenshot(path='screenshots/reading.png')
 t.click('#zen');t.keyboard.press('Escape')
 assert not t.is_visible('aside')
 t.click('#toggleLibrary')
 t.click('#add')
 t.evaluate(r"change('## test\n\n'+'writing\n'.repeat(65));capture({id:'one',time:100,body:'first',source:{name:'test',url:'https://example.org'}})")
 t.click('#locate')
 t.wait_for_timeout(400)
 assert t.locator('.sourceHead').first.bounding_box()['y']<800
 t.once('dialog',lambda d:d.dismiss())
 t.set_input_files('#file',dict(name='note.md',mimeType='text/plain',buffer=b'not imported'))
 t.locator('#status').filter(has_text='取消').wait_for()
 assert not t.evaluate("notes.some(n=>n.body==='not imported')")
 for width in [1440,1024,760,390]:
  t.set_viewport_size({'width':width,'height':820})
  t.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
  for i in range(2):
   t.click('#closeLibrary' if t.is_visible('aside') else '#toggleLibrary')
   assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
 assert not errors,errors
 t.set_viewport_size({'width':1320,'height':820})
 t.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))')
 t.wait_for_selector('#readLocal:visible, #toggleLibrary[aria-expanded=false]:visible')
 if not t.is_visible('#readLocal'):t.click('#toggleLibrary[aria-expanded=false]')
 t.wait_for_selector('#readLocal',state='visible')
 t.click('#add')
 requests=[]
 t.on('request',lambda r:requests.append(r.url))
 t.click('#readLocal')
 t.set_input_files('#readerFiles',[dict(name='来源.html',mimeType='text/html',buffer=b'<script>window.bad=1</script><img src="https://invalid.example/leak"><p>selected only</p>'),dict(name='idea.md',mimeType='text/plain',buffer=b'# idea'),dict(name='third.txt',mimeType='text/plain',buffer=b'third')])
 t.wait_for_selector('.docTabs button')
 assert t.inner_text('#localReader article')=='selected only'
 assert not t.evaluate('window.bad') and not any('invalid.example' in u for u in requests)
 def choose():
  t.locator('#localReader article').evaluate("a=>{getSelection().selectAllChildren(a);a.dispatchEvent(new MouseEvent('mouseup'))}")
 choose()
 t.fill('#localReader textarea','阅读想法\n多行思考')
 t.click('#localReader footer button')
 t.wait_for_selector('#localReader [role=status]:has-text("已保存")')
 assert t.evaluate("body.value.includes('来源.html')&&body.value.includes('阅读想法\\n想法续行：多行思考')&&!body.value.includes('file://')")
 t.locator('.docTabs button').nth(1).click()
 assert t.inner_text('#localReader article')=='# idea'
 t.locator('.docTabs button').nth(2).click()
 assert t.inner_text('#localReader article')=='third'
 import io,zipfile
 def word(xml):
  data=io.BytesIO()
  with zipfile.ZipFile(data,'w',compression=zipfile.ZIP_DEFLATED) as z:z.writestr('word/document.xml',xml)
  return dict(name='研究.docx',mimeType='application/octet-stream',buffer=data.getvalue())
 t.set_input_files('#readerFiles',word('<x/>'*200001))
 t.wait_for_selector('#localReader [role=status]:has-text("结构过于复杂")')
 assert t.inner_text('#localReader article')=='third'
 t.set_input_files('#readerFiles',word('<!DOCTYPE bad><bad/>'))
 t.wait_for_selector('#localReader [role=status]:has-text("读取失败")')
 assert t.inner_text('#localReader article')=='third'
 xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>本地</w:t></w:r><w:r><w:t>研究</w:t></w:r></w:p><w:del><w:r><w:t>删除内容</w:t></w:r></w:del><w:p><w:r><w:t>第二段</w:t></w:r></w:p></w:body></w:document>'
 t.set_input_files('#readerFiles',word(xml))
 t.wait_for_selector('#localReader article:has-text("本地研究")')
 assert t.inner_text('#localReader article')=='本地研究\n第二段'
 choose()
 t.click('#localReader footer button')
 t.wait_for_selector('#localReader [role=status]:has-text("已保存")')
 assert t.evaluate("body.value.includes('研究.docx')&&body.value.includes('本地研究')&&!body.value.includes('删除内容')")
 # Fail after insertion, then retry without repeating the editor transaction.
 t.locator('.docTabs button').nth(2).click()
 choose()
 t.evaluate("""()=>{window.realWrite=NoteDB.write; NoteDB.write=async()=>{throw new DOMException('full','QuotaExceededError')}}""")
 t.click('#localReader footer button')
 t.wait_for_selector('#localReader footer button:has-text("重试保存")')
 assert t.evaluate("dirty&&body.value.split('本地摘录 · third.txt').length===2")
 t.evaluate("()=>{NoteDB.write=window.realWrite;delete window.realWrite}")
 t.click('#localReader footer button')
 t.wait_for_selector('#localReader [role=status]:has-text("已保存")')
 assert t.evaluate("!dirty&&JSON.parse(NoteDB.getItem(prefix+current.id)).body.split('本地摘录 · third.txt').length===2")
 t.click('#localReader header button:last-child')
 assert not errors,errors
 print('library pass')
 c.close()
