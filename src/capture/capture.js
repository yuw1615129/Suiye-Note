// Only explicitly marked continuation lines belong to a saved thought.
function encodeThought(value){
 return value.replace(/\r\n?|\n/g,'\n想法续行：')
}
function decodeThought(value){
 return value.replace(/\r?\n想法续行：/g,'\n')
}
function clipMarkdown(name,url,text){
 return '> 原文摘录自 ['+name.replace(/[\[\]\r\n]/g,' ')+']('+url+')\n> '+text.trim().replace(/^原文摘录自 \[(?=[^\r\n]*\]\(https?:\/\/[^\s]+\)\r?$)/gm,'原文摘录自 \\[').replace(/\r?\n/g,'\n> ')
}
function writeCapture(id,item,rows,notify){
 return navigator.locks.request('suiye:note:'+id,async()=>{
  const prefix='suiye-lab:'
  let note=parseStoredNote(NoteDB.getItem(prefix+id),id)
  if(!note&&item.auto&&item.source&&NoteDB.getItem(prefix+id)===null)
   note={id,title:item.source.name.trim().slice(0,90)||'网页摘录',body:'',createdAt:item.time,time:item.time}
  if(!note||note.deletedAt||note.id!==id)throw Error('目标已删除或不存在')
  if(item.source){
   if(typeof item.id!=='string'||!item.id.trim())throw Error('摘录编号无效')
   if(note.clips?.some(c=>c.id===item.id))return 'duplicate'
  }
  let part=item.body
  if(item.source){
   const src=item.source
   part=clipMarkdown(src.name,src.url,part)
   note.clips=[...(note.clips||[]),{id:item.id,time:item.time,...clipMetadata(item),...(src.limited?{limitedSource:sourceIdentity(src.url)}:{})}]
  }
  const start=note.body.length
  const before=note.body+(note.body?(item.source?'\n\n---\n\n':'\n\n'):'')
  note.body=before+part+(item.thought?'\n\n我的想法：'+encodeThought(item.thought):'')
  if(item.source&&!rows(note.body).some(m=>m.index===before.length))throw Error('请先闭合正文代码块')
  note.time=Date.now();note.panelAppend=crypto.randomUUID()
  const raw=JSON.stringify(note)
  await NoteDB.write(prefix+id,raw)
  if(item.source)lastReceipt={raw,id:item.id,target:id,start,title:note.title.slice(0,36),revision:note.panelAppend,until:Date.now()+8000}
  if(item.source){clearTimeout(receiptTimer);receiptTimer=setTimeout(()=>{if(lastReceipt?.id===item.id)lastReceipt=null},8100)}
  notify(id)
  return 'saved'
 })
}

// Register before taking the initial snapshot. Ignore diagnostics and daily snapshots.
// Only merge automatic scans waiting for the lock. Another event after acquisition
// must schedule a fresh snapshot. Manual authorization never joins this queue.
function captureScanner(scan){
 let pending
 return ()=>{
  if(pending)return pending
  const job=navigator.locks.request('suiye-capture',()=>{
   pending=undefined
   return scan()
  })
  pending=job
  job.catch(()=>{if(pending===job)pending=undefined})
  return job
 }
}
function watchCaptures(run,delay){
 let timer
 const changed=(changes,area)=>{
  if(area!=='local'||timer||!Object.values(changes).some(c=>c.newValue?.pinned||c.oldValue?.pinned))return
  timer=setTimeout(()=>{timer=null;run()},delay)
 }
 chrome.storage.onChanged.addListener(changed)
 return ()=>{clearTimeout(timer);chrome.storage.onChanged.removeListener(changed)}
}

let lastReceipt,receiptTimer
function handleReceipt(msg,sender,reply,notify){
 const r=lastReceipt
 if(sender.tab||sender.id!==chrome.runtime.id||!r||r.id!==msg.id||Date.now()>r.until)return false
 if(msg.type==='clipReceipt'){reply({title:r.title});return true}
 if(msg.type!=='undoReceipt')return false
 navigator.locks.request('suiye:note:'+r.target,async()=>{
  const k='suiye-lab:'+r.target,n=parseStoredNote(NoteDB.getItem(k),r.target)
  if(NoteDB.getItem(k)!==r.raw||lastReceipt!==r||!n||n.deletedAt||n.panelAppend!==r.revision||n.clips?.at(-1)?.id!==r.id)return false
  n.body=n.body.slice(0,r.start);n.time=Date.now();delete n.panelAppend
  await NoteDB.write(k,JSON.stringify(n));lastReceipt=null;notify(r.target)
  return true
 }).then(reply,()=>reply(false))
 return true
}

function clipMetadata(item){
 const result=clipAnchor(item)
 return result.anchor?result:{hint:anchorHint(item.source.url,item.body)}
}

function suspectAnnotation(text){
 return /^(?:>[ \t]*)?(?:我的想法|想法续行|我的批注|私人批注|个人批注|私人分析|个人分析|私人笔记)[ \t]*[：:]/m.test(text)
}

// No disk reads or model calls here. Ranking never attaches a memory.
function recommendedMemories(items,query){
 const tokens=[...new Set((query||'').slice(0,700).toLowerCase().match(/[a-z0-9]{2,}|[\u3400-\u9fff]{2}/g)||[])].slice(0,48)
 return items.map(m=>{
  const text=m.text.toLowerCase()
  const hits=tokens.filter(t=>text.includes(t)).length
  return {m,score:hits*2+(m.project?1:0),why:hits?'关键词匹配':m.project?'同项目':''}
 }).sort((a,b)=>b.score-a.score)
}
