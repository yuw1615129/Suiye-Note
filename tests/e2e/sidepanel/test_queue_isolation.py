from harness.common import start
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add')
  t.fill('#title','窗口隔离')
  t.evaluate('save()')
  q=c.new_page()
  q.on('pageerror',lambda e:errors.append(str(e)))
  q.goto(url.replace('index.html','panel.html'))
  q.wait_for_selector('#target option',state='attached')
  assert q.evaluate('''async()=>{
   await drain()
   const jobs=Array.from({length:50},()=>drain())
   await Promise.all(jobs)
   return new Set(jobs).size===1 && drain()!==jobs[0]
  }''')
  assert q.evaluate('''async()=>{
   let runs=0,release,started
   const start=new Promise(resolve=>started=resolve)
   const blocked=new Promise(resolve=>release=resolve)
   const scan=captureScanner(async()=>{if(++runs===1){started();await blocked}})
   const first=scan()
   await start
   const second=scan()
   const joined=scan()
   release()
   await Promise.all([first,second,joined])
   return first!==second&&second===joined&&runs===2
  }''')
  other=q.evaluate("async()=> (await chrome.windows.create({url:'about:blank',focused:false})).id")
  q.evaluate("""async other=>{
   const make=(id,win)=>({id,windowId:win,target:target.value,pinned:true,time:Date.now(),body:id,source:{name:'测试',url:'https://example.org/article'}})
   await local.set({foreign:make('foreign',other),mine:make('mine',windowId)})
   await drain()
  }""",other)
  expect(q.locator('main')).to_contain_text('mine')
  assert q.evaluate("async()=>!!(await local.get('foreign')).foreign && !read(target.value).body.includes('foreign')")
  q.evaluate("async w=>{await chrome.windows.remove(w); await drain()}",other)
  expect(q.locator('#pending button')).to_have_count(1)
  q.click('#pending button')
  q.click('#panelDialog button[type=button]')
  assert q.evaluate("async()=>!!(await local.get('foreign')).foreign")
  q.click('#pending button')
  q.click('#panelOK')
  expect(q.locator('main')).to_contain_text('foreign')
  q.evaluate('drain()')
  assert q.evaluate("read(target.value).clips.filter(c=>c.id==='foreign').length===1")
  q.evaluate("""async()=>{
   await local.set({broken:{id:'broken',pinned:true},good:{id:'good',windowId,target:target.value,pinned:true,time:3,body:'有效记录',source:{name:'测试',url:'https://example.org/'}}})
   await drain()
  }""")
  expect(q.locator('main')).to_contain_text('有效记录')
  assert q.evaluate("async()=>!!(await local.get('broken')).broken") and not errors,errors
  print('window isolation, orphan confirmation and malformed queue passed')
 finally:c.close()
