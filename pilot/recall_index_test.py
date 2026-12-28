from playwright.sync_api import sync_playwright
from harness.common import start,wait_state

with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add');t.evaluate("change('索引测试');save()")
  q=c.new_page()
  q.on('pageerror',lambda e:errors.append(str(e)))
  q.goto(url.replace('index.html','panel.html'))
  q.wait_for_selector('#target option',state='attached')
  def put(src,**fields):
   note=dict(id='audit',time=123,title='来源测试',body=('> 原文摘录自 [资料]('+src+')\n> 仅供测试\n\n')*2)
   note.update(fields)
   t.evaluate("n=>localStorage.setItem('suiye-lab:audit',JSON.stringify(n))",note)
  a='https://example.org/article?id=1'
  b='https://example.org/article?id=2'
  def count(src):
   return q.evaluate('u=>pageMatches(u,true)',src)
  assert count(a)==0
  put(a+'&utm_source=feed')
  wait_state(q,"pageMatches('https://example.org/article/?id=1#section2',true)===2")
  assert count(a.replace('https','http'))==0 and count(a+'&token=secret') is None
  assert q.evaluate("u=>pageMatches(u).length",a)==2
  put(b.replace('https','http'))
  wait_state(q,"pageMatches('https://example.org/article?id=2',true)===2")
  assert count(a)==0
  put(b,clips=[dict(limitedSource=b)])
  wait_state(q,"pageMatches('https://example.org/article?id=2',true)===0")
  put(a)
  wait_state(q,"pageMatches('https://example.org/article?id=1',true)===2")
  put(a,deletedAt=999)
  wait_state(q,"pageMatches('https://example.org/article?id=1',true)===0")
  put(a)
  wait_state(q,"pageMatches('https://example.org/article?id=1',true)===2")
  q.evaluate("u=>append('audit',{id:'new',body:'新资料',time:456,source:{name:'资料',url:u}})",b)
  assert count(b)==1
  assert q.evaluate("""()=>{
   const get=Storage.prototype.getItem
   let reads=0
   try{
    Storage.prototype.getItem=function(k){if(k.startsWith(prefix))reads++;return get.call(this,k)}
    pageMatches('https://example.org/article?id=999',true)
    if(reads!==0)return false
    refresh();reads=0;refresh()
    return reads<=2
   }finally{Storage.prototype.getItem=get}
  }""")
  t.evaluate("localStorage.removeItem('suiye-lab:audit')")
  wait_state(q,"pageMatches('https://example.org/article?id=2',true)===0")
  assert not errors,errors
  print('recall index, incremental changes, permissions boundary and zero-read misses passed')
 finally:c.close()
