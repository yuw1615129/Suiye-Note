from playwright.sync_api import sync_playwright
from harness.common import start
with sync_playwright() as p:
 c,t,url,errors=start(p)
 try:
  t.click('#add')
  assert t.evaluate("""()=>{
   if(window.mountEditor||document.querySelectorAll('#body .cm-editor').length!==1)return false
   const node=document.createElement('div')
   document.body.append(node)
   let changes=0,starts=0,ends=0
   const hooks={changed:()=>changes++,selected(){},shortcut(){},quotes:()=>[],button,
    inline(){},insertLink(){},polish(){},statusText(){},composition:x=>x?starts++:ends++}
   for(let i=0;i<12;i++){
    const e=WorkspaceUI.attachEditor(node,hooks)
    let refused=false
    try{WorkspaceUI.attachEditor(node,hooks)}catch{refused=true}
    if(!refused||node.querySelectorAll('.cm-editor').length!==1)return false
    e.load('原文')
    e.replace('修改')
    if(e.value!=='修改'||!e.undo()||e.value!=='原文')return false
    e.load('另一篇')
    if(e.canUndo())return false
    node.dispatchEvent(new CompositionEvent('compositionstart'))
    e.destroy();e.destroy()
    node.dispatchEvent(new CompositionEvent('compositionend'))
    if(node.querySelector('.cm-editor'))return false
   }
   node.remove()
   return starts===12&&ends===12&&changes===24
  }""")
  t.locator('#body .cm-content').click()
  cd=c.new_cdp_session(t)
  cd.send('Input.imeSetComposition',{'text':'zhong','selectionStart':5,'selectionEnd':5})
  assert t.evaluate('composing')
  cd.send('Input.insertText',{'text':'中文输入🙂'})
  t.wait_for_timeout(180)
  assert t.evaluate("!composing&&body.value==='中文输入🙂'")
  assert t.evaluate('save()')
  t.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
  assert t.evaluate("body.value==='中文输入🙂'&&document.querySelectorAll('#body .cm-editor').length===1")
  t.reload()
  t.wait_for_selector('#body .cm-editor')
  assert t.evaluate("body.value==='中文输入🙂'")
  assert not errors,errors
  print('Vue CM6 lifecycle, duplicate mount, history isolation, IME and reload passed')
 finally:c.close()
