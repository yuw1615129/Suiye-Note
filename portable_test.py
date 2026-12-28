from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 t=b.new_page();t.set_default_timeout(4000)
 t.goto(Path('ext/index.html').resolve().as_uri())
 t.click('#add');t.evaluate("change('正文保密');save()")
 t.click('#safety')
 if t.is_visible('#storageTools summary'):t.click('#storageTools summary')
 t.click('#trial')
 expect(t.locator('#vaultMsg')).to_contain_text('演练通过')
 assert t.evaluate("body.value==='正文保密'")
 t.click('#closeVault');t.click('#memoryHub')
 if t.is_visible('#newMemory'):t.click('#newMemory')
 t.fill('#memoryText','短句优先');t.click('#saveMemory');t.wait_for_selector('#memoryList button')
 t.fill('#memorySearch','不存在');assert t.locator('#memoryList button').count()==0
 t.fill('#memorySearch','')
 t.evaluate("()=>{window.downloadFn=download;window.calls=0;download=()=>{window.calls++}}")
 t.once('dialog',lambda d:d.dismiss());t.click('#exportMemory')
 assert t.evaluate('window.calls')==0
 t.evaluate('()=>{download=window.downloadFn}')
 t.once('dialog',lambda d:d.accept())
 with t.expect_download() as d:t.click('#exportMemory')
 raw=d.value.path().read_bytes()
 assert '正文保密' not in raw.decode()
 t.once('dialog',lambda d:d.accept())
 t.locator('#memoryList').get_by_text('删除').click()
 for i in range(2):
  t.once('dialog',lambda d:d.accept())
  t.set_input_files('#memoryFile',dict(name='memory.json',mimeType='application/json',buffer=raw))
  expect(t.locator('#memoryNotice')).to_contain_text('新增 '+str(1-i))
 assert t.locator('#memoryList>div').count()==1 and '暂停' in t.inner_text('#memoryList')
 assert t.evaluate('''async()=>{
  const d=dailyStorage(prefix,null)
  await d.backup()
  localStorage.setItem(prefix+'bad','{')
  const skipped=await d.backup()
  const db=await d.database()
  const copies=await d.request(db.transaction('daily').objectStore('daily').getAll())
  return skipped===1&&copies.length===2&&copies.every(x=>x.notes.some(n=>n.body==='正文保密'))&&copies.filter(x=>x.skipped===1).length===1
 }''')
 assert t.evaluate('''async()=>{
  localStorage.removeItem(prefix+'bad')
  const d=dailyStorage(prefix,null),real=Date.now,base=real()
  try{
   for(let i=1;i<=4;i++){Date.now=()=>base+i*86400000;await d.backup()}
  }finally{Date.now=real}
  const db=await d.database()
  const rows=await d.request(db.transaction('daily').objectStore('daily').getAll())
  const times=rows.filter(x=>!x.skipped).map(x=>x.time).sort()
  return times.length===3&&times.every((x,i)=>x===base+(i+2)*86400000)&&rows.every(x=>x.format==='suiye-lab-1'&&!x.memories&&!x.prompts)
 }''')
 b.close()
 print('D OK')
