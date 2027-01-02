from playwright.sync_api import sync_playwright
from harness.common import start
with sync_playwright() as p:
 c,t,url,errors=start(p)
 q=c.new_page();q.set_content('<p>甲相同乙</p><p>丙相同丁</p>')
 q.add_script_tag(path='ext/anchor.js')
 ctx=q.evaluate("""()=>{let n=document.querySelector('p').firstChild;getSelection().setBaseAndExtent(n,1,n,3);return pageAnchor('capture',location.href,'相同')}""")
 assert ctx['before']=='甲'
 assert '多个' in q.evaluate("pageAnchor('find',location.href,'相同')")
 assert q.evaluate("ctx=>pageAnchor('find',location.href,'相同',ctx)",ctx)=='已定位原文'
 assert q.evaluate("Array.from(CSS.highlights.get('suiye-found'))[0].startContainer.parentElement===document.querySelector('p')")
 assert '未找到' in q.evaluate("pageAnchor('find',location.href,'丢失')")
 assert '变化' in q.evaluate("pageAnchor('find','https://other.test/','甲')")
 assert '2 / 3' in q.evaluate("pageAnchor('restore',location.href,['甲','乙','相同'])")
 assert q.evaluate("CSS.highlights.get('suiye-page').size===2")
 q.evaluate("globalThis.stopSuiye=()=>{};pageAnchor('hide',location.href);pageAnchor('auto',location.href,['甲'])")
 assert q.evaluate("!CSS.highlights.has('suiye-page')&&!CSS.highlights.has('suiye-found')")
 assert '1 / 1' in q.evaluate("pageAnchor('restore',location.href,['甲'])")
 q.set_content('<p>前言第一段文字</p><p>第二段文字结尾</p>')
 ctx=q.evaluate("""()=>{const [a,b]=document.querySelectorAll('p')
 getSelection().setBaseAndExtent(a.firstChild,2,b.firstChild,5)
 return pageAnchor('capture',location.href,getSelection().toString())}""")
 assert ctx==dict(before='前言',after='结尾'),ctx
 assert q.evaluate("pageAnchor('find',location.href,'第一段文字\\n\\n第二段文字')")=='已定位原文'
 assert q.evaluate("Array.from(CSS.highlights.get('suiye-found'))[0].toString()")=='第一段文字第二段文字'
 assert '1 / 1' in q.evaluate("pageAnchor('restore',location.href,['第一段文字 第二段文字'])")
 q.set_content(''.join('<p>第%d条</p>'%i for i in range(50)))
 assert '50 / 50' in q.evaluate("pageAnchor('restore',location.href,Array.from(document.querySelectorAll('p'),x=>x.textContent))")
 assert not errors
 print('C OK')
 c.close()
