from harness.common import start
from playwright.sync_api import sync_playwright
import json
from pathlib import Path

with sync_playwright() as p:
 c,t,url,errors=start(p)
 w=next(w for w in c.service_workers if w.url.startswith(url.split('index.html')[0]))
 assert w.evaluate("""[anchorSkip(null),anchorSkip(undefined),anchorSkip('页面已变化，请重试'),anchorSkip({skip:'size'})]""")==['empty','empty','address','size']
 t.evaluate('diagnostics.clear()')
 assert t.evaluate("""async()=>{
  const original=store.set
  let writes=0
  store.set=function(data){if(data[diagnostics.key])writes++;return original.call(store,data)}
  try{
   await Promise.all(Array.from({length:50},(_,op)=>diag('queue.saved',{op})))
   return writes
  }finally{store.set=original}
 }""")==1
 assert t.evaluate("""async()=>{
  const before=diag('ai.ok'),clear=diagnostics.clear(),after=diag('ai.send')
  await Promise.all([before,clear,after])
  return (await diagnostics.read()).rows.map(x=>x.code)
 }""")==['ai.send']
 t.evaluate('diagnostics.clear()')
 rows=t.evaluate("""async()=>{
  await diag('locate.fail',{reason:'multiple'})
  await Promise.all(Array.from({length:201},()=>diag('sw.started')))
  return (await diagnostics.read()).rows
 }""")
 assert sum(r['code']=='sw.started' for r in rows)==1 and any(r['code']=='locate.fail' for r in rows)
 t.evaluate("""async()=>{
  const seed=rows=>store.set({[diagnostics.key]:{enabled:true,rows}})
  window.seed=seed
  await seed(Array.from({length:20},(_,i)=>({t:Date.now()-(20-i)*301000,code:'sw.started'})))
  await diag('sw.started')
 }""")
 assert len(t.evaluate('diagnostics.read()')['rows'])==8
 rows=t.evaluate("""async()=>{
  const rows=[]
  for(const [code,n] of [['ai.http',40],['sync.reject',60],['queue.saved',100]])
   for(let i=0;i<n;i++)rows.push({t:Date.now(),code,op:i})
  await seed(rows)
  await Promise.all(Array.from({length:50},(_,i)=>diag('queue.saved',{op:100+i})))
  return (await diagnostics.read()).rows
 }""")
 assert len(rows)==200
 assert [sum(r['code']==k for r in rows) for k in ('ai.http','sync.reject','queue.saved')]==[40,60,100]
 assert rows[-1]['op']==149
 t.evaluate("""async()=>{
  await diagnostics.clear()
  for(let i=0;i<3;i++)await diag('ai.http',{op:55,status:429})
  await diag('ai.http',{op:56,status:429})
  await diag('ai.http',{op:56,status:401})
  await diag('locate.fail',{reason:'multiple'})
 }""")
 t.click('#safety');t.click('#diagTab');t.wait_for_selector('#diagRows div')
 assert '6 次事件' in t.inner_text('#diagCounts')
 assert '× 3' in t.inner_text('#diagRows')
 assert '多个匹配' in t.inner_text('#diagTips')
 t.select_option('#diagScope','ai');t.click('#diagGenerate')
 md=t.input_value('#diagPreview')
 assert '429 × 4' in md and '多个匹配' not in md and '401 × 1' in md
 t.select_option('#diagFormat',label='JSON');t.click('#diagGenerate')
 raw=t.input_value('#diagPreview')
 obj=json.loads(raw)
 assert len(obj['events'])==3 and obj['findings'][0]['times']==4
 assert obj['events'][0]['op']=='A001' and obj['events'][1]['op']=='A002'
 with t.expect_download() as dl:t.click('#diagDownload')
 assert dl.value.path().read_text(encoding='utf8')==raw
 assert t.evaluate("""async()=>{
  const wide=Array.from({length:200},(_,i)=>({t:Date.now(),code:'capture.fallback',op:4000000000+i,
   count:1000000,matched:1000000,ms:3600000,status:599,provider:'deepseek',model:'deepseek-flash',reason:'unsupported',repeat:1000000}))
  await seed(wide)
  const state=await diagnostics.read()
  return state.rows.length<200 && state.rows.length>100 && await store.getBytesInUse(diagnostics.key)<=40960
 }""")
 assert not errors,errors
 print('startup limit, anchor reasons, grade reserves, grouping and filtered reports passed')
 c.close()
 b=p.chromium.launch(channel='chrome')
 page=b.new_page()
 page.goto(Path('ext/index.html').resolve().as_uri())
 page.evaluate("diag('save.quota')")
 page.click('#safety');page.click('#diagTab');page.wait_for_selector('#diagRows div')
 page.click('#diagGenerate')
 preview=page.input_value('#diagPreview')
 assert json.loads(Path('ext/manifest.json').read_text(encoding='utf8'))['version'] in preview and '空间不足' in preview
 b.close()
