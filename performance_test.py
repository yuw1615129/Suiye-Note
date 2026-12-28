from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as p:
 from harness.common import start
 c,t,url,errors=start(p)
 t.click('#add')
 t.evaluate(r"""()=>{change('1. A\n2. B\n3. C\nD');body.setSelectionRange(body.value.length,body.value.length);linesAction('1. ')}""")
 print('numbering',repr(t.evaluate('body.value')))
 t.evaluate(r"""()=>{for(let i=0;i<500;i++)notes.push(make('test'+i,'## title\nhello world\n'.repeat(50)));list()}""")
 warm=t.evaluate('()=>Array.from({length:5},()=>{const a=performance.now();list();return Math.round(performance.now()-a)})')
 t.evaluate(r"""()=>{change('## Heading\n\n**bold** text\n\n> quote\n\n'.repeat(2800));body.focus();body.setSelectionRange(0,0)}""")
 t.wait_for_timeout(500)
 import statistics,time
 samples=[]
 t.evaluate("""()=>{window.writes=0;const put=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith(prefix))writes++;return put.call(this,k,v)}}""")
 for i in range(30):
  start=time.perf_counter()
  t.keyboard.insert_text('a')
  samples.append(1000*(time.perf_counter()-start))
 t.wait_for_timeout(600)
 print('length median p95 writes',t.evaluate('body.value.length'),round(statistics.median(samples),1),round(sorted(samples)[28],1),t.evaluate('writes'))
 assert t.evaluate('writes>0&&writes<30&&!dirty&&JSON.parse(localStorage.getItem(prefix+current.id)).body===body.value')
 print('warm list ms',warm)
 assert statistics.median(warm)<=5 and statistics.median(samples)<=25 and sorted(samples)[28]<=60
 assert t.evaluate('writes<=3')
 assert not errors,errors
 c.close()
