import json
from playwright.sync_api import sync_playwright, expect
from harness.common import start, wait_state

with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.set_default_timeout(4500)
  t.click('#add');t.fill('#title','恢复探针')
  t.evaluate("change('本地版本');save()")
  note=t.evaluate("makeBackup(true).data.notes.find(n=>n.id===current.id)")
  def load(row,version=2):
   data=dict(format=f'suiye-lab-{version}',notes=[row],memories=[],prompts=[])
   t.evaluate("statusText('test')")
   t.set_input_files('#file',dict(name='data.json',mimeType='application/json',buffer=json.dumps(data).encode()))
  def active():
   return t.evaluate("snapshot().filter(n=>n.title==='恢复探针').map(n=>n.body)")
  t.once('dialog',lambda d:d.accept())
  t.click('#safety');t.click('#recycleTab');t.click('#trashNote')
  wait_state(t,'!document.querySelector("#vault").open')
  assert not active()
  def purge():
   t.click('#trashHub');t.click('#purgeOptions summary')
   t.once('dialog',lambda d:d.accept());t.click('#purgeAll')
   expect(t.locator('#vaultMsg')).to_contain_text('已永久删除 1')
   t.click('#closeVault')
  t.evaluate("window.oldWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('suiye.deleted.'))throw Error('quota');oldWrite.call(this,k,v)};void 0")
  t.click('#trashHub');t.click('#purgeOptions summary')
  t.once('dialog',lambda d:d.accept());t.click('#purgeAll')
  expect(t.locator('#vaultMsg')).to_contain_text('已永久删除 0')
  assert t.evaluate('id=>!!JSON.parse(localStorage.getItem(prefix+id)).deletedAt',note['id'])
  t.evaluate('Storage.prototype.setItem=oldWrite;void 0')
  t.click('#closeVault')
  purge()
  t.reload();t.wait_for_selector('nav button')
  load(note)
  expect(t.locator('#importReview')).to_contain_text('曾永久删除',timeout=1300)
  assert not t.locator('#importReview input').first.is_checked()
  t.click('#applyReview');assert not active()
  data=t.evaluate('makeBackup(true).data')
  assert note['id'] in str(data['tombstones']) and '恢复探针' not in str(data['tombstones'])
  original=dict(note,id='abc-123',title='另一篇')
  t.once('dialog',lambda d:d.accept());load(original)
  wait_state(t,"current.title==='另一篇'")
  assert t.evaluate("current.id!=='abc-123'")
  t.once('dialog',lambda d:d.accept());t.click('#safety');t.click('#recycleTab');t.click('#trashNote')
  wait_state(t,'!document.querySelector("#vault").open')
  purge()
  load(original,1)
  expect(t.locator('#importReview')).to_contain_text('曾永久删除')
  t.click('#applyReview')
  for i in range(3):
   t.click('#add');t.fill('#title','批量删除'+str(i))
   t.once('dialog',lambda d:d.accept())
   t.click('#safety');t.click('#recycleTab');t.click('#trashNote')
   wait_state(t,'!el("vault").open')
  t.click('#trashHub');t.click('#purgeOptions summary')
  keys=t.locator('#purgeTarget option').evaluate_all('rows=>rows.map(o=>o.value)')
  assert len(keys)==3
  t.evaluate('''()=>{let attempts=0;window.oldWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
   if(k.startsWith('suiye.deleted.')&&++attempts===2)throw Error('quota')
   oldWrite.call(this,k,v)
  }}''')
  t.once('dialog',lambda d:d.accept());t.click('#purgeAll')
  expect(t.locator('#vaultMsg')).to_contain_text('已永久删除 2 篇，跳过 0 篇，失败 1 篇')
  assert t.evaluate('keys=>keys.map(k=>!!NoteDB.getItem(k))',keys)==[False,True,False]
  t.evaluate('Storage.prototype.setItem=oldWrite;void 0')
  t.click('#closeVault')
  purge()
  assert not errors
 finally:c.close()
