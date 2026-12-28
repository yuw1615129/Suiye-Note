from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add');t.fill('#title','升级测试')
  assert t.evaluate("change('旧正文');save()")
  key=t.evaluate("prefix+current.id")
  def switch():
   t.click('#safety');t.click('#storageTools summary')
   t.once('dialog',lambda d:d.accept())
   try:
    with t.expect_navigation(timeout=6000):t.click('#switchStore',timeout=1800)
   except Exception:
    print(t.locator('#vaultMsg').text_content(),errors)
    raise
   t.wait_for_selector('nav button')
  switch()
  assert t.evaluate('NoteDB.active')
  assert t.evaluate("change('新正文');save()")
  assert t.evaluate("k=>JSON.parse(localStorage.getItem(k)).body",key)=='旧正文'
  t.reload();t.wait_for_selector('nav button')
  assert t.evaluate("body.value==='新正文'&&makeBackup(true).data.notes.some(n=>n.body==='新正文')")
  q=c.new_page();q.goto(url.replace('index.html','panel.html'))
  wait_state(q,"typeof panelService!=='undefined'&&!!panelService.windowId")
  assert q.evaluate("k=>read(k.slice(10)).body",key)=='新正文'
  assert q.evaluate("k=>append(k.slice(10),{body:'追加',time:Date.now(),id:'idb-sample'})",key)
  wait_state(t,"NoteDB.getItem(prefix+current.id).includes('追加')")
  def denied(reason):
   t.bring_to_front()
   t.click('#safety');t.click('#storageTools summary')
   t.once('dialog',lambda d:d.accept())
   t.click('#switchStore')
   expect(t.locator('#vaultMsg')).to_contain_text(reason)
   t.click('#closeVault')
  denied('请关闭其他')
  q.close()
  t.evaluate("localStorage.setItem('suiye-lab:old','changed')")
  denied('旧库已变化')
  t.evaluate("localStorage.removeItem('suiye-lab:old')")
  t.click('#safety');t.click('#storageTools summary')
  t.evaluate('''k=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,v){
    if(k===key)throw new DOMException('full','QuotaExceededError')
    return original.call(this,key,v)
  }}''',key)
  t.once('dialog',lambda d:d.accept())
  t.click('#switchStore')
  expect(t.locator('#vaultMsg')).to_contain_text('空间不足')
  assert t.evaluate('NoteDB.active')
  t.reload();t.wait_for_selector('nav button')
  switch()
  assert t.evaluate("k=>!NoteDB.active&&JSON.parse(localStorage.getItem(k)).body.includes('追加')",key)
  assert not errors,errors
 finally:c.close()
