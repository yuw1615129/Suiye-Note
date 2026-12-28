"""Measure frame samples and DOM churn while typing, with both panes open."""
from harness.common import start
from playwright.sync_api import sync_playwright
import statistics, time

with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.set_viewport_size({'width':1440,'height':880})
  t.click('#add')
  t.click('#assist')
  t.evaluate(r"""()=>{change('正文\n\n'+Array.from({length:100},(_,i)=>'# 标题'+i+'\n\n> 原文摘录自 [资料](https://example.org/)\n> 摘录'+i+'\n\n').join(''));return save()}""")
  series=[]
  for tab in ['notesTab','outlineTab']:
   t.click('#'+tab)
   assert t.is_visible('#assistant') and t.is_visible('#library')
   t.evaluate("""()=>{body.focus();body.setSelectionRange(0,0)}""")
   t.wait_for_timeout(300)
   t.evaluate("""()=>{
    const r=window.metrics={sources:0,outlineTree:0,y:[],frames:[]}
    for(const id of ['sources','outlineTree']){
     const watch=new MutationObserver(rows=>r[id]+=rows.length)
     watch.observe(el(id),{childList:true,subtree:id==='outlineTree'})
     ;(window.watches??=[]).push(watch)
    }
    let last
    function sample(now){
     if(r!==window.metrics)return
     if(last)r.frames.push(now-last)
     last=now;r.y.push(host.getBoundingClientRect().top)
     requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
   }""")
   samples=[]
   for _ in range(25):
    start_at=time.perf_counter()
    t.keyboard.insert_text('字')
    samples.append((time.perf_counter()-start_at)*1000)
    t.wait_for_timeout(18)
   t.wait_for_timeout(510)
   r=t.evaluate('()=>{watches.splice(0).forEach(w=>w.disconnect());const r=metrics;window.metrics=null;return r}')
   shift=max(r['y'])-min(r['y'])
   print(tab,'median/p95(ms)',round(statistics.median(samples),1),round(sorted(samples)[23],1),
         'mutations',r['sources'],r['outlineTree'],'y delta',shift,'frame p95',round(sorted(r['frames'])[int(len(r['frames'])*.95)],1))
   series.append((r['sources'],r['outlineTree'],shift))
   assert t.evaluate("!dirty&&JSON.parse(localStorage.getItem(prefix+current.id)).body===body.value")
  assert t.evaluate("body.value.startsWith('字'.repeat(50)+'正文')&&headingRows.length===100&&headingRows.every((r,i)=>body.value.slice(r.pos??Number(r.dataset.pos)).startsWith('# 标题'+i+'\\n'))")
  t.locator('.outlineRow button').first.click()
  assert t.evaluate("body.folded(body.value.indexOf('# 标题0')+5,body.value.indexOf('# 标题1')-1)")
  assert not errors,errors
  assert all(not s and not h and delta<=1 for s,h,delta in series),series
 finally:c.close()
