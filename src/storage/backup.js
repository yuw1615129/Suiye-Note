// Portable copies use explicit field lists. No credentials, diagnostics or session drafts.
function transferCheck(ok){
 if(!ok)throw Error('备份字段无效')
}
function transferNote(n){
 transferCheck(typeof n?.title==='string'&&typeof n.body==='string')
 const row={...(Number.isFinite(n.createdAt)?{createdAt:n.createdAt}:{}),title:n.title,body:n.body,time:Number.isFinite(n.time)?n.time:Date.now()}
 if(n.tags!=null){
  transferCheck(Array.isArray(n.tags)&&n.tags.length<=20&&n.tags.every(t=>typeof t==='string'&&t.trim()&&t.length<=40))
  row.tags=[...new Set(n.tags)]
 }
 if(n.folder!=null){
  transferCheck(typeof n.folder==='string'&&n.folder.length<=48&&!/[\\/]/.test(n.folder)&&typeof n.folderProject==='string'&&n.folderProject.length<=100)
  row.folder=n.folder;row.folderProject=n.folderProject
 }
 if(n.sourceLinks!=null){
  transferCheck(Array.isArray(n.sourceLinks))
  row.sourceLinks=n.sourceLinks.map(l=>{
   transferCheck(validSource(l?.url)&&typeof l.name==='string')
   return {url:l.url,name:l.name}
  })
 }
 if(n.clips!=null){
  transferCheck(Array.isArray(n.clips))
  row.clips=n.clips.map(c=>{
   transferCheck(Number.isFinite(c?.time))
   const clip={time:c.time}
   if(typeof c.id==='string')clip.id=c.id
   if(c.limitedSource!=null){
    transferCheck(validSource(c.limitedSource))
    clip.limitedSource=c.limitedSource
   }
   if(typeof c.hint==='string'&&/^[a-f0-9]{1,8}:\d{1,9}$/.test(c.hint))clip.hint=c.hint
   if(c.anchor!=null){
    const {hint,before,after}=c.anchor
    transferCheck(typeof hint==='string'&&hint.length<=48&&[before,after].every(v=>typeof v==='string'&&v.length<=32))
    clip.anchor={hint,before,after}
   }
   return clip
  })
 }
 return row
}
function transferProject(name=''){
 transferCheck(typeof name==='string'&&name.length<=100)
 return name.trim()
}
function transferMemory(m){
 transferCheck(typeof m?.text==='string'&&m.text.trim()&&m.text.length<=500&&typeof m.project==='string')
 return {text:m.text.trim(),project:transferProject(m.project)}
}
function transferPrompt(p){
 transferCheck(typeof p?.name==='string'&&p.name.trim()&&p.name.length<=36&&
  typeof p.prompt==='string'&&p.prompt.trim()&&p.prompt.length<=12000)
 return PromptStore.transfer(p)
}
function backupPrompts(){
 const prompts=[]
 for(const p of savedRecipes()){
  try{prompts.push(transferPrompt(p))}catch{} // Count invalid entries below.
 }
 return {prompts,skipped:Object.keys(localStorage).filter(k=>k.startsWith(storedPrefix)).length-prompts.length}
}
function projectFor(id){
 return transferProject(localStorage.getItem(memoryStore.projectPrefix+id)??'')
}
function validFolder(row){
 return Array.isArray(row)&&row.length===2&&row.every(x=>typeof x==='string'&&x.trim()===x&&x.length>0)&&
  row[0].length<=100&&row[1].length<=48&&!/[\\/]/.test(row[1])
}
function pinnedFolders(){
 const result=[],prefix='suiye.folder.v1.'
 for(const key of Object.keys(localStorage)){
  if(!key.startsWith(prefix))continue
  const pair=JSON.parse(key.slice(prefix.length))
  transferCheck(validFolder(pair))
  result.push(pair)
 }
 return result
}
function makeBackup(full,stamp=Date.now(),draftId=crypto.randomUUID(),damaged=[],savedOnly=false){
 const source=snapshot(damaged).filter(n=>!savedOnly||n.time>0)
 const draft=dirty&&!savedOnly
 if(draft)source.push({...current,title:current.title+' · 未保存副本'})
 const notes=[]
 for(const [i,n] of source.entries()){
  try{
   const row=transferNote(n)
   if(!full){delete row.folder;delete row.folderProject;delete row.tags}
   row.id=draft&&i===source.length-1?draftId:n.id
   if(n.importIds?.length&&row.id===n.id)row.importIds=lineage(n,true).filter(x=>x!==n.id)
   if(full){
    if(n.organizedCount>0&&n.organizedCount===quotes(n.body).length)row.organizedCount=n.organizedCount
    const project=projectFor(n.id)
    if(row.folderProject!==project){delete row.folder;delete row.folderProject}
    if(project)row.project=project
   }
   notes.push(row)
  }catch(error){
   if((draft&&i===source.length-1)||error instanceof DOMException)throw error
   const key=prefix+n.id,raw=NoteDB.getItem(key)
   if(raw===null)throw error
   damaged.push({key,raw})
  }
 }
 if(!full)return {data:{format:'suiye-lab-1',notes},skipped:0}
 const memories=memoryStore.portable().map(transferMemory)
 const {prompts,skipped}=backupPrompts()
 const folders=pinnedFolders()
 const summary={notes:notes.length,projectBindings:notes.filter(n=>n.project).length,memories:memories.length,prompts:prompts.length}
 const tombstones=deletionRecords()
 return {data:{...(tombstones.length?{tombstones}:{}),...(folders.length?{folders}:{}),format:'suiye-lab-2',app:'SuiyeNote',appVersion:WorkspaceUI.version,time:stamp,notes,memories,prompts,summary},skipped}
}
{
 const panel=el('backupDialog'),info=el('backupSummary'),submit=el('confirmBackup')
 const rescue=el('rescueRaw')
 const split=el('splitBackup'),links=el('volumeLinks')
 let generation=0
 function release(){
  generation++
  for(const a of links.querySelectorAll('a'))URL.revokeObjectURL(a.href)
  links.replaceChildren()
 }
 let prepared,damaged=[],stamp,draftId
 function previewBackup(){
  release();damaged=[];rescue.hidden=true
  submit.textContent='导出备份'
  prepared=null;submit.disabled=true
  const full=el('backupFull').checked
  try{
   const {data,skipped}=makeBackup(full,stamp,draftId,damaged)
   const raw=JSON.stringify(data),size=new Blob([raw]).size
   if(size>64*1048576){info.textContent='超出分卷上限 64 MiB';return}
   if(split.checked)submit.textContent='生成 '+Math.ceil(size/1048576)+' 卷'
   if(!split.checked&&size>16*1024*1024){info.textContent='备份超过 16 MiB，无法整包恢复。请分开导出或整理后重试。';return}
   const partial=damaged.length>0
   if(partial)submit.textContent='仅导出正常数据'
   const summary=(partial?'备份不完整 · 跳过 '+damaged.length+' 条异常笔记，原始记录仍在本机。':'')+data.notes.length+' 篇笔记'+(full?' · '+(data.folders?.length||0)+' 个独立文件夹 · '+data.summary.projectBindings+' 个项目绑定 · '+data.memories.length+' 条记忆（含暂停项） · '+data.prompts.length+' 个提示词':'')+
    (skipped?' · 跳过 '+skipped+' 个损坏的提示词':'')+(dirty?' · 含未保存副本':'')
   info.textContent=summary+(data.tombstones?' · '+data.tombstones.length+' 条删除保护':'')+' · '+Math.ceil(size/1024)+' KiB'
   prepared={raw,summary,full,partial,skipped}
   submit.disabled=false
  }catch{info.textContent=full?'读取失败，请检查本机数据，或尝试仅备份笔记。':'读取失败，请单独导出当前笔记。'}
  finally{rescue.hidden=!damaged.length}
 }
 rescue.onclick=()=>{
  if(!panel.open||!damaged.length)return
  if(!confirm('异常原始记录为明文，可能包含敏感内容。仅供本地排查，不能直接导入。确认单独下载？'))return
  download('随页异常记录-'+Date.now()+'.json',JSON.stringify({format:'suiye-recovery-1',records:damaged}),'application/json')
  info.textContent='已请求下载异常记录，正常数据请另行导出。'+(prepared?.summary||'')
 }
 el('backup').onclick=async()=>{
  if(dirty)await save()
  stamp=Date.now();draftId=crypto.randomUUID()
  el('backupFull').checked=true;split.checked=false
  previewBackup();panel.showModal()
 }
 panel.onchange=previewBackup
 panel.onclose=()=>{if(!panel.open){release();prepared=null;damaged=[]}}
 el('closeBackup').onclick=el('cancelBackup').onclick=()=>panel.close()
 submit.onclick=async()=>{
  if(!panel.open||!prepared)return
  // Re-read durable data with the same preview timestamp and temporary draft ID.
  const previous=prepared
  try{await NoteDB.verify()}catch{return info.textContent='其他窗口已修改或主库读取失败，请刷新后重试'}
  if(!panel.open||prepared!==previous)return
  previewBackup()
  if(!prepared)return
  const {raw,summary,full,partial,skipped}=prepared
  if(raw!==previous.raw||summary!==previous.summary){
   info.textContent='数据已变化，已更新备份范围，请重新确认。'+summary
   return
  }
  if(split.checked){
   const ticket=generation
   submit.disabled=true
   try{
    const blob=new Blob([raw]),total=Math.ceil(blob.size/volumeSize)
    const hash=await volumeDigest(blob)
    if(ticket!==generation||!panel.open)return
    for(let i=0;i<total;i++){
     const head='SUIYE1 '+hash+' '+i+' '+total+'\n'
     const a=document.createElement('a')
     a.href=URL.createObjectURL(new Blob([head,blob.slice(i*volumeSize,(i+1)*volumeSize)]))
     a.download='随页-'+hash.slice(0,12)+'-'+(i+1)+'-of-'+total+'.suiye'
     a.textContent='下载第 '+(i+1)+' / '+total+' 卷'
     a.style.display='block';links.append(a)
    }
    info.textContent='请逐卷下载并保留全套。'+summary
   }catch{if(ticket===generation){release();submit.disabled=false;info.textContent='分卷生成失败，请重试'}}
   return
  }
  download((partial?'随页部分备份-':'随页工作台-')+(full?'v2-':'')+Date.now()+'.json',raw,'application/json')
  if(!partial&&!skipped){
   try{localStorage.setItem('suiye.export.requested',stamp);window.dispatchEvent(new Event('export-requested'))}catch{}
  }
  panel.close();statusText('已请求导出 '+summary)
 }
}

