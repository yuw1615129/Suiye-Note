from playwright.sync_api import sync_playwright
from harness.common import start
with sync_playwright() as p:
 c,t,url,errors=start(p)
 t.click('#add');t.fill('#title','调研记录');t.evaluate('save()')
 q=c.new_page();q.goto(url.replace('index.html','panel.html'));q.set_default_timeout(4000)
 q.wait_for_selector('#target option',state='attached');q.click('#toggle')
 q.wait_for_selector('#target:disabled')
 w=next(w for w in c.service_workers if w.url.startswith(url.split('index.html')[0]))
 win=q.evaluate('windowId')
 for i in range(5):
  assert w.evaluate("([i,w])=>queueClip('资料 '+i,'https://example'+i%3+'.org/doc','文章 '+i,false,w)",[i,win])
 for text in ['观点甲','观点乙']:
  q.fill('#thought',text);q.click('#add')
  q.wait_for_selector('#thought:enabled')
 assert q.inner_text('#count')=='5 条摘录 · 3 个来源'
 assert len(w.evaluate("w=>chrome.runtime.sendMessage({type:'marks',windowId:w,url:'https://example0.org/doc'})",win))==2
 q.reload();q.wait_for_selector('#target:disabled')
 assert '观点乙' in q.inner_text('main')
 q.set_viewport_size({'width':360,'height':820})
 assert q.evaluate('document.documentElement.scrollWidth<=innerWidth')
 q.screenshot(path='screenshots/panel.png')
 if q.locator('#sideDownloads').count():q.click('#sideDownloads summary')
 with q.expect_download() as d:q.click('#export')
 assert d.value.path().read_text(encoding='utf8').count('原文摘录自')==5
 with q.expect_download() as d:q.click('#evidence')
 md=d.value.path().read_text(encoding='utf8')
 assert md.count('### 摘录')==5 and '观点甲' not in md
 q.close()
 saved=w.evaluate("w=>queueClip('离线排队','https://example.org/doc','排队',false,w)",win)
 assert saved==t.evaluate("typeof writeCapture==='function'")
 q=c.new_page();q.goto(url.replace('index.html','panel.html'))
 q.get_by_text('离线排队',exact=False).first.wait_for(timeout=4000)
 q.click('#toggle');q.wait_for_selector('#target:enabled')
 assert not errors,errors
 print('B OK')
 c.close()
