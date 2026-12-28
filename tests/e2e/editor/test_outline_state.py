from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  q=c.new_page();q.set_default_timeout(4000);q.goto(url.replace('index.html','panel.html'))
  q.on('pageerror',lambda e:errors.append(str(e)))
  q.click('#new');q.fill('#panelDialog textarea','草稿验收');q.click('#panelOK')
  q.click('#sideEdit');q.click('#panelEdit .cm-content')
  q.keyboard.insert_text('# 标题A\n草稿\n## 标题B\n内容')
  q.click('#allView');q.click('#sideOutline')
  wait_state(q,"read(selected).body.includes('草稿')",4000)
  q.locator('#sideTree').get_by_role('button',name='标题B',exact=True).click()
  expect(q.locator('#panelEdit')).to_be_visible()
  for view in ['sideEdit','askSide','allView']:
   q.click('#'+view)
   expect(q.locator('#captureNow')).to_be_visible()
  q.reload();q.click('#sideEdit')
  expect(q.locator('#panelEdit')).to_contain_text('草稿')
  q.click('#panelEdit .cm-content');q.keyboard.insert_text('未落盘内容')
  q.evaluate("dispatchEvent(new PageTransitionEvent('pagehide'))")
  assert q.evaluate("Object.keys(localStorage).some(k=>k.startsWith('suiye.recovery.side.')&&JSON.parse(localStorage[k]).body.includes('未落盘内容'))")
  assert not errors,errors
 finally:c.close()
