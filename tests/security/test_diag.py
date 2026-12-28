from playwright.sync_api import sync_playwright
from harness.common import start
import json

with sync_playwright() as p:
 c,t,url,errors=start(p)
 t.set_default_timeout(10000)
 w=next(w for w in c.service_workers if w.url.startswith(url.split('index.html')[0]))
 t.click('#add')
 t.fill('#title','private-title')
 t.evaluate("change('private-body');save()")
 t.evaluate('diagnostics.clear()')
 assert not w.evaluate("queueClip('private-clip','https://secret.test/doc?token=private-key','secret-title',true)")
 assert not t.evaluate("absorbPanel(JSON.stringify({...current,panelAppend:'x',body:'different'}))")
 t.evaluate("""async()=>{await diag('ai.send',{url:'secret.test',body:'private-body',model:'private-model',provider:'private-key',reason:'secret',error:'Authorization',count:2})
 await diag('private-title')}""")
 data=t.evaluate('diagnostics.read()')
 assert any(x['code']=='capture.limited' and x['reason']=='query' for x in data['rows'])
 assert any(x['code']=='sync.reject' and x['reason']=='prefix' for x in data['rows'])
 assert all(x not in json.dumps(data) for x in ('private','secret','Authorization','https://'))
 t.click('#safety');t.click('#diagTab')
 t.wait_for_selector('#diagRows div')
 t.check('#diagIssues')
 t.fill('#diagNote','复现反馈')
 t.click('#diagGenerate')
 preview=t.input_value('#diagPreview')
 assert '复现反馈' in preview and 'sync.reject' in preview and 'ai.send' not in preview
 t.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})")
 t.click('#diagCopy')
 assert t.evaluate('window.copied')==preview
 with t.expect_download() as dl:t.click('#diagDownload')
 assert dl.value.path().read_text(encoding='utf8')==preview
 t.select_option('#diagFormat',label='JSON')
 assert t.is_hidden('#diagCopy')
 t.click('#diagGenerate')
 report=json.loads(t.input_value('#diagPreview'))
 assert report['events'] and 't' not in report['events'][0]
 t.once('dialog',lambda d:d.accept())
 t.click('#diagClear')
 t.wait_for_selector('#diagRows div',state='detached')
 t.uncheck('#diagOn')
 t.evaluate("diag('queue.saved')")
 assert not t.evaluate('diagnostics.read()')['rows']
 t.evaluate('diagnostics.enable(true)')
 t.evaluate("""async()=>{await diagnostics.clear()
 await chrome.storage.local.set({[diagnostics.key]:{enabled:true,rows:[{t:1,code:'queue.saved'},{t:Date.now(),code:'ai.ok',token:'private-key'}]}})}""")
 rows=t.evaluate('diagnostics.read()')['rows']
 assert len(rows)==1 and 'token' not in rows[0]
 t.evaluate("()=>{window.batch=Promise.all(Array.from({length:105},(_,i)=>diag('queue.saved',{op:i})))}")
 w.evaluate("Promise.all(Array.from({length:105},(_,i)=>diag('queue.saved',{op:105+i})))")
 t.evaluate('window.batch')
 rows=t.evaluate('diagnostics.read()')['rows']
 assert len(rows)==200 and len({r.get('op') for r in rows if r['code']=='queue.saved'})>=198
 assert t.evaluate("chrome.storage.local.getBytesInUse(diagnostics.key)")<41000
 t.evaluate("""async()=>{const original=chrome.storage.local.set
 chrome.storage.local.set=async()=>{throw Error('private-storage-error')}
 try{await diag('ai.send');change('日志失败仍可保存');return await save()}finally{chrome.storage.local.set=original}
 }""")
 assert t.evaluate("JSON.parse(localStorage.getItem(prefix+current.id)).body==='日志失败仍可保存'")
 assert not errors,errors
 print('diagnostics privacy, preview, retention, clear, opt-out and concurrent writes passed')
 c.close()
