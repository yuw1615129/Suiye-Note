from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as p:
 from harness.common import start,wait_state
 c,t,url,errors=start(p)
 t.click('#add')
 t.evaluate("change('base');save()")
 w=c.new_page();w.goto(url)
 w.wait_for_selector('nav button')
 assert w.evaluate('body.value')=='base'
 t.evaluate("""()=>{navigator.locks.request('suiye:note:'+current.id,()=>new Promise(r=>window.unlock=r))}""")
 wait_state(t,'!!window.unlock')
 for page,v in [(t,'A'),(w,'B')]:
  page.evaluate("v=>{change(v);window.done=save()}",v)
 t.evaluate("change('A final');window.unlock()")
 assert t.evaluate('window.done') and not w.evaluate('window.done')
 assert w.is_visible('#rescue') and w.evaluate('body.value')=='B'
 assert t.evaluate('JSON.parse(localStorage.getItem(prefix+current.id)).body')=='A final'
 w.click('#saveCopy');w.close()
 t.evaluate("""async()=>{
  const item={id:'retry',body:'clip',time:5,target:current.id,source:{url:'https://example.org/',name:'site'}}
  await store.set({retry:item})
  await receive()
  item.destination=current.id
  await store.set({retry:item})
  await receive()
 }""")
 assert t.evaluate("current.clips.length===1&&quotes(body.value).length===1")
 assert not t.evaluate("store.get('retry')")
 t.evaluate("""()=>{window.originalSet=Storage.prototype.setItem
 Storage.prototype.setItem=function(k,v){if(k.startsWith(prefix))throw new DOMException('Full','QuotaExceededError');return originalSet.call(this,k,v)}
 change('still here')}""")
 t.wait_for_selector('#rescue')
 assert t.evaluate("dirty&&body.value==='still here'")
 t.evaluate("Storage.prototype.setItem=originalSet;save()")
 assert not t.evaluate("dirty")
 t.evaluate("body.focus();body.setSelectionRange(0,0)")
 t.keyboard.insert_text('fresh ')
 t.reload();t.wait_for_selector('nav button')
 assert t.evaluate("body.value")=='fresh still here'
 assert t.evaluate("save()")
 assert not errors,errors
 print('concurrent writes, pending edits, recovery, queue retry, quota and reload passed')
 c.close()
