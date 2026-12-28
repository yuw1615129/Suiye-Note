from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as p:
 from harness.common import start,wait_state
 c,t,url,errors=start(p)
 t.set_default_timeout(6500)
 payload={'app':'SuiyeNote','ver':'1.8.9','notes':[{'title':'RC2 title','content':'legacy body','updated':12345,'url':'https://example.org/'}]}
 t.once('dialog',lambda d:d.accept())
 t.set_input_files('#file',dict(name='old.json',mimeType='application/json',buffer=json.dumps(payload).encode()))
 t.wait_for_selector('#sources a[href="https://example.org/"]')
 wait_state(t,"body.value==='legacy body'&&current.time===12345")
 assert t.evaluate("body.value==='legacy body'&&current.time===12345")
 t.click('#safety')
 with t.expect_download() as dl:t.click('#copies button')
 assert any(n['body']=='legacy body' for n in json.loads(dl.value.path().read_text())['notes'])
 t.once('dialog',lambda d:d.accept())
 if t.is_visible('#recycleTab'):t.click('#recycleTab')
 t.click('#trashNote')
 t.wait_for_selector('#vault',state='hidden')
 t.reload();t.wait_for_selector('nav button')
 assert 'RC2 title' not in t.inner_text('nav')
 t.click('#safety')
 if t.is_visible('#recycleTab'):t.click('#recycleTab')
 t.click('#trashed button');t.wait_for_selector('#trashed button',state='detached')
 t.click('#closeVault')
 t.locator('nav button').filter(has_text='RC2 title').click()
 assert t.evaluate("body.value==='legacy body'") and not errors,errors
 t.once('dialog',lambda d:d.accept())
 t.click('#safety')
 if t.is_visible('#recycleTab'):t.click('#recycleTab')
 t.click('#trashNote');t.wait_for_selector('#vault',state='hidden')
 t.once('dialog',lambda d:d.accept())
 t.set_input_files('#file',dict(name='snapshot.json',mimeType='application/json',buffer=dl.value.path().read_bytes()))
 t.wait_for_selector('#importReview')
 assert '回收站' in t.inner_text('#importReview')
 box=t.locator('#importReview input').first
 assert not box.is_checked()
 box.check()
 t.click('#applyReview')
 wait_state(t,"current.title==='RC2 title'&&body.value==='legacy body'",6500)
 t.wait_for_selector('#sources a[href="https://example.org/"]')
 assert t.evaluate("body.value==='legacy body'") and not errors,errors
 print('vault passed')
 c.close()
