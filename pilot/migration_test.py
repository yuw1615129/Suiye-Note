from playwright.sync_api import sync_playwright,expect
from harness.common import start
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add')
  t.evaluate("change('迁移前内容');save()")
  t.click('#safety')
  t.click('#storageTools summary')
  t.click('#measureSpace')
  expect(t.locator('#spaceReport')).to_contain_text('MiB')
  t.evaluate("""()=>{
    indexedDB.open=(name,...a)=>{
      const r=IDBFactory.prototype.open.call(indexedDB,name,...a)
      if(String(name).startsWith('suiye.trial.')) {
       localStorage.setItem('suiye-lab:concurrent',JSON.stringify({id:'concurrent',title:'并发新增',body:'保留',clips:[],time:Date.now()}))
      }
      return r
    }
  }""")
  t.click('#trial')
  expect(t.locator('#vaultMsg')).to_contain_text('演练未通过')
  assert t.evaluate("localStorage['suiye-lab:concurrent'].includes('保留')")
  t.evaluate("""()=>{delete indexedDB.open;for(let i=0;i<255;i++)localStorage.setItem('suiye.project.v1.'+i,'演练'+i)}""")
  before=t.evaluate("JSON.stringify({...localStorage})")
  t.click('#trial')
  expect(t.locator('#vaultMsg')).to_contain_text('演练通过')
  expect(t.locator('#vaultMsg')).to_contain_text('项目 255')
  assert before==t.evaluate("JSON.stringify({...localStorage})")
  assert t.evaluate("async()=>!(await indexedDB.databases()).some(x=>x.name.startsWith('suiye.trial.'))")
  assert not errors,errors
 finally:c.close()
