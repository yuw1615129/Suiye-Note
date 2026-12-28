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
  for version in (1,2):
   load(note,version)
   expect(t.locator('#importReview')).to_contain_text('回收站')
   assert not t.locator('#importReview input').first.is_checked()
   t.click('#applyReview')
   expect(t.locator('#status')).to_contain_text('跳过')
   assert not active()
  load(note)
  t.once('dialog',lambda d:d.accept())
  t.check('#importReview input');t.click('#applyReview')
  expect(t.locator('#status')).to_contain_text('已导入')
  assert active()==['本地版本']
  restored=t.evaluate('current.id')
  assert restored!=note['id'] and t.evaluate('id=>!!JSON.parse(localStorage.getItem(prefix+id)).deletedAt',note['id'])
  load(note)
  expect(t.locator('#status')).to_contain_text('已导入')
  assert active()==['本地版本']
  assert t.evaluate('rows=>portableNotes(rows).map(x=>x.reason)',[note,dict(note,id=restored)])==['回收站']
  load(dict(note,id=restored,body='冲突版本'))
  expect(t.locator('#importReview')).to_contain_text('版本冲突')
  t.click('#applyReview')
  expect(t.locator('#status')).to_contain_text('跳过')
  assert active()==['本地版本']
  assert not errors,errors
 finally:c.close()
