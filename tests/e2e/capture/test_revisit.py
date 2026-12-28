from playwright.sync_api import sync_playwright,expect
from harness.common import start,wait_state

with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  src='https://api.deepseek.com/article?id=23'
  quote='> 原文摘录自 [示例]('+src+')\n> 唯一摘录内容'
  t.click('#add')
  t.fill('#title','网页回访')
  t.evaluate('s=>change(s)',quote)
  pilot=t.locator('#pendingNotes').count()
  if pilot:
   expect(t.locator('#pendingNotes')).to_have_text('1')
   t.fill('#search','无关关键词')
   expect(t.locator('#pendingNotes')).to_have_text('0')
   t.fill('#search','')
  t.click('#organize')
  if pilot:expect(t.locator('#pendingNotes')).to_have_text('0')
  expect(t.locator('#organize')).to_contain_text('已整理')
  wait_state(t,'!dirty && !saving')
  t.select_option('#filter',index=5)
  expect(t.locator('nav button')).to_have_count(1)
  assert t.evaluate("""()=>{
   const n=makeBackup(true).data.notes.find(n=>n.title==='网页回访')
   return n.organizedCount===1&&!makeBackup(false).data.notes.some(n=>n.organizedCount)
    &&portableNotes([{...n,title:'另一篇'}])[0].note.organizedCount===1
  }""")
  q=c.new_page()
  q.on('pageerror',lambda e:errors.append(str(e)))
  q.goto(url.replace('index.html','panel.html'))
  q.wait_for_selector('#target option',state='attached')
  dest=q.input_value('#target')
  q.click('#pageView')
  expect(q.locator('#pageHint')).to_contain_text('不支持')
  if pilot:q.click('#allView')
  page=c.new_page()
  page.route('**/*',lambda r:r.fulfill(content_type='text/html; charset=utf-8',body='<p>唯一摘录内容</p>'))
  page.goto(src)
  page.bring_to_front()
  if pilot:
   expect(q.locator('#pageRecall')).to_contain_text('1 条历史摘录')
   expect(q.locator('#matches article')).to_have_count(0)
   page.goto(src+'&token=hidden')
   expect(q.locator('#pageRecall')).to_have_count(0)
   page.goto(src)
   expect(q.locator('#pageRecall')).to_be_visible()
   q.evaluate("el('pageRecall').click()")
  else:q.evaluate("document.getElementById('pageView').click()")
  expect(q.locator('#matches article')).to_have_count(1)
  q.evaluate("el('highlight').click()")
  expect(q.locator('#pageHint')).to_contain_text('已恢复 1 / 1')
  page.goto(src+'4')
  expect(q.locator('#matches article')).to_have_count(0)
  assert q.evaluate("""async()=>{
   const query=chrome.tabs.query
   try{
    let resolve
    chrome.tabs.query=()=>new Promise(r=>resolve=r)
    const view=document.getElementById('pageView')
    const settle=()=>new Promise(done=>setTimeout(done,0))
    view.click()
    chrome.tabs.query=async()=>[{id:123}]
    view.click()
    await settle()
    resolve([{id:456,url:'https://api.deepseek.com/article?id=23'}])
    await settle()
    return !document.querySelector('#matches article')&&document.getElementById('pageHint').textContent.includes('授权')
   }finally{chrome.tabs.query=query}
  }""")
  q.click('#allView')
  assert q.input_value('#target')==dest
  t.evaluate('s=>change(s)',quote+'\n\n'+quote)
  if pilot:expect(t.locator('#pendingNotes')).to_have_text('1')
  t.select_option('#filter',index=4)
  expect(t.locator('nav button')).to_have_count(1)
  assert not errors,errors
  print('revisit, highlights, stale tab, organization, backup passed')
 finally:c.close()
