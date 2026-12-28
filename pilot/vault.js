{
 const panel=el('vault'),message=text=>el('vaultMsg').textContent=text
 const locked=(name,fn)=>navigator.locks?navigator.locks.request(name,fn):fn()
 function renderTrash(){
  const list=el('trashed')
  list.replaceChildren()
  for(const k of NoteDB.keys().filter(k=>k.startsWith(prefix))){
   const raw=NoteDB.getItem(k),n=parseStoredNote(raw,k.slice(prefix.length))
   if(!n?.deletedAt||prefix+n.id!==k)continue
   button(list,'恢复 · '+(n.title||'无标题笔记'),()=>locked('suiye:note:'+n.id,async()=>{
    if(NoteDB.getItem(k)!==raw||current.id===n.id)throw Error()
    delete n.deletedAt
    n.time=Date.now()
    const value=JSON.stringify(n)
    await NoteDB.write(k,value);versions.set(k,value)
    notes=notes.filter(x=>x.id!==n.id);notes.unshift(n)
    refresh();renderTrash();message('已恢复到笔记列表')
    schedule()
   }).catch(()=>message('笔记已变化或空间不足，请先备份再刷新。')))
  }
  if(!list.childElementCount)list.textContent='暂无已删除笔记'
 }
 function refresh(){
  el('search').value='';el('filter').selectedIndex=0;list()
 }
 el('trashNote').onclick=async()=>{
  const note=current
  if(!confirm('将「'+(note.title||'无标题笔记')+'」移入回收站？可以恢复。')||!await save())return
  try{
   await locked('suiye:note:'+note.id,async()=>{
    if(current!==note||dirty||!panel.open)return
    await persist({...note,deletedAt:Date.now()})
    notes=notes.filter(n=>n!==note)
    if(!notes.length)notes.push(make())
    refresh();openNote(notes[0]);panel.close();statusText('已移入回收站，可恢复')
   })
  }catch{message('移入失败，请检查存储空间或其他窗口的修改。')}
 }
 let timer
 const {database,request,backup}=dailyStorage(prefix,store)
 async function display(){
  const db=await database().catch(()=>null),box=el('copies')
  if(!db&&!store)throw Error('storage unavailable')
  const fallback=store?(await store.get('suiyeDaily')).suiyeDaily||{}:{}
  const keys=db?await request(db.transaction('daily').objectStore('daily').getAllKeys()):[]
  box.replaceChildren()
  const entries=[...keys.map(k=>[k,false]),...Object.keys(fallback).map(k=>[k,true])]
  for(const [k,alt] of entries.reverse())button(box,'下载快照 · '+k+(alt?' · 扩展':''),async()=>{
   try{
    const data=alt?fallback[k]:await request(db.transaction('daily').objectStore('daily').get(k))
    if(!data)throw Error()
    download('随页快照-'+k+'.json',JSON.stringify(data),'application/json')
   }catch{message('读取快照失败，请重新打开。')}
  })
  if(!entries.length)box.textContent='暂无快照'
 }
 function schedule(){
  if(timer)return
  timer=setTimeout(async()=>{
   timer=null
   try{
    const skipped=await locked('suiye:backup',backup)
    if(skipped)el('safety').textContent='部分快照 · 跳过 '+skipped+' 条异常记录'
    if(panel.open)await display()
   }catch(e){console.error(e);el('safety').textContent='快照失败 · 请导出备份'}
  },3000)
 }
 window.addEventListener('note-saved',schedule)
 if(notes.some(n=>n.time>0))schedule()
 const remind=()=>{
  try{
   const last=Number(NoteDB.getItem('suiye.export.requested'))||0
   el('backup').textContent=notes.some(n=>n.time>0)&&Date.now()-last>7*86400000?'↓ 导出备份 · 建议备份':'↓　导出备份'
  }catch{}
 }
 remind()
 window.addEventListener('note-saved',remind)
 window.addEventListener('export-requested',remind)
 el('switchStore').onclick=async()=>{
  if(!confirm(NoteDB.active?'回写并核对旧库？成功后将重新加载。':'请先导出备份。复制全部笔记和回收站并核对后启用 IndexedDB，保留旧库。确认继续？'))return
  if(!await save()||dirty)return message('请先保存修改')
  panel.inert=true
  try{await NoteDB.change()}
  catch(e){
   panel.inert=false
   message(e.name==='QuotaExceededError'?'空间不足，保持原主库，请勿降级。':e.message||'切换失败，主库未变。')
  }
 }
 el('trial').onclick=async()=>{
  const name='suiye.trial.'+crypto.randomUUID()
  let db,summary=''
  el('trial').disabled=true
  try{
   if(!await save())throw Error()
   const groups=new Map([[prefix,'笔记与回收站'],['suiye.project.v1.','项目'],['suiye.memory.v1.','记忆'],['suiye.prompt.v1.','提示词'],['suiye.deleted.v1.','删除标记']])
   const counts=new Map(),snapshot=new Map()
   const group=k=>{for(const key of groups.keys())if(k.startsWith(key))return key}
   let bytes=0
   for(const k of NoteDB.keys()){
    const g=group(k)
    if(!g)continue
    const raw=NoteDB.getItem(k)
    if(raw===null||g===prefix&&!parseStoredNote(raw,k.slice(prefix.length)))throw Error()
    snapshot.set(k,raw)
    counts.set(g,(counts.get(g)||0)+1)
   }
   if(!snapshot.size){message('暂无已保存的笔记');return}
   const open=indexedDB.open(name,1)
   open.onupgradeneeded=()=>open.result.createObjectStore('notes')
   db=await request(open)
   // Only the original values stay resident. Bound read-back batches by count and text size.
   const keys=Array.from(snapshot.keys())
   for(let i=0;i<keys.length;){
    const batch=[]
    for(let units=0;i<keys.length&&batch.length<128&&units<262144;){
     const k=keys[i++]
     batch.push(k);units+=snapshot.get(k).length
    }
    bytes+=new Blob(batch.map(k=>snapshot.get(k))).size
    await new Promise((resolve,reject)=>{
     const tx=db.transaction('notes','readwrite')
     tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
     const store=tx.objectStore('notes')
     for(const k of batch)store.add(snapshot.get(k),k)
    })
    const store=db.transaction('notes').objectStore('notes')
    const values=await Promise.all(batch.map(k=>request(store.get(k))))
    if(batch.some((k,j)=>snapshot.get(k)!==values[j]))throw Error()
   }
   const currentKeys=NoteDB.keys().filter(group)
   if(dirty||currentKeys.length!==snapshot.size||currentKeys.some(k=>!snapshot.has(k)||snapshot.get(k)!==NoteDB.getItem(k)))throw Error()
   summary='演练通过 · '+snapshot.size+' 条记录 · '+bytes+' 字节 · '+Array.from(groups,([k,label])=>label+' '+(counts.get(k)||0)).join(' / ')+'。主存储未变。'
  }catch{summary='演练未通过，请检查 IndexedDB 可用性及并发修改。主存储未变。'}
  finally{
   if(db){
    db.close()
    try{await request(indexedDB.deleteDatabase(name))}catch{summary='临时库清理失败，请检查浏览器存储。'}
   }
   if(summary){diag(summary.startsWith('演练通过')?'migrate.ok':'migrate.fail');message(summary)}
   el('trial').disabled=false
  }
 }
 el('closeVault').onclick=()=>panel.close()
 el('safety').onclick=()=>{
  message('');panel.showModal();renderTrash()
  el('trashNote').textContent='移入回收站 · '+(current.title||'无标题笔记').slice(0,24)
  display().catch(()=>message('无法读取快照，请手动导出。'))
 }
}
