from playwright.sync_api import sync_playwright
from harness.common import start
with sync_playwright() as p:
 c,t,url,errors=start(p)
 base='https://example.org/article'
 for suffix,expected,limited in [('?id=100&utm_source=test','?id=100',False),('?id=200&token=secret','?id=200',True),('?session=secret','',True),('?id=1&id=2','',True),('#chapter-2','#chapter-2',False),('#/article/123','#/article/123',False),('?foo=secret','',True),('?id=1&%74oken=secret','?id=1',True)]:
  assert t.evaluate('u=>captureUrl(u)',base+suffix)==dict(url=base+expected,limited=limited)
 for u in ['javascript:alert(1)','https://'+'test:'+ 'demo@example.org/','https://example.org/%74oken/secret']:
  assert t.evaluate('u=>{try{captureUrl(u);return false}catch{return true}}',u)
 t.click('#add')
 t.evaluate(r"""async()=>{change('> 原文摘录自 [A](https://example.org/article?id=100)\n\n> test');await save()}""")
 assert t.evaluate("sameSource({source:{url:'https://example.org/article?id=100#chapter-2'}})")
 assert not t.evaluate("sameSource({source:{url:'https://example.org/article?id=200'}})")
 assert not t.evaluate("sameSource({source:{url:'https://example.org/article?id=100',limited:true}})")
 assert t.evaluate("sourceIdentity('https://example.org/#/article/1')!==sourceIdentity('https://example.org/#/article/2')")
 print('isolated storage blocks of 1024 Chinese characters', t.evaluate("""()=>{let i=0;try{for(;i<8192;i++)localStorage.setItem('probe'+i,'文'.repeat(1024))}catch(e){if(e.name!=='QuotaExceededError')throw e}finally{for(let j=0;j<i;j++)localStorage.removeItem('probe'+j)}return i}"""))
 worker=next(w for w in c.service_workers if w.url.startswith(url.split('index.html')[0]))
 ok=worker.evaluate("queueClip('synthetic','https://example.org/article?id=200&token=secret','https://example.org/article?id=200&token=secret',true)")
 assert not ok
 items=t.evaluate("async()=>Object.values(await store.get(null)).filter(row=>row.body==='synthetic')")
 assert len(items)==1 and items[0]['source']['url']==base+'?id=200' and 'secret' not in str(items)
 assert t.evaluate("!body.value.includes('synthetic')")
 t.once('dialog',lambda d:d.accept())
 t.click('#retryClip')
 t.wait_for_selector('#inbox',state='hidden')
 assert t.evaluate("body.value.includes('id=200')&&!body.value.includes('secret')")
 print('worker sanitized, held and confirmed')
 assert not errors,errors
 c.close()
