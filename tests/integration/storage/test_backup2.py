import json
from harness.common import start
from playwright.sync_api import sync_playwright,expect

with sync_playwright() as p:
 c,t,url,errors=start(p)
 t.click('#add');t.fill('#title','迁移样本');t.evaluate("change('测试正文');save()")
 t.click('#memoryHub')
 if t.is_visible('#projectSettings summary'):t.click('#projectSettings summary')
 t.fill('#projectName','项目A');t.click('#projectForm button')
 expect(t.locator('#memoryNotice')).to_contain_text('已关联')
 if t.is_visible('#newMemory'):t.click('#newMemory')
 t.select_option('#memoryScope',index=1);t.fill('#memoryText','合成偏好');t.click('#saveMemory')
 t.wait_for_selector('#memoryList button');t.click('#closeMemory')
 t.evaluate("""()=>{localStorage.setItem(storedPrefix+'1',JSON.stringify({name:'模板',prompt:'合成指令'}))
 localStorage.setItem(storedPrefix+'bad','{')
 token='secret-test-key';sessionStorage.setItem('draft-secret','private-draft')
 diag('save.quota')}""")
 t.evaluate("()=>{window.origDownload=download;window.downloads=0;download=()=>window.downloads++}")
 t.evaluate("localStorage.setItem(folderKey('项目A','空目录'),'1')")
 t.click('#backup');t.click('#cancelBackup')
 assert t.evaluate('window.downloads')==0
 t.evaluate("()=>{download=window.origDownload}")
 t.click('#backup')
 assert '跳过 1' in t.inner_text('#backupSummary')
 t.locator('#backupDialog').screenshot(path='screenshots/backup-057.png')
 with t.expect_download() as dl:t.click('#confirmBackup')
 raw=dl.value.path().read_bytes()
 data=json.loads(raw)
 assert data['format']=='suiye-lab-2' and data['summary']['projectBindings']==1
 assert data['folders']==[['项目A','空目录']]
 assert data['prompts']==[dict(name='模板',prompt='合成指令')]
 assert data['memories']==[dict(text='合成偏好',project='项目A')]
 assert all(x not in raw.decode() for x in ('secret-test-key','private-draft','save.quota','suiye.diag','panelAppend'))
 sample=next(n for n in data['notes'] if n['title']=='迁移样本')
 assert sample['project']=='项目A'
 assert t.evaluate("n=>transferNote({...n,folder:'文件夹',folderProject:'长'.repeat(100)}).folderProject.length",sample)==100
 c.close()
 c,t,url,errors2=start(p)
 t.set_default_timeout(8000)
 def load(data,expected='已导入',accept=True):
  t.evaluate("statusText('test')")
  if accept:t.once('dialog',lambda d:d.accept())
  t.set_input_files('#file',dict(name='data.json',mimeType='application/json',buffer=json.dumps(data,ensure_ascii=False).encode()))
  expect(t.locator('#status')).to_contain_text(expected)
 def copies():
  return t.evaluate("snapshot().filter(n=>n.title==='迁移样本').map(n=>[n.id,projectFor(n.id)])")
 load(data)
 assert t.evaluate("localStorage.getItem(folderKey('项目A','空目录'))==='1'")
 assert len(copies())==1 and copies()[0][1]=='项目A' and copies()[0][0]!=sample['id']
 assert t.evaluate("memoryStore.all().length===1&&!memoryStore.all()[0].enabled&&savedRecipes().length===1")
 load(data,accept=False)
 assert len(copies())==1 and t.evaluate('savedRecipes().length===1&&memoryStore.all().length===1')
 load(dict(format='suiye-memory-1',items=[dict(project='',text='个人偏好')]),'新增 1')
 assert t.evaluate("memoryStore.all().every(m=>!m.enabled)")
 sample['project']='项目B'
 t.evaluate("""()=>{window.originalPut=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
 if(k.startsWith('suiye.project.v1.'))throw new DOMException('full','QuotaExceededError')
 return originalPut.call(this,k,v)}}""")
 load(data,'导入失败')
 assert len(copies())==1
 t.evaluate("""()=>{Storage.prototype.setItem=function(k,v){
 if(k.startsWith('suiye-lab:'))throw Error('fail')
 return originalPut.call(this,k,v)}}""")
 load(data,'导入失败')
 assert len(copies())==1 and t.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('suiye.project.v1.')).length===1")
 data['prompts'].append(dict(name='第二模板',prompt='更多指令'))
 t.evaluate("""()=>{Storage.prototype.setItem=function(k,v){
 if(k.startsWith(storedPrefix))throw new DOMException('full','QuotaExceededError')
 return originalPut.call(this,k,v)}}""")
 load(data,'导入失败')
 assert len(copies())==2
 t.evaluate('()=>{Storage.prototype.setItem=originalPut}')
 load(data)
 assert sorted(r[1] for r in copies())==['项目A','项目B'] and t.evaluate('savedRecipes().length===2')
 load(dict(data,prompts=[dict(name='bad',prompt='x'*12001)]),'导入失败',False)
 w=c.new_page();w.goto(url);w.wait_for_selector('nav button')
 sample['project']='项目C'
 data['memories'].append(dict(project='项目C',text='并发'))
 data['prompts'].append(dict(name='第三模板',prompt='并发'))
 for tab in (t,w):
  tab.evaluate("()=>{window.confirm=()=>true}")
  tab.evaluate("d=>{window.pendingImport=importPortable(d,'test',statusText,()=>true)}",data)
 for tab in (t,w):tab.evaluate('window.pendingImport')
 assert len(copies())==3 and t.evaluate("savedRecipes().length===3&&memoryStore.portable().length===3")
 t.evaluate("()=>{window.originalSnapshot=snapshot;snapshot=()=>[{id:'big',title:'big',body:'x'.repeat(16777216),time:1}]}")
 t.click('#backup')
 assert t.is_disabled('#confirmBackup') and '16 MiB' in t.inner_text('#backupSummary')
 t.click('#cancelBackup');t.evaluate("()=>{snapshot=originalSnapshot}")
 t.set_input_files('#file',dict(name='large.json',mimeType='application/json',buffer=b' '*16777217))
 expect(t.locator('#status')).to_contain_text('16 MiB')
 t.set_input_files('#file',dict(name='note.txt',mimeType='text/plain',buffer=b'plain import'))
 expect(t.locator('#title')).to_have_value('note.txt')
 assert t.evaluate("body.value==='plain import'")
 assert not errors+errors2,errors+errors2
 print('v2 download, new profile, projects, disabled memories, validation, partial writes, retry and concurrency passed')
 c.close()
