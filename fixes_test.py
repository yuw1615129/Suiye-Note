from playwright.sync_api import sync_playwright
from harness.common import start,wait_state

with sync_playwright() as p:
 c,t,url,errors=start(p)
 w=next(w for w in c.service_workers if w.url.startswith(url.split('index.html')[0]))
 for query in ['p=123','aid=500','news_id=9','post=42','article_id=7']:
  u='https://example.org/article?'+query
  assert t.evaluate('u=>captureUrl(u)',u)=={'url':u,'limited':False}
 wx='https://mp.weixin.qq.com/s?__biz=MzA123%3D%3D&mid=12345&idx=1&sn='+'a'*32
 assert not t.evaluate('u=>captureUrl(u).limited',wx)
 assert t.evaluate("sameLocation('http://example.org/story?p=3','https://example.org/story/?utm_term=test&p=3')")
 assert not t.evaluate("sameLocation('https://example.org/story?p=3','https://example.org/story?p=4')")
 t.click('#add');t.fill('#title','测试/笔记');t.evaluate("change('base');save()")
 q=c.new_page();q.goto(url.replace('index.html','panel.html'))
 q.wait_for_selector('#target option',state='attached')
 q.click('#toggle');q.wait_for_selector('#target:disabled')
 win=q.evaluate('windowId')
 assert not w.evaluate("w=>queueClip('异常编码','https://example.org/wiki/%E4%B8?token=secret','测试',true,w)",win)
 assert q.evaluate("async()=>Object.values(await local.get(null)).some(x=>x.body==='异常编码'&&x.source.limited&&!JSON.stringify(x).includes('secret'))")
 q.evaluate("append(target.value,{body:'侧栏追加'})")
 wait_state(t,"body.value.endsWith('侧栏追加')")
 t.evaluate("()=>{lastWrite=Date.now();title.value='新标题';edit({target:title});clearTimeout(saveTimer);clearTimeout(deadline)}")
 q.evaluate("append(target.value,{body:'第二次追加'})")
 assert t.evaluate('save()')
 assert t.evaluate("body.value==='base\\n\\n侧栏追加\\n\\n第二次追加' && current.title==='新标题'")
 if q.locator('#sideDownloads').count():q.click('#sideDownloads summary')
 with q.expect_download() as download:q.click('#export')
 assert '/' not in download.value.suggested_filename
 t.evaluate("""()=>{lastWrite=Date.now();body.replace('我的编辑',current.clips);clearTimeout(saveTimer);clearTimeout(deadline)}""")
 assert t.evaluate('dirty')
 q.evaluate("append(target.value,{body:'并发追加'})")
 assert t.evaluate("save()")
 assert t.evaluate("body.value==='我的编辑\\n\\n并发追加'&&JSON.parse(localStorage.getItem(prefix+current.id)).body===body.value")
 t.evaluate("localStorage.setItem('space-test','文'.repeat(2097152));checkedStorageAt=-Infinity")
 assert '备份' in t.evaluate("storageWarning()")
 t.evaluate("localStorage.removeItem('space-test')")
 other=w.evaluate("async()=> (await chrome.windows.create({url:'about:blank'})).id")
 assert other!=win
 t.evaluate("other=>store.set({other:{id:'other',windowId:other,body:'不同窗口',time:1}})",other)
 t.evaluate("receive()")
 assert t.evaluate("async()=>!!(await store.get('other')).other && !body.value.includes('不同窗口')")
 t.evaluate("store.remove('other')")
 w.evaluate("id=>chrome.windows.remove(id)",other)
 q.evaluate("""async()=>{for(let i=0;i<45;i++)await append(target.value,{id:'case'+i,body:'第'+i+'条',source:{url:'https://example.org/marks',name:'测试'}})}""")
 assert len(w.evaluate("w=>chrome.runtime.sendMessage({type:'marks',windowId:w,url:'https://example.org/marks'})",win))==45
 t.evaluate("localStorage.setItem(prefix+'broken','{')")
 wait_state(q,"el('count').textContent.includes('损坏')")
 assert q.evaluate("target.options.length===1")
 q.evaluate("localStorage.setItem(prefix+'bad','{')")
 wait_state(t,"el('status').textContent.includes('异常')")
 assert not errors,errors
 print('URL, queue recovery, clean + dirty panel synchronization and malformed records passed')
 c.close()
