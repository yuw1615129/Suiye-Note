const el=id=>document.getElementById(id),prefix='suiye-lab:'
const read=id=>parseStoredNote(NoteDB.getItem(prefix+id),id)
// Keep confirmation inside the side panel, even on browsers suppressing native prompts.
function panelDialog(message,input=false,initial="",annotation=false){
 if(document.querySelector('dialog[open]'))return Promise.resolve(null)
 return new Promise(resolve=>{
  const d=document.createElement('dialog')
  d.id='panelDialog'
  d.setAttribute('aria-labelledby','panelPrompt')
  d.innerHTML='<form method="dialog"><strong id="panelPrompt"></strong><textarea rows="3" required aria-labelledby="panelPrompt"></textarea><footer><button type="button">取消</button><button class="main" id="panelOK" value="ok">确定</button></footer></form>'
  d.querySelector('strong').textContent=message
  const field=d.querySelector('textarea')
  field.value=initial
  field.hidden=field.disabled=!input
  if(annotation){
   const hint=document.createElement('small')
   hint.id='thoughtLimit'
   field.after(hint)
   field.setAttribute('aria-describedby',hint.id)
   field.rows=5
   field.oninput=()=>{
    const n=field.value.trim().length
    elButton.disabled=!n||n>4000
    hint.textContent=n>4000?'已超出 '+(n-4000)+' 字符，请精简后保存':n+' / 4000 字符 · Ctrl / ⌘ + Enter 保存'
   }
   const elButton=d.querySelector('#panelOK')
   field.oninput()
   field.onkeydown=e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&!e.repeat){
     e.preventDefault()
     if(!elButton.disabled)field.form.requestSubmit(elButton)
    }
   }
  }
  d.querySelector('button').onclick=()=>d.close()
  d.onclose=()=>{d.remove();resolve(d.returnValue==='ok'?(input?field.value.trim():true):null)}
  document.body.append(d);d.showModal()
  if(input)field.focus()
 })
}
let emit
const say=status=>emit({status})
const {local,session}=chrome.storage
let key,windowId,pin,snapshotTimer
const daily=dailyStorage(prefix,local)
function scheduleSnapshot(){
 if(snapshotTimer)return
 snapshotTimer=setTimeout(async()=>{
  snapshotTimer=null
  try{
   const skipped=await navigator.locks.request('suiye:backup',daily.backup)
   if(skipped)say('部分快照已保存，跳过 '+skipped+' 条异常记录')
  }
  catch{say('本机快照失败，请手动导出')}
 },3000)
}
let parseClips
const rows=text=>parseClips(proseOnly(text))