// IDs in a file are comparison hints only, never write destinations.
const deletionKey='suiye.deleted.v1.'
const validIdentity=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)
function lineage(n,local=false){
 const ids=n.importIds??[]
 transferCheck(Array.isArray(ids)&&ids.length<=64&&ids.every(validIdentity))
 const result=[...new Set([...ids,...(validIdentity(n.id)?[n.id]:[])])]
 transferCheck(local||result.length<=64)
 return result
}
function deletionRecords(){
 const records=[]
 for(const k of Object.keys(localStorage)){
  if(!k.startsWith(deletionKey))continue
  const id=k.slice(deletionKey.length),time=Number(localStorage.getItem(k))
  transferCheck(validIdentity(id)&&Number.isSafeInteger(time)&&time>0)
  records.push({id,time})
 }
 return records
}
function protectDeleted(id,time){
 transferCheck(validIdentity(id))
 const k=deletionKey+id
 if(!(Number(localStorage.getItem(k))>=time))localStorage.setItem(k,String(time))
}
function planCopies(rows,full,additional=[]){
 const held=new Set(additional.map(x=>x.id))
 const key=(n,project)=>JSON.stringify([n.title,n.body,n.clips||[],n.sourceLinks||[],project,...(full?[n.folder,n.folderProject,n.tags]:[])])
 const counts=new Map(),trash=new Set(),ids=new Map()
 for(const n of snapshot(undefined,true)){
  const k=key(full?transferNote(n):n,full?projectFor(n.id):'')
  ids.set(n.id,{deleted:!!n.deletedAt,key:k})
  if(n.deletedAt)trash.add(k)
  else counts.set(k,(counts.get(k)||0)+1)
 }
 // Reserve matches for surviving originals before content-only matches.
 // Otherwise a trashed twin earlier in the file could consume the survivor.
 const matched=new Set()
 for(const item of rows){
  const match=ids.get(item.sourceId)
  if(match&&!match.deleted&&!match.used&&match.key===key(item.note,item.project)){
   match.used=true;matched.add(item.index)
   counts.set(match.key,counts.get(match.key)-1)
  }
 }
 const missing=[]
 for(const item of rows){
  if(matched.has(item.index))continue
  const k=key(item.note,item.project),count=counts.get(k)||0
  if(count){counts.set(k,count-1);continue}
  const match=ids.get(item.sourceId)
  const protectedId=[item.sourceId,...(item.note.importIds||[])].some(id=>validIdentity(id)&&(held.has(id)||localStorage.getItem(deletionKey+id)!==null))
  const reason=protectedId?'曾永久删除':match?.deleted||trash.has(k)?'回收站':match&&match.key!==k?'版本冲突':''
  missing.push({...item,reason})
 }
 return missing
}
function portableRows(batch){
 return batch.map((source,index)=>{
  const n=transferNote(source),project=transferProject(source.project)
  if(n.folder)transferCheck(!!project&&n.folderProject===project)
  if(source.organizedCount!=null){
   transferCheck(Number.isSafeInteger(source.organizedCount)&&source.organizedCount>0)
   if(source.organizedCount===quotes(n.body).length)n.organizedCount=source.organizedCount
   else{
    // Pre-0.9.10 backups counted adjacent citations as one. Accept only a
    // verified legacy count, leaving the new split clips pending review.
    const legacy=/^> 原文摘录自 \[([^\n]*)\]\((https?:\/\/[^\s]+)\)\n(?:\n)?(?:> [^\n]*(?:\n|$))+/gm
    transferCheck(source.organizedCount===[...proseOnly(n.body).matchAll(legacy)].length)
   }
  }
  return {index,sourceId:source.id,note:{...n,importIds:lineage(source),id:crypto.randomUUID(),time:n.time>0?n.time:Date.now()},project}
 })
}
function portableNotes(batch){
 return planCopies(portableRows(batch),true)
}
async function reviewCopies(items){
 const held=items.filter(x=>x.reason)
 const approved=new Map(items.filter(x=>!x.reason).map(x=>[x.index,'']))
 if(!held.length)return approved
 const dialog=document.createElement('dialog')
 dialog.id='importReview';dialog.setAttribute('aria-label','核对导入笔记')
 const heading=document.createElement('h2'),help=document.createElement('p'),list=document.createElement('div')
 heading.textContent='有 '+held.length+' 篇笔记需要核对'
 help.textContent='曾永久删除、回收站或版本冲突项默认跳过。仅勾选需要从备份另存为新笔记的项目，不改动原记录。'
 list.style.cssText='max-height:42vh;overflow:auto;overflow-wrap:anywhere'
 dialog.append(heading,help,list)
 const selected=new Set()
 let shown=0
 const more=button(dialog,'显示更多',showNext)
 function showNext(){
  for(const item of held.slice(shown,shown+50)){
   const label=document.createElement('label'),box=document.createElement('input')
   box.type='checkbox';box.style.width='auto'
   box.onchange=()=>box.checked?selected.add(item):selected.delete(item)
   label.style.display='block'
   label.append(box,' '+item.reason+' · '+(item.note.title||'无标题笔记').slice(0,100)+' · '+new Date(item.note.time).toLocaleString())
   list.append(label);shown++
  }
  more.hidden=shown>=held.length
 }
 showNext()
 button(dialog,'取消导入',()=>dialog.close('cancel'))
 button(dialog,'继续',()=>dialog.close('apply')).id='applyReview'
 document.body.append(dialog)
 try{
  dialog.showModal()
  await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}))
  if(dialog.returnValue!=='apply')return null
  for(const item of selected)approved.set(item.index,item.reason)
  return approved
 }finally{dialog.remove()}
}
function recheckCopies(items,approved){
 return items.filter(item=>{
  if(!approved.has(item.index))return false
  if(item.reason!==approved.get(item.index))throw Error('导入范围已变化')
  return true
 })
}
function newEntries(batch,existing){
 const seen=new Set(existing.map(x=>JSON.stringify(x)))
 return batch.filter(x=>{
  const k=JSON.stringify(x)
  if(seen.has(k))return false
  seen.add(k);return true
 })
}
async function importPortable(data,name,notify,ready){
 const only=data.format==='suiye-memory-1'
 const entries=only?data.items:data.memories
 transferCheck(Array.isArray(entries)&&(!only||entries.length<=5000))
 const memories=entries.map(transferMemory)
 const folders=only?[]:data.folders??[]
 transferCheck(Array.isArray(folders)&&folders.every(validFolder))
 const missing=[...new Set(folders.map(([g,f])=>folderKey(g,f)))].filter(k=>localStorage.getItem(k)===null)
 const batch=only?[]:data.notes
 transferCheck(Array.isArray(batch)&&(only||Array.isArray(data.prompts)))
 const prompts=only?[]:data.prompts.map(transferPrompt)
 const markers=only?[]:data.tombstones??[]
 transferCheck(Array.isArray(markers)&&markers.length<=100000&&markers.every(m=>validIdentity(m?.id)&&Number.isSafeInteger(m.time)&&m.time>0&&m.time<=Date.now()+86400000))
 const extra=markers.length&&confirm('合并 '+markers.length+' 条删除保护记录？仅影响恢复提示，不删除本地笔记。取消则跳过保护记录。')?markers:[]
 const rows=portableRows(batch)
 const candidates=rows.length?planCopies(rows,true,extra):[]
 const approved=await reviewCopies(candidates)
 if(!approved)return notify('已取消导入')
 function prepare(items){
  const incoming=recheckCopies(items,approved)
  const additions=memories.length?newEntries(memories,memoryStore.portable().map(transferMemory)):[]
  const templates=[]
  if(prompts.length){
   // Usage counters may change after backup. Never replace a locally edited template.
   const identity=({lastUsed,uses,...record})=>JSON.stringify(record)
   const known=new Set(backupPrompts().prompts.map(identity))
   for(const p of prompts){
    const key=identity(p)
    if(!known.has(key)){templates.push(p);known.add(key)}
   }
  }
  return {incoming,additions,templates}
 }
 const preview=prepare(candidates)
 const previewMemory=new Set(preview.additions),previewPrompt=new Set(preview.templates)
 {
  const {incoming,additions,templates}=preview
  const line=(label,all,add)=>label+'新增 '+add.length+'，跳过 '+(all.length-add.length)
  const estimate=JSON.stringify([incoming,additions,templates,missing]).length*2
  const plan=['导入「'+name+'」？',...only?[]:[line('笔记',batch,incoming),line('独立文件夹',folders,missing)],
   line('记忆',memories,additions)+'，新增项全部暂停。',...only?[]:[line('提示词',prompts,templates)],
   '预计新增约 '+Math.ceil(estimate/1024)+' KiB（不含索引开销）。同名项目共享记忆范围。保留本地内容，不覆盖已有笔记。']
  if((missing.length||extra.length||incoming.length||additions.length||templates.length)&&!confirm(plan.join('\n')))return notify('已取消导入')
 }
 const apply=async()=>{
  if(!ready())return notify('状态已变化，请重新导入。')
  let checked
  try{checked=prepare(rows.length?planCopies(rows,true,extra):[])}
  catch{return notify('导入范围已变化或数据异常，请重新核对后导入。')}
  const {incoming,additions,templates}=checked
  if(additions.some(m=>!previewMemory.has(m))||templates.some(p=>!previewPrompt.has(p)))return notify('状态已变化，请重新导入。')
  let n=0,m=0,p=0,f=0
  const totals=()=>'笔记 '+n+' · 记忆 '+m+' · 提示词 '+p+(f?' · 文件夹 '+f:'')
  try{
   for(const x of extra)protectDeleted(x.id,x.time)
   for(const {note,project} of incoming){
    // Write the new ID's binding first. A failed note write must not leave a visible unbound note.
    const k=memoryStore.projectPrefix+note.id
    if(project)localStorage.setItem(k,project)
    try{await persist(note)}catch(e){
     if(project&&!NoteDB.getItem(prefix+note.id))localStorage.removeItem(k)
     throw e
    }
    notes.unshift(note);n++
   }
   for(const entry of additions){memoryStore.addPaused(entry);m++}
   for(const entry of templates){
    localStorage.setItem(storedPrefix+crypto.randomUUID(),JSON.stringify(entry));p++
   }
   for(const key of missing){
    if(localStorage.getItem(key)!==null)continue
    localStorage.setItem(key,'1');f++
   }
   if(f)drawCatalog()
   if(n){
    el('filter').selectedIndex=0;el('search').value=''
    notes.sort((a,b)=>b.time-a.time);openNote(incoming[0].note)
   }
   if(memories.length)diag('memory.import',{count:m})
   window.dispatchEvent(new Event('portable-change'))
   notify(only?'新增 '+m+' 条，均已暂停。':'已导入 '+totals()+' · 跳过 '+(batch.length-n)+' 篇笔记'+(m?' · 新记忆已暂停，请在记忆中心启用':''))
  }catch{
   if(memories.length)diag('memory.fail',{count:m})
   list();notify('导入失败，已新增 '+totals()+'。请检查空间，重新导入可跳过已写入项。')
  }
 }
 // Recompute the plan from durable storage under the same lock as memory writes.
 if(navigator.locks)return navigator.locks.request('suiye:memory',()=>PromptStore.lock(apply))
 return apply()
}

const volumeSize=1048576
async function volumeDigest(blob){
 const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
 return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
}
async function joinVolumes(files){
 if(!files.length||files.length>64)throw Error()
 const parts=[]
 let hash
 for(const file of files){
  if(!/\.suiye$/i.test(file.name)||file.size>volumeSize+100)throw Error()
  const m=/^SUIYE1 ([a-f0-9]{64}) (\d{1,2}) (\d{1,2})\n/.exec(await file.slice(0,100).text())
  if(!m||+m[3]!==files.length||+m[2]>=files.length||parts[+m[2]]||hash&&hash!==m[1])throw Error()
  hash=m[1]
  const part=file.slice(m[0].length)
  if(!part.size||part.size>volumeSize||(+m[2]<files.length-1&&part.size!==volumeSize))throw Error()
  parts[+m[2]]=part
 }
 const file=new File(parts,'随页分卷备份.json')
 if(await volumeDigest(file)!==hash)throw Error()
 return file
}
