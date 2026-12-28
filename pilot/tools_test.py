from playwright.sync_api import sync_playwright,expect
from harness.common import start,wait_state
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.set_default_timeout(4000)
  t.click('#add');t.fill('#title','工具验证');wait_state(t,'!dirty')
  t.locator('.noteMore').first.click();t.click('[value="duplicate"]')
  wait_state(t,"current.title==='工具验证 · 副本'&&!dirty")
  t.click('#safety');t.click('#reading summary')
  t.select_option('#readerSize','18')
  t.select_option('#readerFont','serif')
  t.select_option('#readerTint','0.5')
  t.click('#diagTab')
  expect(t.locator('#feedbackLink')).to_be_visible()
  assert t.locator('#feedbackLink').get_attribute('href')=='https://github.com/yuw1615129/suiye-note/issues/new'
  t.fill('#diagNote','无法返回网页')
  with t.expect_download() as file:t.click('#feedbackSave')
  assert file.value.path().read_text(encoding='utf8')=='无法返回网页'
  t.reload();t.wait_for_selector('nav button')
  assert t.evaluate("document.body.matches('.customSize.customTint.customFont')")
  t.click('#safety');t.click('#diskSettings summary')
  t.evaluate('''()=>{
   window.diskText=''
   window.showSaveFilePicker=async()=>({name:'test.json',getFile:async()=>({lastModified:1,size:diskText.length}),
    createWritable:async()=>({write:async v=>window.stagedText=v,close:async()=>{window.diskText=window.stagedText}})})
  }''')
  t.click('#diskToggle')
  wait_state(t,"diskText && JSON.parse(diskText).format==='suiye-lab-1'")
  t.click('#closeVault')
  t.fill('#title','磁盘测试')
  wait_state(t,"diskText.includes('磁盘测试')",5000)
  t.click('#safety');t.click('#diskToggle')
  t.click('#recycleTab')
  t.once('dialog',lambda d:d.accept());t.click('#trashNote')
  expect(t.locator('#trashCount')).to_have_text('1')
  t.click('#trashHub');t.click('#purgeOptions summary')
  t.once('dialog',lambda d:d.dismiss());t.click('#purgeOne')
  expect(t.locator('#trashed button')).to_have_count(1)
  t.once('dialog',lambda d:d.accept());t.click('#purgeAll')
  expect(t.locator('#trashed button')).to_have_count(0)
  assert not errors,errors
 finally:c.close()
