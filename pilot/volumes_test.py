from harness.common import start,wait_state
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add')
  t.fill('#title','多卷测试')
  t.evaluate("change('整句摘要😀'.repeat(90000));save()")
  t.click('#backup')
  t.check('#splitBackup',timeout=1200)
  t.click('#confirmBackup')
  expect(t.locator('#volumeLinks a')).to_have_count(2)
  files=[]
  for a in t.locator('#volumeLinks a').all():
   with t.expect_download() as d:a.click()
   files.append(dict(name=d.value.suggested_filename,mimeType='application/octet-stream',buffer=d.value.path().read_bytes()))
  t.click('#cancelBackup')
  t.evaluate("localStorage.clear()");t.reload();t.wait_for_selector('nav button')
  mix=files[1].copy()
  mix['buffer']=b'SUIYE1 '+b'0'*64+mix['buffer'][71:]
  for bad in [[files[0],mix],files[:1],[files[0],files[0]],[files[0],dict(files[1],buffer=files[1]['buffer'][:-1]+b'!')]]:
   t.set_input_files('#file',bad)
   expect(t.locator('#status')).to_contain_text('分卷校验失败')
   assert not t.evaluate("notes.some(n=>n.title==='多卷测试')")
   t.evaluate("statusText('继续')")
  t.once('dialog',lambda d:d.accept())
  t.set_input_files('#file',files[::-1])
  wait_state(t,"notes.some(n=>n.title==='多卷测试'&&n.body==='整句摘要😀'.repeat(90000))",6000)
  t.click('#safety');t.click('#storageTools summary')
  t.once('dialog',lambda d:d.accept())
  with t.expect_navigation():t.click('#switchStore')
  t.wait_for_selector('nav button')
  assert t.evaluate('NoteDB.active')
  import json,hashlib,tempfile
  from pathlib import Path
  data={'format':'suiye-lab-1','notes':[dict(title='大卷'+str(i),body='文'*200000+str(i),time=i+1) for i in range(30)]}
  raw=json.dumps(data,ensure_ascii=False).encode()
  assert len(raw)>16*1048576
  size=1048576;digest=hashlib.sha256(raw).hexdigest()
  total=(len(raw)+size-1)//size
  with tempfile.TemporaryDirectory() as folder:
   parts=[]
   for i in range(total):
    path=Path(folder)/(str(i)+'.suiye')
    path.write_bytes(f'SUIYE1 {digest} {i} {total}\n'.encode()+raw[i*size:(i+1)*size])
    parts.append(path)
   t.once('dialog',lambda d:d.accept())
   t.set_input_files('#file',parts)
   wait_state(t,"notes.filter(n=>n.title.startsWith('大卷')).length===30",20000)
  t.reload();t.wait_for_selector('nav button')
  assert t.evaluate("notes.filter(n=>n.title.startsWith('大卷')&&n.body==='文'.repeat(200000)+n.title.slice(2)).length===30")
  assert not errors,errors
 finally:c.close()
