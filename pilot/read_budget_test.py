from harness.common import start
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.evaluate("""async()=>{
   localStorage.setItem('suiye.store.v1','old')
   const r=indexedDB.open('suiye.notes',1)
   r.onupgradeneeded=()=>{r.result.createObjectStore('notes');r.result.createObjectStore('state')}
   await new Promise((ok,fail)=>{r.onsuccess=ok;r.onerror=fail})
   const tx=r.result.transaction(['notes','state'],'readwrite')
   tx.objectStore('state').put('old','version')
   for(let i=0;i<10000;i++){
    const id='bulk'+i,body='> 原文摘录自 [测试](https://example.org/news?id='+i+')\\n> 摘录'+i
    tx.objectStore('notes').put(JSON.stringify({id,title:id,time:i+1,body}),'suiye-lab:'+id)
   }
   await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=fail});r.result.close()
  }""")
  q=c.new_page()
  q.add_init_script("""window.reads=0;for(const k of ['get','getAll']){
    const orig=IDBObjectStore.prototype[k]
    IDBObjectStore.prototype[k]=function(...args){
     const r=orig.apply(this,args)
     if(this.name==='notes')r.addEventListener('success',()=>reads+=k==='get'?1:r.result.length)
     return r
    }
  }""")
  q.goto(url.replace('index.html','recall.html'))
  q.evaluate("NoteDB.ready")
  # Direct extension tabs cannot request personal data. Use the real worker sender.
  w=c.service_workers[0]
  def query(i):
   return w.evaluate("i=>chrome.runtime.sendMessage({type:'closedLookup',url:'https://example.org/news?id='+i})",i)
  assert query(5)==['摘录5']
  print('cold reads',q.evaluate('reads'))
  q.reload();q.evaluate('NoteDB.ready')
  assert query(8000)==['摘录8000']
  print('warm reads',q.evaluate('reads'))
  assert q.evaluate('reads')==1
  assert query(12345)==[] and q.evaluate('reads')==1
  q.evaluate('window.reads=0')
  assert query(5)==['摘录5']
  assert q.evaluate('reads')==1
  t.reload();t.wait_for_selector('nav button',timeout=12000)
  assert t.evaluate("NoteDB.active")
  t.evaluate("NoteDB.write('suiye-lab:bulk5',NoteDB.getItem('suiye-lab:bulk5').replace('id=5)','id=12345)'))")
  assert query(5)==[] and query(12345)==['摘录5']
  t.evaluate("NoteDB.write('suiye-lab:bulk5',null)")
  assert query(12345)==[]
  assert not errors,errors
 finally:c.close()
