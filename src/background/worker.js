importScripts('diag.js','source-url.js','anchor.js')
diag('sw.started')
const url=chrome.runtime.getURL("index.html")
// Dispatch the extension action so Chrome grants activeTab before panel scripts run.
chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:false})
chrome.action.onClicked.addListener(tab=>{
 const panel=chrome.sidePanel.open({windowId:tab.windowId})
 const enable=chrome.scripting.executeScript({target:{tabId:tab.id},files:['float.js']}).catch(()=>diag('float.failed'))
 Promise.all([panel,enable]).then(()=>{
  chrome.runtime.sendMessage({type:'refreshAccess',windowId:tab.windowId}).catch(()=>{})
 },failure)
})
chrome.windows.onRemoved.addListener(id=>chrome.storage.session.remove(['suiye.windowAI.'+id,'collect:'+id,'auto:'+id,'chosen:'+id]))
const pages=["https://*/*","http://*/*"]
chrome.runtime.onInstalled.addListener(async()=>{
 diag('sw.installed')
 await chrome.contextMenus.removeAll()
 chrome.contextMenus.create({id:"clip",title:"摘录到随页笔记",contexts:["selection"],documentUrlPatterns:pages})
 chrome.contextMenus.create({id:'restoreMarks',title:'恢复当前笔记在本页的高亮',contexts:['page'],documentUrlPatterns:pages})
 chrome.contextMenus.create({id:'locate',title:'定位侧栏选中的摘录',contexts:['page','selection'],documentUrlPatterns:pages})
 chrome.contextMenus.create({id:"float" ,title:"开启 / 关闭本页划词摘录",contexts:["page"],documentUrlPatterns:pages})
})
function anchorSkip(result){
 if(result==='页面已变化，请重试')return 'address'
 return result?.skip||(result==null?'empty':'unsupported')
}
// Runs in the isolated world. No page text is written to the DOM.
function liveSelection(page,id,text){
 if(location.href!==page||globalThis.suiyeHidden===page||globalThis.suiyeSensitive?.()||!CSS.highlights||!globalThis.Highlight)return
 const live=globalThis.suiyeLive??=new Map()
 if(text===null)live.delete(id)
 else{
  const s=getSelection()
  if(!s?.rangeCount||!text.trim()||s.toString().trim()!==text.trim())return
  const r=s.getRangeAt(0)
  if(r.commonAncestorContainer.parentElement?.closest('textarea,input,[contenteditable]:not([contenteditable="false" i])'))return
  live.set(id,r.cloneRange())
  if(live.size>200)live.delete(live.keys().next().value)
 }
 if(!globalThis.suiyeLiveStyle?.isConnected){
  const style=globalThis.suiyeLiveStyle=document.createElement('style')
  style.textContent='::highlight(suiye-live){background:#ffe899;color:#242030}'
  document.head.append(style)
 }
 if(live.size)CSS.highlights.set('suiye-live',new Highlight(...live.values()))
 else CSS.highlights.delete('suiye-live')
}
async function paintSelection(tabId,page,id,text){
 if(!Number.isInteger(tabId))return
 try{
  if(text!==null&&(await chrome.storage.local.get('liveMark')).liveMark===false)return
  await chrome.scripting.executeScript({target:{tabId},func:liveSelection,args:[page,id,text]})
 }catch{diag('restore.fail',{reason:'script'})}
}
async function queueClip(text,page,title,background=false,windowId,tabId,thought,feedback=false){
 const u=new URL(page)
 if(!/^https?:$/.test(u.protocol)||typeof text!=="string"||!text.trim())return false
 const key='collect:'+windowId
 let target,auto=false
 if(Number.isInteger(windowId)){
  const chosen='chosen:'+windowId,seed='auto:'+windowId
  await navigator.locks.request('suiye-target:'+windowId,async()=>{
   const state=await chrome.storage.session.get([key,chosen,seed])
   const live=await chrome.runtime.sendMessage({type:'collectTarget',windowId}).catch(()=>null)
   target=state[key]||(live?live.id:state[chosen])
   if(!target){
    auto=true
    target=state[seed]||crypto.randomUUID()
    await chrome.storage.session.set({[seed]:target})
   }
  })
 }
 const id=crypto.randomUUID()
 const op=diagnostics.op(),start=performance.now()
 let source,reason
 try{source=captureUrl(page,r=>{reason??=r})}
 catch{source={url:u.origin+publicRoute(u),limited:true};reason='fallback';diag('capture.fallback',{op})}
 if(source.limited)diag('capture.limited',{op,reason})
 const note={id,title:text.slice(0,24),body:text,source:{name:!source.limited&&title&&!/https?:|[?&]\w+=/i.test(title)?title:u.hostname,...source},time:Date.now()}
 if(Number.isInteger(tabId)&&!note.source.limited){
  try{
   const [entry]=await chrome.scripting.executeScript({target:{tabId},func:pageAnchor,args:['capture',page,text,null,true]})
   if(typeof entry?.result?.before==='string'){
    note.context=entry.result;diag('capture.anchor',{op})
   }else diag('capture.skipped',{op,reason:anchorSkip(entry?.result)})
  }catch{diag('capture.skipped',{op,reason:'script'})}
 }
 if(Number.isInteger(windowId)){
  note.windowId=windowId
  if(!target){
   const [receiver]=(await chrome.tabs.query({url:url+"*",windowId})).sort((a,b)=>b.lastAccessed-a.lastAccessed)
   if(receiver)note.receiverId=receiver.id
   else note.confirmTarget=true
  }
 }
 if(target)Object.assign(note,{pinned:true,auto,target,windowId,destination:target})
 if(typeof thought==="string"&&thought)note.thought=thought
 note.diagOp=op
 try{await chrome.storage.local.set({[id]:note})}
 catch(e){diag('queue.fail',{op,reason:e.name==='QuotaExceededError'?'quota':undefined});throw e}
 diag('capture.queued',{op,ms:Math.round(performance.now()-start)})
 await chrome.action.setBadgeText({text:""})
 if(target){
  const panel=await chrome.runtime.sendMessage({type:'collect',windowId}).catch(()=>false)
  if(!panel){
   const [tab]=await chrome.tabs.query({windowId,url:url+'*'})
   if(tab)await chrome.runtime.sendMessage({type:'collectWorkspace',windowId}).catch(()=>{})
  }
  const done=!(await chrome.storage.local.get(id))[id]
  if(!done)await chrome.action.setBadgeText({text:'…'})
  if(done)await paintSelection(tabId,page,id,text)
  if(done&&feedback){
   const receipt=await chrome.runtime.sendMessage({type:'clipReceipt',windowId,id}).catch(()=>null)
   if(receipt)return {saved:true,id,title:receipt.title}
  }
  return done
 }
 const [tab]=(await chrome.tabs.query({url:url+"*",windowId})).sort((a,b)=>b.lastAccessed-a.lastAccessed)
 if(background&&tab&&(!note.receiverId||note.receiverId===tab.id)){
  try{await chrome.runtime.sendMessage({id,receiver:tab.id});return !(await chrome.storage.local.get(id))[id]}catch{}
 }
 await chrome.action.setBadgeText({text:"…"})
 return !(await chrome.storage.local.get(id))[id]
}
async function failure(){
 await chrome.action.setBadgeText({text:"!"})
 await chrome.action.setTitle({title:"操作失败，请检查页面权限与笔记列表"})
}
chrome.contextMenus.onClicked.addListener(async (info,tab)=>{
 try{
  if(info.menuItemId==='restoreMarks'){
   const src=captureUrl(tab.url)
   let message='请打开侧栏并选择笔记'
   if(src.limited)message='当前地址不能可靠识别，请手动核对'
   else{
    const marks=await chrome.runtime.sendMessage({type:'marks',windowId:tab.windowId,url:src.url}).catch(()=>null)
    if(marks?.length){
     const [entry]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:pageAnchor,args:['restore',tab.url,marks,null]})
     message=entry.result
    }else if(marks)message='当前笔记没有此页的可定位摘录'
   }
   const totals=message?.match(/^已恢复 (\d+) \/ (\d+)/)
   if(totals)diag(totals[1]===totals[2]?'restore.done':'restore.partial',{matched:+totals[1],count:+totals[2]})
   else diag('restore.fail',{reason:src.limited?'limited':'missing'})
   await chrome.runtime.sendMessage({type:'located',windowId:tab.windowId,message}).catch(()=>{})
   return
  }
  if(info.menuItemId==='locate'){
   const key='locate:'+tab.id
   const task=(await chrome.storage.session.get(key))[key]
   let message='请先在侧栏点击「定位原文」'
   if(task&&task.expires<=Date.now())message='定位已过期，请重新选择摘录'
   else if(task&&(info.frameId||!canLocate(task.url,tab.url)||!sameLocation(tab.url,info.pageUrl)))message='页面地址已变化或位于子框架，请在原文主页面重试'
   else if(task){
    const [entry]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:pageAnchor,args:['find',tab.url,task.text,task.context]})
    message=entry.result
   }
   if(message==='已定位原文')diag('locate.found')
   else diag('locate.fail',{reason:!task?'missing':task.expires<=Date.now()?'expired':info.frameId?'frame':
    message.includes('变化或位于')?'address':/多个|过多/.test(message)?'multiple':message.includes('未找到')?'absent':
    message.includes('不可见')?'hidden':message.includes('过长')?'size':'unsupported'})
   if(!info.frameId)await chrome.storage.session.remove(key)
   await chrome.runtime.sendMessage({type:'located',windowId:tab.windowId,message}).catch(()=>{})
   return
  }
  if(info.menuItemId==='clip'&&!info.editable){
   chrome.sidePanel.open({windowId:tab.windowId}).catch(()=>diag('capture.skipped',{reason:'unsupported'}))
   await queueClip(info.selectionText,info.pageUrl,tab.title,false,tab.windowId,info.frameId?undefined:tab.id)
  }
  if(info.menuItemId==='float'){
   const target={tabId:tab.id}
   const [status]=await chrome.scripting.executeScript({target,func:()=>{
    if(!globalThis.stopSuiye)return false
    globalThis.stopSuiye();return true
   }})
   if(!status.result)await chrome.scripting.executeScript({target,files:['float.js']})
   chrome.runtime.sendMessage({type:'refreshAccess',windowId:tab.windowId}).catch(()=>{})
  }
 }catch{
  diag(info.menuItemId==='locate'?'locate.fail':info.menuItemId==='restoreMarks'?'restore.fail':'capture.fail',{reason:'script'})
  await failure()
 }
})
// One offscreen document per profile. Serialize short, read-only lookups.
async function closedMarks(url){
 return navigator.locks.request('suiye:offscreen',async()=>{
  if(!(await chrome.storage.local.get('autoMark')).autoMark)return []
  const path='recall.html'
  const docs=await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']})
  if(docs.length&&docs[0].documentUrl!==chrome.runtime.getURL(path))return []
  if(!docs.length)await chrome.offscreen.createDocument({url:path,reasons:['LOCAL_STORAGE'],justification:'仅在用户开启自动高亮时读取本机摘录，匹配当前网页'})
  let timer
  try{
   return await Promise.race([chrome.runtime.sendMessage({type:'closedLookup',url}),new Promise(resolve=>{timer=setTimeout(()=>resolve([]),4000)})])
  }finally{clearTimeout(timer);await chrome.offscreen.closeDocument()}
 })
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(sender.id!==chrome.runtime.id)return
 if(msg.type==='revisitReady'&&sender.tab&&sender.frameId===0&&sender.documentId){
  ;(async()=>{
   const src=captureUrl(sender.url)
   if(src.limited||!(await chrome.storage.local.get('autoMark')).autoMark)return
   const panel=await chrome.runtime.sendMessage({type:'revisitMarks',windowId:sender.tab.windowId,url:src.url}).catch(()=>null)
   const values=panel??await closedMarks(src.url)
   if(!values?.length)return
   const target={tabId:sender.tab.id,documentIds:[sender.documentId]}
   await chrome.scripting.executeScript({target,func:pageAnchor,args:['auto',sender.url,[...new Set(values)],null]})
  })().then(()=>reply(true),()=>reply(false))
  return true
 }
 if(msg.type==='capturePage'&&sender.url===chrome.runtime.getURL('panel.html')){
  chrome.tabs.get(msg.tabId).then(t=>{
   if(!t.active||t.windowId!==msg.windowId||t.url!==msg.page)return null
   return queueClip(msg.text,t.url,t.title,true,t.windowId,t.id)
  }).then(reply,()=>reply(null))
  return true
 }
 if(msg.type==='undoSelection'&&sender.tab&&sender.frameId===0){
  chrome.runtime.sendMessage({type:'undoReceipt',windowId:sender.tab.windowId,id:msg.id}).then(async ok=>{
   if(ok)await paintSelection(sender.tab.id,sender.url,msg.id,null)
   reply(ok)
  },()=>reply(false))
  return true
 }
 if(msg.type==='inspectHighlight'&&sender.tab?.active&&sender.frameId===0&&
    typeof msg.quote==='string'&&msg.quote.length<=128000){
  const {windowId,id:tabId}=sender.tab
  const opened=chrome.sidePanel.open({windowId}).catch(()=>{})
  ;(async()=>{
   const src=captureUrl(sender.url)
   if(src.limited)return false
   for(const delay of [0,100,250,500,1000]){
    if(delay){await opened;await new Promise(resolve=>setTimeout(resolve,delay))}
    const ok=await chrome.runtime.sendMessage({type:'focusMark',windowId,tabId,quote:msg.quote,page:sender.url}).catch(()=>false)
    if(ok)return true
   }
   return false
  })().then(reply,()=>reply(false))
  return true
 }
 if(['askSelected','saveWebPrompt'].includes(msg.type)&&sender.tab&&sender.frameId===0&&sender.id===chrome.runtime.id){
  const collect=msg.type==='saveWebPrompt'
  if(collect&&(typeof msg.text!=='string'||!msg.text.trim()||msg.text.length>5000)){reply(false);return}
  const windowId=sender.tab.windowId
  const opening=chrome.sidePanel.open({windowId}).catch(()=>{})
  let sourceUrl=''
  try{const u=captureUrl(sender.tab.url);if(!u.limited)sourceUrl=u.url}catch{}
  const uid=crypto.randomUUID()
  const ask=()=>chrome.runtime.sendMessage({type:collect?'panelPrompt':'panelAsk',uid,windowId,sourceUrl,text:msg.text}).catch(()=>false)
  ;(async()=>{
   if(await ask())return true
   await opening
   for(const delay of [100,250,500,1000,1500,2000]){
    await new Promise(resolve=>setTimeout(resolve,delay))
    if(await ask())return true
   }
   return false
  })().then(reply,()=>reply(false))
  return true
 }
 if(msg.type!=="selection" ||sender.id!==chrome.runtime.id||!sender.tab||sender.frameId!==0)return
 if(msg.withThought){
  const {windowId,id:tabId}=sender.tab
  const opened=chrome.sidePanel.open({windowId}).catch(()=>{})
  ;(async()=>{
   for(const delay of [0,150,350,700,1200]){
    if(delay){await opened;await new Promise(resolve=>setTimeout(resolve,delay))}
    const value=await chrome.runtime.sendMessage({type:'privateThought',windowId}).catch(()=>undefined)
    if(value===undefined)continue
    if(!value)return {cancelled:true}
    const tab=await chrome.tabs.get(tabId)
    if(!tab.active||tab.url!==sender.url||tab.windowId!==windowId)return null
    return queueClip(msg.text,sender.url,tab.title,true,windowId,tabId,value,true)
   }
   return null
  })().then(reply,()=>reply(null))
  return true
 }
 queueClip(msg.text,sender.url,sender.tab.title,true,sender.tab.windowId,sender.tab.id,msg.note,true).then(reply,()=>reply(null))
 return true
})

chrome.tabs.onRemoved.addListener(id=>chrome.storage.session.remove('locate:'+id))