// Keep one undo only. Never overwrite a newer revision or discard capture receipts.
let removed
async function removeClip(note,m){
 const id=note.id
 if(id!==selected||!await panelDialog('从当前笔记移除这条摘录？保留个人想法，可在下次修改前撤销。\n'+m[0].slice(0,140)))return
 try{
  await navigator.locks.request('suiye:note:'+id,async()=>{
   const raw=NoteDB.getItem(prefix+id)
   if(id!==selected||!raw||raw!==JSON.stringify(note))throw Error()
   const start=m.index,end=start+m[0].length
   const before=note.body.slice(0,start)
   const body=before.replace(/\n\n---\n\n$/,'')+(before?'\n':'')+note.body.slice(end)
   const keep=rows(note.body).filter(x=>x.index!==start).map(x=>x[0].trimEnd())
   if(JSON.stringify(rows(body).map(x=>x[0].trimEnd()))!==JSON.stringify(keep))throw Error()
   const next=JSON.stringify({...note,body,time:Date.now(),panelAppend:crypto.randomUUID()})
   await NoteDB.write(prefix+id,next)
   removed={id,raw,next}
   invalidateSource(id);scheduleSnapshot()
  })
  refresh();say('已移除摘录，工作台如有提示请重新载入')
 }catch{refresh();say('未移除，请核对笔记最新内容和本机空间')}
}
async function undoClip(){
 const r=removed
 if(!r||r.id!==selected)return
 try{
  await navigator.locks.request('suiye:note:'+r.id,async()=>{
   if(r!==removed||r.id!==selected||NoteDB.getItem(prefix+r.id)!==r.next)throw Error()
   const restored=JSON.parse(r.raw)
   restored.sideRevision=crypto.randomUUID()
   delete restored.panelAppend
   restored.time=Date.now()
   await NoteDB.write(prefix+r.id,JSON.stringify(restored))
   removed=null;invalidateSource(r.id);scheduleSnapshot()
  })
  refresh();say(r.personal?'已撤销编辑':'已恢复摘录')
 }catch{refresh();say('无法撤销，请检查笔记更新和本机空间')}
}
async function copyCard(text){
 try{await navigator.clipboard.writeText(text);say('已复制')}catch{say('复制失败，请手动复制')}
}
async function annotate(note,m,erase=false){
 const pos=m.index,block=m[0]
 const thought=decodeThought(adjacentThought(note.body,pos,block).old?.[1]||'')
 try{
  const ok=await markThought({id:note.id,revision:note.time,pos,block,thought},note,erase)
  if(ok!==null)say(ok?(erase?'已删除想法，原文摘录已保留':'想法已保存'):'笔记或摘录已变化，请重新核对')
 }catch(e){say(e.message==='想法最多 4000 字符'?e.message:'想法未保存，请检查可用空间')}
}
// Cache only the list projection. Re-read the target before any operation.
const summaries=new Map(),staleIds=new Set()
// Reuse the note read already required for indexing, including trashed records.
const noteUnits=new Map()
let totalUnits=0
let ordered=null,badNotes=false
function refresh(id=selected){
 if(!ordered)for(const k of NoteDB.keys())if(k.startsWith(prefix))staleIds.add(k.slice(prefix.length))
 if(!ordered||staleIds.size){
  for(const key of staleIds){
   const raw=NoteDB.getItem(prefix+key),n=parseStoredNote(raw,key)
   totalUnits-=noteUnits.get(key)||0
   if(raw===null)noteUnits.delete(key)
   else{
    const units=prefix.length+key.length+raw.length
    noteUnits.set(key,units);totalUnits+=units
   }
   if(raw===null||n&&(n.deletedAt||n.time<=0))summaries.delete(key)
   else summaries.set(key,n?{id:key,time:n.time,title:n.title||'无标题'}:null)
  }
  staleIds.clear()
  ordered=Array.from(summaries.values()).filter(Boolean).sort((a,b)=>b.time-a.time)
  badNotes=ordered.length!==summaries.size
 }
 const warning=(badNotes?' · 有损坏记录已跳过':'')+(totalUnits>=2097152?' · 笔记较多，请及时导出备份':'')
 const notes=ordered
 const target=pin||id||notes[0]?.id,candidate=target&&read(target)
 const note=candidate&&!candidate.deletedAt&&candidate.time>0?candidate:null
 selected=note?.id||''
 const items=note?rows(note.body):[]
 const cards=[]
 const times=new Map()
 for(const c of note?.clips||[]){
  const hint=c.anchor?.hint||c.hint
  if(hint)times.set(hint,times.has(hint)?null:c.time)
 }
 function revise(text,start){
  const original=note.body
  return async value=>{
   if(!value||value===text)return true
   try{
    const d=editDraft()
    if(d.id!==note.id||d.body!==original||original.slice(start,start+text.length)!==text)throw Error()
    const next=original.slice(0,start)+value+original.slice(start+text.length)
    if(JSON.stringify(rows(next).map(m=>m[0]))!==JSON.stringify(items.map(m=>m[0])))return say('修改会改变摘录，请在笔记中核对')
    await d.save(next,true);say('已保存修改，可撤销本次编辑');return true
   }catch{say('版本变化或空间不足，未覆盖原文')}
  }
 }
 let previous
 function card(text,m,offset=0){
  if(!text.trim())return
  const adjacent=!m&&cards.at(-1)?.url&&previous&&adjacentThought(note.body,previous.index,previous[0]).old
  if(adjacent&&text.trimStart().startsWith("我的想法："+adjacent[1])){
   const thought='我的想法：'+adjacent[1]
   cards.at(-1).thought=decodeThought(thought)
   cards.at(-1).older=/^(?:\r?\n){1,3}我的想法：[^\r\n]/.test(text.trimStart().slice(thought.length))
   offset+=text.indexOf(thought)+thought.length
   text=text.slice(text.indexOf(thought)+thought.length)
   if(!text.trim())return
  }
  cards.push({time:m?times.get(anchorHint(m[2],text.trim())):undefined,text:text.trim(),revise:m?undefined:revise(text.trim(),offset+text.indexOf(text.trim())),annotate:m?(erase=false)=>annotate(note,m,erase):undefined,ask:m?()=>emit({questionMaterial:text.trim(),materialLabel:"摘录内容",sourcePos:m.index,sourceUrl:""}):undefined,copy:()=>copyCard(text.trim()),link:m?()=>copyCard(m[2]):undefined,remove:m?()=>removeClip(note,m):undefined,label:m?.[1],url:m?.[2],locate:m?async()=>{
    try{
     const src=captureUrl(m[2])
     if(src.limited||note.clips?.some(c=>c.limitedSource===sourceIdentity(src.url)))return say('来源不完整，请手动打开并核对。')
     const exact=text.trim(),hint=anchorHint(src.url,exact)
     const matches=(note.clips||[]).filter(c=>c.anchor?.hint===hint)
     const ctx=matches.length===1?matches[0].anchor:null
     const context=ctx&&[ctx.before,ctx.after].every(x=>typeof x==='string'&&x.length<=32)?{before:ctx.before,after:ctx.after}:null
     const tab=await chrome.tabs.create({url:src.url})
     await session.set({['locate:'+tab.id]:{url:src.url,text:exact,context,expires:Date.now()+120000}})
     say('请在新网页内右键 → 定位侧栏选中的摘录（2 分钟内）')
    }catch{say('无法定位，请手动打开链接。')}

  }:undefined})
 }
 if(note){
 let last=0
 for(const m of items){
  card(note.body.slice(last,m.index).replace(/---\s*$/,''),null,last)
  card(m[0].slice(m[0].indexOf('\n')).replace(/^> /gm,''),m)
  previous=m
  last=m.index+m[0].length
 }
 card(note.body.slice(last),null,last)
 }
 if(removed&&NoteDB.getItem(prefix+removed.id)!==removed.next)removed=null
 emit({undoPersonal:!!removed?.personal,undoable:!!removed&&selected===removed.id,notes,selected,pinned:!!pin,cards,
 count:note?items.length+' 条摘录 · '+new Set(items.map(m=>m[2])).size+' 个来源'+warning:warning,
 status:note?(pin?'● 已固定 · 选中文字后点击浮动摘录按钮':'选中文字摘录到此笔记，固定后可跨网页收集'):(pin?'目标已删除，已暂停。请结束采集。':'选中文字后点击摘录，首次自动创建笔记')})
}
let selected=''
function append(id,item){
 return writeCapture(id,item,rows,()=>{invalidateSource(id);scheduleSnapshot()})
}
const drain=captureScanner(async()=>{
  const data=local.getKeys?await local.get((await local.getKeys()).filter(k=>k!=='suiyeDaily'&&k!==diagnostics.key)):await local.get(null)
  const pending=[]
  let saved='',problem='',invalid=0,deferred=false
  const queued=Object.entries(data).filter(([,x])=>x?.pinned)
  const foreign=queued.some(([,x])=>Number.isInteger(x.windowId)&&x.windowId!==windowId)
  const open=foreign?new Set((await chrome.windows.getAll()).map(w=>w.id)):new Set()
  for(const [storageKey,item] of queued.sort((a,b)=>a[1].time-b[1].time)){
   const orphan=item.windowId!==windowId
   if(orphan&&open.has(item.windowId)){deferred=true;continue}
   if(storageKey!==item.id||typeof item.target!=='string'||typeof item.body!=='string'||
      typeof item.source?.name!=='string'||typeof item.source.url!=='string'||
      !/^https?:[/][/]/i.test(item.source.url)){
    invalid++
    continue
   }
   try{
    if(orphan)throw Error('来源窗口已关闭或未知，请确认目标笔记')
    if(item.source.limited&&!item.approved)throw Error('来源参数已过滤')
    await append(item.target,item)
    saved=read(item.target)?.title||'无标题笔记'
    if(item.auto&&!pin&&!selected){
     selected=item.target
     await session.set({['chosen:'+windowId]:selected})
     await session.remove('auto:'+windowId)
    }
    await local.remove(item.id);diag('queue.saved',{op:item.diagOp})
   }catch(e){
    diag(item.source.limited&&!item.approved?'queue.pending':'queue.fail',{op:item.diagOp,reason:item.source.limited&&!item.approved?'limited':e.name==='QuotaExceededError'?'quota':'target'})
    problem=(e.name==='QuotaExceededError'?'空间不足，请导出备份后清理':e.message)+' · 待确认摘录'
    const b={reason:e.name==='QuotaExceededError'?'空间不足':e.message,host:item.source.name.slice(0,40),label:(orphan?'核对来源窗口 · ':'核对 · ')+item.body.slice(0,22)}
    b.onclick=async()=>{
     const id=selected
     if(pin&&!id)return say('固定目标已删除，请先结束连续摘录，再新建或选择笔记')
     if(!id&&!item.auto)return say('原目标不可用，请先新建或选择笔记，再点核对')
     if(!await panelDialog('将摘录保存至「'+(read(id)?.title||'自动新建笔记')+'」？\n'+item.source.url))return
     await navigator.locks.request('suiye-capture',async()=>{
      const live=(await local.get(item.id))[item.id]
      if(!live||JSON.stringify(live)!==JSON.stringify(item))return
      if(read(live.target)?.clips?.some(c=>c.id===live.id))return local.remove(item.id)
      await local.set({[item.id]:{...live,approved:true,windowId,target:id||item.target,destination:id||item.target}})
     })
     await drain()
    }
    pending.push(b)
   }
  }
  emit({pending})
  if(saved||problem||invalid)refresh()
  if(invalid)say([problem,invalid+' 条异常记录已保留，其他摘录继续处理'].filter(Boolean).join(' · '))
  else if(problem)say(problem)
  else if(saved)say('已保存至《'+saved+'》')
  if(!problem&&!invalid&&!deferred&&queued.length)await chrome.action.setBadgeText({text:''})
})
async function createNote(){
 const name=await panelDialog('笔记标题',true)
 if(!name||pin)return
 const id=crypto.randomUUID()
 try{await NoteDB.write(prefix+id,JSON.stringify({id,title:name,body:'',createdAt:Date.now(),time:Date.now()}));invalidateSource(id);choose(id)}catch{say('保存失败，请检查空间')}
}
async function toggle(){
 if(!key)return
 if(pin)await session.remove(key)
 else if(selected)await session.set({[key]:selected})
 await sync()
}
const workspace=async()=>{
 if(windowId==null)return say('侧栏正在启动，请稍后再试')
 const url=chrome.runtime.getURL('index.html')
 const [active]=await chrome.tabs.query({windowId,active:true})
 if(!active)return
 if(active.url?.split('#')[0]===url){
  const ok=await chrome.runtime.sendMessage({type:'returnPage',workspaceId:active.id})
  if(!ok)say('未能返回，请检查工作台保存状态或原网页')
  return
 }
 const target=selected
 await navigator.locks.request('workspace:'+windowId,async()=>{
  const [existing]=(await chrome.tabs.query({windowId,url:url+'*'})).sort((a,b)=>b.lastAccessed-a.lastAccessed)
  const tab=existing||await chrome.tabs.create({windowId,openerTabId:active.id,url:url+'#'+target})
  await chrome.storage.session.set({['reader:'+windowId]:{reader:active.id,workspace:tab.id}})
  if(existing){
   await chrome.tabs.update(tab.id,{active:true})
   if(target&&!await chrome.runtime.sendMessage({type:'selectNote',workspaceId:tab.id,target}))
    say('已保留工作台当前内容，请在工作台确认目标笔记')
  }
 })
}
const download=(format="md")=>{
 const n=read(selected)
 if(!n||n.deletedAt)return
 const file=noteFile(n.title,noteMarkdown(n.title,n.body),format)
 const a=document.createElement('a');a.download=file.name
 a.href=URL.createObjectURL(new Blob([file.text],{type:file.type}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);say('已请求下载 '+a.download)
}
async function sync(){
 const chosen='chosen:'+windowId,values=await session.get([key,chosen])
 pin=values[key]
 const last=values[chosen]||selected,n=last&&read(last)
 refresh(pin||(n&&!n.deletedAt?last:''))
}
function choose(id){
 refresh(id)
 if(windowId==null||!selected||pin)return
 const target=selected
 navigator.locks.request('suiye-target:'+windowId,async()=>{
  if(selected!==target||pin)return
  await session.set({['chosen:'+windowId]:target})
  const [tab]=await chrome.tabs.query({windowId,url:chrome.runtime.getURL('index.html')+'*'})
  if(tab&&selected===target){
   const ok=await chrome.runtime.sendMessage({type:'selectNote',workspaceId:tab.id,target,passive:true}).catch(()=>false)
   if(!ok&&selected===target)say('收集目标已更新，工作台保留原笔记，请稍后点击全屏整理')
  }
 }).catch(()=>say('目标未记住，请重新选择'))
}
function message(msg,sender,reply){
 if(sender.id===chrome.runtime.id&&msg.windowId===windowId){
  if(handleReceipt(msg,sender,reply,id=>{invalidateSource(id);scheduleSnapshot();refresh();say('已撤销本次摘录')}))return true
  if(msg.type==='refreshAccess'){void pageAction('probe');return}
  if(msg.type==='revisitMarks'&&!sender.tab){
   try{
    const values=new Set()
    let units=0
    for(const {text} of pageMatches(msg.url,false,100)||[]){
     if(values.has(text)||units+text.length>128000)continue
     values.add(text);units+=text.length
    }
    reply([...values])
   }
   catch{reply([])}
   return
  }
  if(msg.type==='panelPrompt'&&!sender.tab){
   try{reply(PromptStore.collect(msg))}catch{reply(false)}
   return
  }
  if(msg.type==='privateThought'&&!sender.tab){
   if(document.querySelector('dialog[open]')){reply(null);return}
   const target=pin||selected
   panelDialog('写想法 · 与选区一起保存',true,'',true).then(value=>{
    if((pin||selected)!==target){say('目标笔记已变化，请重新摘录');reply(null)}
    else reply(value||null)
   },()=>reply(null))
   return true
  }
  if(msg.type==='focusMark'&&!sender.tab){
   emit({focusMark:{...msg,reply}})
   return true
  }
  if(msg.type==='collectTarget'){reply({id:pin||selected});return}
  if(msg.type==='panelAsk'&&!sender.tab){emit({delivery:{...msg,reply}});return true}
 }
  if(msg.type==='marks'&&msg.windowId===windowId&&sender.id===chrome.runtime.id&&!sender.tab){
  const n=read(selected),id=sourceIdentity(msg.url)
  if(!n||n.deletedAt||n.clips?.some(c=>c.limitedSource&&(c.limitedSource===id||sameLocation(c.limitedSource,msg.url)))){reply([]);return}
  const marks=new Set()
  for(const m of rows(n.body)){
   try{
    const u=captureUrl(m[2])
    const text=m[0].slice(m[0].indexOf('\n')).replace(/^> /gm,'').trim()
    if(!u.limited&&canLocate(u.url,msg.url)&&text)marks.add(text)
   }catch{}
  }
  reply([...marks]);return
 }
 if(msg.type==='located'&&msg.windowId===windowId&&sender.id===chrome.runtime.id&&!sender.tab){say(msg.message);return}
 if(msg.type!=='collect'||msg.windowId!==windowId||sender.id!==chrome.runtime.id)return
 drain().then(()=>reply(true),()=>reply(false));return true
}
const evidence=async()=>{
 const note=read(selected)
 if(!note||note.deletedAt)return
 const items=rows(note.body)
 if(!items.length)return say('尚无带来源的摘录')
 if(items.some(m=>suspectAnnotation(m[0]))&&!await panelDialog('引用中有疑似个人批注，仍要导出清单吗？'))return
 if(read(selected)?.body!==note.body||selected!==note.id)return say('内容已变化，请重新导出')
 const sources=new Map(),parts=[]
 for(const m of items){
  if(!sources.has(m[2]))sources.set(m[2],sources.size+1)
  parts.push('### 摘录 '+(parts.length+1)+' · [来源 '+sources.get(m[2])+'](<'+m[2]+'>)\n\n'+m[0].slice(m[0].indexOf('\n')).replace(/^> /gm,'').trim())
 }
 const a=document.createElement('a');a.download='引用清单.md'
 a.href=URL.createObjectURL(new Blob([parts.join('\n\n')]))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}

// Candidate index only. Never use an index hit to authorize a match or a highlight.
let sourcesByNote=null
const notesBySource=new Map(),changedNotes=new Set()
function resetSources(){
 totalUnits=0;noteUnits.clear();ordered=null;summaries.clear();staleIds.clear()
 sourcesByNote=null
 notesBySource.clear()
 changedNotes.clear()
}
function invalidateSource(id){
 staleIds.add(id)
 if(sourcesByNote)changedNotes.add(id)
}
function recallKey(clean){
 const u=new URL(clean)
 u.pathname=u.pathname.replace(/\/$/,'')
 // Group scheme upgrades. canLocate below still rejects downgrades and mismatched ports.
 return sourceIdentity(u.href).slice(u.protocol.length)
}
function indexNote(id){
 const note=read(id),keys=new Set()
 if(note&&!note.deletedAt&&note.time>0){
  const seen=new Set()
  for(const m of rows(note.body)){
   if(seen.has(m[2]))continue
   seen.add(m[2])
   try{
    const src=captureUrl(m[2])
    if(!src.limited)keys.add(recallKey(src.url))
   }catch{continue}
  }
 }
 for(const key of sourcesByNote.get(id)||[]){
  const bucket=notesBySource.get(key)
  bucket.delete(id)
  if(!bucket.size)notesBySource.delete(key)
 }
 if(!keys.size){sourcesByNote.delete(id);return}
 sourcesByNote.set(id,keys)
 for(const key of keys){
  if(!notesBySource.has(key))notesBySource.set(key,new Set())
  notesBySource.get(key).add(id)
 }
}
function candidates(url){
 try{
  if(!sourcesByNote){
   sourcesByNote=new Map()
   for(const k of NoteDB.keys())if(k.startsWith(prefix))indexNote(k.slice(prefix.length))
  }else{
   for(const id of changedNotes)indexNote(id)
   changedNotes.clear()
  }
  return notesBySource.get(recallKey(url))||[]
 }catch(error){resetSources();throw error}
}
// Re-read before showing the form and compare the exact saved revision again under the note lock.
function adjacentThought(body,pos,block){
 const end=pos+block.replace(/\r?\n$/,'').length
 const after=body.slice(end)
 const old=after.match(/^(?:\r?\n){1,3}我的想法：([^\r\n]+(?:\r?\n想法续行：[^\r\n]*)*)/)
 return {end,old,after}
}
async function markThought(item,expectedNote,erase=false){
 const {id,pos,block,thought}=item,key=prefix+id
 const raw=NoteDB.getItem(key),note=parseStoredNote(raw,id)
 if(!note||note.deletedAt||note.time!==item.revision)return false
 const before=rows(note.body)
 if(!before.some(m=>m.index===pos&&m[0]===block))return false
 if(expectedNote&&(selected!==id||raw!==JSON.stringify(expectedNote)))return false
 const {end,after,old}=adjacentThought(note.body,pos,block)
 if(decodeThought(old?.[1]||'')!==(thought||''))return false
 if(erase&&!old)return false
 const input=erase?await panelDialog('只删除这条想法？原文摘录和其他内容会保留。\n'+thought):await panelDialog(old?'修改这条摘录的想法':'为这条摘录添加想法',true,thought||'',true)
 if(!input)return null
 if(!erase&&input.length>4000)throw Error('想法最多 4000 字符')
 const text=erase?'':encodeThought(input)
 return navigator.locks.request('suiye:note:'+id,async()=>{
  if((expectedNote&&selected!==id)||NoteDB.getItem(key)!==raw)return false
  if(old?.[1]===text)return true
  const start=old?end+old[0].length-old[1].length:end
  const body=erase?note.body.slice(0,end)+after.slice(old[0].length):note.body.slice(0,start)+(old?'':'\n\n我的想法：')+text+after.slice(old?.[0].length||0)
  const clips=rows(body)
  if(clips.length!==before.length||clips.some((m,i)=>m[0].replace(/\r?\n$/,'')!==before[i][0].replace(/\r?\n$/,'')))return false
  const next=JSON.stringify({...note,body,time:Date.now(),sideRevision:crypto.randomUUID()})
  await NoteDB.write(key,next)
  if(erase&&selected===id)removed={id,raw,next,personal:true}
  invalidateSource(id);scheduleSnapshot();refresh()
  return true
 })
}
function markContext(item){
 const n=read(item.id)
 if(!n||n.deletedAt||n.time!==item.revision||!n.body.startsWith(item.block,item.pos))return null
 const source=rows(item.block)[0]?.[2]
 if(!source)return null
 const hint=anchorHint(captureUrl(source).url,item.text)
 let context=null
 for(const clip of n.clips||[]){
  const a=clip.anchor
  if(a?.hint!==hint)continue
  if(context||![a.before,a.after].every(v=>typeof v==='string'&&v.length<=32))return null
  context={before:a.before,after:a.after}
 }
 return context
}
function pageMatches(url,countOnly=false,limit=Infinity){
 const src=captureUrl(url)
 if(src.limited)return null
 let count=0
 const found=[],matches=new Map()
 // Shared links are common in long reading sessions. Cache only for this lookup.
 function matchesPage(link){
  if(!matches.has(link)){
   let ok=false
   try{
    const u=captureUrl(link)
    ok=!u.limited&&canLocate(u.url,url)
   }catch{ /* Malformed source in an old note. */ }
   matches.set(link,ok)
  }
  return matches.get(link)
 }
 for(const id of candidates(src.url)){
  const n=read(id)
  if(!n||n.deletedAt||!(n.time>0)||n.clips?.some(c=>c.limitedSource&&sameLocation(c.limitedSource,url)))continue
  for(const m of rows(n.body)){
   if(!matchesPage(m[2]))continue
   const text=m[0].slice(m[0].indexOf('\n')).replace(/^> /gm,'').trim()
   if(!text)continue
   if(countOnly)count++
   else{
    const thought=adjacentThought(n.body,m.index,m[0]).old?.[1]
    found.push({title:n.title||'无标题',text,thought:thought&&decodeThought(thought),id,revision:n.time,pos:m.index,block:m[0]})
    if(found.length>=limit)return found
   }
  }
 }
 return countOnly?count:found
}

function connect(listener,parser){
 parseClips=parser
 emit=listener
 const unwatch=watchCaptures(()=>{
  if(windowId!=null)drain().catch(()=>say('摘录未处理，请重新打开侧栏重试'))
 },160)
 const storage=e=>{
  if(e.key===null)resetSources()
  else if(e.key.startsWith(prefix))invalidateSource(e.key.slice(prefix.length))
  else return
  if(!refreshTimer)refreshTimer=setTimeout(()=>{refreshTimer=null;refresh()},30)
 }
 let refreshTimer
 chrome.runtime.onMessage.addListener(message)
 window.addEventListener('storage',storage)
 chrome.windows.getCurrent().then(async win=>{
  windowId=win.id;key='collect:'+windowId
  await sync();emit({ready:true});await drain();scheduleSnapshot()
 }).catch(()=>say('无法读取收集状态'))
 return ()=>{
  unwatch();clearTimeout(refreshTimer)
  chrome.runtime.onMessage.removeListener(message)
  window.removeEventListener('storage',storage)
  resetSources()
  clearTimeout(snapshotTimer);snapshotTimer=null
  emit=()=>{}
 }
}
let probeId=0
async function pageAction(action){
 if(windowId==null)return say('侧栏正在启动，请稍后再试')
 const seq=++probeId
 let reason='missing',hint='请在网页点击扩展图标授权，或选中文字后右键摘录'
 const access=(access,floating=false,docMode=false)=>{if(seq===probeId)emit({access,floating,docMode})}
 try{
  const [t]=await chrome.tabs.query({windowId,active:true})
  if(t?.url&&!/^https?:/.test(t.url)){reason='unsupported';hint='请切换到普通网页，浏览器内部页面无法摘录'}
  if(!/^https?:/.test(t?.url||''))throw Error()
  reason='script';hint='本页可能受限或已跳转，请在目标网页点击扩展图标重新授权，再重新选中文字。也可尝试右键摘录'
  const [{result:r,documentId}]=await chrome.scripting.executeScript({target:{tabId:t.id},func:(action,url)=>{
   if(location.href!==url)throw Error('page changed')
   const sensitive=!!Array.from(document.querySelectorAll('input[type=password],[autocomplete*="cc-" i],[autocomplete~="one-time-code" i],[autocomplete~="current-password" i],[autocomplete~="new-password" i]')).some(field=>field.getClientRects().length>0)||/\/(login|signin|sign-in|checkout|payment|banking|password|reset-password|oauth|mfa)(\/|$)/i.test(location.pathname)
   const sel=getSelection()
   if(globalThis.suiyeDoc!==url)delete globalThis.suiyeDoc
   if(sensitive){delete globalThis.suiyeDoc;globalThis.stopSuiye?.();return {sensitive}}
   if(action==='document')globalThis.suiyeDoc=globalThis.suiyeDoc===url?null:url
   const docMode=globalThis.suiyeDoc===url
   const nodes=[sel?.anchorNode,sel?.focusNode].map(n=>n?.nodeType===1?n:n?.parentElement)
   const blocked=[document.activeElement,...nodes].some(n=>n?.closest('input,textarea,form'))
   const editable=nodes.some(n=>n?.isContentEditable)
   return {docMode,editable,on:!!globalThis.stopSuiye,text:action==='clip'&&!blocked&&(!editable||docMode)?sel?.toString().trim():''}
  },args:[action,t.url]})
  if(r.sensitive){
   access('敏感页面已暂停划词')
   if(action!=='probe')say('敏感页面已暂停划词，请仅在普通文章页使用')
   return
  }
  access('',r.on,r.docMode)
  if(action==='document'){
   if(r.docMode&&!r.on){
    await chrome.scripting.executeScript({target:{tabId:t.id,documentIds:[documentId]},files:['float.js']})
    access('',true,true)
   }
   say(r.docMode?'已允许本页可编辑正文划词，刷新后关闭':'已关闭可编辑正文划词')
  }else if(action==='toggle'){
   if(r.on)await chrome.scripting.executeScript({target:{tabId:t.id},func:()=>globalThis.stopSuiye?.()})
   else await chrome.scripting.executeScript({target:{tabId:t.id},files:['float.js']})
   access('',!r.on,!r.on&&r.docMode);say(r.on?'本页划词已关闭':'本页划词已开启，选中文字即可摘录')
  }else if(action==='clip'){
   if(!r.text)return say(r.editable&&!r.docMode?'请在「采集与高亮」开启本页可编辑正文划词':'请先在网页正文中选择文字')
   reason='missing';hint='摘录通信中断，请检查待处理记录'
   const ok=await chrome.runtime.sendMessage({type:'capturePage',tabId:t.id,page:t.url,windowId,text:r.text})
   if(!ok)say(ok===false?'已排队，请核对待处理摘录':'摘录失败，请重新选择')
  }
 }catch{
  access(hint)
  if(action!=='probe'){
   diag('capture.fail',{reason})
   say('无法访问本页。'+hint)
  }
 }
}
// Only a verified append may be rebased. Keep the base untouched until setItem succeeds.
function editDraft(){
 const id=selected,k=prefix+id
 let base=NoteDB.getItem(k),note=parseStoredNote(base,id)
 if(!note||note.deletedAt)throw Error('笔记已删除或无法读取')
 const conflict='其他页面已修改正文，请保留草稿并核对版本'
 const meta=({body,clips,time,panelAppend,...other})=>JSON.stringify(other)
 return {id,get body(){return note.body},
 get headings(){return [...proseOnly(note.body).matchAll(/^(#{1,6}) (.+)$/gm)].map(m=>({pos:m.index,title:m[2]}))},
 save:(text,personal=false)=>navigator.locks.request('suiye:note:'+id,async()=>{
  const raw=NoteDB.getItem(k)
  const latest=raw===base?note:parseStoredNote(raw,id)
  if(!latest||latest.deletedAt)throw Error('笔记已删除或无法读取，请另存草稿')
  if(selected!==id)throw Error('收集目标已变更，请先核对原笔记')
  let suffix=''
  if(raw!==base){
   if(personal||!latest.panelAppend||latest.panelAppend===note.panelAppend||
      !latest.body.startsWith(note.body)||latest.body.length<=note.body.length||
      meta(latest)!==meta(note)||JSON.stringify((latest.clips||[]).slice(0,note.clips?.length||0))!==JSON.stringify(note.clips||[]))throw Error(conflict)
   suffix=(!note.body&&text?'\n\n':'')+latest.body.slice(note.body.length)
   if(rows(text+suffix).length!==rows(text).length+rows(latest.body).length-rows(note.body).length)throw Error('请先闭合代码块，确保新增摘录可识别')
  }
  const body=text+suffix
  if(body===latest.body){base=raw;note=latest;return suffix}
  const next={...latest,body,time:Date.now(),sideRevision:crypto.randomUUID()}
  if(rows(body).length!==rows(latest.body).length)delete next.organizedCount
  delete next.panelAppend
  const value=JSON.stringify(next)
  await NoteDB.write(k,value)
  if(personal)removed={id,raw,next:value,personal:true}
  note=next;base=value
  invalidateSource(id);scheduleSnapshot();refresh(id)
  return suffix
 })}
}
// Only the explicitly connected tab can supply a temporary chat selection.
function streamSelection(channel,page){
 const port=chrome.runtime.connect({name:channel})
 let timer
 function stop(){
  clearTimeout(timer)
  document.removeEventListener('selectionchange',schedule)
  window.removeEventListener('pagehide',stop)
  port.disconnect()
 }
 function publish(check=false){
  const s=getSelection()
  const privateNode=n=>n?.parentElement?.closest('input,textarea,[contenteditable],[role=textbox]')
  if(location.href!==page||Array.from(document.querySelectorAll('input[type=password],[autocomplete*="cc-" i],[autocomplete~="one-time-code" i],[autocomplete~="current-password" i],[autocomplete~="new-password" i]')).some(field=>field.getClientRects().length>0)||/\/(login|signin|sign-in|checkout|payment|banking|password|reset-password|oauth|mfa)(\/|$)/i.test(location.pathname)){
   port.postMessage({blocked:true});stop();return
  }
  const r=s?.rangeCount?s.getRangeAt(0):null
  const blocked='input,textarea,[contenteditable],[role=textbox]'
  const root=r?.commonAncestorContainer
  const unsafe=!r||s.isCollapsed||privateNode(s.anchorNode)||privateNode(s.focusNode)||document.activeElement?.closest(blocked)||
   root.closest?.(blocked)||Array.from(root.querySelectorAll?.(blocked)||[]).some(el=>r.intersectsNode(el))
  const text=unsafe?'':s.toString().trim()
  port.postMessage({check,text:text.length>24000?'':text,long:text.length>24000})
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(()=>publish(),180)}
 port.onDisconnect.addListener(stop)
 port.onMessage.addListener(()=>publish(true))
 document.addEventListener('selectionchange',schedule)
 window.addEventListener('pagehide',stop)
 publish()
}
function watchPage(update,ended){
 const channel='read-'+crypto.randomUUID()
 let tab,port,closed=false,timer,waiting,source
 function finish(reason){
  if(closed)return
  closed=true;clearTimeout(timer);waiting?.(false)
  chrome.runtime.onConnect.removeListener(connect)
  chrome.tabs.onActivated.removeListener(activated)
  chrome.tabs.onUpdated.removeListener(changed)
  port?.disconnect()
  ended(reason)
 }
 function activated(e){if(e.windowId===windowId&&e.tabId!==tab?.id)finish('已切换标签，网页联动已停止')}
 function changed(id,info){if(id===tab?.id&&(info.status==='loading'||info.url&&info.url!==tab.url))finish('网页已变化，请重新开启联动')}
 function connect(p){
  if(p.name!==channel||p.sender?.tab?.id!==tab?.id||p.sender?.frameId!==0||port)return
  port=p;clearTimeout(timer)
  p.onDisconnect.addListener(()=>finish('网页联动已断开'))
  p.onMessage.addListener(data=>{
   if(closed)return
   if(data.blocked)return finish('页面敏感或地址已变化，已停止联动')
   if(data.check){waiting?.(data.text);return}
   update(data.text,source,data.long)
  })
 }
 async function start(){
  if(!Number.isInteger(windowId))throw Error()
  chrome.tabs.onActivated.addListener(activated)
  chrome.tabs.onUpdated.addListener(changed)
  ;[tab]=await chrome.tabs.query({windowId,active:true})
  if(closed)return
  if(!/^https?:/.test(tab?.url||''))throw Error()
  source=captureUrl(tab.url).url
  chrome.runtime.onConnect.addListener(connect)
  timer=setTimeout(()=>finish('网页连接超时，请重试'),4000)
  await chrome.scripting.executeScript({target:{tabId:tab.id},func:streamSelection,args:[channel,tab.url]})
 }
 start().catch(()=>finish('无法访问本页，请在普通网页点击扩展图标授权后重试'))
 return {stop:()=>finish(''),check:text=>new Promise(resolve=>{
  if(!port||closed||waiting)return resolve(false)
  waiting=value=>{clearTimeout(timer);waiting=null;resolve(value===text)}
  timer=setTimeout(()=>finish('网页核对超时，请重新连接'),2000)
  try{port.postMessage('check')}catch{finish('连接失效')}
 })}
}
const panelService={
 watchPage,
 async jump({id,pos,end,signature}){
  if(!Number.isInteger(windowId))return false
  const url=chrome.runtime.getURL('index.html')
  return navigator.locks.request('workspace:'+windowId,async()=>{
   const [tab]=await chrome.tabs.query({windowId,url:url+'*'})
   if(!tab){
    await chrome.tabs.create({windowId,url:url+'#ref='+encodeURIComponent(JSON.stringify([id,pos,end||0,signature]))})
    return true
   }
   const ok=await chrome.runtime.sendMessage({type:'jumpRef',workspaceId:tab.id,ref:{id,pos,end,signature}})
   if(ok)await chrome.tabs.update(tab.id,{active:true})
   return !!ok
  })
 },
 notes:()=>ordered||[],
 async config(){
  const [tab]=await chrome.tabs.query({windowId,url:chrome.runtime.getURL('index.html')+'*'})
  if(!tab||!Number.isInteger(windowId))return null
  return chrome.runtime.sendMessage({type:'chatConfig',windowId,tab:tab.id}).catch(()=>null)
 },
 material(kind){
  const n=read(selected)
  if(!n||n.deletedAt)return ''
  return kind==='quotes'?rows(n.body).map(m=>m[0]).join('\n---\n'):n.body
 },markThought:(item,erase=false)=>markThought(item,null,erase),editDraft,choose,pageAction,undoClip,closePanel:()=>chrome.sidePanel.close({windowId}),get windowId(){return windowId},pageMatches,pageAnchor,connect,refresh,createNote,toggle,workspace,download,evidence,markContext,
 async add(id,text){
  if(await append(id,{body:text})!=='saved')throw Error('未保存')
  refresh();say('想法已保存')
 }}

document.addEventListener('click',async e=>{
 if(!e.target.closest?.('#promptQueue')||windowId==null)return
 try{
  const url=chrome.runtime.getURL('index.html')
  await navigator.locks.request('workspace:'+windowId,async()=>{
   const [existing]=await chrome.tabs.query({windowId,url:url+'*'})
   const tab=existing||await chrome.tabs.create({windowId,url})
   if(existing)await chrome.tabs.update(tab.id,{active:true})
   for(const delay of [0,150,400,900,1500]){
    if(delay)await new Promise(r=>setTimeout(r,delay))
    const ok=await chrome.runtime.sendMessage({type:'showPrompts',workspaceId:tab.id}).catch(()=>undefined)
    if(ok)return
    if(ok===false)break
   }
   say('请在工作台关闭弹窗后打开提示词中心')
  })
 }catch{say('请在工作台打开提示词中心')}
})
