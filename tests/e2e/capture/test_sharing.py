from harness.common import start
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
 c,t,url,errors=start(p)
 w=next(w for w in c.service_workers if w.url.startswith(url.split('index.html')[0]))
 wx='https://mp.weixin.qq.com/s?__biz=MzA123%3D%3D&mid=123&idx=1&sn='+'a'*32
 shared=wx+'&chksm=abc&scene=21&isappinstalled=1&mpshare=1&exportkey=private#wechat_redirect'
 for u,tail in [('https://example.org/?p=123','&from=feed&share=1'),('https://example.org/?id=100','&spm=a1.b2&share_source=qq&share_medium=web'),(wx,shared[len(wx):])]:
  assert t.evaluate('([a,b])=>!captureUrl(b).limited&&captureUrl(a).url===captureUrl(b).url',[u,u+tail])
 assert t.evaluate('u=>captureUrl(u).limited',wx+'&token=secret')
 assert t.evaluate("captureUrl('https://example.org/wiki/%E4%B8').url")== 'https://example.org/wiki/'
 assert t.evaluate("sameLocation('https://example.org/a','http://example.org/a')&&!canLocate('https://example.org/a','http://example.org/a')")
 t.click('#add');t.fill('#title','我的/笔记:测试');t.evaluate('save()')
 q=c.new_page();q.goto(url.replace('index.html','panel.html'))
 q.wait_for_selector('#target option',state='attached')
 q.click('#toggle');q.wait_for_selector('#target:disabled')
 win=q.evaluate('windowId')
 assert w.evaluate("([u,id])=>queueClip('第一段\\n第二段',u,'分享文章',true,id)",[shared,win])
 assert 'private' not in q.evaluate('read(target.value).body')
 assert len(w.evaluate("([u,id])=>chrome.runtime.sendMessage({type:'marks',url:captureUrl(u).url,windowId:id})",[shared,win]))==1
 if q.locator('#sideDownloads').count():q.click('#sideDownloads summary')
 with q.expect_download() as d:q.click('#evidence')
 text=d.value.path().read_text(encoding='utf8')
 assert '第一段\n第二段' in text and '> ' not in text
 with q.expect_download() as d:q.click('#export')
 name=d.value.suggested_filename
 for i in (1,2,3):
  with t.expect_download() as d:t.select_option('#export',index=i)
  assert d.value.suggested_filename.split('.')[0]==name.split('.')[0]=='我的_笔记_测试'
 t.evaluate("store.set({lost:{id:'lost',body:'未认领',windowId:-9999,time:1}})")
 assert not t.evaluate('receive()')
 assert '已关闭' in t.inner_text('#inbox')
 t.on('dialog',lambda d:d.dismiss())
 assert not t.evaluate('receive(true)')
 assert t.evaluate("async()=>!(await store.get('lost')).lost.target&&!body.value.includes('未认领')")
 q.evaluate('daily.backup()')
 q.evaluate("localStorage.setItem(prefix+'broken','{')")
 assert q.evaluate('daily.backup()')==1
 snaps=q.evaluate("async()=>{const db=await daily.database().catch(()=>null);return db?daily.request(db.transaction('daily').objectStore('daily').getAll()):Object.values((await local.get('suiyeDaily')).suiyeDaily)}")
 assert all(x['format']=='suiye-lab-1' and 'memories' not in x and 'prompts' not in x and all('project' not in n for n in x['notes']) for x in snaps)
 assert len(snaps)==2 and sum(x.get('skipped',0) for x in snaps)==1 and all(x['notes'] for x in snaps)
 assert not errors,errors
 print('share links, queue, marks, export, closed window and isolated partial backups passed')
 c.close()
